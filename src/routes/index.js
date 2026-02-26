const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const simSwapRoutes = require('./simSwap.routes');
const agentRoutes = require('./agent.routes');
const auditRoutes = require('./audit.routes');
const webhookRoutes = require('./webhook.routes');
const healthRoutes = require('./health.routes');

// API version prefix
const API_VERSION = process.env.API_VERSION || 'v1';

// Mount routes
router.use(`/${API_VERSION}/auth`, authRoutes);
router.use(`/${API_VERSION}/sim-swap`, simSwapRoutes);
router.use(`/${API_VERSION}/agent`, agentRoutes);
router.use(`/${API_VERSION}/audit`, auditRoutes);
router.use(`/${API_VERSION}/webhooks`, webhookRoutes);
router.use(`/${API_VERSION}`, healthRoutes);

// API root endpoint
router.get(`/${API_VERSION}`, (req, res) => {
  res.json({
    success: true,
    message: 'SwapSecure API',
    version: API_VERSION,
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: `/${API_VERSION}/auth`,
      simSwap: `/${API_VERSION}/sim-swap`,
      agent: `/${API_VERSION}/agent`,
      audit: `/${API_VERSION}/audit`,
      webhooks: `/${API_VERSION}/webhooks`
    }
  });
});

module.exports = router;