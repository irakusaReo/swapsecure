const { verifyAccessToken } = require('../config/jwt');
const { getJSON } = require('../config/redis');
const User = require('../models/User');
const Agent = require('../models/Agent');
const logger = require('../config/logger');
const { AuthenticationError, AuthorizationError } = require('../utils/errors');

/**
 * Authenticate user JWT token
 */
const authenticateUser = async (req, res, next) => {
  try {
    // Extract token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('No authentication token provided');
    }
    
    const token = authHeader.substring(7);
    
    // Check if token is blacklisted
    const isBlacklisted = await getJSON(`jwt:blacklist:${token}`);
    if (isBlacklisted) {
      throw new AuthenticationError('Token has been revoked');
    }
    
    // Verify token
    const decoded = verifyAccessToken(token);
    
    // Get user from database
    const user = await User.findById(decoded.userId);
    
    if (!user) {
      throw new AuthenticationError('User not found');
    }
    
    // Check if account is locked
    if (User.isAccountLocked(user)) {
      const lockUntil = new Date(user.account_locked_until);
      throw new AuthenticationError(
        `Account is locked until ${lockUntil.toISOString()}`
      );
    }
    
    // Attach user to request
    req.user = {
      userId: user.user_id,
      phone: user.phone_number,
      fullName: user.full_name,
      verificationLevel: user.verification_level,
      role: 'user'
    };
    
    req.token = token;
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new AuthenticationError('Invalid token'));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new AuthenticationError('Token has expired'));
    }
    next(error);
  }
};

/**
 * Authenticate agent JWT token
 */
const authenticateAgent = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('No authentication token provided');
    }
    
    const token = authHeader.substring(7);
    
    // Check if token is blacklisted
    const isBlacklisted = await getJSON(`jwt:blacklist:${token}`);
    if (isBlacklisted) {
      throw new AuthenticationError('Token has been revoked');
    }
    
    // Verify token
    const decoded = verifyAccessToken(token);
    
    // Ensure this is an agent token
    if (decoded.role !== 'agent') {
      throw new AuthorizationError('Agent access required');
    }
    
    // Get agent from database
    const agent = await Agent.findById(decoded.agentId);
    
    if (!agent) {
      throw new AuthenticationError('Agent not found');
    }
    
    if (!agent.is_active) {
      throw new AuthenticationError('Agent account is inactive');
    }
    
    // Update last active
    await Agent.updateLastActive(agent.agent_id);
    
    // Attach agent to request
    req.agent = {
      agentId: agent.agent_id,
      agentCode: agent.agent_code,
      fullName: agent.full_name,
      agentType: agent.agent_type,
      role: 'agent'
    };
    
    req.token = token;
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new AuthenticationError('Invalid token'));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new AuthenticationError('Token has expired'));
    }
    next(error);
  }
};

/**
 * Optional authentication (attach user if token present, but don't require it)
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Continue without authentication
    }
    
    const token = authHeader.substring(7);
    const decoded = verifyAccessToken(token);
    
    const user = await User.findById(decoded.userId);
    
    if (user && !User.isAccountLocked(user)) {
      req.user = {
        userId: user.user_id,
        phone: user.phone_number,
        verificationLevel: user.verification_level,
        role: 'user'
      };
    }
    
    next();
  } catch (error) {
    // If token is invalid, just continue without auth
    logger.debug('Optional auth failed', { error: error.message });
    next();
  }
};

/**
 * Require specific verification level
 */
const requireVerificationLevel = (minLevel) => {
  const levels = {
    'NONE': 0,
    'BASIC': 1,
    'ENHANCED': 2,
    'FULL': 3
  };
  
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    
    const userLevel = levels[req.user.verificationLevel] || 0;
    const requiredLevel = levels[minLevel] || 0;
    
    if (userLevel < requiredLevel) {
      return next(new AuthorizationError(
        `Verification level ${minLevel} required. Current level: ${req.user.verificationLevel}`
      ));
    }
    
    next();
  };
};

/**
 * Require specific agent type
 */
const requireAgentType = (...allowedTypes) => {
  return (req, res, next) => {
    if (!req.agent) {
      return next(new AuthenticationError('Agent authentication required'));
    }
    
    if (!allowedTypes.includes(req.agent.agentType)) {
      return next(new AuthorizationError(
        `Agent type must be one of: ${allowedTypes.join(', ')}`
      ));
    }
    
    next();
  };
};

module.exports = {
  authenticateUser,
  authenticateAgent,
  optionalAuth,
  requireVerificationLevel,
  requireAgentType
};