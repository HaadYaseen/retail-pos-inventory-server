const mongoose = require('mongoose');
const Barcode = require('../models/barcode-model');
const BranchInventory = require('../models/BranchInventory');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const Stock = require('../models/stock-model');
const { getStockSettingForBarcode, getStockDeductionPlan } = require('./stock-management');

/**
 * Update inventory for a sale (both warehouse and branch)
 * @param {Array} saleLines - Array of sale line items
 * @param {string} branchId - Branch ID (optional)
 * @param {string} warehouseId - Warehouse ID (optional)
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update summary
 */
const updateInventoryForSale = async (saleLines, branchId, warehouseId, organizationId, session) => {
    const updateSummary = {
        branchUpdates: [],
        warehouseUpdates: [],
        stockDeductions: [], // New field to track stock deductions for sale lines
        errors: []
    };

    try {
        for (const saleLine of saleLines) {
            const { variant, quantity } = saleLine;
            
            // Get barcode for the variant or standalone product
            let barcode = await Barcode.findOne({ variant: variant }).session(session || null);
            
            if (!barcode) {
                // Try to find as standalone product
                const Product = require('../models/product-model');
                const product = await Product.findById(variant).session(session || null);
                if (product && product.isStandalone) {
                    barcode = await Barcode.findOne({ product: variant }).session(session || null);
                }
            }
            
            if (!barcode) {
                updateSummary.errors.push(`Barcode not found for variant/product ${variant}`);
                continue;
            }

            // Get stock management setting
            const stockSetting = await getStockSettingForBarcode(barcode._id);

            // Update branch inventory if branch is specified
            if (branchId) {
                const branchUpdate = await updateBranchInventory(
                    branchId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    stockSetting, 
                    session
                );
                updateSummary.branchUpdates.push(branchUpdate);
                
                // Add stock deductions to summary
                if (branchUpdate.success && branchUpdate.stockDeductions) {
                    updateSummary.stockDeductions.push({
                        variant: variant,
                        barcodeId: barcode._id,
                        stockDeductions: branchUpdate.stockDeductions
                    });
                }
            }

            // Update warehouse inventory if warehouse is specified
            if (warehouseId) {
                const warehouseUpdate = await updateWarehouseInventory(
                    warehouseId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    stockSetting, 
                    session
                );
                updateSummary.warehouseUpdates.push(warehouseUpdate);
                
                // Add stock deductions to summary
                if (warehouseUpdate.success && warehouseUpdate.stockDeductions) {
                    updateSummary.stockDeductions.push({
                        variant: variant,
                        barcodeId: barcode._id,
                        stockDeductions: warehouseUpdate.stockDeductions
                    });
                }
            }
        }

        return updateSummary;
    } catch (error) {
        console.error('Error updating inventory for sale:', error);
        updateSummary.errors.push(`Inventory update failed: ${error.message}`);
        throw error;
    }
};

/**
 * Update branch inventory for a sale
 * @param {string} branchId - Branch ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to deduct
 * @param {string} organizationId - Organization ID
 * @param {string} stockSetting - Stock management setting (fifo/lifo/avg)
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update result
 */
