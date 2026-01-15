const express = require('express');
const router = express.Router();
const { sequelize } = require('../models');
const redis = require('../config/redis');
const logger = require('../config/logger');
const { getCacheStats } = require('../middleware/logger');

// Health check endpoint
router.get('/', async (req, res) => {
  const startTime = Date.now();
  
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    service: 'platform-api',
    version: process.env.npm_package_version || '1.0.0'
  };
  
  // Check database connection
  try {
    await sequelize.authenticate();
    const dbResponseTime = Date.now() - startTime;
    
    health.database = {
      status: 'connected',
      type: sequelize.getDialect(),
      responseTime: `${dbResponseTime}ms`
    };
  } catch (error) {
    logger.error('Database health check failed', {
      error: error.message,
      requestId: req.id
    });
    
    health.status = 'unhealthy';
    health.database = {
      status: 'disconnected',
      error: error.message
    };
  }
  
  // Check Redis connection
  try {
    const redisStartTime = Date.now();
    await redis.ping();
    const redisResponseTime = Date.now() - redisStartTime;
    
    // Get Redis info
    const redisInfo = await redis.info('server');
    const versionMatch = redisInfo.match(/redis_version:([^\r\n]+)/);
    const redisVersion = versionMatch ? versionMatch[1] : 'unknown';
    
    health.redis = {
      status: 'connected',
      responseTime: `${redisResponseTime}ms`,
      version: redisVersion
    };
    
    // Add cache stats
    health.cache = getCacheStats();
    
  } catch (error) {
    logger.error('Redis health check failed', {
      error: error.message,
      requestId: req.id
    });
    
    health.status = 'degraded'; // Not "unhealthy" - app can work without cache
    health.redis = {
      status: 'disconnected',
      error: error.message
    };
  }
  
  logger.debug('Health check completed', {
    requestId: req.id,
    status: health.status,
    duration: `${Date.now() - startTime}ms`
  });
  
  // Return appropriate status code
  const statusCode = health.status === 'healthy' ? 200 :
                     health.status === 'degraded' ? 200 :
                     503;
  
  res.status(statusCode).json(health);
});

module.exports = router;