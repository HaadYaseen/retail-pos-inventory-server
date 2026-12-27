const mongoose = require('mongoose');
const BranchInventory = require('../models/BranchInventory');
const Stock = require('../models/stock-model');

/**
 * Debug script to test inventory quantity calculation
 */
const debugInventoryQuantity = async (inventoryId) => {
    try {
        console.log('=== DEBUGGING INVENTORY QUANTITY ===');
        
        // Get the inventory document
        const inventory = await BranchInventory.findById(inventoryId);
        if (!inventory) {
            console.log('Inventory not found');
            return;
        }
        
        console.log('Inventory ID:', inventory._id);
        console.log('Current quantity:', inventory.quantity);
        console.log('Stock array:', inventory.stock);
        
        // Check each stock document
        let totalQuantity = 0;
        for (const stockId of inventory.stock) {
            const stock = await Stock.findById(stockId);
            if (stock) {
                console.log(`Stock ${stockId}: quantity = ${stock.quantity}, locationType = ${stock.locationType}, location = ${stock.location}`);
                if (stock.locationType === 'branch' && stock.location.toString() === inventory.branch.toString()) {
                    totalQuantity += stock.quantity;
                }
            } else {
                console.log(`Stock ${stockId}: NOT FOUND`);
            }
        }
        
        console.log('Calculated total quantity:', totalQuantity);
        console.log('Expected quantity:', inventory.quantity);
        console.log('Match:', totalQuantity === inventory.quantity);
        
        // Test the pre-save hook manually
        console.log('\n=== TESTING PRE-SAVE HOOK ===');
        inventory.quantity = 0; // Reset to 0
        await inventory.save();
        console.log('After manual save - quantity:', inventory.quantity);
        
    } catch (error) {
        console.error('Error debugging inventory quantity:', error);
    }
};

module.exports = { debugInventoryQuantity };
