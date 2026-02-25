const Redis = require('ioredis');
const logger = require('./logger');

// Redis configuration
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  db: parseInt(process.env.REDIS_DB) || 0,
  retryStrategy: (times) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true
};

// Create Redis client
const redisClient = new Redis(redisConfig);

// Connection event handlers
redisClient.on('connect', () => {
  logger.info('Redis client connecting...');
});

redisClient.on('ready', () => {
  logger.info('Redis client connected and ready');
});

redisClient.on('error', (error) => {
  logger.error('Redis client error', { error: error.message });
});

redisClient.on('close', () => {
  logger.warn('Redis connection closed');
});

redisClient.on('reconnecting', (delay) => {
  logger.info(`Redis client reconnecting in ${delay}ms`);
});

// Test connection
const testConnection = async () => {
  try {
    await redisClient.ping();
    logger.info('Redis connection test successful');
    return true;
  } catch (error) {
    logger.error('Redis connection test failed', { error: error.message });
    throw error;
  }
};

// Helper functions

/**
 * Set key with expiration
 */
const setWithExpiry = async (key, value, expirySeconds) => {
  const serialized = typeof value === 'object' ? JSON.stringify(value) : value;
  return await redisClient.setex(key, expirySeconds, serialized);
};

/**
 * Get and parse JSON value
 */
const getJSON = async (key) => {
  const value = await redisClient.get(key);
  if (!value) return null;
  
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

/**
 * Set JSON value
 */
const setJSON = async (key, value, expirySeconds = null) => {
  const serialized = JSON.stringify(value);
  if (expirySeconds) {
    return await redisClient.setex(key, expirySeconds, serialized);
  }
  return await redisClient.set(key, serialized);
};

/**
 * Delete key(s)
 */
const del = async (...keys) => {
  return await redisClient.del(...keys);
};

/**
 * Check if key exists
 */
const exists = async (key) => {
  return await redisClient.exists(key);
};

/**
 * Increment counter
 */
const incr = async (key) => {
  return await redisClient.incr(key);
};

/**
 * Set expiration on key
 */
const expire = async (key, seconds) => {
  return await redisClient.expire(key, seconds);
};

/**
 * Get multiple keys
 */
const mget = async (...keys) => {
  return await redisClient.mget(...keys);
};

/**
 * Get keys by pattern
 */
const keys = async (pattern) => {
  return await redisClient.keys(pattern);
};

// Initialize Redis connection
const connectRedis = async () => {
  await redisClient.connect();
  await testConnection();
  return redisClient;
};

// Close Redis connection
connectRedis.quit = async () => {
  await redisClient.quit();
  logger.info('Redis connection closed');
};

module.exports = {
  redisClient,
  connectRedis,
  setWithExpiry,
  getJSON,
  setJSON,
  del,
  exists,
  incr,
  expire,
  mget,
  keys
};