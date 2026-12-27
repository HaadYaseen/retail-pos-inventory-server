const mongoose = require('mongoose');
const WarehouseInventory = require('../models/warehouse-inventory-model');

const addDateToWarehouseInventory = async () => {
    try {
        console.log('Starting migration: Adding date field to warehouse inventory...');
        
        // Update documents that don't have a date field
        const result = await WarehouseInventory.updateMany(
            { date: { $exists: false } },
            { 
                $set: { 
                    date: new Date(),
                    'batches.$[].date': new Date()
                } 
            }
        );
        
        console.log(`Migration completed. Updated ${result.modifiedCount} documents.`);
        
        // Also update batches that don't have date field
        const batchResult = await WarehouseInventory.updateMany(
            { 'batches.date': { $exists: false } },
            { 
                $set: { 
                    'batches.$[].date': new Date()
                } 
            }
        );
        
        console.log(`Batch date migration completed. Updated ${batchResult.modifiedCount} documents.`);
        
    } catch (error) {
        console.error('Migration failed:', error);
        throw error;
    }
};

module.exports = addDateToWarehouseInventory; 