const updateBranchInventory = async (branchId, barcodeId, quantity, organizationId, stockSetting, session) => {
    try {
        // Find branch inventory
        const branchInventory = await BranchInventory.findOne({
            branch: branchId,
            barcode: barcodeId,
            organization: organizationId,
            isDeleted: false
        }).populate('stock').session(session || null);

        if (!branchInventory) {
            throw new Error(`Branch inventory not found for barcode ${barcodeId}`);
        }

        // Check if sufficient stock is available
        if (branchInventory.quantity < quantity) {
            throw new Error(`Insufficient stock in branch. Available: ${branchInventory.quantity}, Required: ${quantity}`);
        }

        // Get stock deduction plan based on FIFO/LIFO/AVG
        const { deductionPlan, totalCost, remainingQuantity } = getStockDeductionPlan(
            branchInventory.stock, 
            quantity, 
            stockSetting
        );

        if (remainingQuantity > 0) {
            throw new Error(`Insufficient stock for deduction. Remaining: ${remainingQuantity}`);
        }

        // Update stock quantities
        const updatedStockIds = [];
        
        for (const deduction of deductionPlan) {
            const stockItem = await Stock.findById(deduction.stockId).session(session || null);
            if (stockItem) {
                stockItem.quantity -= deduction.deductQuantity;
                
                // Always save the stock item, even if quantity becomes 0 or negative
                // This preserves the audit trail and historical data
                await stockItem.save({ session: session || null });
                updatedStockIds.push(stockItem._id);
            }
        }
        
        // Remove stock items with quantity <= 0 from branch inventory stock array
        // but keep the stock documents themselves for audit purposes
        const validStockIds = [];
        for (const stockId of branchInventory.stock) {
            const stockItem = await Stock.findById(stockId).session(session || null);
            if (stockItem && stockItem.quantity > 0) {
                validStockIds.push(stockId);
            }
        }
        branchInventory.stock = validStockIds;

        // Save branch inventory - the pre-save middleware will automatically recalculate quantity
        await branchInventory.save({ session: session || null });

        return {
            branchId,
            barcodeId,
            quantityDeducted: quantity,
            totalCost,
            stockSetting,
            updatedStockIds,
            stockDeductions: deductionPlan.map(deduction => ({
                stockId: deduction.stockId,
                quantity: deduction.deductQuantity
            })),
            success: true
        };

    } catch (error) {
        console.error('Error updating branch inventory:', error);
        return {
            branchId,
            barcodeId,
            quantity,
            stockSetting,
            error: error.message,
            success: false
        };
    }
};

/**
 * Update warehouse inventory for a sale
 * @param {string} warehouseId - Warehouse ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to deduct
 * @param {string} organizationId - Organization ID
 * @param {string} stockSetting - Stock management setting (fifo/lifo/avg)
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update result
 */
const updateWarehouseInventory = async (warehouseId, barcodeId, quantity, organizationId, stockSetting, session) => {
    try {
        // Find warehouse inventory
        const warehouseInventory = await WarehouseInventory.findOne({
            warehouse: warehouseId,
            barcode: barcodeId,
            organization: organizationId,
            isDeleted: false
        }).populate('stock').session(session || null);

        if (!warehouseInventory) {
            throw new Error(`Warehouse inventory not found for barcode ${barcodeId}`);
        }

        // Check if sufficient stock is available
        if (warehouseInventory.quantity < quantity) {
            throw new Error(`Insufficient stock in warehouse. Available: ${warehouseInventory.quantity}, Required: ${quantity}`);
        }

        // Get stock deduction plan based on FIFO/LIFO/AVG
        const { deductionPlan, totalCost, remainingQuantity } = getStockDeductionPlan(
            warehouseInventory.stock, 
            quantity, 
            stockSetting
        );

        if (remainingQuantity > 0) {
            throw new Error(`Insufficient stock for deduction. Remaining: ${remainingQuantity}`);
        }

        // Update stock quantities
        const updatedStockIds = [];
        
        for (const deduction of deductionPlan) {
            const stockItem = await Stock.findById(deduction.stockId).session(session || null);
            if (stockItem) {
                stockItem.quantity -= deduction.deductQuantity;
                
                // Always save the stock item, even if quantity becomes 0 or negative
                // This preserves the audit trail and historical data
                await stockItem.save({ session: session || null });
                updatedStockIds.push(stockItem._id);
            }
        }
        
        // Remove stock items with quantity <= 0 from warehouse inventory stock array
        // but keep the stock documents themselves for audit purposes
        const validStockIds = [];
        for (const stockId of warehouseInventory.stock) {
            const stockItem = await Stock.findById(stockId).session(session || null);
            if (stockItem && stockItem.quantity > 0) {
                validStockIds.push(stockId);
            }
        }
        warehouseInventory.stock = validStockIds;

        // Save warehouse inventory - the pre-save middleware will automatically recalculate quantity
        await warehouseInventory.save({ session: session || null });

        return {
            warehouseId,
            barcodeId,
            quantityDeducted: quantity,
            totalCost,
            stockSetting,
            updatedStockIds,
            stockDeductions: deductionPlan.map(deduction => ({
                stockId: deduction.stockId,
                quantity: deduction.deductQuantity
            })),
            success: true
        };

    } catch (error) {
        console.error('Error updating warehouse inventory:', error);
        return {
            warehouseId,
            barcodeId,
            quantity,
            stockSetting,
            error: error.message,
            success: false
        };
    }
};

