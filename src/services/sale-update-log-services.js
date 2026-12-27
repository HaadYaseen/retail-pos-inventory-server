const SaleUpdateLog = require('../models/sale-update-log-model');
const { ErrorHandler } = require('../utils/error-handler');

class SaleUpdateLogServices {
    /**
     * Create a detailed sale update log entry
     */
    static async createUpdateLog(sale, beforeData, afterData, updatedBy, updateReason = '', req = null) {
        try {
            // Debug: Log the sale object to see what fields are available
            console.log('Sale object in createUpdateLog:', {
                _id: sale._id,
                branch: sale.branch,
                organization: sale.organization,
                addedBy: sale.addedBy
            });
            console.log('User object in createUpdateLog:', {
                _id: req?.user?._id,
                organization: req?.user?.organization
            });
            
            // Calculate detailed changes
            const changes = this.calculateChanges(beforeData, afterData);
            
            // Determine organization - try multiple sources using the standard pattern
            let organization = sale.organization;
            if (!organization) {
                organization = req?.user?.organization?._id || req?.user?.organization;
            }
            
            // Determine addedBy - use the same user for both
            const addedBy = updatedBy;
            
            console.log('Final values for log entry:', {
                organization,
                addedBy,
                branch: sale.branch
            });
            
            // Create the log entry
            const logEntry = new SaleUpdateLog({
                sale: sale._id,
                branch: sale.branch,
                updatedBy: updatedBy,
                addedBy: addedBy,
                organization: organization,
                updateReason: updateReason,
                beforeUpdate: beforeData,
                afterUpdate: afterData,
                changes: changes,
                updateCount: (sale.updateCount || 0) + 1,
                ipAddress: req?.ip || req?.connection?.remoteAddress,
                userAgent: req?.get('User-Agent')
            });

            await logEntry.save();
            return logEntry;
        } catch (error) {
            console.error('Error creating sale update log:', error);
            throw new ErrorHandler(500, 'Failed to create update log');
        }
    }

    /**
     * Calculate detailed changes between before and after states
     */
    static calculateChanges(beforeData, afterData) {
        const beforeLines = beforeData.saleLines || [];
        const afterLines = afterData.saleLines || [];
        
        // Create maps for easy lookup
        const beforeMap = new Map();
        const afterMap = new Map();
        
        beforeLines.forEach(line => {
            beforeMap.set(line.variant.toString(), line);
        });
        
        afterLines.forEach(line => {
            afterMap.set(line.variant.toString(), line);
        });

        // Calculate line changes
        const lineChanges = [];
        const allVariants = new Set([
            ...beforeMap.keys(),
            ...afterMap.keys()
        ]);

        let itemsAdded = 0;
        let itemsRemoved = 0;
        let itemsModified = 0;

        allVariants.forEach(variantId => {
            const beforeLine = beforeMap.get(variantId);
            const afterLine = afterMap.get(variantId);
            
            let action = 'unchanged';
            let beforeQuantity = 0, afterQuantity = 0;
            let beforePrice = 0, afterPrice = 0;
            let beforeDiscount = 0, afterDiscount = 0;
            let quantityDifference = 0, priceDifference = 0, discountDifference = 0;
            let lineTotalDifference = 0;
            let variantType = 'Variant'; // Default to Variant

            if (beforeLine && afterLine) {
                // Item exists in both - check if modified
                beforeQuantity = beforeLine.quantity || 0;
                afterQuantity = afterLine.quantity || 0;
                beforePrice = beforeLine.price || 0;
                afterPrice = afterLine.price || 0;
                beforeDiscount = beforeLine.discount || 0;
                afterDiscount = afterLine.discount || 0;
                
                // Determine variant type from the data
                variantType = afterLine.variantType || beforeLine.variantType || 'Variant';

                if (beforeQuantity !== afterQuantity || beforePrice !== afterPrice || beforeDiscount !== afterDiscount) {
                    action = 'modified';
                    itemsModified++;
                }
            } else if (beforeLine && !afterLine) {
                // Item removed
                action = 'removed';
                beforeQuantity = beforeLine.quantity || 0;
                beforePrice = beforeLine.price || 0;
                beforeDiscount = beforeLine.discount || 0;
                variantType = beforeLine.variantType || 'Variant';
                itemsRemoved++;
            } else if (!beforeLine && afterLine) {
                // Item added
                action = 'added';
                afterQuantity = afterLine.quantity || 0;
                afterPrice = afterLine.price || 0;
                variantType = afterLine.variantType || 'Variant';
                afterDiscount = afterLine.discount || 0;
                itemsAdded++;
            }

            // Calculate differences
            quantityDifference = afterQuantity - beforeQuantity;
            priceDifference = afterPrice - beforePrice;
            discountDifference = afterDiscount - beforeDiscount;
            
            const beforeTotal = beforeQuantity * beforePrice * (1 - beforeDiscount / 100);
            const afterTotal = afterQuantity * afterPrice * (1 - afterDiscount / 100);
            lineTotalDifference = afterTotal - beforeTotal;

            lineChanges.push({
                variant: variantId,
                variantType,
                action,
                beforeQuantity,
                afterQuantity,
                beforePrice,
                afterPrice,
                beforeDiscount,
                afterDiscount,
                quantityDifference,
                priceDifference,
                discountDifference,
                lineTotalDifference
            });
        });

        // Calculate total differences
        const subTotalDifference = (afterData.subTotal || 0) - (beforeData.subTotal || 0);
        const grandTotalDifference = (afterData.grandTotal || 0) - (beforeData.grandTotal || 0);
        const cashReceivedDifference = (afterData.cashReceived || 0) - (beforeData.cashReceived || 0);
        const favExtraDiscountDifference = (afterData.favExtraDiscount || 0) - (beforeData.favExtraDiscount || 0);

        return {
            saleLines: lineChanges,
            totals: {
                subTotalDifference,
                grandTotalDifference,
                cashReceivedDifference,
                favExtraDiscountDifference
            },
            summary: {
                itemsAdded,
                itemsRemoved,
                itemsModified,
                totalValueChange: grandTotalDifference
            }
        };
    }

