const helmet = require('helmet');
const logger = require('../config/logger');
const { AuthenticationError } = require('../utils/errors');
const crypto = require('crypto');

/**
 * Verify webhook signature (for didit.me)
 */
const verifyWebhookSignature = (req, res, next) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    const secret = process.env.DIDIT_WEBHOOK_SECRET;
    
    if (!signature) {
      throw new AuthenticationError('Missing webhook signature');
    }
    
    // Calculate expected signature
    const payload = JSON.stringify(req.body);
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
    
    // Compare signatures (timing-safe)
    const isValid = crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
    
    if (!isValid) {
      logger.security('Invalid webhook signature', {
        ip: req.ip,
        path: req.path
      });
      throw new AuthenticationError('Invalid webhook signature');
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Sanitize user input (prevent XSS)
 */
const sanitizeInput = (req, res, next) => {
  // Sanitize body
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }
  
  // Sanitize query
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }
  
  next();
};

/**
 * Recursively sanitize object
 */
const sanitizeObject = (obj) => {
  if (typeof obj !== 'object' || obj === null) {
    return sanitizeValue(obj);
  }
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    sanitized[key] = sanitizeObject(value);
  }
  
  return sanitized;
};

/**
 * Sanitize string value
 */
const sanitizeValue = (value) => {
  if (typeof value !== 'string') {
    return value;
  }
  
  // Remove potential XSS vectors
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
};

/**
 * IP whitelist middleware (for internal/admin endpoints)
 */
const ipWhitelist = (allowedIPs = []) => {
  return (req, res, next) => {
    const clientIP = req.ip;
    
    if (!allowedIPs.includes(clientIP)) {
      logger.security('Unauthorized IP access attempt', {
        ip: clientIP,
        path: req.path
      });
      
      return res.status(403).json({
        success: false,
        error: {
          code: 'IP_NOT_ALLOWED',
          message: 'Access denied from this IP address'
        }
      });
    }
    
    next();
  };
};

/**
 * Request size limiter
 */
const requestSizeLimiter = (maxSize = '10mb') => {
  return (req, res, next) => {
    const contentLength = req.headers['content-length'];
    
    if (contentLength) {
      const sizeMB = parseInt(contentLength) / (1024 * 1024);
      const maxSizeMB = parseInt(maxSize);
      
      if (sizeMB > maxSizeMB) {
        logger.warn('Request size exceeded', {
          size: `${sizeMB.toFixed(2)}MB`,
          maxSize: `${maxSizeMB}MB`,
          ip: req.ip
        });
        
        return res.status(413).json({
          success: false,
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: `Request body too large. Maximum ${maxSize} allowed`
          }
        });
      }
    }
    
    next();
  };
};

/**
 * CORS preflight handler
 */
const handleCorsPreflightSpecial = (req, res, next) => {
  if (req.method === 'OPTIONS') {
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Max-Age', '86400'); // 24 hours
    return res.sendStatus(204);
  }
  next();
};

/**
 * Security headers configuration
 */
const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"]
    }
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  noSniff: true,
  frameguard: {
    action: 'deny'
  },
  xssFilter: true,
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  }
});

/**
 * Prevent parameter pollution
 */
const preventParameterPollution = (req, res, next) => {
  // Check for duplicate query parameters
  const params = new URLSearchParams(req.url.split('?')[1]);
  const seen = new Set();
  
  for (const key of params.keys()) {
    if (seen.has(key)) {
      logger.security('Parameter pollution attempt detected', {
        param: key,
        ip: req.ip,
        path: req.path
      });
      
      return res.status(400).json({
        success: false,
        error: {
          code: 'PARAMETER_POLLUTION',
          message: 'Duplicate parameters not allowed'
        }
      });
    }
    seen.add(key);
  }
  
  next();
};

/**
 * Request origin validation
 */
const validateOrigin = (req, res, next) => {
  const origin = req.get('origin');
  const allowedOrigins = process.env.CORS_ORIGIN?.split(',') || [];
  
  // Skip validation if no origin (same-origin or non-browser requests)
  if (!origin) {
    return next();
  }
  
  // Allow all origins in development
  if (process.env.NODE_ENV === 'development') {
    return next();
  }
  
  // Check if origin is allowed
  if (!allowedOrigins.includes(origin) && !allowedOrigins.includes('*')) {
    logger.security('Unauthorized origin', {
      origin,
      ip: req.ip,
      path: req.path
    });
    
    return res.status(403).json({
      success: false,
      error: {
        code: 'INVALID_ORIGIN',
        message: 'Request origin not allowed'
      }
    });
  }
  
  next();
};

module.exports = {
  securityHeaders,
  verifyWebhookSignature,
  sanitizeInput,
  ipWhitelist,
  requestSizeLimiter,
  handleCorsPreflightSpecial,
  preventParameterPollution,
  validateOrigin
};