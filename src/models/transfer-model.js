const mongoose = require('mongoose');
const BranchInventory = require('./BranchInventory');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const transferSchema = new mongoose.Schema(
    {
        direction: {
            type: String,
            required: true,
            // enum: ['WarehouseToBranch', 'BranchToWarehouse', 'BranchToSupplier', 'WarehouseToSupplier']
            enum: ['WarehouseToBranch', 'BranchToWarehouse']
        },
        warehouse: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Warehouse',
            required: function() {
                return this.direction === 'WarehouseToBranch' || 
                       this.direction === 'BranchToWarehouse';
            }
        },
        branch: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Branch',
            required: function() {
                return this.direction === 'WarehouseToBranch' || 
                       this.direction === 'BranchToWarehouse';
            }
        },
        // make virtual
        // supplier: {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: 'Supplier',
        //     // required: function() {
        //     //     return this.direction === 'BranchToSupplier' || 
        //     //            this.direction === 'WarehouseToSupplier';
        //     // }
        // },
        parentStock: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Stock',
            required: true
        },
        // stock: {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: 'Stock',
        //     default: null,
        //     // For backward compatibility - will be set to childStock for new transfers
        // },
        transferDate: {
            type: Date,
            required: true
        },
        quantity: {
            type: Number,
            required: true
        },
        transferStatus: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.TRANSFER_STATUS),
            default: CONSTANT_ENUM.TRANSFER_STATUS.COMPLETED
        },     
        childStock: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Stock',
            default: null
        },
        reason: {
            type: String,
            required: false
        },
        addedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true
        },
        isDeleted: {
            type: Boolean,
            default: false
        },
        deletedAt: {
            type: Date,
            default: null
        },
        deletedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        }
    },
    {
        timestamps: true
    }
);

transferSchema.virtual('supplier', {
    ref: 'Supplier',
    localField: 'parentStock',
    foreignField: 'stock',
    justOne: true
});

// Pre-save middleware to validate transfers
// transferSchema.pre('save', async function(next) {
//     const transfer = this;

//     try {
//         // Set stock field for backward compatibility
//         if (transfer.childStock && !transfer.stock) {
//             transfer.stock = transfer.childStock;
//         }

//         if (transfer.direction === 'BranchToWarehouse') {
//             // Validate that the child stock exists and is a child stock
//             if (!transfer.childStock) {
//                 return next(new Error('Child stock is required for BranchToWarehouse transfers'));
//             }

//             const childStock = await mongoose.model('Stock').findById(transfer.childStock);
//             if (!childStock) {
//                 return next(new Error('Child stock not found'));
//             }

//             if (childStock.isParentStock) {
//                 return next(new Error('Cannot return a parent stock to warehouse'));
//             }

//             if (!childStock.parentStock) {
//                 return next(new Error('Child stock must have a parent stock for returns'));
//             }

//             // Find branch inventory for this stock
//             const branchInventory = await BranchInventory.findOne({
//                 branch: transfer.branch,
//                 stock: transfer.childStock,
//                 organization: transfer.organization
//             });

//             if (!branchInventory) {
//                 return next(new Error('No inventory found in branch for this stock'));
//             }

//             if (!branchInventory.sourceWarehouse) {
//                 return next(new Error('This branch inventory has no source warehouse recorded'));
//             }

//             if (!branchInventory.sourceWarehouse.equals(transfer.warehouse)) {
//                 return next(new Error('Destination warehouse must match original source warehouse'));
//             }
//         }
        
//         next();
//     } catch (err) {
//         next(err);
//     }
// });

transferSchema.statics.getStockLineage = async function (stockId) {
    const lineage = [];

    // Find the stock and its transfer history
    const stock = await mongoose.model('Stock').findById(stockId);
    if (!stock) {
        return lineage;
    }

    // Find transfers for this stock (either as parent or child)
    const transfers = await this.find({
        $or: [
            { parentStock: stockId },
            { childStock: stockId }
        ]
    })
        .populate('warehouse branch parentStock childStock')
        .sort({ transferDate: 1 });

    for (const transfer of transfers) {
        lineage.push({
            direction: transfer.direction,
            date: transfer.transferDate,
            from: transfer.direction === 'WarehouseToBranch' ? transfer.warehouse : transfer.branch,
            to: transfer.direction === 'WarehouseToBranch' ? transfer.branch : transfer.warehouse,
            parentStock: transfer.parentStock,
            childStock: transfer.childStock,
            quantity: transfer.quantity,
            reason: transfer.reason
        });
    }

    return lineage;
};

const Transfer = mongoose.model('Transfer', transferSchema);
module.exports = Transfer;