    /**
     * Get update logs for a specific sale
     */
    static async getSaleUpdateLogs(saleId, page = 1, limit = 10) {
        try {
            const skip = (page - 1) * limit;
            
            const [logs, total] = await Promise.all([
                SaleUpdateLog.find({ sale: saleId })
                    .populate('updatedBy', 'name email')
                    .populate('branch', 'name')
                    .populate({
                        path: 'beforeUpdate.saleLines.variant',
                        populate: { path: 'product', model: 'Product' }
                    })
                    .populate({
                        path: 'afterUpdate.saleLines.variant',
                        populate: { path: 'product', model: 'Product' }
                    })
                    .populate({
                        path: 'changes.saleLines.variant',
                        populate: { path: 'product', model: 'Product' }
                    })
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean(),
                SaleUpdateLog.countDocuments({ sale: saleId })
            ]);

            return {
                logs,
                pagination: {
                    totalItems: total,
                    currentPage: page,
                    itemsPerPage: limit,
                    totalPages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            console.error('Error fetching sale update logs:', error);
            throw new ErrorHandler(500, 'Failed to fetch update logs');
        }
    }

    /**
     * Get all update logs with filters (for admin)
     */
    static async getAllUpdateLogs(filters = {}, page = 1, limit = 20) {
        try {
            const skip = (page - 1) * limit;
            const query = {};

            // Apply filters
            if (filters.branch) query.branch = filters.branch;
            if (filters.updatedBy) query.updatedBy = filters.updatedBy;
            if (filters.sale) query.sale = filters.sale;
            if (filters.startDate || filters.endDate) {
                const dateFilter = {};
                if (filters.startDate) {
                    const startDateObj = new Date(filters.startDate);
                    if (isNaN(startDateObj.getTime())) {
                        throw new ErrorHandler(400, 'Invalid start date format');
                    }
                    dateFilter.$gte = startDateObj;
                }
                if (filters.endDate) {
                    const endDateObj = new Date(filters.endDate);
                    if (isNaN(endDateObj.getTime())) {
                        throw new ErrorHandler(400, 'Invalid end date format');
                    }
                    // Set to end of the day
                    endDateObj.setHours(23, 59, 59, 999);
                    dateFilter.$lte = endDateObj;
                }
                query.createdAt = dateFilter;
            }
            if (filters.minValueChange) {
                query['changes.summary.totalValueChange'] = { $gte: filters.minValueChange };
            }
            if (filters.maxValueChange) {
                query['changes.summary.totalValueChange'] = { 
                    ...query['changes.summary.totalValueChange'], 
                    $lte: filters.maxValueChange 
                };
            }

            const [logs, total] = await Promise.all([
                SaleUpdateLog.find(query)
                    .populate('sale', 'customSaleId saleDate')
                    .populate('updatedBy', 'name email')
                    .populate('branch', 'name')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean(),
                SaleUpdateLog.countDocuments(query)
            ]);

            return {
                logs,
                pagination: {
                    totalItems: total,
                    currentPage: page,
                    itemsPerPage: limit,
                    totalPages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            console.error('Error fetching all update logs:', error);
            throw new ErrorHandler(500, 'Failed to fetch update logs');
        }
    }

    /**
     * Get update log by ID with full details
     */
    static async getUpdateLogById(logId) {
        try {
            const log = await SaleUpdateLog.findById(logId)
                .populate('sale', 'customSaleId saleDate')
                .populate('updatedBy', 'name email')
                .populate('branch', 'name')
                .populate({
                    path: 'beforeUpdate.saleLines.variant',
                    populate: { path: 'product', model: 'Product' }
                })
                .populate({
                    path: 'afterUpdate.saleLines.variant',
                    populate: { path: 'product', model: 'Product' }
                })
                .populate({
                    path: 'changes.saleLines.variant',
                    populate: { path: 'product', model: 'Product' }
                })
                .lean();

            if (!log) {
                throw new ErrorHandler(404, 'Update log not found');
            }

            return log;
        } catch (error) {
            if (error instanceof ErrorHandler) throw error;
            console.error('Error fetching update log by ID:', error);
            throw new ErrorHandler(500, 'Failed to fetch update log');
        }
    }
}

module.exports = SaleUpdateLogServices; 