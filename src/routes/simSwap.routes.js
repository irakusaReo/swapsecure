const express = require('express');
const router = express.Router();
const simSwapController = require('../controllers/simSwapController');
const { authenticateUser, requireVerificationLevel } = require('../middleware/auth');
const { validateBody, validateParams } = require('../middleware/validation');
const rateLimiters = require('../middleware/rateLimit');

/**
 * @route   POST /api/v1/sim-swap/initiate
 * @desc    Initiate SIM swap request
 * @access  Private (User)
 */
router.post(
  '/initiate',
  authenticateUser,
  rateLimiters.simSwap,
  validateBody('initiateSIMSwap'),
  simSwapController.initiate
);

/**
 * @route   POST /api/v1/sim-swap/:requestId/verify-personal-details
 * @desc    Verify personal details
 * @access  Private (User)
 */
router.post(
  '/:requestId/verify-personal-details',
  authenticateUser,
  rateLimiters.verification,
  validateParams('uuidParam')('requestId'),
  validateBody('verifyPersonalDetails'),
  simSwapController.verifyPersonalDetails
);

/**
 * @route   POST /api/v1/sim-swap/:requestId/initiate-biometric
 * @desc    Initiate biometric verification
 * @access  Private (User)
 */
router.post(
  '/:requestId/initiate-biometric',
  authenticateUser,
  rateLimiters.verification,
  validateParams('uuidParam')('requestId'),
  simSwapController.initiateBiometricVerification
);

/**
 * @route   GET /api/v1/sim-swap/:requestId/security-questions
 * @desc    Generate security questions
 * @access  Private (User)
 */
router.get(
  '/:requestId/security-questions',
  authenticateUser,
  rateLimiters.verification,
  validateParams('uuidParam')('requestId'),
  simSwapController.generateSecurityQuestions
);

/**
 * @route   POST /api/v1/sim-swap/:requestId/security-questions
 * @desc    Submit security question answers
 * @access  Private (User)
 */
router.post(
  '/:requestId/security-questions',
  authenticateUser,
  rateLimiters.verification,
  validateParams('uuidParam')('requestId'),
  validateBody('answerSecurityQuestions'),
  simSwapController.submitSecurityAnswers
);

/**
 * @route   POST /api/v1/sim-swap/:requestId/complete
 * @desc    Complete SIM swap
 * @access  Private (User)
 */
router.post(
  '/:requestId/complete',
  authenticateUser,
  rateLimiters.simSwap,
  validateParams('uuidParam')('requestId'),
  simSwapController.complete
);

/**
 * @route   GET /api/v1/sim-swap/:requestId/status
 * @desc    Get swap request status
 * @access  Private (User)
 */
router.get(
  '/:requestId/status',
  authenticateUser,
  validateParams('uuidParam')('requestId'),
  simSwapController.getStatus
);

/**
 * @route   GET /api/v1/sim-swap/history
 * @desc    Get user's swap history
 * @access  Private (User)
 */
router.get(
  '/history',
  authenticateUser,
  simSwapController.getHistory
);

/**
 * @route   DELETE /api/v1/sim-swap/:requestId
 * @desc    Cancel swap request
 * @access  Private (User)
 */
router.delete(
  '/:requestId',
  authenticateUser,
  validateParams('uuidParam')('requestId'),
  simSwapController.cancel
);

module.exports = router;