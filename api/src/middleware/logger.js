const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');
const { httpRequestDuration, httpRequestsTotal, activeConnections } = require('../config/metrics');

// Cache metrics tracking
let cacheStats = {
  hits: 0,
  misses: 0,
  totalRequests: 0
};

// Custom request logger with cache metrics
const requestLogger = (req, res, next) => {
  // Unique request ID
  req.id = uuidv4();
  
  // Start time
  const startTime = Date.now();
  
  // Increment active connections
  activeConnections.inc();
  
  // Track cache header
  const originalSet = res.set.bind(res);
  res.set = function(field, value) {
    if (field === 'X-Cache') {
      req._cacheStatus = value; // Store cache status
    }
    return originalSet(field, value);
  };
  
  // Log incoming request
  logger.http('Incoming request', {
    requestId: req.id,
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('user-agent')
  });
  
  // Response finish event
  res.on('finish', () => {
    const duration = (Date.now() - startTime) / 1000; // Convert to seconds
    
    // Extract route pattern (e.g., /api/items/:id)
    const route = req.route ? req.route.path : req.path;
    
    // Record Prometheus metrics
    httpRequestDuration.observe(
      {
        method: req.method,
        route: route,
        status: res.statusCode,
      },
      duration
    );
    
    httpRequestsTotal.inc({
      method: req.method,
      route: route,
      status: res.statusCode,
    });
    
    // Decrement active connections
    activeConnections.dec();
    
    // Track cache metrics
    if (req._cacheStatus === 'HIT') {
      cacheStats.hits++;
      cacheStats.totalRequests++;
    } else if (req._cacheStatus === 'MISS') {
      cacheStats.misses++;
      cacheStats.totalRequests++;
    }
    
    // Log request completion
    logger.http('Request completed', {
      requestId: req.id,
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: `${(duration * 1000).toFixed(2)}ms`,
      contentLength: res.get('content-length'),
      cacheStatus: req._cacheStatus || 'N/A'
    });
    
    // Log cache metrics every 100 requests
    if (cacheStats.totalRequests > 0 && cacheStats.totalRequests % 100 === 0) {
      const hitRate = cacheStats.hits / cacheStats.totalRequests * 100;
      
      logger.info('Cache metrics', {
        hits: cacheStats.hits,
        misses: cacheStats.misses,
        totalRequests: cacheStats.totalRequests,
        hitRate: `${hitRate.toFixed(2)}%`
      });
    }
  });
  
  next();
};

// Get current cache stats
const getCacheStats = () => {
  const hitRate = cacheStats.totalRequests > 0
    ? (cacheStats.hits / cacheStats.totalRequests * 100).toFixed(2)
    : 0;
  
  return {
    hits: cacheStats.hits,
    misses: cacheStats.misses,
    totalRequests: cacheStats.totalRequests,
    hitRate: `${hitRate}%`
  };
};

// Reset cache stats
const resetCacheStats = () => {
  cacheStats = {
    hits: 0,
    misses: 0,
    totalRequests: 0
  };
};

module.exports = {
  requestLogger,
  getCacheStats,
  resetCacheStats
};
