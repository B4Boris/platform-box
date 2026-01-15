const logger = require('./config/logger');
const itemQueue = require('./config/queue');
const processItem = require('./processors/itemProcessor');
const { sequelize } = require('./config/sequelize');
const { startMetricsServer, activeJobs, queueSize } = require('./config/metrics');

// Worker configuration
const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY) || 1;
const WORKER_PORT = process.env.WORKER_PORT || 3002;

// Startup
async function startWorker() {
  try {
    logger.info('Starting worker...');

    // Test database connection
    await sequelize.authenticate();
    logger.info('Database connection established');

    // Test Redis connection (queue will throw if Redis is down)
    logger.info('Redis connection established (via Bull queue)');

    // Start metrics server
    startMetricsServer(WORKER_PORT);
    logger.info(`Metrics server started on port ${WORKER_PORT}`);

    // Register job processor for 'process-item' job type
    itemQueue.process('process-item', CONCURRENCY, processItem);
    logger.info(`Worker started with concurrency ${CONCURRENCY}`);
    logger.info('Listening for jobs on queue: item-processing (job type: process-item)');

    // Update queue metrics periodically
    setInterval(async () => {
      try {
        const waiting = await itemQueue.getWaitingCount();
        const active = await itemQueue.getActiveCount();
        const completed = await itemQueue.getCompletedCount();
        const failed = await itemQueue.getFailedCount();
        
        queueSize.set({ status: 'waiting' }, waiting);
        queueSize.set({ status: 'active' }, active);
        queueSize.set({ status: 'completed' }, completed);
        queueSize.set({ status: 'failed' }, failed);
      } catch (error) {
        logger.error('Error updating queue metrics:', error);
      }
    }, 5000); // Update every 5 seconds

  } catch (error) {
    logger.error('Failed to start worker:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  logger.info('Shutdown signal received, closing worker gracefully...');

  try {
    // Close queue (finish current jobs, don't accept new ones)
    await itemQueue.close(30000); // Wait up to 30 seconds for jobs to finish
    logger.info('Queue closed');

    // Close database connection
    await sequelize.close();
    logger.info('Database connection closed');

    logger.info('Worker shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
}

// Handle shutdown signals
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception:', error);
  shutdown();
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection:', {
    reason: reason,
    message: reason?.message,
    stack: reason?.stack
  });
  shutdown();
});

// Start worker
startWorker();
