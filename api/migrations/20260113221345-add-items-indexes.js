'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    // Index on status (for faster filtering)
    await queryInterface.addIndex('items', ['status'], {
      name: 'items_status_idx',
      type: 'BTREE'
    });

    await queryInterface.addIndex('items', ['created_at'], {
      name: 'items_created_at_idx',
      type: 'BTREE'
    });

    await queryInterface.addIndex('items', ['status', 'created_at'], {
      name: 'items_status_created_at_idx',
      type: 'BTREE'
    });

    await queryInterface.sequelize.query(
      'CREATE INDEX items_enriched_data_idx ON items USING GIN (enriched_data)'
    ); 
  },

  async down(queryInterface, Sequelize) {
      // Remove indexes in reverse order
      await queryInterface.removeIndex('items', 'items_enriched_data_idx');
      await queryInterface.removeIndex('items', 'items_status_created_at_idx');
      await queryInterface.removeIndex('items', 'items_created_at_idx');
      await queryInterface.removeIndex('items', 'items_status_idx');
  }
};
