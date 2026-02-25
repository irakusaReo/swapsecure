const express = require('express');
const router = express.Router();
const auditController = require('../controllers/auditController');
const { authenticateUser, authenticateAgent } = require('../middleware/auth');
const { validateQuery } = require('../middleware/validation');

/**
 * @route   GET /api/v1/audit/logs
 * @desc    Get audit logs
 * @access  Private (Admin/Compliance - simplified for demo)
 */
router.get(
  '/logs',
  (req, res, next) => {
    // Allow either user or agent authentication
    authenticateUser(req, res, (err) => {
      if (!err) return next();
      authenticateAgent(req, res, next);
    });
  },
  validateQuery('pagination'),
  auditController.getLogs
);

/**
 * @route   GET /api/v1/audit/compliance-report
 * @desc    Get compliance report (sensitive data access)
 * @access  Private (Admin/Compliance)
 */
router.get(
  '/compliance-report',
  (req, res, next) => {
    authenticateUser(req, res, (err) => {
      if (!err) return next();
      authenticateAgent(req, res, next);
    });
  },
  auditController.getComplianceReport
);

/**
 * @route   GET /api/v1/audit/swap-statistics
 * @desc    Get SIM swap statistics
 * @access  Private (Admin)
 */
router.get(
  '/swap-statistics',
  (req, res, next) => {
    authenticateUser(req, res, (err) => {
      if (!err) return next();
      authenticateAgent(req, res, next);
    });
  },
  auditController.getSwapStatistics
);

module.exports = router;