require('express-async-errors');

const express = require('express');
const logger = require('./config/logger');
const { requestLogger } = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');
const { register } = require('./config/metrics');

const healthRoutes = require('./routes/health');
const itemRoutes = require('./routes/items');


// Express app
const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Metrics endpoint (before request logger to avoid tracking metrics requests)
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Request logger (after metrics endpoint)
app.use(requestLogger);

// Routes
app.use('/health', healthRoutes);
app.use('/api/items', itemRoutes);

// Error handlers
app.use((req, res) => {
  logger.warn('Route not found', {
    requestId: req.id,
    method: req.method,
    url: req.url
  });
  
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.url}`,
    requestId: req.id
  });
});


app.use(errorHandler);

module.exports = app;
