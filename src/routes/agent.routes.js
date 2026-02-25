const express = require('express');
const router = express.Router();
const agentController = require('../controllers/agentController');
const { authenticateAgent } = require('../middleware/auth');
const { validateBody, validateParams } = require('../middleware/validation');
const rateLimiters = require('../middleware/rateLimit');

/**
 * @route   POST /api/v1/agent/customer-lookup
 * @desc    Search for customer by phone number
 * @access  Private (Agent)
 */
router.post(
  '/customer-lookup',
  authenticateAgent,
  rateLimiters.agent,
  validateBody('customerLookup'),
  agentController.customerLookup
);

/**
 * @route   POST /api/v1/agent/sim-swap/initiate
 * @desc    Initiate agent-assisted SIM swap
 * @access  Private (Agent)
 */
router.post(
  '/sim-swap/initiate',
  authenticateAgent,
  rateLimiters.agent,
  validateBody('initiateSIMSwap'),
  agentController.initiateSwap
);

/**
 * @route   POST /api/v1/agent/sim-swap/:requestId/approve
 * @desc    Approve SIM swap request
 * @access  Private (Agent)
 */
router.post(
  '/sim-swap/:requestId/approve',
  authenticateAgent,
  rateLimiters.agent,
  validateParams('uuidParam')('requestId'),
  agentController.approveSwap
);

/**
 * @route   POST /api/v1/agent/sim-swap/:requestId/reject
 * @desc    Reject SIM swap request
 * @access  Private (Agent)
 */
router.post(
  '/sim-swap/:requestId/reject',
  authenticateAgent,
  rateLimiters.agent,
  validateParams('uuidParam')('requestId'),
  agentController.rejectSwap
);

/**
 * @route   GET /api/v1/agent/statistics
 * @desc    Get agent statistics
 * @access  Private (Agent)
 */
router.get(
  '/statistics',
  authenticateAgent,
  agentController.getStatistics
);

module.exports = router;