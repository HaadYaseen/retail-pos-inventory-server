const { default: mongoose } = require('mongoose');
const BranchInventory = require('../models/BranchInventory');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const TransferServices = require('../services/transfer-inventory-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const Transfer = require('../models/transfer-model');
const Stock = require('../models/stock-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

// Warehouse to Branch Transfer
const createWarehouseToBranchTransfer = wrapAsync(async (req, res) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        const { warehouse, branch, barcode, quantity, transferDate, reason } = res.locals.jsonReq;
        const user = req.user;

        // 1. Validate warehouse and branch exist
        if (!warehouse || !branch || !barcode) {
            throw new ErrorHandler(400, 'Warehouse, branch, and barcode are required');
        }

        // 2. Find source warehouse inventory with available stock
        const originalStock = await WarehouseInventory.findOne({
            warehouse,
            barcode,
            organization: user.organization._id
        }).populate('stock').session(session);

        if (!originalStock || originalStock.stock.length === 0) {
            throw new ErrorHandler(400, 'No available inventory in warehouse for this barcode');
        }

        // 3. Find the parent stock that has sufficient quantity
        let parentStock = null;
        let availableQuantity = 0;
        
        for (const stockItem of originalStock.stock) {
            if (stockItem.locationType === 'warehouse' && 
                stockItem.location.toString() === warehouse &&
                stockItem.quantity >= quantity) {
                parentStock = stockItem;
                availableQuantity = stockItem.quantity;
                break;
            }
        }

        if (!parentStock) {
            throw new ErrorHandler(400, `Insufficient inventory quantity. Available: ${availableQuantity}, Requested: ${quantity}`);
        }

        // 4. Create child stock for the transfer
        const childStock = await Stock.create([{
            barcode: parentStock.barcode,
            supplier: parentStock.supplier,
            purchase: parentStock.purchase,
            parentInitialQuantity: quantity, // in case if it later becomes a parent stock
            quantity: quantity,
            price: (parentStock.price / parentStock.quantity) * quantity, // Proportional price
            pricePerUnit: parentStock.pricePerUnit,
            locationType: 'branch',
            location: branch,
            purchaseDate: parentStock.purchaseDate,
            addedAt: new Date(),
            isParentStock: false,
            parentStock: parentStock._id,
            transferedQuantity: 0, // Child stock starts with 0 transferred
            transferedDate: new Date(),
            transferedBy: user._id,
            receivedFromType: 'warehouse',
            receivedFrom: warehouse,
            notes: reason || '',
            addedBy: user._id,
            organization: user.organization._id
        }], { session });

        // 5. Update parent stock - reduce quantity and track transferred amount
        await Stock.findByIdAndUpdate(
            parentStock._id,
            {
                $inc: { 
                    quantity: -quantity,
                    transferedQuantity: parentStock.transferedQuantity + quantity
                },
                transferedDate: new Date(),
                transferedBy: user._id,
                transferReason: reason || ''
            },
            { session }
        );

        // 6. Create transfer record linking parent and child stocks
        const transfer = await Transfer.create([{
            direction: 'WarehouseToBranch',
            warehouse,
            branch,
            parentStock: parentStock._id,
            transferDate: transferDate || new Date(),
            quantity: quantity,
            transferStatus: CONSTANT_ENUM.TRANSFER_STATUS.COMPLETED,
            childStock: childStock[0]._id,
            reason: reason || '',
            addedBy: user._id,
            organization: user.organization._id
        }], { session });

        // 7. Update warehouse inventory quantity
        await WarehouseInventory.updateOne(
            { _id: originalStock._id },
            { $inc: { quantity: -quantity } },
            { session }
        );

        const prevBranchInventory = await BranchInventory.findOne({ branch, barcode, organization: user.organization._id });

        // 8. Add stock to branch inventory (create if doesn't exist)
        await BranchInventory.findOneAndUpdate(
            { branch, barcode, organization: user.organization._id },
            {
                $inc: { quantity: prevBranchInventory ? prevBranchInventory.quantity + quantity : quantity },
                $push: { stock: childStock[0]._id },
                $setOnInsert: {
                    branch,
                    barcode,
                    sourceWarehouse: warehouse,
                    addedBy: user._id,
                    organization: user.organization._id,
                }
            },
            { upsert: true, session }
        );

        await session.commitTransaction();
        sendResponse(res, transfer[0], 'Warehouse to branch transfer successful');
    } catch (error) {
        await session.abortTransaction();
        throw new ErrorHandler(500, `Transfer failed: ${error.message}`);
    } finally {
        session.endSession();
    }
});

