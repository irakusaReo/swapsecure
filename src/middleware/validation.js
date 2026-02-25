const Joi = require('joi');
const { ValidationError } = require('../utils/errors');

/**
 * Kenyan phone number regex
 * Matches: 0712345678, 0722345678, +254712345678, 254712345678
 */
const kenyaPhoneRegex = /^(\+?254|0)[71]\d{8}$/;

/**
 * Kenyan ID number regex
 * Matches: 8 digits (with optional leading zeros)
 */
const kenyaIdRegex = /^\d{1,8}$/;

/**
 * SIM serial number regex
 * Matches: 19-20 digit ICCID
 */
const simSerialRegex = /^\d{19,20}$/;

/**
 * Validation schemas
 */
const schemas = {
  // User registration
  registerUser: Joi.object({
    phoneNumber: Joi.string().pattern(kenyaPhoneRegex).required()
      .messages({
        'string.pattern.base': 'Invalid Kenyan phone number format'
      }),
    fullName: Joi.string().min(3).max(255).required()
      .messages({
        'string.min': 'Full name must be at least 3 characters',
        'string.max': 'Full name must not exceed 255 characters'
      }),
    idNumber: Joi.string().pattern(kenyaIdRegex).required()
      .messages({
        'string.pattern.base': 'Invalid Kenyan ID number format'
      }),
    yearOfBirth: Joi.number().integer().min(1900).max(new Date().getFullYear() - 10).required()
      .messages({
        'number.min': 'Year of birth must be 1900 or later',
        'number.max': 'Must be at least 10 years old'
      }),
    password: Joi.string().min(8).required()
      .messages({
        'string.min': 'Password must be at least 8 characters'
      })
  }),
  
  // User login
  loginUser: Joi.object({
    phoneNumber: Joi.string().pattern(kenyaPhoneRegex).required(),
    password: Joi.string().required()
  }),
  
  // SIM swap initiation
  initiateSIMSwap: Joi.object({
    phoneNumber: Joi.string().pattern(kenyaPhoneRegex).required(),
    newSimSerial: Joi.string().pattern(simSerialRegex).required()
      .messages({
        'string.pattern.base': 'Invalid SIM serial number format (must be 19-20 digits)'
      }),
    oldSimSerial: Joi.string().pattern(simSerialRegex).optional()
  }),
  
  // Personal details verification
  verifyPersonalDetails: Joi.object({
    fullName: Joi.string().min(3).max(255).required(),
    idNumber: Joi.string().pattern(kenyaIdRegex).required(),
    yearOfBirth: Joi.number().integer().min(1900).max(new Date().getFullYear()).required()
  }),
  
  // Security questions
  answerSecurityQuestions: Joi.object({
    answers: Joi.array().items(
      Joi.object({
        questionId: Joi.string().uuid().required(),
        answer: Joi.alternatives().try(
          Joi.string(),
          Joi.number()
        ).required()
      })
    ).min(2).max(3).required()
  }),
  
  // Agent login
  loginAgent: Joi.object({
    agentCode: Joi.string().required(),
    password: Joi.string().required()
  }),
  
  // Agent customer lookup
  customerLookup: Joi.object({
    phoneNumber: Joi.string().pattern(kenyaPhoneRegex).required()
  }),
  
  // Pagination
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10)
  })
};

/**
 * Validate request body
 */
const validateBody = (schemaName) => {
  return (req, res, next) => {
    const schema = schemas[schemaName];
    
    if (!schema) {
      return next(new Error(`Validation schema '${schemaName}' not found`));
    }
    
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });
    
    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      
      return next(new ValidationError('Validation failed', details));
    }
    
    // Replace body with validated value (strips unknown fields)
    req.body = value;
    next();
  };
};

/**
 * Validate query parameters
 */
const validateQuery = (schemaName) => {
  return (req, res, next) => {
    const schema = schemas[schemaName];
    
    if (!schema) {
      return next(new Error(`Validation schema '${schemaName}' not found`));
    }
    
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true
    });
    
    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      
      return next(new ValidationError('Validation failed', details));
    }
    
    req.query = value;
    next();
  };
};

/**
 * Validate URL parameters
 */
const validateParams = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.params, {
      abortEarly: false
    });
    
    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      
      return next(new ValidationError('Validation failed', details));
    }
    
    req.params = value;
    next();
  };
};

/**
 * Custom validators
 */
const customValidators = {
  /**
   * Validate UUID parameter
   */
  uuidParam: (paramName) => {
    const schema = Joi.object({
      [paramName]: Joi.string().uuid().required()
    });
    
    return validateParams(schema);
  },
  
  /**
   * Validate Kenyan phone number
   */
  isKenyanPhone: (value) => {
    return kenyaPhoneRegex.test(value);
  },
  
  /**
   * Normalize Kenyan phone number to international format
   */
  normalizeKenyanPhone: (phone) => {
    // Remove spaces and dashes
    phone = phone.replace(/[\s-]/g, '');
    
    // Convert to international format (+254...)
    if (phone.startsWith('0')) {
      return '+254' + phone.substring(1);
    }
    if (phone.startsWith('254')) {
      return '+' + phone;
    }
    if (phone.startsWith('+254')) {
      return phone;
    }
    
    throw new Error('Invalid phone number format');
  }
};

module.exports = {
  schemas,
  validateBody,
  validateQuery,
  validateParams,
  customValidators
};