/**
 * Restore inventory for a sale cancellation/return
 * @param {Array} saleLines - Array of sale line items
 * @param {string} branchId - Branch ID (optional)
 * @param {string} warehouseId - Warehouse ID (optional)
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns restore summary
 */
const restoreInventoryForSale = async (saleLines, branchId, warehouseId, organizationId, session) => {
    const restoreSummary = {
        branchRestores: [],
        warehouseRestores: [],
        errors: []
    };

    try {
        for (const saleLine of saleLines) {
            const { variant, quantity } = saleLine;
            
            // Get barcode for the variant or standalone product
            let barcode = await Barcode.findOne({ variant: variant }).session(session || null);
            
            if (!barcode) {
                // Try to find as standalone product
                const Product = require('../models/product-model');
                const product = await Product.findById(variant).session(session || null);
                if (product && product.isStandalone) {
                    barcode = await Barcode.findOne({ product: variant }).session(session || null);
                }
            }
            
            if (!barcode) {
                restoreSummary.errors.push(`Barcode not found for variant/product ${variant}`);
                continue;
            }

            // Restore branch inventory if branch is specified
            if (branchId) {
                const branchRestore = await restoreBranchInventory(
                    branchId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    session
                );
                restoreSummary.branchRestores.push(branchRestore);
            }

            // Restore warehouse inventory if warehouse is specified
            if (warehouseId) {
                const warehouseRestore = await restoreWarehouseInventory(
                    warehouseId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    session
                );
                restoreSummary.warehouseRestores.push(warehouseRestore);
            }
        }

        return restoreSummary;
    } catch (error) {
        console.error('Error restoring inventory for sale:', error);
        restoreSummary.errors.push(`Inventory restore failed: ${error.message}`);
        throw error;
    }
};

/**
 * Restore branch inventory for a sale cancellation/return
 * @param {string} branchId - Branch ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to restore
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns restore result
 */
const restoreBranchInventory = async (branchId, barcodeId, quantity, organizationId, session) => {
    try {
        // Find branch inventory
        const branchInventory = await BranchInventory.findOne({
            branch: branchId,
            barcode: barcodeId,
            organization: organizationId,
            isDeleted: false
        }).populate('stock').session(session || null);

        if (!branchInventory) {
            throw new Error(`Branch inventory not found for barcode ${barcodeId}`);
        }

        // Find existing stock records with quantity = 0 (exhausted stocks)
        // These are the stocks that were sold and can be restored
        const exhaustedStocks = branchInventory.stock.filter(stock => stock.quantity === 0);
        
        if (exhaustedStocks.length === 0) {
            throw new Error(`No exhausted stock records found for barcode ${barcodeId} to restore`);
        }

        // Restore quantity to the most recently exhausted stock (LIFO for returns)
        // Sort by addedAt descending to get the most recent
        exhaustedStocks.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
        
        const stockToRestore = exhaustedStocks[0];
        stockToRestore.quantity += quantity;
        
        await stockToRestore.save({ session: session || null });

        // Add the restored stock back to the branch inventory stock array if it's not already there
        if (!branchInventory.stock.includes(stockToRestore._id)) {
            branchInventory.stock.push(stockToRestore._id);
        }

        // Save branch inventory - the pre-save middleware will automatically recalculate quantity
        await branchInventory.save({ session: session || null });

        return {
            branchId,
            barcodeId,
            quantityRestored: quantity,
            restoredStockId: stockToRestore._id,
            success: true
        };

    } catch (error) {
        console.error('Error restoring branch inventory:', error);
        return {
            branchId,
            barcodeId,
            quantity,
            error: error.message,
            success: false
        };
    }
};

/**
 * Restore warehouse inventory for a sale cancellation/return
 * @param {string} warehouseId - Warehouse ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to restore
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns restore result
 */
