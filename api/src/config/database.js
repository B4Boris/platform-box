const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const isDocker = process.env.DOCKER === 'true';

module.exports = {
    development: {
        username: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.POSTGRES_DB,
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: 'postgres',

        logging: console.log, 
        
        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000
        }, 

        timezone: '+00:00' 
        
    },

    test: {
        username: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: (process.env.POSTGRES_DB) + '_test', // separated test database for testing. Can create it when runnign tests
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: 'postgres',

        logging: false,

        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000
        }, 

        timezone: '+00:00' 
    },

    production: {
        username: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.POSTGRES_DB,
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: 'postgres',

        logging: false,

        pool: {
            max: 5,
            min: 5, // Keep some connections alive for faster response
            acquire: 30000,
            idle: 10000
        },

        dialectOptions: {
            ssl: {
                require: true,
                rejectUnauthorized: false // for managed databases like AWS RDS.
            }
        },

        timezone: '+00:00'
    }
};