// Legacy transfer function (keeping for backward compatibility)
const createTransfer = wrapAsync(async (req, res) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        const { direction, warehouse, branch, barcode, quantity, transferDate, reason } = res.locals.jsonReq;
        const user = req.user;

        // 1. Validate direction first
        if (!['WarehouseToBranch', 'BranchToWarehouse'].includes(direction)) {
            throw new ErrorHandler(400, 'Invalid transfer direction');
        }

        // 2. Determine source/destination models
        const isWarehouseToBranch = direction === 'WarehouseToBranch';
        const [sourceModel, destModel] = isWarehouseToBranch ? [WarehouseInventory, BranchInventory] : [BranchInventory, WarehouseInventory];

        // 3. Find source inventory with valid stock
        const sourceQuery = {
            [isWarehouseToBranch ? 'warehouse' : 'branch']: isWarehouseToBranch ? warehouse : branch,
            barcode,
            organization: user.organization._id
        };
        const sourceInventory = await sourceModel.findOne(sourceQuery).populate('stock').session(session);

        if (!sourceInventory || sourceInventory.stock.length === 0) {
            throw new ErrorHandler(400, 'No available inventory stock');
        }

        // 4. Calculate total available quantity
        const totalAvailable = sourceInventory.stock.reduce((sum, stockItem) => {
            // Only count stock that's actually in the source location
            const locationField = isWarehouseToBranch ? 'warehouse' : 'branch';
            if (stockItem.locationType === (isWarehouseToBranch ? 'warehouse' : 'branch') && 
                stockItem.location.toString() === (isWarehouseToBranch ? warehouse : branch)) {
                return sum + stockItem.quantity;
            }
            return sum;
        }, 0);

        if (totalAvailable < quantity) {
            throw new ErrorHandler(400, 'Insufficient inventory quantity');
        }

        // 5. Create transfer record first
        const transfer = await Transfer.create(
            [{
                direction,
                warehouse,
                branch,
                stock: sourceInventory.stock[0]._id,
                transferDate,
                reason,
                addedBy: user._id,
                organization: user.organization._id
            }],
            { session }
        );

        // 6. Update stock location
        const newLocation = isWarehouseToBranch ? branch : warehouse;
        const newLocationType = isWarehouseToBranch ? 'branch' : 'warehouse';

        await Stock.findByIdAndUpdate(
            sourceInventory.stock[0]._id,
            {
                location: newLocation,
                locationType: newLocationType
            },
            { session }
        );

        // 7. Remove stock from source inventory
        await sourceModel.updateOne(
            { _id: sourceInventory._id },
            { $pull: { stock: sourceInventory.stock[0]._id } },
            { session }
        );

        // 8. Update destination inventory
        const destField = isWarehouseToBranch ? 'branch' : 'warehouse';
        const destValue = isWarehouseToBranch ? branch : warehouse;

        await destModel.findOneAndUpdate(
            { [destField]: destValue, barcode, organization: user.organization._id },
            {
                $push: { stock: sourceInventory.stock[0]._id },
                $setOnInsert: {
                    [destField]: destValue,
                    barcode,
                    addedBy: user._id,
                    organization: user.organization._id,
                    ...(isWarehouseToBranch && { sourceWarehouse: warehouse }),
                    date: new Date()
                }
            },
            { upsert: true, session }
        );

        await session.commitTransaction();
        sendResponse(res, transfer[0], 'Transfer successful');
    } catch (error) {
        await session.abortTransaction();
        throw new ErrorHandler(500, `Transfer failed: ${error.message}`);
    } finally {
        session.endSession();
    }
});

