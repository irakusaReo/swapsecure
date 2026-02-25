// routes/health.routes.js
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
    const blockNumber = await blockchainService.getCurrentBlock();
    health.checks.blockchain = { 
      status: 'up', 
      blockNumber,
      network: process.env.BLOCKCHAIN_NETWORK 
    };
  } catch (error) {
    health.checks.blockchain = { status: 'down', error: error.message };
    health.status = 'degraded'; // Not critical for reads
  }
  
  const statusCode = health.status === 'healthy' ? 200 : 503;
  res.status(statusCode).json(health);
});

// Readiness check (for Kubernetes)
router.get('/ready', async (req, res) => {
  // Check if app is ready to serve traffic
  const ready = await checkDatabaseConnection() && 
                 await checkRedisConnection();
  
  if (ready) {
    res.status(200).json({ ready: true });
  } else {
    res.status(503).json({ ready: false });
  }
});

// Liveness check (for Kubernetes)
router.get('/live', (req, res) => {
  // Simple check that process is alive
  res.status(200).json({ alive: true });
});