const winston = require('winston');

const level = process.env.LOG_LEVEL || 'info';

const logger = winston.createLogger({ // Create logger instance
    level: level,
    format: winston.format.combine(
        winston.format.timestamp({format: 'YYYY-MM-DD HH:mm:ss'}),
        winston.format.errors({stack: true}),
        winston.format.json()
    ),
    defaultMeta: {
        service: 'platform-in-a-box-api',
        environment: process.env.NODE_ENV || 'development'
    },
    transports: [
        new winston.transports.Console({ // Log to console
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.printf(({timestamp, level, message, ...meta}) => {
                    let msg = `${timestamp} [${level}] ${message}`;

                    if(Object.keys(meta).length > 0){
                        msg += `\n${JSON.stringify(meta, null, 2)}`;
                    }

                    return msg;
                })
            )
        })
    ]
});

if (process.env.NODE_ENV === 'production'){ // Add file transports in production
    logger.add(new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error'
    }));

    logger.add(new winston.transports.File({
        filename: 'logs/combined.log'
    }));
}

const fs = require('fs');
const path = require('path');
const logDir = path.join(__dirname, '../../logs');

if (!fs.existsSync(logDir)){
    fs.mkdirSync(logDir, { recursive: true });
}

module.exports = logger;