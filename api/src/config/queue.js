const Queue = require('bull');
const logger = require('./logger');

// Create Bull queue for item processing
const itemQueue = new Queue('item-processing', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: process.env.REDIS_DB || 0
  },
  
  // Default options for all jobs
  defaultJobOptions: {
    attempts: 3, // Retry failed jobs 3 times
    backoff: {
      type: 'exponential', // Exponential backoff
      delay: 2000 // Start with 2 second delay
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: false, // Keep failed jobs for debugging
    timeout: 60000 // Job timeout: 60 seconds
  },
  
  // Queue settings
  settings: {
    stalledInterval: 30000, // Check for stalled jobs every 30 seconds
    maxStalledCount: 2 // Max times a job can be stalled before failing
  }
});

// Queue event handlers
itemQueue.on('error', (error) => {
  logger.error('Queue error', {
    queue: 'item-processing',
    error: error.message
  });
});

itemQueue.on('waiting', (jobId) => {
  logger.debug('Job waiting', {
    queue: 'item-processing',
    jobId
  });
});

itemQueue.on('active', (job) => {
  logger.info('Job started', {
    queue: 'item-processing',
    jobId: job.id,
    data: job.data
  });
});

itemQueue.on('completed', (job, result) => {
  logger.info('Job completed', {
    queue: 'item-processing',
    jobId: job.id,
    result,
    duration: Date.now() - job.timestamp
  });
});

itemQueue.on('failed', (job, err) => {
  logger.error('Job failed', {
    queue: 'item-processing',
    jobId: job.id,
    data: job.data,
    error: err.message,
    attemptsMade: job.attemptsMade,
    attemptsTotal: job.opts.attempts
  });
});

itemQueue.on('stalled', (job) => {
  logger.warn('Job stalled', {
    queue: 'item-processing',
    jobId: job.id,
    data: job.data
  });
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, closing queue...');
  await itemQueue.close();
});

module.exports = itemQueue;
