const mongoose = require('mongoose');

const saleUpdateLogSchema = new mongoose.Schema(
    {
        sale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Sale',
            required: true
        },
        parentSale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Sale',
            required: true
        },
        childSale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Sale',
            required: true
        },
        branch: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Branch'
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        updateReason: {
            type: String,
            maxLength: 500,
            default: 'Sale correction/update'
        },
        // Store the state before update (from parent sale)
        beforeUpdate: {
            saleLines: [
                {
                    variant: {
                        type: mongoose.Schema.Types.ObjectId,
                        refPath: 'beforeUpdate.saleLines.variantType'
                    },
                    variantType: {
                        type: String,
                        enum: ['Variant', 'Product'],
                        default: 'Variant'
                    },
                    quantity: Number,
                    price: Number,
                    discount: Number,
                    total: Number,
                    _id: String
                }
            ],
            subTotal: Number,
            grandTotal: Number,
            discount: Number,
            favExtraDiscount: Number,
            gstEnabled: Boolean,
            gstPercentage: Number,
            gstAmount: Number,
            totalPaidAmount: Number,
            paymentStatus: String
        },
        // Store the state after update (from child sale)
        afterUpdate: {
            saleLines: [
                {
                    variant: {
                        type: mongoose.Schema.Types.ObjectId,
                        refPath: 'afterUpdate.saleLines.variantType'
                    },
                    variantType: {
                        type: String,
                        enum: ['Variant', 'Product'],
                        default: 'Variant'
                    },
                    quantity: Number,
                    price: Number,
                    discount: Number,
                    total: Number,
                    _id: String
                }
            ],
            subTotal: Number,
            grandTotal: Number,
            discount: Number,
            favExtraDiscount: Number,
            gstEnabled: Boolean,
            gstPercentage: Number,
            gstAmount: Number,
            totalPaidAmount: Number,
            paymentStatus: String
        },
        // Computed changes for easy analysis
        changes: {
            saleLines: [
                {
                    variant: {
                        type: mongoose.Schema.Types.ObjectId,
                        refPath: 'changes.saleLines.variantType'
                    },
                    variantType: {
                        type: String,
                        enum: ['Variant', 'Product'],
                        default: 'Variant'
                    },
                    action: {
                        type: String,
                        enum: ['added', 'modified', 'removed', 'unchanged'],
                        required: true
                    },
                    beforeQuantity: Number,
                    afterQuantity: Number,
                    beforePrice: Number,
                    afterPrice: Number,
                    beforeDiscount: Number,
                    afterDiscount: Number,
                    beforeTotal: Number,
                    afterTotal: Number,
                    quantityDifference: Number,
                    priceDifference: Number,
                    discountDifference: Number,
                    totalDifference: Number
                }
            ],
            totals: {
                subTotalDifference: Number,
                grandTotalDifference: Number,
                discountDifference: Number,
                favExtraDiscountDifference: Number,
                gstAmountDifference: Number,
                totalPaidAmountDifference: Number
            },
            summary: {
                itemsAdded: Number,
                itemsRemoved: Number,
                itemsModified: Number,
                itemsUnchanged: Number,
                totalValueChange: Number,
                inventoryImpact: {
                    itemsRestored: Number,
                    itemsUpdated: Number
                }
            }
        },
        // Metadata
        updateCount: {
            type: Number,
            default: 1
        },
        ipAddress: String,
        userAgent: String,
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
        // Soft deletion fields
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

// Indexes for efficient querying
saleUpdateLogSchema.index({ sale: 1, createdAt: -1 });
saleUpdateLogSchema.index({ parentSale: 1, createdAt: -1 });
saleUpdateLogSchema.index({ childSale: 1 });
saleUpdateLogSchema.index({ branch: 1, createdAt: -1 });
saleUpdateLogSchema.index({ updatedBy: 1, createdAt: -1 });
saleUpdateLogSchema.index({ 'changes.summary.totalValueChange': 1 });
saleUpdateLogSchema.index({ organization: 1, createdAt: -1 });

const SaleUpdateLog = mongoose.model('SaleUpdateLog', saleUpdateLogSchema);
module.exports = SaleUpdateLog;