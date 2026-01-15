const redis = require('../config/redis');
const logger = require('../config/logger');

/**
 * Get value from cache
 * @param {string} key - Cache key
 * @returns {Promise<any>} - Parsed value or null
 */
const get = async (key) => {
  try {
    const value = await redis.get(key);
    
    if (value) {
      logger.debug('Cache hit', { key });
      return JSON.parse(value);
    }
    
    logger.debug('Cache miss', { key });
    return null;
    
  } catch (error) {
    // Graceful degradation: if Redis fails, don't crash app
    logger.error('Cache get error', {
      key,
      error: error.message
    });
    return null; // Treat as cache miss
  }
};

/**
 * Set value in cache with TTL
 * @param {string} key - Cache key
 * @param {any} value - Value to cache (will be JSON stringified)
 * @param {number} ttl - Time to live in seconds
 * @returns {Promise<boolean>} - Success status
 */
const set = async (key, value, ttl = 300) => {
  try {
    const serialized = JSON.stringify(value);
    await redis.setex(key, ttl, serialized);
    
    logger.debug('Cache set', { key, ttl: `${ttl}s` });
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

/**
 * Delete key from cache
 * @param {string} key - Cache key
 * @returns {Promise<boolean>} - Success status
 */
const del = async (key) => {
  try {
    const result = await redis.del(key);
    
    logger.debug('Cache delete', { key, deleted: result > 0 });
    return result > 0;
    
  } catch (error) {
    logger.error('Cache delete error', {
      key,
      error: error.message
    });
    return false;
  }
};

/**
 * Delete all keys matching pattern
 * @param {string} pattern - Redis pattern (e.g., "items:*")
 * @returns {Promise<number>} - Number of keys deleted
 */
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

/**
 * Check if key exists in cache
 * @param {string} key - Cache key
 * @returns {Promise<boolean>} - Exists status
 */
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

/**
 * Get TTL (time to live) for key
 * @param {string} key - Cache key
 * @returns {Promise<number>} - TTL in seconds (-1 = no expiry, -2 = doesn't exist)
 */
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