require('dotenv').config();
require('express-async-errors'); // Handle async errors automatically
const http = require('http');
const app = require('./app');
const logger = require('./config/logger');
const { connectDatabase } = require('./config/database');
const { connectRedis } = require('./config/redis');
const { initBlockchain } = require('./config/blockchain');

const PORT = process.env.PORT || 3000;

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received, starting graceful shutdown`);
  
  server.close(async () => {
    logger.info('HTTP server closed');
    
    try {
      // Close database connections
      await connectDatabase.close();
      logger.info('Database connections closed');
      
      // Close Redis connection
      await connectRedis.quit();
      logger.info('Redis connection closed');
      
      logger.info('Graceful shutdown completed');
      process.exit(0);
    } catch (error) {
      logger.error('Error during graceful shutdown:', error);
      process.exit(1);
    }
  });
  
  // Force shutdown after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

// Start server
const startServer = async () => {
  try {
    // Initialize database
    logger.info('Connecting to database...');
    await connectDatabase();
    logger.info('Database connected successfully');
    
    // Initialize Redis
    logger.info('Connecting to Redis...');
    await connectRedis();
    logger.info('Redis connected successfully');
    
    // Initialize Blockchain connection
    if (process.env.ENABLE_BLOCKCHAIN === 'true') {
      logger.info('Initializing blockchain connection...');
      await initBlockchain();
      logger.info('Blockchain initialized successfully');
    } else {
      logger.warn('Blockchain integration disabled');
    }
    
    // Create HTTP server
    const server = http.createServer(app);
    
    // Start listening
    server.listen(PORT, () => {
      logger.info(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║           SwapSecure API Server Started               ║
║                                                       ║
║  Environment: ${process.env.NODE_ENV?.toUpperCase().padEnd(37)}║
║  Port: ${PORT.toString().padEnd(44)}║
║  Base URL: ${process.env.API_BASE_URL?.padEnd(40)}║
║  Blockchain: ${process.env.BLOCKCHAIN_NETWORK?.padEnd(38)}║
║                                                       ║
║  Health Check: ${(process.env.API_BASE_URL + '/health').padEnd(36)}║
║  API Docs: ${(process.env.API_BASE_URL + '/api/v1').padEnd(40)}║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
      `);
    });
    
    // Graceful shutdown handlers
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      gracefulShutdown('UNCAUGHT_EXCEPTION');
    });
    
    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('UNHANDLED_REJECTION');
    });
    
    return server;
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
if (require.main === module) {
  startServer();
}

module.exports = startServer;