const { sequelize } = require('../config/sequelize');
const ItemFactory = require('./item');

// Initialize models
const Item = ItemFactory(sequelize);
// Export sequelize instance and models
module.exports = {
  sequelize,
  Item
};
