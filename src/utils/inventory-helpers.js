const mongoose = require('mongoose');
const Stock = require('../models/stock-model');
const BranchInventory = require('../models/BranchInventory');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const { getStockSettingForBarcode, getStockDeductionPlan } = require('./stock-management');

/**
 * Helper function to update inventory for CREATE SALE
 * This function handles the initial deduction of stock when a sale is created
 * @param {Array} saleLines - Array of sale line items
 * @param {string} branchId - Branch ID (optional)
 * @param {string} warehouseId - Warehouse ID (optional)
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update summary with stock deductions
 */
const updateInventoryForCreateSale = async (saleLines, branchId, warehouseId, organizationId, session) => {
    const updateSummary = {
        branchUpdates: [],
        warehouseUpdates: [],
        stockDeductions: [], // Track which stocks were used for each sale line
        errors: []
    };

    try {
        for (const saleLine of saleLines) {
            const { variant, quantity } = saleLine;
            
            // Find barcode for this variant/product
            const Barcode = require('../models/barcode-model');
            const Variant = require('../models/variant-model');
            const Product = require('../models/product-model');
            
            let barcode = null;
            
            // Try to find as variant first
            const variantDoc = await Variant.findById(variant).session(session || null);
            if (variantDoc) {
                barcode = await Barcode.findOne({ variant: variant }).session(session || null);
            } else {
                // Try to find as standalone product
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
                const branchUpdate = await deductFromBranchInventory(
                    branchId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    session
                );
                updateSummary.branchUpdates.push(branchUpdate);
                
                // Track stock deductions for this sale line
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
                const warehouseUpdate = await deductFromWarehouseInventory(
                    warehouseId, 
                    barcode._id, 
                    quantity, 
                    organizationId, 
                    session
                );
                updateSummary.warehouseUpdates.push(warehouseUpdate);
                
                // Track stock deductions for this sale line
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
        console.error('Error updating inventory for create sale:', error);
        updateSummary.errors.push(error.message);
        return updateSummary;
    }
};

/**
 * Helper function to update inventory for UPDATE SALE
 * This function handles the two-step process: restore original + deduct new
 * @param {Array} originalSaleLines - Original sale lines
 * @param {Array} newSaleLines - New sale lines
 * @param {string} branchId - Branch ID (optional)
 * @param {string} warehouseId - Warehouse ID (optional)
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns update summary
 */
const updateInventoryForUpdateSale = async (originalSaleLines, newSaleLines, branchId, warehouseId, organizationId, session) => {
    const updateSummary = {
        branchUpdates: [],
        warehouseUpdates: [],
        branchRestores: [],
        warehouseRestores: [],
        stockDeductions: [],
        errors: []
    };

    try {
        // STEP 1: Restore original quantities (like canceling the old sale)
        console.log('Step 1: Restoring original quantities back to inventory...');
        const restoreResult = await restoreInventoryForSale(
            originalSaleLines,
            branchId,
            warehouseId,
            organizationId,
            session
        );
        
        updateSummary.branchRestores = restoreResult.branchRestores;
        updateSummary.warehouseRestores = restoreResult.warehouseRestores;
        updateSummary.errors.push(...restoreResult.errors);

        // STEP 2: Deduct new quantities (like creating a new sale)
        console.log('Step 2: Deducting new quantities from inventory...');
        const deductResult = await updateInventoryForCreateSale(
            newSaleLines,
            branchId,
            warehouseId,
            organizationId,
            session
        );
        
        updateSummary.branchUpdates = deductResult.branchUpdates;
        updateSummary.warehouseUpdates = deductResult.warehouseUpdates;
        updateSummary.stockDeductions = deductResult.stockDeductions;
        updateSummary.errors.push(...deductResult.errors);

        return updateSummary;
    } catch (error) {
        console.error('Error updating inventory for update sale:', error);
        updateSummary.errors.push(error.message);
        return updateSummary;
    }
};

/**
 * Deduct stock from branch inventory
 * @param {string} branchId - Branch ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to deduct
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns deduction result
 */
const deductFromBranchInventory = async (branchId, barcodeId, quantity, organizationId, session) => {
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
        const stockSetting = await getStockSettingForBarcode(barcodeId);
        const { deductionPlan, totalCost, remainingQuantity } = getStockDeductionPlan(
            branchInventory.stock, 
            quantity, 
            stockSetting
        );

        if (remainingQuantity > 0) {
            throw new Error(`Insufficient stock for deduction. Remaining: ${remainingQuantity}`);
        }

        // Update stock quantities (NEVER DELETE STOCK DOCUMENTS)
        const updatedStockIds = [];
        
        for (const deduction of deductionPlan) {
            const stockItem = await Stock.findById(deduction.stockId).session(session || null);
            if (stockItem) {
                stockItem.quantity -= deduction.deductQuantity;
                // Always save stock item, even if quantity becomes 0
                await stockItem.save({ session: session || null });
                updatedStockIds.push(stockItem._id);
            }
        }
        
        // Update branch inventory stock array - keep ALL stock references
        // The pre-save middleware will recalculate quantity based on actual stock quantities
        // We need to mark the stock array as modified to trigger the pre-save middleware
        branchInventory.markModified('stock');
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
        console.error('Error deducting from branch inventory:', error);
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
 * Deduct stock from warehouse inventory
 * @param {string} warehouseId - Warehouse ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to deduct
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns deduction result
 */
const deductFromWarehouseInventory = async (warehouseId, barcodeId, quantity, organizationId, session) => {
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
        const stockSetting = await getStockSettingForBarcode(barcodeId);
        const { deductionPlan, totalCost, remainingQuantity } = getStockDeductionPlan(
            warehouseInventory.stock, 
            quantity, 
            stockSetting
        );

        if (remainingQuantity > 0) {
            throw new Error(`Insufficient stock for deduction. Remaining: ${remainingQuantity}`);
        }

        // Update stock quantities (NEVER DELETE STOCK DOCUMENTS)
        const updatedStockIds = [];
        
        for (const deduction of deductionPlan) {
            const stockItem = await Stock.findById(deduction.stockId).session(session || null);
            if (stockItem) {
                stockItem.quantity -= deduction.deductQuantity;
                // Always save stock item, even if quantity becomes 0
                await stockItem.save({ session: session || null });
                updatedStockIds.push(stockItem._id);
            }
        }
        
        // Update warehouse inventory - keep ALL stock references
        // The pre-save middleware will recalculate quantity based on actual stock quantities
        // We need to mark the stock array as modified to trigger the pre-save middleware
        warehouseInventory.markModified('stock');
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
        console.error('Error deducting from warehouse inventory:', error);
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
 * Restore inventory for a sale cancellation/return
 * Uses exact Stock records from saleLine.stock[] array for accurate restoration
 * @param {Array} saleLines - Array of sale line items (must have stock[] array)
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
            // Extract variant ID (could be ObjectId or populated object)
            const variantId = saleLine.variant?._id || saleLine.variant;
            const quantity = saleLine.quantity;
            const stockDeductions = saleLine.stock || [];
            
            if (!variantId) {
                restoreSummary.errors.push(`Variant ID missing in saleLine`);
                continue;
            }
            
            // Find barcode for this variant/product
            const Barcode = require('../models/barcode-model');
            const Variant = require('../models/variant-model');
            const Product = require('../models/product-model');
            
            let barcode = null;
            
            // Try to find as variant first
            const variantDoc = await Variant.findById(variantId).session(session || null);
            if (variantDoc) {
                barcode = await Barcode.findOne({ variant: variantId }).session(session || null);
            } else {
                // Try to find as standalone product
                const product = await Product.findById(variantId).session(session || null);
                if (product && product.isStandalone) {
                    barcode = await Barcode.findOne({ product: variantId }).session(session || null);
                }
            }
            
            if (!barcode) {
                restoreSummary.errors.push(`Barcode not found for variant/product ${variantId}`);
                continue;
            }
            
            console.log(`Restoring inventory for variant ${variantId}, quantity: ${quantity}, stock records: ${stockDeductions.length}`);

            // Restore branch inventory if branch is specified
            if (branchId) {
                const branchRestore = await restoreBranchInventoryFromStockRecords(
                    branchId, 
                    barcode._id, 
                    quantity,
                    stockDeductions || [], // Use exact stock records from saleLine
                    organizationId, 
                    session
                );
                restoreSummary.branchRestores.push(branchRestore);
            }

            // Restore warehouse inventory if warehouse is specified
            if (warehouseId) {
                const warehouseRestore = await restoreWarehouseInventoryFromStockRecords(
                    warehouseId, 
                    barcode._id, 
                    quantity,
                    stockDeductions || [], // Use exact stock records from saleLine
                    organizationId, 
                    session
                );
                restoreSummary.warehouseRestores.push(warehouseRestore);
            }
        }

        return restoreSummary;
    } catch (error) {
        console.error('Error restoring inventory for sale:', error);
        restoreSummary.errors.push(error.message);
        return restoreSummary;
    }
};

/**
 * Restore branch inventory using exact Stock records from saleLine
 * This ensures accurate restoration of the exact stocks that were deducted
 * @param {string} branchId - Branch ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to restore
 * @param {Array} stockDeductions - Array of {stockId, quantity} from saleLine.stock[]
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns restore result
 */
const restoreBranchInventoryFromStockRecords = async (branchId, barcodeId, quantity, stockDeductions, organizationId, session) => {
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

        // If we have exact stock records from the sale, use those
        if (stockDeductions && stockDeductions.length > 0) {
            let totalRestored = 0;
            const restoredStockIds = [];

            for (const stockRef of stockDeductions) {
                // Handle both {stockId, quantity} and {stock: ObjectId, quantity} formats
                const stockId = stockRef.stockId || stockRef.stock?._id || stockRef.stock;
                const stockQuantity = stockRef.quantity || stockRef.deductQuantity || 0;
                
                if (!stockId || stockQuantity <= 0) {
                    console.log(`Skipping invalid stock ref:`, stockRef);
                    continue;
                }

                // Find the exact stock record
                const stockToRestore = await Stock.findById(stockId).session(session || null);
                
                if (!stockToRestore) {
                    console.log(`Stock record ${stockId} not found`);
                    continue;
                }
                
                if (stockToRestore.locationType === 'branch' && 
                    stockToRestore.location.toString() === branchId.toString()) {
                    console.log(`Restoring stock ${stockId}: quantity ${stockToRestore.quantity} -> ${stockToRestore.quantity + stockQuantity}`);
                    // Restore the exact quantity that was deducted
                    stockToRestore.quantity += stockQuantity;
                    await stockToRestore.save({ session: session || null });
                    totalRestored += stockQuantity;
                    restoredStockIds.push(stockId);
                } else {
                    console.log(`Stock ${stockId} location mismatch: expected branch ${branchId}, got ${stockToRestore.locationType} ${stockToRestore.location}`);
                }
            }

            if (totalRestored === 0) {
                throw new Error(`No stock records found to restore for barcode ${barcodeId}`);
            }

            // Ensure all restored stocks are in the branch inventory stock array
            const stockIdsSet = new Set(branchInventory.stock.map(s => s._id.toString()));
            restoredStockIds.forEach(stockId => {
                if (!stockIdsSet.has(stockId.toString())) {
                    branchInventory.stock.push(stockId);
                }
            });

            // Save branch inventory - the pre-save middleware will automatically recalculate quantity
            branchInventory.markModified('stock');
            await branchInventory.save({ session: session || null });

            return {
                branchId,
                barcodeId,
                quantityRestored: totalRestored,
                restoredStockIds,
                success: true
            };
        } else {
            // Fallback to old LIFO method if stock records not available
            const exhaustedStocks = branchInventory.stock.filter(stock => stock.quantity === 0);
            
            if (exhaustedStocks.length === 0) {
                throw new Error(`No exhausted stock records found for barcode ${barcodeId} to restore`);
            }

            exhaustedStocks.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
            const stockToRestore = exhaustedStocks[0];
            stockToRestore.quantity += quantity;
            
            await stockToRestore.save({ session: session || null });
            branchInventory.markModified('stock');
            await branchInventory.save({ session: session || null });

            return {
                branchId,
                barcodeId,
                quantityRestored: quantity,
                restoredStockId: stockToRestore._id,
                success: true
            };
        }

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
 * Restore warehouse inventory using exact Stock records from saleLine
 * This ensures accurate restoration of the exact stocks that were deducted
 * @param {string} warehouseId - Warehouse ID
 * @param {string} barcodeId - Barcode ID
 * @param {number} quantity - Quantity to restore
 * @param {Array} stockDeductions - Array of {stockId, quantity} from saleLine.stock[]
 * @param {string} organizationId - Organization ID
 * @param {Object} session - MongoDB session
 * @returns {Promise<Object>} - Returns restore result
 */
const restoreWarehouseInventoryFromStockRecords = async (warehouseId, barcodeId, quantity, stockDeductions, organizationId, session) => {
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

        // If we have exact stock records from the sale, use those
        if (stockDeductions && stockDeductions.length > 0) {
            let totalRestored = 0;
            const restoredStockIds = [];

            for (const stockRef of stockDeductions) {
                // Handle both {stockId, quantity} and {stock: ObjectId, quantity} formats
                const stockId = stockRef.stockId || stockRef.stock?._id || stockRef.stock;
                const stockQuantity = stockRef.quantity || stockRef.deductQuantity || 0;
                
                if (!stockId || stockQuantity <= 0) {
                    console.log(`Skipping invalid stock ref:`, stockRef);
                    continue;
                }

                // Find the exact stock record
                const stockToRestore = await Stock.findById(stockId).session(session || null);
                
                if (!stockToRestore) {
                    console.log(`Stock record ${stockId} not found`);
                    continue;
                }
                
                if (stockToRestore.locationType === 'warehouse' && 
                    stockToRestore.location.toString() === warehouseId.toString()) {
                    console.log(`Restoring stock ${stockId}: quantity ${stockToRestore.quantity} -> ${stockToRestore.quantity + stockQuantity}`);
                    // Restore the exact quantity that was deducted
                    stockToRestore.quantity += stockQuantity;
                    await stockToRestore.save({ session: session || null });
                    totalRestored += stockQuantity;
                    restoredStockIds.push(stockId);
                } else {
                    console.log(`Stock ${stockId} location mismatch: expected warehouse ${warehouseId}, got ${stockToRestore.locationType} ${stockToRestore.location}`);
                }
            }

            if (totalRestored === 0) {
                throw new Error(`No stock records found to restore for barcode ${barcodeId}`);
            }

            // Ensure all restored stocks are in the warehouse inventory stock array
            const stockIdsSet = new Set(warehouseInventory.stock.map(s => s._id.toString()));
            restoredStockIds.forEach(stockId => {
                if (!stockIdsSet.has(stockId.toString())) {
                    warehouseInventory.stock.push(stockId);
                }
            });

            // Save warehouse inventory - the pre-save middleware will automatically recalculate quantity
            warehouseInventory.markModified('stock');
            await warehouseInventory.save({ session: session || null });

            return {
                warehouseId,
                barcodeId,
                quantityRestored: totalRestored,
                restoredStockIds,
                success: true
            };
        } else {
            // Fallback to old LIFO method if stock records not available
            const exhaustedStocks = warehouseInventory.stock.filter(stock => stock.quantity === 0);
            
            if (exhaustedStocks.length === 0) {
                throw new Error(`No exhausted stock records found for barcode ${barcodeId} to restore`);
            }

            exhaustedStocks.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
            const stockToRestore = exhaustedStocks[0];
            stockToRestore.quantity += quantity;
            
            await stockToRestore.save({ session: session || null });
            warehouseInventory.markModified('stock');
            await warehouseInventory.save({ session: session || null });

            return {
                warehouseId,
                barcodeId,
                quantityRestored: quantity,
                restoredStockId: stockToRestore._id,
                success: true
            };
        }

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

// Keep old function names for backward compatibility with inventory-update.js
const restoreBranchInventory = restoreBranchInventoryFromStockRecords;
const restoreWarehouseInventory = restoreWarehouseInventoryFromStockRecords;

module.exports = {
    updateInventoryForCreateSale,
    updateInventoryForUpdateSale,
    deductFromBranchInventory,
    deductFromWarehouseInventory,
    restoreInventoryForSale,
    restoreBranchInventory,
    restoreWarehouseInventory,
    restoreBranchInventoryFromStockRecords,
    restoreWarehouseInventoryFromStockRecords
};
