const axios = require('axios');
const logger = require('../../config/logger');
const { diditConfig, VerificationType, VerificationStatus } = require('../../config/didit');
const { ExternalAPIError } = require('../../utils/errors');
const { generateHMAC } = require('../../utils/crypto');
const { externalApiDuration } = require('../../utils/metrics');

class DiditService {
  constructor() {
    this.apiUrl = diditConfig.apiUrl;
    this.apiKey = diditConfig.apiKey;
    this.webhookSecret = diditConfig.webhookSecret;
    this.sandboxMode = diditConfig.sandboxMode;
    
    // Create axios instance
    this.client = axios.create({
      baseURL: this.apiUrl,
      timeout: diditConfig.timeout,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey
      }
    });
    
    // Add request/response interceptors for logging
    this.client.interceptors.request.use(
      (config) => {
        config.metadata = { startTime: Date.now() };
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );
    
    this.client.interceptors.response.use(
      (response) => {
        const duration = (Date.now() - response.config.metadata.startTime) / 1000;
        
        externalApiDuration.observe(
          {
            service: 'didit',
            endpoint: response.config.url,
            status: response.status
          },
          duration
        );
        
        return response;
      },
      (error) => {
        const duration = error.config?.metadata 
          ? (Date.now() - error.config.metadata.startTime) / 1000 
          : 0;
        
        externalApiDuration.observe(
          {
            service: 'didit',
            endpoint: error.config?.url || 'unknown',
            status: error.response?.status || 0
          },
          duration
        );
        
        return Promise.reject(error);
      }
    );
  }
  
  /**
   * Initialize verification session
   */
  async initializeVerification(userId, requestId, options = {}) {
    try {
      const {
        verificationType = VerificationType.FACE_AND_ID,
        country = 'KE',
        webhookUrl = `${process.env.API_BASE_URL}/api/v1/webhooks/didit`
      } = options;
      
      // In sandbox mode, return mock session
      if (this.sandboxMode) {
        return this.mockInitializeVerification(userId, requestId);
      }
      
      logger.info('Initializing didit.me verification session', {
        userId,
        requestId,
        verificationType
      });
      
      const response = await this.client.post('/verification/init', {
        type: verificationType,
        country,
        webhookUrl,
        metadata: {
          userId,
          requestId
        }
      });
      
      const { sessionId, sdkToken, expiresAt } = response.data;
      
      logger.info('didit.me verification session initialized', {
        userId,
        requestId,
        sessionId
      });
      
      return {
        sessionId,
        sdkToken,
        expiresAt
      };
    } catch (error) {
      logger.error('Failed to initialize didit.me verification', {
        userId,
        requestId,
        error: error.message,
        response: error.response?.data
      });
      
      throw new ExternalAPIError('didit.me', 'Failed to initialize verification session');
    }
  }
  
  /**
   * Get verification status
   */
  async getVerificationStatus(sessionId) {
    try {
      if (this.sandboxMode) {
        return this.mockGetVerificationStatus(sessionId);
      }
      
      const response = await this.client.get(`/verification/${sessionId}`);
      
      return response.data;
    } catch (error) {
      logger.error('Failed to get verification status', {
        sessionId,
        error: error.message
      });
      
      throw new ExternalAPIError('didit.me', 'Failed to get verification status');
    }
  }
  
  /**
   * Get face match score
   */
  async getFaceMatch(sessionId) {
    try {
      if (this.sandboxMode) {
        return { score: 0.95, match: true };
      }
      
      const response = await this.client.get(`/verification/${sessionId}/face-match`);
      
      return response.data;
    } catch (error) {
      logger.error('Failed to get face match score', {
        sessionId,
        error: error.message
      });
      
      return null;
    }
  }
  
  /**
   * Get ID verification results
   */
  async getIDVerification(sessionId) {
    try {
      if (this.sandboxMode) {
        return this.mockGetIDVerification();
      }
      
      const response = await this.client.get(`/verification/${sessionId}/id-verification`);
      
      return response.data;
    } catch (error) {
      logger.error('Failed to get ID verification results', {
        sessionId,
        error: error.message
      });
      
      return null;
    }
  }
  
  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload, signature) {
    try {
      const expectedSignature = generateHMAC(
        JSON.stringify(payload),
        this.webhookSecret
      );
      
      return signature === expectedSignature;
    } catch (error) {
      logger.error('Failed to verify webhook signature', {
        error: error.message
      });
      return false;
    }
  }
  
  /**
   * Process webhook callback
   */
  async processWebhook(payload) {
    try {
      const {
        sessionId,
        status,
        faceMatch,
        livenessCheck,
        idVerification,
        biometricHash,
        metadata
      } = payload;
      
      logger.info('Processing didit.me webhook', {
        sessionId,
        status,
        requestId: metadata?.requestId
      });
      
      // Validate status
      if (!Object.values(VerificationStatus).includes(status)) {
        throw new Error(`Invalid verification status: ${status}`);
      }
      
      // Build verification result
      const result = {
        sessionId,
        status,
        faceMatch: faceMatch || false,
        livenessCheck: livenessCheck || false,
        idVerified: idVerification?.verified || false,
        biometricHash: biometricHash || null,
        extractedData: idVerification?.extractedData || null,
        metadata
      };
      
      return result;
    } catch (error) {
      logger.error('Failed to process didit.me webhook', {
        error: error.message,
        payload
      });
      throw error;
    }
  }
  
  // Mock methods for sandbox/demo mode
  
  mockInitializeVerification(userId, requestId) {
    const sessionId = `did_sess_mock_${Date.now()}`;
    const sdkToken = `token_mock_${Date.now()}`;
    
    logger.info('[SANDBOX] Mock didit.me session initialized', {
      userId,
      requestId,
      sessionId
    });
    
    return {
      sessionId,
      sdkToken,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
    };
  }
  
  mockGetVerificationStatus(sessionId) {
    return {
      sessionId,
      status: VerificationStatus.COMPLETED,
      faceMatch: true,
      livenessCheck: true,
      idVerification: {
        verified: true,
        documentType: 'KE_NATIONAL_ID'
      }
    };
  }
  
  mockGetIDVerification() {
    return {
      verified: true,
      documentType: 'KE_NATIONAL_ID',
      extractedData: {
        fullName: 'JOHN KAMAU MWANGI',
        idNumber: '12345678',
        dateOfBirth: '1985-03-15',
        gender: 'M'
      },
      confidence: 0.98
    };
  }
}

module.exports = new DiditService();