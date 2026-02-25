const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticateUser, authenticateAgent } = require('../middleware/auth');
const { validateBody } = require('../middleware/validation');
const rateLimiters = require('../middleware/rateLimit');

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register new user
 * @access  Public
 */
router.post(
  '/register',
  rateLimiters.auth,
  validateBody('registerUser'),
  authController.register
);

/**
 * @route   POST /api/v1/auth/login
 * @desc    User login
 * @access  Public
 */
router.post(
  '/login',
  rateLimiters.auth,
  validateBody('loginUser'),
  authController.login
);

/**
 * @route   POST /api/v1/auth/agent/login
 * @desc    Agent login
 * @access  Public
 */
router.post(
  '/agent/login',
  rateLimiters.auth,
  validateBody('loginAgent'),
  authController.loginAgent
);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout (invalidate token)
 * @access  Private (User or Agent)
 */
router.post(
  '/logout',
  (req, res, next) => {
    // Allow either user or agent authentication
    authenticateUser(req, res, (err) => {
      if (!err) return next();
      authenticateAgent(req, res, next);
    });
  },
  authController.logout
);

/**
 * @route   GET /api/v1/auth/profile
 * @desc    Get current user profile
 * @access  Private (User)
 */
router.get(
  '/profile',
  authenticateUser,
  authController.getProfile
);

module.exports = router;