// Bulk transfer function
const createBulkTransfer = wrapAsync(async (req, res) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        const { transfers } = res.locals.jsonReq;
        const user = req.user;

        if (!Array.isArray(transfers) || transfers.length === 0) {
            throw new ErrorHandler(400, 'Transfers array is required and cannot be empty');
        }

        if (transfers.length > 50) {
            throw new ErrorHandler(400, 'Maximum 50 transfers allowed per bulk operation');
        }

        const results = [];
        const errors = [];

        // Process each transfer in the bulk operation
        for (let i = 0; i < transfers.length; i++) {
            const transferData = transfers[i];
            const { warehouse, branch, barcode, quantity, transferDate, reason } = transferData;

            try {
                // 1. Find source warehouse inventory with available stock
                const originalStock = await WarehouseInventory.findOne({
                    warehouse,
                    barcode,
                    organization: user.organization._id
                }).populate('stock').session(session);

                if (!originalStock || originalStock.stock.length === 0) {
                    errors.push({
                        index: i,
                        error: 'No available inventory in warehouse for this barcode'
                    });
                    continue;
                }

                // 2. Find the parent stock that has sufficient quantity
                let parentStock = null;
                let availableQuantity = 0;
                
                for (const stockItem of originalStock.stock) {
                    if (stockItem.locationType === 'warehouse' && 
                        stockItem.location.toString() === warehouse &&
                        stockItem.quantity >= quantity) {
                        parentStock = stockItem;
                        availableQuantity = stockItem.quantity;
                        break;
                    }
                }

                if (!parentStock) {
                    errors.push({
                        index: i,
                        error: `Insufficient inventory quantity. Available: ${availableQuantity}, Requested: ${quantity}`
                    });
                    continue;
                }

                // 3. Create child stock for the transfer
                const childStock = await Stock.create([{
                    barcode: parentStock.barcode,
                    supplier: parentStock.supplier,
                    purchase: parentStock.purchase,
                    parentInitialQuantity: quantity,
                    quantity: quantity,
                    price: (parentStock.price / parentStock.quantity) * quantity, // Proportional price
                    pricePerUnit: parentStock.pricePerUnit,
                    locationType: 'branch',
                    location: branch,
                    purchaseDate: parentStock.purchaseDate,
                    addedAt: new Date(),
                    isParentStock: false,
                    parentStock: parentStock._id,
                    transferedQuantity: 0, // Child stock starts with 0 transferred
                    transferedDate: new Date(),
                    transferedBy: user._id,
                    receivedFromType: 'warehouse',
                    receivedFrom: warehouse,
                    notes: reason || '',
                    addedBy: user._id,
                    organization: user.organization._id,
                    stockSetting: parentStock.stockSetting
                }], { session });

                // 4. Update parent stock - reduce quantity and track transferred amount
                await Stock.findByIdAndUpdate(
                    parentStock._id,
                    {
                        $inc: { 
                            quantity: -quantity,
                            transferedQuantity: parentStock.transferedQuantity + quantity
                        },
                        transferedDate: new Date(),
                        transferedBy: user._id,
                        transferReason: reason || ''
                    },
                    { session }
                );

                // 5. Create transfer record linking parent and child stocks
                const transfer = await Transfer.create([{
                    direction: 'WarehouseToBranch',
                    warehouse,
                    branch,
                    parentStock: parentStock._id,
                    transferDate: transferDate || new Date(),
                    quantity: quantity,
                    transferStatus: CONSTANT_ENUM.TRANSFER_STATUS.COMPLETED,
                    childStock: childStock[0]._id,
                    reason: reason || '',
                    addedBy: user._id,
                    organization: user.organization._id
                }], { session });

                // 6. Update warehouse inventory quantity
                await WarehouseInventory.updateOne(
                    { _id: originalStock._id },
                    { $inc: { quantity: -quantity } },
                    { session }
                );

                const prevBranchInventory = await BranchInventory.findOne({ 
                    branch, 
                    barcode, 
                    organization: user.organization._id 
                }).session(session);

                // 7. Add stock to branch inventory (create if doesn't exist)
                await BranchInventory.findOneAndUpdate(
                    { branch, barcode, organization: user.organization._id },
                    {
                        $inc: { quantity: prevBranchInventory ? prevBranchInventory.quantity + quantity : quantity },
                        $push: { stock: childStock[0]._id },
                        $setOnInsert: {
                            branch,
                            barcode,
                            sourceWarehouse: warehouse,
                            addedBy: user._id,
                            organization: user.organization._id,
                        }
                    },
                    { upsert: true, session }
                );

                results.push({
                    index: i,
                    success: true,
                    transfer: transfer[0],
                    message: 'Transfer successful'
                });

            } catch (transferError) {
                errors.push({
                    index: i,
                    error: transferError.message
                });
            }
        }

        // Check if we have any successful transfers
        if (results.length === 0) {
            throw new ErrorHandler(400, 'No transfers were successful. Please check the errors.');
        }

        await session.commitTransaction();
        
        sendResponse(res, {
            successful: results,
            failed: errors,
            totalProcessed: transfers.length,
            successfulCount: results.length,
            failedCount: errors.length
        }, `Bulk transfer completed. ${results.length} successful, ${errors.length} failed.`);

    } catch (error) {
        await session.abortTransaction();
        throw new ErrorHandler(500, `Bulk transfer failed: ${error.message}`);
    } finally {
        session.endSession();
    }
});

