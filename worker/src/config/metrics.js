const client = require('prom-client');
const express = require('express');

// Create a Registry to register the metrics
const register = new client.Registry();

// Add default metrics (CPU, memory, event loop, etc.)
client.collectDefaultMetrics({
  register,
  prefix: 'nodejs_',
  gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5],
});

// Job Processing Duration (Histogram)
const jobProcessingDuration = new client.Histogram({
  name: 'job_processing_duration_seconds',
  help: 'Duration of job processing in seconds',
  labelNames: ['job_type', 'status'],
  buckets: [0.1, 0.5, 1, 2, 5, 10, 30, 60], // 100ms to 60s
});
register.registerMetric(jobProcessingDuration);

// Jobs Processed Total (Counter)
const jobsProcessedTotal = new client.Counter({
  name: 'jobs_processed_total',
  help: 'Total number of jobs processed',
  labelNames: ['job_type', 'status'], // status: completed, failed
});
register.registerMetric(jobsProcessedTotal);

// Active Jobs (Gauge)
const activeJobs = new client.Gauge({
  name: 'active_jobs',
  help: 'Number of currently active jobs',
});
register.registerMetric(activeJobs);

// Job Attempts (Counter)
const jobAttempts = new client.Counter({
  name: 'job_attempts_total',
  help: 'Total number of job attempts (including retries)',
  labelNames: ['job_type'],
});
register.registerMetric(jobAttempts);

// Queue Size (Gauge)
const queueSize = new client.Gauge({
  name: 'queue_size',
  help: 'Number of jobs waiting in queue',
  labelNames: ['status'], // waiting, active, completed, failed
});
register.registerMetric(queueSize);

// Start metrics server on port 3001
function startMetricsServer(port = 3001) {
  const app = express();
  
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });
  
  app.listen(port, () => {
    console.log(`Worker metrics server listening on port ${port}`);
  });
}

module.exports = {
  register,
  jobProcessingDuration,
  jobsProcessedTotal,
  activeJobs,
  jobAttempts,
  queueSize,
  startMetricsServer,
};
