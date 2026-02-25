const express = require('express');
const router = express.Router();
const diditService = require('../services/didit/diditService');
const verificationService = require('../services/verification/verificationService');
const { verifyWebhookSignature } = require('../middleware/security');
const rateLimiters = require('../middleware/rateLimit');
const logger = require('../config/logger');

/**
 * @route   POST /api/v1/webhooks/didit
 * @desc    Handle didit.me verification webhook
 * @access  Public (with signature verification)
 */
router.post(
  '/didit',
  rateLimiters.webhook,
  verifyWebhookSignature,
  async (req, res) => {
    try {
      // Process webhook payload
      const verificationData = await diditService.processWebhook(req.body);
      
      // Process biometric results
      await verificationService.processBiometricResults(
        verificationData.sessionId,
        verificationData
      );
      
      logger.info('didit.me webhook processed successfully', {
        sessionId: verificationData.sessionId
      });
      
      res.status(200).json({ received: true });
    } catch (error) {
      logger.error('Failed to process didit.me webhook', {
        error: error.message,
        payload: req.body
      });
      
      // Return 200 to prevent retries for invalid data
      res.status(200).json({ 
        received: true,
        error: 'Processing failed'
      });
    }
  }
);

module.exports = router;