const Bull = require('bull');
const logger = require('./logger');

// Create queue instance with same name as API
const itemQueue = new Bull('item-processing', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: process.env.REDIS_DB || 0,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000, // Start with 2 seconds
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500,     // Keep last 500 failed jobs
  },
});

// Queue event listeners
itemQueue.on('error', (error) => {
  logger.error('Queue error:', error);
});

itemQueue.on('waiting', (jobId) => {
  logger.info(`Job ${jobId} is waiting`);
});

itemQueue.on('active', (job) => {
  logger.info(`Job ${job.id} started processing (attempt ${job.attemptsMade + 1}/${job.opts.attempts})`);
});

itemQueue.on('completed', (job, result) => {
  logger.info(`Job ${job.id} completed successfully`, { result });
});

itemQueue.on('failed', (job, err) => {
  logger.error(`Job ${job.id} failed:`, {
    error: err.message,
    attemptsMade: job.attemptsMade,
    maxAttempts: job.opts.attempts,
    data: job.data,
  });
});

itemQueue.on('stalled', (job) => {
  logger.warn(`Job ${job.id} has stalled and will be reprocessed`);
});

module.exports = itemQueue;
