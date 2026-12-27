const Barcode = require('../models/barcode-model');
const Product = require('../models/product-model');
const Variant = require('../models/variant-model');

/**
 * Get stock management setting for a barcode
 * @param {string} barcodeId - The barcode ID
 * @returns {Promise<string>} - Returns 'fifo', 'lifo', or 'avg'
 */
const getStockSettingForBarcode = async (barcodeId) => {
    try {
        const barcode = await Barcode.findById(barcodeId)
            .populate('variant.product')
            .populate('product');

        if (!barcode) {
            return 'fifo'; // Default fallback
        }

        // Check if it's a variant product
        if (barcode.variant && barcode.variant.product) {
            return barcode.variant.product.stockSetting || 'fifo';
        }

        // Check if it's a standalone product
        if (barcode.product) {
            return barcode.product.stockSetting || 'fifo';
        }

        return 'fifo'; // Default fallback
    } catch (error) {
        console.error('Error getting stock setting for barcode:', error);
        return 'fifo'; // Default fallback
    }
};

/**
 * Sort stock items based on stock management method
 * @param {Array} stockItems - Array of stock items
 * @param {string} stockSetting - 'fifo', 'lifo', or 'avg'
 * @returns {Array} - Sorted stock items
 */
const sortStockByMethod = (stockItems, stockSetting) => {
    const sortedStock = [...stockItems];

    switch (stockSetting) {
        case 'fifo':
            // First In, First Out - sort by addedAt ascending (oldest first)
            return sortedStock.sort((a, b) => new Date(a.addedAt) - new Date(b.addedAt));
        
        case 'lifo':
            // Last In, First Out - sort by addedAt descending (newest first)
            return sortedStock.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
        
        case 'avg':
            // Average Cost - no specific sorting needed, will calculate average
            return sortedStock;
        
        default:
            // Default to FIFO
            return sortedStock.sort((a, b) => new Date(a.addedAt) - new Date(b.addedAt));
    }
};

/**
 * Calculate average cost for stock items
 * @param {Array} stockItems - Array of stock items
 * @returns {number} - Average cost per unit
 */
const calculateAverageCost = (stockItems) => {
    if (!stockItems || stockItems.length === 0) {
        return 0;
    }

    const totalValue = stockItems.reduce((sum, item) => sum + (item.price || 0), 0);
    const totalQuantity = stockItems.reduce((sum, item) => sum + (item.quantity || 0), 0);

    return totalQuantity > 0 ? totalValue / totalQuantity : 0;
};

/**
 * Get stock items for deduction based on stock management method
 * @param {Array} stockItems - Array of stock items
 * @param {number} requiredQuantity - Quantity to deduct
 * @param {string} stockSetting - 'fifo', 'lifo', or 'avg'
 * @returns {Object} - Object containing deduction plan and cost
 */
const getStockDeductionPlan = (stockItems, requiredQuantity, stockSetting) => {
    if (!stockItems || stockItems.length === 0) {
        return { deductionPlan: [], totalCost: 0, remainingQuantity: requiredQuantity };
    }

    const availableStock = stockItems.filter(item => item.quantity > 0);
    const sortedStock = sortStockByMethod(availableStock, stockSetting);

    let remainingQuantity = requiredQuantity;
    let totalCost = 0;
    const deductionPlan = [];

    for (const stockItem of sortedStock) {
        if (remainingQuantity <= 0) break;

        const deductQuantity = Math.min(remainingQuantity, stockItem.quantity);
        const itemCost = (stockItem.price / stockItem.quantity) * deductQuantity;

        deductionPlan.push({
            stockId: stockItem._id,
            deductQuantity,
            itemCost,
            originalQuantity: stockItem.quantity
        });

        totalCost += itemCost;
        remainingQuantity -= deductQuantity;
    }

    return {
        deductionPlan,
        totalCost,
        remainingQuantity
    };
};

module.exports = {
    getStockSettingForBarcode,
    sortStockByMethod,
    calculateAverageCost,
    getStockDeductionPlan
};
