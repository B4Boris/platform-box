const logger = require('../config/logger');

// Error handling middleware
const errorHandler = (err, req, res, next) => {
  // Log error with full details
  logger.error('Request error', {
    requestId: req.id,
    error: err.message,
    stack: err.stack,
    method: req.method,
    url: req.url,
    body: req.body,
    params: req.params,
    query: req.query
  });
  
  // Sequelize validation error
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({
      error: 'Validation Error',
      message: err.errors.map(e => e.message).join(', '),
      details: err.errors.map(e => ({
        field: e.path,
        message: e.message
      })),
      requestId: req.id
    });
  }
  
  // Sequelize unique constraint error
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: 'Conflict',
      message: 'Resource already exists',
      details: err.errors.map(e => ({
        field: e.path,
        message: e.message
      })),
      requestId: req.id
    });
  }
  
  // Sequelize database connection error
  if (err.name === 'SequelizeConnectionError') {
    return res.status(503).json({
      error: 'Service Unavailable',
      message: 'Database connection error',
      requestId: req.id
    });
  }
  
  // Sequelize not found error
  if (err.name === 'SequelizeEmptyResultError') {
    return res.status(404).json({
      error: 'Not Found',
      message: 'Resource not found',
      requestId: req.id
    });
  }
  
  // JSON parsing error
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid JSON in request body',
      requestId: req.id
    });
  }
  
  // Default to 500 Internal Server Error
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal Server Error';
  
  // Making sure error details are not exposed in productuoin 
  const errorResponse = {
    error: statusCode === 500 ? 'Internal Server Error' : err.name || 'Error',
    message: statusCode === 500 && process.env.NODE_ENV === 'production' 
      ? 'An unexpected error occurred'
      : message,
    requestId: req.id
  };
  
  // Include stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
  }
  
  res.status(statusCode).json(errorResponse);
};

module.exports = errorHandler;