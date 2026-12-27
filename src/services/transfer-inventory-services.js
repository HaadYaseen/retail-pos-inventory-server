const Transfer = require('../models/transfer-model');
const getDateRangeForTimeFrame = require('../utils/getDateRangeForTimeFrame');

const createTransfer = async (postData) => {
    return await Transfer.create(postData);
};

const getAllTransfers = async (filter = {}, options = {}) => {
    const { limit = 10, page = 1, timeFrame, direction, search } = options;
    const skip = (page - 1) * limit;

    const query = { ...filter };
    
    if (direction) {
        query.direction = direction;
    }

    if (timeFrame) {
        const { start, end } = getDateRangeForTimeFrame(timeFrame);
        query.transferDate = { $gte: start, $lte: end };
    }

    if (search) {
        query.$or = [
            { reason: { $regex: search, $options: 'i' } },
            // Add other searchable fields here
        ];
    }

    const [transfers, total] = await Promise.all([
        Transfer.find(query)
            .populate('warehouse')
            .populate('branch')
            .populate({
                path: 'parentStock',
                populate: {
                    path: 'barcode',
                    populate: [
                        {
                            path: 'variant',
                            populate: {
                                path: 'product',
                                populate: ['categories', 'subcategories']
                            }
                        },
                        {
                            path: 'product',
                            populate: ['categories', 'subcategories']
                        }
                    ]
                }
            })
            .populate({
                path: 'childStock',
                populate: {
                    path: 'barcode',
                    populate: [
                        {
                            path: 'variant',
                            populate: {
                                path: 'product',
                                populate: ['categories', 'subcategories']
                            }
                        },
                        {
                            path: 'product',
                            populate: ['categories', 'subcategories']
                        }
                    ]
                }
            })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Transfer.countDocuments(query)
    ]);

    return {
        transfers,
        pagination: {
            totalItems: total,
            currentPage: page,
            itemsPerPage: limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page < Math.ceil(total / limit)
        }
    };
};

// const getAllTransfers = async (filter = {}) => {
//     return await Transfer.find(filter)
//         .populate('warehouse')
//         .populate('branch')
//         .populate({
//             path: 'barcode',
//             populate: {
//                 path: 'variant',
//                 populate: {
//                     path: 'product',
//                     populate: ['categories', 'subcategories']
//                 }
//             }
//         })
//         .sort({ createdAt: -1 })
//         .lean();
// };

const getTransferById = async (id) => {
    return await Transfer.findById(id)
        .populate('warehouse')
        .populate('branch')
        .populate({
            path: 'barcode',
            populate: {
                path: 'variant',
                populate: {
                    path: 'product',
                    populate: ['categories', 'subcategories']
                }
            }
        })
        .lean();
};

const deleteTransferById = async (id) => {
    const transfer = await Transfer.findById(id);
    if (!transfer) {
        throw new Error('Transfer not found');
    }
    await Transfer.findByIdAndDelete(id);
};

const getTransfersByWarehouseId = async (warehouseId, organizationId) => {
    return await Transfer.find({
        organization: organizationId,
        $or: [
            { direction: 'WarehouseToBranch', warehouse: warehouseId },
            { direction: 'BranchToWarehouse', warehouse: warehouseId }
        ]
    })
        .populate('warehouse')
        .populate('branch')
        .populate({
            path: 'barcode',
            populate: {
                path: 'variant',
                populate: {
                    path: 'product',
                    populate: ['categories', 'subcategories']
                }
            }
        })
        .sort({ createdAt: -1 })
        .lean();
};

const getTransfersByBranchId = async (branchId, organizationId) => {
    return await Transfer.find({
        organization: organizationId,
        $or: [
            { direction: 'WarehouseToBranch', branch: branchId },
            { direction: 'BranchToWarehouse', branch: branchId }
        ]
    })
        .populate('warehouse')
        .populate('branch')
        .populate({
            path: 'barcode',
            populate: {
                path: 'variant',
                populate: {
                    path: 'product',
                    populate: ['categories', 'subcategories']
                }
            }
        })
        .sort({ createdAt: -1 })
        .lean();
};

const TransferServices = {
    createTransfer,
    getAllTransfers,
    getTransferById,
    deleteTransferById,
    getTransfersByWarehouseId,
    getTransfersByBranchId
};

module.exports = TransferServices;