const createBranchToWarehouseReturn = wrapAsync(async (req, res) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        const { warehouse, branch, barcode, quantity, transferDate, reason } = res.locals.jsonReq;
        const user = req.user;

        // 1. Validate warehouse and branch exist
        if (!warehouse || !branch || !barcode) {
            throw new ErrorHandler(400, 'Warehouse, branch, and barcode are required');
        }

        // 2. Find source branch inventory with available stock
        const sourceInventory = await BranchInventory.findOne({
            branch,
            barcode,
            organization: user.organization._id
        }).populate('stock').session(session);

        if (!sourceInventory || sourceInventory.stock.length === 0) {
            throw new ErrorHandler(400, 'No available inventory in branch for this barcode');
        }

        // 3. Validate that the branch has this inventory and it came from the specified warehouse
        if (!sourceInventory.sourceWarehouse || sourceInventory.sourceWarehouse.toString() !== warehouse) {
            throw new ErrorHandler(400, 'This branch inventory did not originate from the specified warehouse');
        }

        // 4. Find child stocks that can be returned
        let returnableStocks = [];
        let totalAvailable = 0;
        
        for (const stockItem of sourceInventory.stock) {
            if (stockItem.locationType === 'branch' && 
                stockItem.location.toString() === branch &&
                stockItem.parentStock && // Must be a child stock
                stockItem.quantity > 0) {
                returnableStocks.push(stockItem);
                totalAvailable += stockItem.quantity;
            }
        }

        if (totalAvailable < quantity) {
            throw new ErrorHandler(400, `Insufficient inventory quantity. Available: ${totalAvailable}, Requested: ${quantity}`);
        }

        // 5. Find the parent stock to return to
        const parentStock = await Stock.findById(returnableStocks[0].parentStock).session(session);
        if (!parentStock) {
            throw new ErrorHandler(400, 'Parent stock not found for return');
        }

        // 6. Create transfer record
        const transfer = await Transfer.create([{
            direction: 'BranchToWarehouse',
            warehouse,
            branch,
            parentStock: parentStock._id,
            childStock: returnableStocks[0]._id,
            quantity,
            transferDate: transferDate || new Date(),
            reason: reason || '',
            addedBy: user._id,
            organization: user.organization._id
        }], { session });

        // 7. Update child stock - reduce quantity and mark as returned
        await Stock.findByIdAndUpdate(
            returnableStocks[0]._id,
            {
                $inc: { quantity: -quantity },
                returnDate: new Date(),
                returnedBy: user._id,
                returnedReason: reason || ''
            },
            { session }
        );

        // 8. Update parent stock - increase quantity back
        await Stock.findByIdAndUpdate(
            parentStock._id,
            {
                $inc: { 
                    quantity: quantity,
                    transferedQuantity: -quantity 
                }
            },
            { session }
        );

        // 9. Remove stock from branch inventory if quantity becomes 0
        if (returnableStocks[0].quantity - quantity <= 0) {
            await BranchInventory.updateOne(
                { _id: sourceInventory._id },
                { $pull: { stock: returnableStocks[0]._id } },
                { session }
            );
        }

        // 10. Update branch inventory quantity
        await BranchInventory.updateOne(
            { _id: sourceInventory._id },
            { $inc: { quantity: -quantity } },
            { session }
        );

        // 11. Add stock back to warehouse inventory
        await WarehouseInventory.findOneAndUpdate(
            { warehouse, barcode, organization: user.organization._id },
            {
                $inc: { quantity: quantity },
                $setOnInsert: {
                    warehouse,
                    barcode,
                    addedBy: user._id,
                    organization: user.organization._id
                }
            },
            { upsert: true, session }
        );

        await session.commitTransaction();
        sendResponse(res, transfer[0], 'Branch to warehouse return successful');
    } catch (error) {
        await session.abortTransaction();
        throw new ErrorHandler(500, `Return failed: ${error.message}`);
    } finally {
        session.endSession();
    }
});

