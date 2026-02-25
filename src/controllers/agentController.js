const Agent = require('../models/Agent');
const User = require('../models/User');
const SIMSwapRequest = require('../models/SIMSwapRequest');
const AuditLog = require('../models/AuditLog');
const safaricomMockService = require('../services/safaricom/safaricomMockService');
const blockchainService = require('../services/blockchain/blockchainService');
const logger = require('../config/logger');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { normalizeKenyanPhone } = require('../utils/validators');

class AgentController {
  /**
   * Search for customer by phone number
   */
  async customerLookup(req, res) {
    const { phoneNumber } = req.body;
    const agentId = req.agent.agentId;
    
    try {
      const normalizedPhone = normalizeKenyanPhone(phoneNumber);
      
      // Find user
      const user = await User.findByPhone(normalizedPhone);
      
      if (!user) {
        throw new NotFoundError('Customer not found');
      }
      
      // Get customer profile
      const profile = await safaricomMockService.getCustomerProfile(normalizedPhone);
      
      // Get active swap request if any
      const activeRequest = await SIMSwapRequest.findActiveByUserId(user.user_id);
      
      // Log audit
      await AuditLog.logAgentAction(
        agentId,
        'CUSTOMER_LOOKUP',
        'user',
        user.user_id,
        { phoneNumber: User.maskPhone(normalizedPhone) }
      );
      
      res.json({
        success: true,
        data: {
          customer: {
            userId: user.user_id,
            phoneNumber: normalizedPhone,
            fullName: user.full_name,
            idNumber: user.id_number,
            verificationLevel: user.verification_level,
            accountStatus: profile.accountStatus,
            registrationDate: profile.registrationDate
          },
          activeSwapRequest: activeRequest ? {
            requestId: activeRequest.request_id,
            status: activeRequest.status,
            initiatedAt: activeRequest.initiated_at
          } : null
        }
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Initiate agent-assisted SIM swap
   */
  async initiateSwap(req, res) {
    const { phoneNumber, newSimSerial, oldSimSerial } = req.body;
    const agentId = req.agent.agentId;
    
    try {
      const normalizedPhone = normalizeKenyanPhone(phoneNumber);
      
      // Find user
      const user = await User.findByPhone(normalizedPhone);
      
      if (!user) {
        throw new NotFoundError('Customer not found');
      }
      
      // Check for active request
      const activeRequest = await SIMSwapRequest.findActiveByUserId(user.user_id);
      
      if (activeRequest) {
        throw new ValidationError('Customer already has an active SIM swap request');
      }
      
      // Create swap request
      const swapRequest = await SIMSwapRequest.create({
        userId: user.user_id,
        phoneNumber: normalizedPhone,
        oldSimSerial,
        newSimSerial,
        verificationMethod: 'agent-assisted',
        ipAddress: req.ip,
        userAgent: req.get('user-agent')
      });
      
      // Log audit
      await AuditLog.logAgentAction(
        agentId,
        'AGENT_SWAP_INITIATED',
        'sim_swap_request',
        swapRequest.request_id,
        {
          phoneNumber: User.maskPhone(normalizedPhone),
          customerId: user.user_id
        }
      );
      
      res.status(201).json({
        success: true,
        data: {
          requestId: swapRequest.request_id,
          status: swapRequest.status,
          customer: {
            userId: user.user_id,
            fullName: user.full_name,
            phoneNumber: normalizedPhone
          }
        },
        message: 'SIM swap request initiated'
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Approve SIM swap request
   */
  async approveSwap(req, res) {
    const { requestId } = req.params;
    const { verificationNotes } = req.body;
    const agentId = req.agent.agentId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      if (request.verification_method !== 'agent-assisted') {
        throw new ValidationError('Only agent-assisted requests can be approved by agents');
      }
      
      // Set agent approval
      await SIMSwapRequest.setAgentApproval(requestId, agentId);
      
      // Execute swap
      const swapResult = await safaricomMockService.executeSIMSwap(
        request.phone_number,
        request.old_sim_serial,
        request.new_sim_serial
      );
      
      // Update to completed
      await SIMSwapRequest.updateStatus(requestId, 'COMPLETED');
      
      // Record on blockchain
      if (process.env.ENABLE_BLOCKCHAIN === 'true') {
        blockchainService.approveSIMSwap(requestId, agentId).catch(error => {
          logger.error('Blockchain approval failed (non-blocking)', {
            requestId,
            error: error.message
          });
        });
      }
      
      // Log audit
      await AuditLog.logAgentAction(
        agentId,
        'AGENT_SWAP_APPROVED',
        'sim_swap_request',
        requestId,
        {
          phoneNumber: SIMSwapRequest.maskPhone(request.phone_number),
          verificationNotes
        }
      );
      
      res.json({
        success: true,
        data: {
          requestId: request.request_id,
          status: 'COMPLETED',
          approvedBy: req.agent.fullName,
          approvedAt: new Date().toISOString(),
          swapResult
        },
        message: 'SIM swap approved and completed'
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Reject SIM swap request
   */
  async rejectSwap(req, res) {
    const { requestId } = req.params;
    const { reason } = req.body;
    const agentId = req.agent.agentId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Update status
      await SIMSwapRequest.updateStatus(requestId, 'REJECTED');
      
      // Log audit
      await AuditLog.logAgentAction(
        agentId,
        'AGENT_SWAP_REJECTED',
        'sim_swap_request',
        requestId,
        {
          phoneNumber: SIMSwapRequest.maskPhone(request.phone_number),
          reason
        }
      );
      
      res.json({
        success: true,
        message: 'SIM swap request rejected'
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Get agent statistics
   */
  async getStatistics(req, res) {
    const agentId = req.agent.agentId;
    const { startDate, endDate } = req.query;
    
    try {
      const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();
      
      const stats = await Agent.getStatistics(agentId, start, end);
      
      res.json({
        success: true,
        data: {
          period: {
            startDate: start.toISOString(),
            endDate: end.toISOString()
          },
          statistics: {
            totalApprovals: parseInt(stats.total_approvals) || 0,
            successfulSwaps: parseInt(stats.successful_swaps) || 0,
            averageProcessingTime: parseFloat(stats.avg_processing_time) || 0
          }
        }
      });
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new AgentController();