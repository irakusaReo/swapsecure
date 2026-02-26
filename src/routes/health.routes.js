const express = require('express');
const router = express.Router();
const { pool: db } = require('../config/database');
const { redisClient } = require('../config/redis');
const { getCurrentBlock } = require('../config/blockchain');

/**
 * @route   GET /api/v1/health
 * @desc    Check health status of the API and its dependencies
 * @access  Public
 */
router.get('/health', async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {}
  };

  try {
    // Database check
    await db.query('SELECT 1');
    health.checks.database = { status: 'up' };
  } catch (error) {
    health.checks.database = { status: 'down', error: error.message };
    health.status = 'unhealthy';
  }

  try {
    // Redis check
    await redisClient.ping();
    health.checks.redis = { status: 'up' };
  } catch (error) {
    health.checks.redis = { status: 'down', error: error.message };
    health.status = 'unhealthy';
  }

  try {
    // Blockchain check
    if (process.env.ENABLE_BLOCKCHAIN === 'true') {
      const blockNumber = await getCurrentBlock();
      health.checks.blockchain = {
        status: 'up',
        blockNumber: blockNumber.toString(),
        network: process.env.BLOCKCHAIN_NETWORK
      };
    } else {
      health.checks.blockchain = { status: 'disabled' };
    }
  } catch (error) {
    health.checks.blockchain = { status: 'down', error: error.message };
    health.status = 'degraded'; // Not critical for reads
  }

  const statusCode = health.status === 'healthy' ? 200 : 503;
  res.status(statusCode).json(health);
});

// Readiness check (for Kubernetes)
router.get('/ready', async (req, res) => {
  try {
    // Check if app is ready to serve traffic
    await db.query('SELECT 1');
    await redisClient.ping();
    res.status(200).json({ ready: true });
  } catch (error) {
    res.status(503).json({ ready: false, error: error.message });
  }
});

// Liveness check (for Kubernetes)
router.get('/live', (req, res) => {
  // Simple check that process is alive
  res.status(200).json({ alive: true });
});

module.exports = router;