const deleteTransfer = wrapAsync(async (req, res) => {
    const { id } = req.params;

    await TransferServices.deleteTransferById(id);
    sendResponse(res, null, 'Transfer deleted successfully');
});

// Get all transfers
const getAllTransfers = wrapAsync(async (req, res) => {
    const user = req.user;
    const { 
        limit = 10, 
        page = 1, 
        branch = '', 
        warehouse = '',
        timeFrame,
        direction,
        search
    } = req.query;
    
    // Always filter by user's organization
    const baseFilter = {
        organization: user.organization._id
    };
    
    if (branch) baseFilter.branch = branch;
    if (warehouse) baseFilter.warehouse = warehouse;

    // Role-based filtering overrides the baseFilter
    let filter = baseFilter;

    // Role-based filtering
    if (['manager', 'assistant_manager'].includes(user.role)) {
        filter = {
            organization: user.organization._id,
            $or: [
                { 
                    direction: 'WarehouseToBranch',
                    branch: user.branch._id 
                },
                { 
                    direction: 'BranchToWarehouse',
                    branch: user.branch._id 
                }
            ]
        };
    } else if (user.role === 'warehouse_manager') {
        filter = {
            organization: user.organization._id,
            $or: [
                { 
                    direction: 'WarehouseToBranch',
                    warehouse: user.warehouse._id 
                },
                { 
                    direction: 'BranchToWarehouse',
                    warehouse: user.warehouse._id 
                }
            ]
        };
    }

    const result = await TransferServices.getAllTransfers(filter, { 
        limit: parseInt(limit, 10),
        page: parseInt(page, 10),
        timeFrame,
        direction,
        search
    });
    
    sendResponse(res, result);
});

const getTransfer = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const transfer = await TransferServices.getTransferById(id);
    if (!transfer) {
        throw new ErrorHandler(404, 'Transfer not found');
    }

    // Check if transfer belongs to user's organization
    if (transfer.organization.toString() !== user.organization._id.toString()) {
        throw new ErrorHandler(403, 'Access denied: Transfer does not belong to your organization');
    }

    sendResponse(res, transfer);
});

// Get transfers by warehouse ID
const getTransfersByWarehouseId = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const transfers = await TransferServices.getTransfersByWarehouseId(id, user.organization._id);
    sendResponse(res, transfers, '');
});

// Get transfers by branch ID
const getTransfersByBranchId = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const transfers = await TransferServices.getTransfersByBranchId(id, user.organization._id);
    sendResponse(res, transfers, '');
});

module.exports = {
    createTransfer,
    createWarehouseToBranchTransfer,
    createBranchToWarehouseReturn,
    createBulkTransfer,
    // updateTransfer,
    deleteTransfer,
    getAllTransfers,
    getTransfer,
    getTransfersByWarehouseId,
    getTransfersByBranchId
};
