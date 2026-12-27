const mongoose = require('mongoose');
const BranchInventory = require('../models/BranchInventory');
const WarehouseInventory = require('../models/warehouse-inventory-model');

/**
 * Utility function to fix inventory quantities that may be incorrect due to the pre-save hook bug
 * This should be run after fixing the pre-save hooks to correct existing data
 */
const fixInventoryQuantities = async () => {
    console.log('Starting inventory quantity fix...');
    
    try {
        // Fix Branch Inventory / Stock quantities
        console.log('Fixing Branch Inventory / Stock quantities...');
        const branchInventories = await BranchInventory.find({}).populate('stock');
        
        for (const inventory of branchInventories) {
            let totalQuantity = 0;
            
            if (inventory.stock && inventory.stock.length > 0) {
                for (const stock of inventory.stock) {
                    if (stock && stock.locationType === 'branch' && stock.location.toString() === inventory.branch.toString()) {
                        totalQuantity += stock.quantity;
                    }
                }
            }
            
            if (inventory.quantity !== totalQuantity) {
                console.log(`Fixing Branch Inventory / Stock ${inventory._id}: ${inventory.quantity} -> ${totalQuantity}`);
                await BranchInventory.findByIdAndUpdate(inventory._id, { quantity: totalQuantity });
            }
        }
        
        // Fix Warehouse Inventory / Stock quantities
        console.log('Fixing Warehouse Inventory / Stock quantities...');
        const warehouseInventories = await WarehouseInventory.find({}).populate('stock');
        
        for (const inventory of warehouseInventories) {
            let totalQuantity = 0;
            
            if (inventory.stock && inventory.stock.length > 0) {
                for (const stock of inventory.stock) {
                    if (stock && stock.locationType === 'warehouse' && stock.location.toString() === inventory.warehouse.toString()) {
                        totalQuantity += stock.quantity;
                    }
                }
            }
            
            if (inventory.quantity !== totalQuantity) {
                console.log(`Fixing Warehouse Inventory / Stock ${inventory._id}: ${inventory.quantity} -> ${totalQuantity}`);
                await WarehouseInventory.findByIdAndUpdate(inventory._id, { quantity: totalQuantity });
            }
        }
        
        console.log('Inventory quantity fix completed successfully!');
        
    } catch (error) {
        console.error('Error fixing inventory quantities:', error);
        throw error;
    }
};

module.exports = { fixInventoryQuantities };
