const User = require('../models/User');
const SIMSwapRequest = require('../models/SIMSwapRequest');
const AuditLog = require('../models/AuditLog');
const verificationService = require('../services/verification/verificationService');
const blockchainService = require('../services/blockchain/blockchainService');
const safaricomMockService = require('../services/safaricom/safaricomMockService');
const notificationService = require('../services/notificationService');
const logger = require('../config/logger');
const { 
  ValidationError, 
  NotFoundError,
  ConflictError 
} = require('../utils/errors');
const { simSwapTotal, activeSwapRequests } = require('../utils/metrics');
const { normalizeKenyanPhone } = require('../utils/validators');

class SIMSwapController {
  /**
   * Initiate SIM swap request
   */
  async initiate(req, res) {
    const { phoneNumber, newSimSerial, oldSimSerial } = req.body;
    const userId = req.user.userId;
    
    try {
      // Normalize phone number
      const normalizedPhone = normalizeKenyanPhone(phoneNumber);
      
      // Check if user has an active swap request
      const activeRequest = await SIMSwapRequest.findActiveByUserId(userId);
      
      if (activeRequest) {
        throw new ConflictError(
          'You already have an active SIM swap request. Please complete or cancel it first.'
        );
      }
      
      // Validate new SIM serial
      const simValidation = await safaricomMockService.validateSimSerial(newSimSerial);
      
      if (!simValidation.valid) {
        throw new ValidationError(`Invalid SIM serial: ${simValidation.reason}`);
      }
      
      // Create swap request
      const swapRequest = await SIMSwapRequest.create({
        userId,
        phoneNumber: normalizedPhone,
        oldSimSerial,
        newSimSerial,
        verificationMethod: 'self-service',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        deviceInfo: {
          platform: req.body.platform || 'unknown',
          version: req.body.appVersion || 'unknown'
        }
      });
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'SIM_SWAP_INITIATED',
        'sim_swap_request',
        swapRequest.request_id,
        {
          phoneNumber: SIMSwapRequest.maskPhone(normalizedPhone),
          newSim: newSimSerial.substring(0, 8) + '***'
        }
      );
      
      // Initiate on blockchain (async)
      if (process.env.ENABLE_BLOCKCHAIN === 'true') {
        blockchainService.initiateSIMSwap(
          swapRequest.request_id,
          userId,
          normalizedPhone,
          oldSimSerial,
          newSimSerial
        ).then(async (result) => {
          await SIMSwapRequest.setBlockchainTx(
            swapRequest.request_id,
            result.txHash,
            false
          );
        }).catch(error => {
          logger.error('Blockchain initiation failed (non-blocking)', {
            requestId: swapRequest.request_id,
            error: error.message
          });
        });
      }
      
      // Update metrics
      simSwapTotal.inc({ status: 'initiated', method: 'self-service', verification_type: 'pending' });
      activeSwapRequests.inc();
      
      res.status(201).json({
        success: true,
        data: {
          requestId: swapRequest.request_id,
          phoneNumber: normalizedPhone,
          status: swapRequest.status,
          initiatedAt: swapRequest.initiated_at,
          expiresAt: swapRequest.expires_at,
          nextStep: 'personal_details_verification'
        },
        message: 'SIM swap request initiated successfully'
      });
    } catch (error) {
      simSwapTotal.inc({ status: 'failed', method: 'self-service', verification_type: 'error' });
      throw error;
    }
  }
  
  /**
   * Verify personal details
   */
  async verifyPersonalDetails(req, res) {
    const { requestId } = req.params;
    const { fullName, idNumber, yearOfBirth } = req.body;
    const userId = req.user.userId;
    
    try {
      // Verify request belongs to user
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      if (request.user_id !== userId) {
        throw new ValidationError('Request does not belong to this user');
      }
      
      if (request.status !== 'PENDING' && request.status !== 'VERIFYING_PERSONAL') {
        throw new ValidationError('Request is not in a state to verify personal details');
      }
      
      // Verify details
      const result = await verificationService.verifyPersonalDetails(requestId, {
        fullName,
        idNumber,
        yearOfBirth
      });
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'PERSONAL_DETAILS_VERIFIED',
        'sim_swap_request',
        requestId,
        { verified: result.verified }
      );
      
      if (result.verified) {
        res.json({
          success: true,
          data: {
            verified: true,
            nextStep: 'biometric_verification'
          },
          message: 'Personal details verified successfully'
        });
      } else {
        res.status(400).json({
          success: false,
          error: {
            code: 'VERIFICATION_FAILED',
            message: 'Personal details do not match our records',
            details: result.details
          }
        });
      }
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Initiate biometric verification
   */
  async initiateBiometricVerification(req, res) {
    const { requestId } = req.params;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request || request.user_id !== userId) {
        throw new NotFoundError('SIM swap request');
      }
      
      if (!request.personal_details_verified) {
        throw new ValidationError('Personal details must be verified first');
      }
      
      // Initialize biometric verification with didit.me
      const session = await verificationService.initiateBiometricVerification(
        requestId,
        userId
      );
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'BIOMETRIC_VERIFICATION_INITIATED',
        'sim_swap_request',
        requestId,
        { sessionId: session.sessionId }
      );
      
      res.json({
        success: true,
        data: {
          sessionId: session.sessionId,
          sdkToken: session.sdkToken,
          expiresAt: session.expiresAt
        },
        message: 'Biometric verification session created'
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Generate security questions
   */
  async generateSecurityQuestions(req, res) {
    const { requestId } = req.params;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request || request.user_id !== userId) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Generate questions based on user's Safaricom usage
      const questions = await verificationService.generateSecurityQuestions(
        requestId,
        userId
      );
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'SECURITY_QUESTIONS_GENERATED',
        'sim_swap_request',
        requestId,
        { questionCount: questions.length }
      );
      
      res.json({
        success: true,
        data: {
          questions,
          requireCorrect: 2,
          totalQuestions: questions.length
        },
        message: 'Security questions generated'
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Submit security question answers
   */
  async submitSecurityAnswers(req, res) {
    const { requestId } = req.params;
    const { answers } = req.body;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request || request.user_id !== userId) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Verify answers
      const result = await verificationService.verifySecurityAnswers(
        requestId,
        answers
      );
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'SECURITY_QUESTIONS_ANSWERED',
        'sim_swap_request',
        requestId,
        { 
          passed: result.passed,
          correctCount: result.correctCount,
          totalQuestions: result.totalQuestions
        }
      );
      
      if (result.passed) {
        res.json({
          success: true,
          data: {
            verified: true,
            correctCount: result.correctCount,
            totalQuestions: result.totalQuestions,
            nextStep: 'sim_serial_entry'
          },
          message: 'Security verification passed'
        });
      } else {
        res.status(400).json({
          success: false,
          error: {
            code: 'VERIFICATION_FAILED',
            message: `Only ${result.correctCount} of ${result.totalQuestions} answers were correct. At least 2 correct answers required.`,
            correctCount: result.correctCount,
            requiredCount: 2
          }
        });
      }
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Complete SIM swap (final step)
   */
  async complete(req, res) {
    const { requestId } = req.params;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request || request.user_id !== userId) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Check if all verifications passed
      if (!SIMSwapRequest.hasAllVerificationsPassed(request)) {
        throw new ValidationError('All verification steps must be completed first');
      }
      
      if (request.status !== 'APPROVED') {
        throw new ValidationError('Request must be approved before completion');
      }
      
      // Execute SIM swap in Safaricom's backend
      logger.info('Executing SIM swap', {
        requestId,
        phoneNumber: SIMSwapRequest.maskPhone(request.phone_number)
      });
      
      const swapResult = await safaricomMockService.executeSIMSwap(
        request.phone_number,
        request.old_sim_serial,
        request.new_sim_serial
      );
      
      // Update request status
      await SIMSwapRequest.updateStatus(requestId, 'COMPLETED');
      
      // Record final approval on blockchain
      if (process.env.ENABLE_BLOCKCHAIN === 'true') {
        blockchainService.approveSIMSwap(requestId).catch(error => {
          logger.error('Blockchain approval failed (non-blocking)', {
            requestId,
            error: error.message
          });
        });
      }
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'SIM_SWAP_COMPLETED',
        'sim_swap_request',
        requestId,
        {
          phoneNumber: SIMSwapRequest.maskPhone(request.phone_number),
          newSim: request.new_sim_serial.substring(0, 8) + '***'
        }
      );
      
      // Send notification
      const user = await User.findById(userId);
      await notificationService.notifySIMSwapComplete(user, {
        newSimSerial: request.new_sim_serial
      });
      
      // Update metrics
      simSwapTotal.inc({ 
        status: 'completed', 
        method: request.verification_method,
        verification_type: request.face_verification_passed ? 'biometric' : 'questions'
      });
      activeSwapRequests.dec();
      
      res.json({
        success: true,
        data: {
          requestId: request.request_id,
          status: 'COMPLETED',
          completedAt: new Date().toISOString(),
          oldSimSerial: request.old_sim_serial,
          newSimSerial: request.new_sim_serial,
          mpesaSuspended: swapResult.mpesaSuspended,
          mpesaReactivationTime: swapResult.mpesaReactivationTime,
          message: swapResult.message
        },
        message: 'SIM swap completed successfully'
      });
    } catch (error) {
      simSwapTotal.inc({ status: 'failed', method: 'self-service', verification_type: 'error' });
      throw error;
    }
  }
  
  /**
   * Get swap request status
   */
  async getStatus(req, res) {
    const { requestId } = req.params;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      if (request.user_id !== userId) {
        throw new ValidationError('Request does not belong to this user');
      }
      
      res.json({
        success: true,
        data: {
          requestId: request.request_id,
          phoneNumber: request.phone_number,
          status: request.status,
          verificationProgress: {
            personalDetails: request.personal_details_verified,
            biometric: request.face_verification_passed,
            idDocument: request.id_verification_passed,
            securityQuestions: request.security_questions_passed
          },
          verificationMethod: request.verification_method,
          initiatedAt: request.initiated_at,
          completedAt: request.completed_at,
          expiresAt: request.expires_at,
          blockchainTxHash: request.blockchain_tx_hash,
          blockchainConfirmed: request.blockchain_confirmed
        }
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Get user's swap history
   */
  async getHistory(req, res) {
    const userId = req.user.userId;
    const { limit = 10 } = req.query;
    
    try {
      const history = await SIMSwapRequest.getHistory(userId, parseInt(limit));
      
      res.json({
        success: true,
        data: {
          requests: history,
          count: history.length
        }
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Cancel swap request
   */
  async cancel(req, res) {
    const { requestId } = req.params;
    const userId = req.user.userId;
    
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request || request.user_id !== userId) {
        throw new NotFoundError('SIM swap request');
      }
      
      if (request.status === 'COMPLETED') {
        throw new ValidationError('Cannot cancel completed request');
      }
      
      // Update status to rejected
      await SIMSwapRequest.updateStatus(requestId, 'REJECTED');
      
      // Log audit
      await AuditLog.logUserAction(
        userId,
        'SIM_SWAP_CANCELLED',
        'sim_swap_request',
        requestId
      );
      
      // Update metrics
      activeSwapRequests.dec();
      
      res.json({
        success: true,
        message: 'SIM swap request cancelled'
      });
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new SIMSwapController();