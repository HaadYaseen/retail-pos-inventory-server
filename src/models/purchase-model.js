const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');
  

const purchaseSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: [CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE],
        default: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE
    },
    referenceNumber: {
        type: String,
        required: true,
        unique: true
    },
    supplier: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Supplier',
        required: true
    },
    // Financial details
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    paidAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    remainingAmount: {
        type: Number,
        default: function() {
            return this.totalAmount - this.paidAmount;
        },
        min: 0
    },
    paymentStatus: {
        type: String,
        enum: Object.values(CONSTANT_ENUM.PAYMENT_STATUS),
        default: CONSTANT_ENUM.PAYMENT_STATUS.PAID
    },
    paymentMethod: {
        type: String,
        enum: Object.values(CONSTANT_ENUM.PAYMENT_METHODS),
        default: CONSTANT_ENUM.PAYMENT_METHODS.CREDIT
    },
    transactionId: {
        type: String,
        default: null
    },
    customPaymentMethod: {
        type: String,
        default: null
    },
    paymentDueDate: {
        type: Date,
        default: null
    },
    // Location (warehouse or branch)
    warehouse: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Warehouse',
        required: function() {
            return !this.branch && this.type === CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE;
        }
    },
    branch: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
        required: function() {
            return !this.warehouse && this.type === CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE;
        }
    },
    notes: {
        type: String,
        maxLength: 500,
        default: ''
    },
    status: {
        type: String,
        enum: Object.values(CONSTANT_ENUM.PURCHASE_STATUS),
        default: CONSTANT_ENUM.PURCHASE_STATUS.DRAFT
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
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Ensure uniqueness of referenceNumber per organization
purchaseSchema.index({ organization: 1, referenceNumber: 1 }, { unique: true });

// Common listing / filtering
purchaseSchema.index({ organization: 1, supplier: 1, status: 1 });
purchaseSchema.index({ organization: 1, status: 1 });
purchaseSchema.index({ organization: 1, paymentStatus: 1 });
purchaseSchema.index({ organization: 1, createdAt: -1 });

// Virtual for location (warehouse or branch)
purchaseSchema.virtual('location').get(function() {
    return this.warehouse || this.branch;
});

// Virtual for location type
purchaseSchema.virtual('locationType').get(function() {
    return this.warehouse ? 'Warehouse' : 'Branch';
});

// Virtual for balance (amount owed to supplier or by supplier)
purchaseSchema.virtual('balance').get(function() {
    if (this.type === CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE) {
        return this.remainingAmount;
    } else if (this.type === CONSTANT_ENUM.PURCHASE_TYPE.RETURN) {
        return -this.returnPrice; // Negative means supplier owes us
    }
    return 0;
});

// Pre-save middleware to generate reference number
// purchaseSchema.pre('save', async function(next) {
//     if (this.isNew && !this.referenceNumber) {
//         const count = await this.constructor.countDocuments({
//             organization: this.organization,
//             type: this.type
//         });
        
//         const prefix = this.type === CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE ? 'PO' : 'RT';
//         this.referenceNumber = `${prefix}-${String(count + 1).padStart(6, '0')}`;
//     }
    
//     // Update payment status based on amounts
//     if (this.type === CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE || 
//         this.type === CONSTANT_ENUM.PURCHASE_TYPE.RETURN) {
//         if (this.remainingAmount <= 0) {
//             this.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
//         } else if (this.paidAmount > 0) {
//             this.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIAL;
//         } else {
//             this.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
//         }
//     }
    
//     next();
// });

// Static method to get supplier balance
// purchaseSchema.statics.getSupplierBalance = async function(supplierId, organizationId) {
//     const result = await this.aggregate([
//         {
//             $match: {
//                 supplier: mongoose.Types.ObjectId(supplierId),
//                 organization: mongoose.Types.ObjectId(organizationId),
//                 isDeleted: false,
//                 status: CONSTANT_ENUM.PURCHASE_STATUS.COMPLETED
//             }
//         },
//         {
//             $group: {
//                 _id: null,
//                 totalBalance: {
//                     $sum: {
//                         $switch: {
//                             branches: [
//                                 { 
//                                     case: { $eq: ['$type', CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE] }, 
//                                     then: '$remainingAmount' 
//                                 },
//                                 { 
//                                     case: { $eq: ['$type', CONSTANT_ENUM.PURCHASE_TYPE.RETURN] }, 
//                                     then: { $multiply: [-1, '$returnPrice'] } 
//                                 }
//                             ],
//                             default: 0
//                         }
//                     }
//                 }
//             }
//         }
//     ]);
    
//     return result.length > 0 ? result[0].totalBalance : 0;
// };

module.exports = mongoose.model('Purchase', purchaseSchema);