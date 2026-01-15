'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const { v4: uuidv4 } = require('uuid');
    const now = new Date();
    
    await queryInterface.bulkInsert('items', [
      {
        id: uuidv4(),
        title: 'Research competitive landscape',
        description: 'Analyze top 5 competitors in the AI platform space',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Design database schema',
        description: 'Create ERD for user management and billing modules',
        status: 'processing',
        enriched_data: JSON.stringify({ started_at: now.toISOString() }),
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Implement authentication',
        description: 'JWT-based authentication with refresh tokens',
        status: 'completed',
        enriched_data: JSON.stringify({
          completed_at: now.toISOString(),
          implementation: 'JWT with bcrypt',
          test_coverage: '95%'
        }),
        created_at: new Date(now.getTime() - 24 * 60 * 60 * 1000), // 1 day ago
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Write API documentation',
        description: 'OpenAPI/Swagger docs for all endpoints',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Setup CI/CD pipeline',
        description: 'GitHub Actions for testing and deployment',
        status: 'failed',
        enriched_data: JSON.stringify({
          error: 'Docker build failed',
          attempted_at: now.toISOString()
        }),
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Optimize database queries',
        description: 'Add indexes and analyze slow queries',
        status: 'processing',
        enriched_data: JSON.stringify({ started_at: now.toISOString() }),
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Create admin dashboard',
        description: 'React-based admin panel with analytics',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Implement rate limiting',
        description: 'Redis-based rate limiting for API endpoints',
        status: 'completed',
        enriched_data: JSON.stringify({
          completed_at: now.toISOString(),
          rate_limits: { requests: 100, window: '15m' }
        }),
        created_at: new Date(now.getTime() - 48 * 60 * 60 * 1000), // 2 days ago
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Add monitoring and alerting',
        description: 'Setup Prometheus and Grafana dashboards',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Write integration tests',
        description: 'End-to-end tests for critical user flows',
        status: 'processing',
        enriched_data: JSON.stringify({
          started_at: now.toISOString(),
          progress: '60%'
        }),
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Security audit',
        description: 'Third-party security review and penetration testing',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Implement caching strategy',
        description: 'Redis caching for frequently accessed data',
        status: 'completed',
        enriched_data: JSON.stringify({
          completed_at: now.toISOString(),
          cache_hit_rate: '87%'
        }),
        created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000), // 3 days ago
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Deploy to staging environment',
        description: 'Setup staging environment with real-like data',
        status: 'processing',
        enriched_data: JSON.stringify({
          started_at: now.toISOString(),
          environment: 'staging.platform.dev'
        }),
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Load testing',
        description: 'Test system performance under high load',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      },
      {
        id: uuidv4(),
        title: 'Prepare production deployment',
        description: 'Final checklist and deployment plan',
        status: 'pending',
        enriched_data: null,
        created_at: now,
        updated_at: now
      }
    ], {});
  },

  async down(queryInterface, Sequelize) {
    // Delete all items (careful in production!)
    await queryInterface.bulkDelete('items', null, {});
  }
};