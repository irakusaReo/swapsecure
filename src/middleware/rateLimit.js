const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { redisClient } = require('../config/redis');
const logger = require('../config/logger');
const { StatusCodes } = require('http-status-codes');

/**
 * Create rate limiter with Redis store
 */
const createRateLimiter = (options = {}) => {
  const {
    windowMs = 60 * 1000, // 1 minute
    max = 100, // requests per window
    message = 'Too many requests, please try again later',
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    keyGenerator = (req) => req.ip,
    handler = null
  } = options;
  
  return rateLimit({
    windowMs,
    max,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message,
        retryAfter: Math.ceil(windowMs / 1000)
      }
    },
    standardHeaders: true, // Return rate limit info in headers
    legacyHeaders: false,
    skipSuccessfulRequests,
    skipFailedRequests,
    keyGenerator,
    handler: handler || ((req, res) => {
      logger.warn('Rate limit exceeded', {
        ip: req.ip,
        path: req.path,
        userId: req.user?.userId
      });
      
      res.status(StatusCodes.TOO_MANY_REQUESTS).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message,
          retryAfter: Math.ceil(windowMs / 1000),
          timestamp: new Date().toISOString()
        }
      });
    }),
    // Use Redis for distributed rate limiting
    store: new RedisStore({
      client: redisClient,
      prefix: 'ratelimit:',
      sendCommand: (...args) => redisClient.call(...args)
    })
  });
};

/**
 * Rate limit configurations
 */
const rateLimiters = {
  // General API rate limit
  general: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 100,
    message: 'Too many requests from this IP, please try again in a minute'
  }),
  
  // Authentication endpoints (stricter)
  auth: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,
    message: 'Too many login attempts, please try again in 15 minutes',
    skipSuccessfulRequests: true, // Don't count successful logins
    keyGenerator: (req) => {
      // Rate limit by phone number if provided, otherwise IP
      return req.body.phoneNumber || req.body.agentCode || req.ip;
    }
  }),
  
  // SIM swap endpoints
  simSwap: createRateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3,
    message: 'Too many SIM swap attempts, please try again in an hour',
    keyGenerator: (req) => {
      // Rate limit by user ID if authenticated, otherwise IP
      return req.user?.userId || req.ip;
    }
  }),
  
  // Verification endpoints
  verification: createRateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10,
    message: 'Too many verification attempts, please try again in an hour',
    keyGenerator: (req) => req.user?.userId || req.ip
  }),
  
  // Agent endpoints (higher limit)
  agent: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 200,
    message: 'Too many requests, please slow down',
    keyGenerator: (req) => req.agent?.agentId || req.ip
  }),
  
  // Webhook endpoints (very high limit)
  webhook: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 1000,
    message: 'Webhook rate limit exceeded',
    keyGenerator: (req) => {
      // Rate limit by webhook source
      const source = req.get('X-Webhook-Source') || 'unknown';
      return `webhook:${source}`;
    }
  })
};

module.exports = rateLimiters;