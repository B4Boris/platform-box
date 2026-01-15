const { DataTypes } = require('sequelize');

// Item model
module.exports = (sequelize) => {
    const Item = sequelize.define('item', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            allowNull: false,
            comment: 'Unique identifier for the item'
        },

        title: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: {
                notEmpty: true, // avoding empty strings
                len: [1, 255]  // limiting length
            },
            comment: 'Title of the item'
        }, 

        description: {
            type: DataTypes.TEXT,
            allowNull: true,
            validate: {
                len: [1, 1000] // limiting the description length
            },
            comment: 'Description of the item'
        },
        
        status: {
            type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
            allowNull: false,
            defaultValue: 'pending',
            comment: 'Processing status of the item'
        },

        enrichedData: {
            type: DataTypes.JSONB, // specifically for postgres as has index support
            allowNull: true,
            defaultValue: null,
            comment: 'Enriched data of the item'
        }, 

    }, {
        tableName: 'items',
        timestamps: true,
        underscored: true,
        //paranoid: true, // can be used if/when soft delete is relevant

        indexes: [
            {
                name: 'items_status_idx',
                fields: ['status']
            },
            {
                name: 'items_created_at_idx',
                fields: ['createdAt']
            },
            {
                name: 'items_updated_at_idx',
                fields: ['updatedAt']
            }
        ],
    });
    
    // Instance methods
    Item.prototype.markAsProcessing = function() {
        this.status = 'processing';
        return this.save();
    };
    
    Item.prototype.markAsCompleted = function(data) {
        this.status = 'completed';
        this.enrichedData = data;
        return this.save();
    };
    
    Item.prototype.markAsFailed = function(error) {
        this.status = 'failed';
        this.enrichedData = { error: error.message };
        return this.save();
    };
    
    // Class methods
    Item.findPending = function() {
        return this.findAll({
            where: { status: 'pending' },
            order: [['created_at', 'ASC']]
        });
    };

    return Item;
};