const restoreWarehouseInventory = async (warehouseId, barcodeId, quantity, organizationId, session) => {
    try {
        // Find warehouse inventory
        const warehouseInventory = await WarehouseInventory.findOne({
            warehouse: warehouseId,
            barcode: barcodeId,
            organization: organizationId,
            isDeleted: false
        }).populate('stock').session(session || null);

        if (!warehouseInventory) {
            throw new Error(`Warehouse inventory not found for barcode ${barcodeId}`);
        }

        // Find existing stock records with quantity = 0 (exhausted stocks)
        // These are the stocks that were sold and can be restored
        const exhaustedStocks = warehouseInventory.stock.filter(stock => stock.quantity === 0);
        
        if (exhaustedStocks.length === 0) {
            throw new Error(`No exhausted stock records found for barcode ${barcodeId} to restore`);
        }

        // Restore quantity to the most recently exhausted stock (LIFO for returns)
        // Sort by addedAt descending to get the most recent
        exhaustedStocks.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
        
        const stockToRestore = exhaustedStocks[0];
        stockToRestore.quantity += quantity;
        
        await stockToRestore.save({ session: session || null });

        // Add the restored stock back to the warehouse inventory stock array if it's not already there
        if (!warehouseInventory.stock.includes(stockToRestore._id)) {
            warehouseInventory.stock.push(stockToRestore._id);
        }

        // Save warehouse inventory - the pre-save middleware will automatically recalculate quantity
        await warehouseInventory.save({ session: session || null });

        return {
            warehouseId,
            barcodeId,
            quantityRestored: quantity,
            restoredStockId: stockToRestore._id,
            success: true
        };

    } catch (error) {
        console.error('Error restoring warehouse inventory:', error);
        return {
            warehouseId,
            barcodeId,
            quantity,
            error: error.message,
            success: false
        };
    }
};

/**
 * Update inventory for sale changes (both increases and decreases)
 * @param {Array} inventoryChanges - Array of inventory change objects with variant, quantity, isIncrease
 * @param {string} branchId - Branch ID (optional)
 * @param {string} warehouseId - Warehouse ID (optional)
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update summary
 */
const updateInventoryForSaleChanges = async (inventoryChanges, branchId, warehouseId, organizationId, session = null) => {
    const updateSummary = {
        branchUpdates: [],
        warehouseUpdates: [],
        errors: []
    };

    try {
        for (const change of inventoryChanges) {
            const { variant, quantity, isIncrease } = change;
            
            // Get barcode for the variant or standalone product
            let barcode = await Barcode.findOne({ variant: variant }).session(session || null);
            
            if (!barcode) {
                // Try to find as standalone product
                const Product = require('../models/product-model');
                const product = await Product.findById(variant).session(session || null);
                if (product && product.isStandalone) {
                    barcode = await Barcode.findOne({ product: variant }).session(session || null);
                }
            }
            
            if (!barcode) {
                updateSummary.errors.push(`Barcode not found for variant/product ${variant}`);
                continue;
            }

            // Update branch inventory if branch is specified
            if (branchId) {
                const branchUpdate = isIncrease 
                    ? await restoreBranchInventory(branchId, barcode._id, quantity, organizationId, session) // Restore stock back to inventory
                    : await updateBranchInventory(branchId, barcode._id, quantity, organizationId, await getStockSettingForBarcode(barcode._id), session); // Deduct more stock
                updateSummary.branchUpdates.push(branchUpdate);
            }

            // Update warehouse inventory if warehouse is specified
            if (warehouseId) {
                const warehouseUpdate = isIncrease 
                    ? await restoreWarehouseInventory(warehouseId, barcode._id, quantity, organizationId, session) // Restore stock back to inventory
                    : await updateWarehouseInventory(warehouseId, barcode._id, quantity, organizationId, await getStockSettingForBarcode(barcode._id), session); // Deduct more stock
                updateSummary.warehouseUpdates.push(warehouseUpdate);
            }
        }

        return updateSummary;
    } catch (error) {
        console.error('Error updating inventory for sale changes:', error);
        updateSummary.errors.push(`Inventory update failed: ${error.message}`);
        throw error;
    }
};

module.exports = {
    updateInventoryForSale,
    updateBranchInventory,
    updateWarehouseInventory,
    restoreInventoryForSale,
    restoreBranchInventory,
    restoreWarehouseInventory,
    updateInventoryForSaleChanges
};
