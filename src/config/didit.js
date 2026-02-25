const logger = require('./logger');

// didit.me configuration
const diditConfig = {
  apiKey: process.env.DIDIT_API_KEY,
  apiUrl: process.env.DIDIT_API_URL || 'https://api.didit.me/v1',
  webhookSecret: process.env.DIDIT_WEBHOOK_SECRET,
  sandboxMode: process.env.DIDIT_SANDBOX_MODE === 'true',
  timeout: 30000, // 30 seconds
  retryAttempts: 3
};

// Validate configuration
const validateConfig = () => {
  const requiredFields = ['apiKey', 'webhookSecret'];
  const missing = requiredFields.filter(field => !diditConfig[field]);
  
  if (missing.length > 0) {
    logger.warn(`Missing didit.me configuration: ${missing.join(', ')}`);
    if (process.env.NODE_ENV === 'production') {
      throw new Error('didit.me configuration incomplete for production');
    }
  }
  
  if (diditConfig.sandboxMode) {
    logger.info('didit.me running in SANDBOX mode');
  }
};

// Verification types
const VerificationType = {
  FACE_ONLY: 'face',
  ID_ONLY: 'id_document',
  FACE_AND_ID: 'face_and_id',
  LIVENESS_ONLY: 'liveness'
};

// Document types
const DocumentType = {
  KENYAN_ID: 'KE_NATIONAL_ID',
  PASSPORT: 'PASSPORT',
  DRIVERS_LICENSE: 'DRIVERS_LICENSE'
};

// Verification status
const VerificationStatus = {
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  FAILED: 'failed',
  EXPIRED: 'expired'
};

// API endpoints
const endpoints = {
  initVerification: '/verification/init',
  getVerification: '/verification/:sessionId',
  verifyWebhook: '/verification/webhook',
  getFaceMatch: '/verification/:sessionId/face-match',
  getIdVerification: '/verification/:sessionId/id-verification'
};

module.exports = {
  diditConfig,
  validateConfig,
  VerificationType,
  DocumentType,
  VerificationStatus,
  endpoints
};