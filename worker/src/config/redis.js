const Redis = require('ioredis');
const logger = require('./logger');

// Create Redis client with connection options
const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  db: process.env.REDIS_DB || 0,
  
  // Retry strategy: exponential backoff
  retryStrategy: (times) => {
    if (times > 10) {
      logger.error('Redis retry limit reached, giving up');
      return null; // Stop retrying
    }
    
    const delay = Math.min(times * 50, 2000); // Max 2 second delay
    logger.warn(`Redis connection failed, retrying in ${delay}ms (attempt ${times})`);
    return delay;
  },
  
  // Reconnect on error
  reconnectOnError: (err) => {
    logger.error('Redis reconnectOnError', { error: err.message });
    const targetError = 'READONLY';
    if (err.message.includes(targetError)) {
      return true; // Reconnect
    }
    return false;
  },
  
  // Connection timeout
  connectTimeout: 10000, // 10 seconds
  
  // Keep-alive
  keepAlive: 30000, // 30 seconds
  
  // Lazy connect (don't connect until first command)
  lazyConnect: false
});

// Event handlers
redis.on('connect', () => {
  logger.info('Redis client connecting...');
});

redis.on('ready', () => {
  logger.info('Redis client ready', {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    db: process.env.REDIS_DB || 0
  });
});

redis.on('error', (err) => {
  logger.error('Redis client error', {
    error: err.message,
    code: err.code
  });
});

redis.on('close', () => {
  logger.warn('Redis connection closed');
});

redis.on('reconnecting', (delay) => {
  logger.info('Redis reconnecting', { delay: `${delay}ms` });
});

redis.on('end', () => {
  logger.warn('Redis connection ended');
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, closing Redis connection...');
  await redis.quit();
});

module.exports = redis;