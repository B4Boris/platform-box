const express = require('express');
const router = express.Router();
const { Item } = require('../models');
const logger = require('../config/logger');
const cache = require('../utils/cache');
const itemQueue = require('../config/queue');

// POST /api/items - Create new item
router.post('/', async (req, res) => {
  const { title, description } = req.body;
  
  // Validate required fields
  if (!title || title.trim() === '') {
    logger.warn('Invalid item creation request', {
      requestId: req.id,
      error: 'Title is required'
    });
    
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Title is required',
      requestId: req.id
    });
  }
  
  // Validate title length
  if (title.length > 255) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Title must be 255 characters or less',
      requestId: req.id
    });
  }
  
  try {
    // Create item in database
    const item = await Item.create({
      title: title.trim(),
      description: description ? description.trim() : null,
      status: 'pending'
    });
    
    logger.info('Item created', {
      requestId: req.id,
      itemId: item.id,
      title: item.title
    });
    
    // Add job to queue for background processing
    const job = await itemQueue.add('process-item', {
      itemId: item.id,
      requestId: req.id
    });
    
    logger.info('Job added to queue', {
      requestId: req.id,
      itemId: item.id,
      jobId: job.id
    });
    
    // Invalidate list caches (new item added)
    await cache.delPattern('items:*');
    
    logger.debug('List caches invalidated', {
      requestId: req.id,
      reason: 'new item created'
    });
    
    // Return 201 immediately (don't wait for job to complete!)
    return res.status(201).json({
      message: 'Item created successfully and queued for processing',
      item: {
        id: item.id,
        title: item.title,
        description: item.description,
        status: item.status,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      },
      job: {
        id: job.id,
        status: 'queued'
      },
      requestId: req.id
    });
    
  } catch (error) {
    // Sequelize validation errors
    if (error.name === 'SequelizeValidationError') {
      logger.warn('Item validation failed', {
        requestId: req.id,
        errors: error.errors.map(e => e.message)
      });
      
      return res.status(400).json({
        error: 'Validation Error',
        message: error.errors.map(e => e.message).join(', '),
        requestId: req.id
      });
    }
    
 
    throw error;
  }
});

// GET /api/items - List items with pagination (with caching)
router.get('/', async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
  const offset = (page - 1) * limit;
  const status = req.query.status;
  
  // Build cache key including query parameters
  const cacheKey = `items:page:${page}:limit:${limit}:status:${status || 'all'}`;
  
  try {
    // STEP 1: Check cache
    const cachedData = await cache.get(cacheKey);
    
    if (cachedData) {
      // CACHE HIT: Return cached data
      logger.info('Items list retrieved from cache', {
        requestId: req.id,
        page,
        limit,
        status,
        source: 'cache'
      });
      
      res.set('X-Cache', 'HIT');
      return res.status(200).json({
        ...cachedData,
        requestId: req.id
      });
    }
    
    // STEP 2: CACHE MISS - Query database
    logger.debug('Cache miss, querying database', {
      requestId: req.id,
      page,
      limit,
      status
    });
    
    const queryOptions = {
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    };
    
    if (status && ['pending', 'processing', 'completed', 'failed'].includes(status)) {
      queryOptions.where = { status };
    }
    
    const { count, rows: items } = await Item.findAndCountAll(queryOptions);
    const totalPages = Math.ceil(count / limit);
    
    // Build response
    const responseData = {
      items: items.map(item => ({
        id: item.id,
        title: item.title,
        description: item.description,
        status: item.status,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      })),
      pagination: {
        page,
        limit,
        total: count,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    };
    
    // STEP 3: Cache the result (shorter TTL for lists)
    await cache.set(cacheKey, responseData, 60); // 1 minute TTL
    
    logger.info('Items list retrieved from database and cached', {
      requestId: req.id,
      page,
      limit,
      status,
      total: count,
      source: 'database'
    });
    
    res.set('X-Cache', 'MISS');
    return res.status(200).json({
      ...responseData,
      requestId: req.id
    });
    
  } catch (error) {
    throw error;
  }
});

// GET /api/items/:id - Get single item by ID (with caching)
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  
  // Validate ID is not empty
  if (!id || id.trim() === '') {
    logger.warn('Invalid item ID', {
      requestId: req.id,
      id
    });
    
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Invalid item ID',
      requestId: req.id
    });
  }
  
  const cacheKey = `item:${id}`;
  
  try {
    // STEP 1: Check cache
    const cachedItem = await cache.get(cacheKey);
    
    if (cachedItem) {
      // CACHE HIT: Return cached data
      logger.info('Item retrieved from cache', {
        requestId: req.id,
        itemId: id,
        source: 'cache'
      });
      
      // Add cache header
      res.set('X-Cache', 'HIT');
      
      return res.status(200).json({
        item: cachedItem,
        requestId: req.id
      });
    }
    
    // STEP 2: CACHE MISS - Query database
    logger.debug('Cache miss, querying database', {
      requestId: req.id,
      itemId: id
    });
    
    const item = await Item.findByPk(id);
    
    if (!item) {
      logger.warn('Item not found', {
        requestId: req.id,
        itemId: id
      });
      
      return res.status(404).json({
        error: 'Not Found',
        message: `Item with ID ${id} not found`,
        requestId: req.id
      });
    }
    
    // STEP 3: Cache the result
    const itemData = {
      id: item.id,
      title: item.title,
      description: item.description,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
    
    await cache.set(cacheKey, itemData, 300); // 5 minute TTL
    
    logger.info('Item retrieved from database and cached', {
      requestId: req.id,
      itemId: id,
      source: 'database'
    });
    
    // Add cache header
    res.set('X-Cache', 'MISS');
    
    return res.status(200).json({
      item: itemData,
      requestId: req.id
    });
    
  } catch (error) {
    throw error;
  }
});

module.exports = router;