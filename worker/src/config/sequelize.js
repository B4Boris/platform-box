const path = require('path');
require('dotenv').config({path: path.join(__dirname, '../../../.env')});
const { Sequelize } = require('sequelize');
const config = require('./database');
const env = process.env.NODE_ENV || 'development';

const dbConfig = config[env];

// Create Sequelize instance
const sequelize = new Sequelize(
  dbConfig.database,
  dbConfig.username,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: dbConfig.dialect,
    logging: dbConfig.logging,
    pool: dbConfig.pool,
    dialectOptions: dbConfig.dialectOptions || {},
    timezone: dbConfig.timezone
  }
);

// Test connection function
async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');
    return true;
  } catch (error) {
    console.error('❌ Unable to connect to the database:', error.message);
    console.log(dbConfig.username, dbConfig.database);
    return false;
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  await sequelize.close();
  console.log('Database connection closed.');
  process.exit(0);
});

module.exports = { sequelize, testConnection };

testConnection();