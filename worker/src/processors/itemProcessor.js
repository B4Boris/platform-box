const logger = require('../config/logger');
const { sequelize } = require('../config/sequelize');
const cache = require('../utils/cache');
const { jobProcessingDuration, jobsProcessedTotal, activeJobs, jobAttempts } = require('../config/metrics');

// Import and initialize Item model
const itemModel = require('../models/item');
const Item = itemModel(sequelize);

async function processItem(job) {
  const startTime = Date.now();
  const { itemId } = job.data;

  // Increment active jobs and attempts
  activeJobs.inc();
  jobAttempts.inc({ job_type: 'process-item' });

  logger.info(`Processing item ${itemId}`, {
    jobId: job.id,
    attempt: job.attemptsMade + 1,
  });

  try {
    // Step 1: Fetch item from database
    const item = await Item.findByPk(itemId);
    
    if (!item) {
      // Non-retryable error - item doesn't exist
      const error = new Error(`Item ${itemId} not found`);
      error.retryable = false;
      throw error;
    }

    // Step 2: Update status to 'processing'
    await item.update({ status: 'processing' });
    logger.info(`Item ${itemId} status updated to processing`);

    // Update job progress
    await job.progress(25);

    // Step 3: Perform enrichment
    const enrichedData = await enrichItemData(item);
    logger.info(`Item ${itemId} data enriched`, { enrichedData });

    // Update job progress
    await job.progress(50);

    // Step 4: Save enriched data
    await item.update({
      title: enrichedData.title,
      description: enrichedData.description,
      enrichedData: enrichedData.metadata,
      status: 'completed',
    });
    logger.info(`Item ${itemId} saved with enriched data`);

    // Update job progress
    await job.progress(75);

    // Step 5: Invalidate cache
    await invalidateItemCache(itemId);
    logger.info(`Cache invalidated for item ${itemId}`);

    // Update job progress
    await job.progress(100);

    const duration = (Date.now() - startTime) / 1000; // Convert to seconds
    logger.info(`Item ${itemId} processing completed in ${duration * 1000}ms`);

    // Record metrics for successful completion
    jobProcessingDuration.observe(
      { job_type: 'process-item', status: 'completed' },
      duration
    );
    jobsProcessedTotal.inc({ job_type: 'process-item', status: 'completed' });
    activeJobs.dec();

    return {
      success: true,
      itemId,
      duration: duration * 1000, // Return in milliseconds
      enrichedFields: Object.keys(enrichedData),
    };

  } catch (error) {
    logger.error(`Error processing item ${itemId}:`, {
      error: error.message,
      stack: error.stack,
    });

    // Record metrics for failed job
    const duration = (Date.now() - startTime) / 1000;
    jobProcessingDuration.observe(
      { job_type: 'process-item', status: 'failed' },
      duration
    );
    
    // Update item status to failed on final attempt
    if (job.attemptsMade >= job.opts.attempts - 1) {
      jobsProcessedTotal.inc({ job_type: 'process-item', status: 'failed' });
      activeJobs.dec();
      
      try {
        const item = await Item.findByPk(itemId);
        if (item) {
          await item.update({ 
            status: 'failed',
            enrichedData: { error: error.message },
          });
        }
      } catch (updateError) {
        logger.error(`Failed to update item ${itemId} status:`, updateError);
      }
    } else {
      // Job will be retried, decrement active jobs
      activeJobs.dec();
    }

    // Determine if error is retryable
    if (error.retryable === false) {
      // Don't retry - mark as failed immediately
      logger.warn(`Non-retryable error for item ${itemId}, not retrying`);
      const finalError = new Error(error.message);
      finalError.retryable = false;
      throw finalError;
    }

    // Throw error to trigger retry
    throw error;
  }
}

async function enrichItemData(item) {
  // Simulate external API call or data transformation
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Example enrichment: uppercase title, add metadata
  return {
    title: item.title.toUpperCase(),
    description: item.description 
      ? `${item.description} (Enriched on ${new Date().toISOString()})`
      : `Enriched item created on ${new Date().toISOString()}`,
    metadata: {
      enriched: true,
      enrichedAt: new Date().toISOString(),
      originalTitle: item.title,
      processingVersion: '1.0.0',
    },
  };
}

async function invalidateItemCache(itemId) {
  try {
    // Invalidate single item cache
    await cache.del(`item:${itemId}`);
    
    // Invalidate list caches (all items list)
    const keys = await cache.keys('items:*');
    if (keys.length > 0) {
      await cache.del(...keys);
    }
    
    logger.info(`Cache invalidated for item ${itemId} and related lists`);
  } catch (error) {
    // Don't fail the job if cache invalidation fails
    logger.warn(`Failed to invalidate cache for item ${itemId}:`, error.message);
  }
}

module.exports = processItem;
