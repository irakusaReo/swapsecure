// utils/metrics.js
const client = require('prom-client');

// Create a Registry
const register = new client.Registry();

// Add default metrics (CPU, memory, etc.)
client.collectDefaultMetrics({ register });

// Custom metrics
const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.5, 1, 2, 5, 10]
});

const simSwapTotal = new client.Counter({
  name: 'sim_swap_requests_total',
  help: 'Total number of SIM swap requests',
  labelNames: ['status', 'method']
});

const blockchainTransactions = new client.Counter({
  name: 'blockchain_transactions_total',
  help: 'Total number of blockchain transactions',
  labelNames: ['contract', 'function', 'status']
});

const verificationAttempts = new client.Counter({
  name: 'verification_attempts_total',
  help: 'Total verification attempts',
  labelNames: ['type', 'result']
});

register.registerMetric(httpRequestDuration);
register.registerMetric(simSwapTotal);
register.registerMetric(blockchainTransactions);
register.registerMetric(verificationAttempts);

module.exports = {
  register,
  httpRequestDuration,
  simSwapTotal,
  blockchainTransactions,
  verificationAttempts
};

// Expose metrics endpoint
router.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});