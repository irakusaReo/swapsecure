const AuditLog = require('../models/AuditLog');
const SIMSwapRequest = require('../models/SIMSwapRequest');
const { ValidationError } = require('../utils/errors');
const { buildPaginationMeta } = require('../utils/helpers');

class AuditController {
  /**
   * Get audit logs (admin/compliance access)
   */
  async getLogs(req, res) {
    const {
      action,
      resourceType,
      actorType,
      startDate,
      endDate,
      page = 1,
      limit = 50
    } = req.query;
    
    try {
      // Validate date range
      const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();
      
      if (start > end) {
        throw new ValidationError('Start date must be before end date');
      }
      
      const offset = (parseInt(page) - 1) * parseInt(limit);
      
      const logs = await AuditLog.search({
        action,
        resourceType,
        actorType,
        startDate: start,
        endDate: end,
        limit: parseInt(limit),
        offset
      });
      
      // Get total count (simplified - in production use a separate count query)
      const total = logs.length;
      
      res.json({
        success: true,
        data: {
          logs,
          pagination: buildPaginationMeta(total, parseInt(page), parseInt(limit))
        }
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Get compliance report
   */
  async getComplianceReport(req, res) {
    const { startDate, endDate } = req.query;
    
    try {
      const start = startDate ? new Date(startDate) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();
      
      const report = await AuditLog.getComplianceReport(start, end);
      
      res.json({
        success: true,
        data: {
          period: {
            startDate: start.toISOString(),
            endDate: end.toISOString()
          },
          sensitiveDataAccess: report
        }
      });
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Get SIM swap statistics
   */
  async getSwapStatistics(req, res) {
    const { startDate, endDate } = req.query;
    
    try {
      const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();
      
      const stats = await SIMSwapRequest.getStatistics(start, end);
      
      res.json({
        success: true,
        data: {
          period: {
            startDate: start.toISOString(),
            endDate: end.toISOString()
          },
          statistics: {
            totalRequests: parseInt(stats.total_requests) || 0,
            completed: parseInt(stats.completed) || 0,
            rejected: parseInt(stats.rejected) || 0,
            failed: parseInt(stats.failed) || 0,
            selfService: parseInt(stats.self_service) || 0,
            agentAssisted: parseInt(stats.agent_assisted) || 0,
            averageCompletionTime: parseFloat(stats.avg_completion_time_seconds) || 0
          }
        }
      });
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new AuditController();