const redis = require('../config/redis');
const logger = require('../config/logger');
const { cacheOperations } = require('../config/metrics');

const get = async (key) => {
  try {
    const value = await redis.get(key);
    
    if (value) {
      logger.debug('Cache hit', { key });
      cacheOperations.inc({ operation: 'hit' });
      return JSON.parse(value);
    }
    
    logger.debug('Cache miss', { key });
    cacheOperations.inc({ operation: 'miss' });
    return null;
    
  } catch (error) {
    // Graceful degradation: if Redis fails, don't crash app
    logger.error('Cache get error', {
      key,
      error: error.message
    });
    cacheOperations.inc({ operation: 'miss' });
    return null; // Treat as cache miss
  }
};

const set = async (key, value, ttl = 300) => {
  try {
    const serialized = JSON.stringify(value);
    await redis.setex(key, ttl, serialized);
    
    logger.debug('Cache set', { key, ttl: `${ttl}s` });
    cacheOperations.inc({ operation: 'set' });
    return true;
    
  } catch (error) {
    // Graceful degradation: if Redis fails, log but don't crash
    logger.error('Cache set error', {
      key,
      error: error.message
    });
    return false;
  }
};

const del = async (key) => {
  try {
    const result = await redis.del(key);
    
    logger.debug('Cache delete', { key, deleted: result > 0 });
    cacheOperations.inc({ operation: 'del' });
    return result > 0;
    
  } catch (error) {
    logger.error('Cache delete error', {
      key,
      error: error.message
    });
    return false;
  }
};

const delPattern = async (pattern) => {
  try {
    // Get all keys matching pattern
    const keys = await redis.keys(pattern);
    
    if (keys.length === 0) {
      logger.debug('Cache delete pattern - no keys found', { pattern });
      return 0;
    }
    
    // Delete all matching keys
    const result = await redis.del(...keys);
    
    logger.debug('Cache delete pattern', {
      pattern,
      keysFound: keys.length,
      deleted: result
    });
    
    return result;
    
  } catch (error) {
    logger.error('Cache delete pattern error', {
      pattern,
      error: error.message
    });
    return 0;
  }
};


const exists = async (key) => {
  try {
    const result = await redis.exists(key);
    return result === 1;
  } catch (error) {
    logger.error('Cache exists error', {
      key,
      error: error.message
    });
    return false;
  }
};


const ttl = async (key) => {
  try {
    return await redis.ttl(key);
  } catch (error) {
    logger.error('Cache TTL error', {
      key,
      error: error.message
    });
    return -2;
  }
};

module.exports = {
  get,
  set,
  del,
  delPattern,
  exists,
  ttl
};