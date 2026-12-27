const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const saleLineSchema = new mongoose.Schema(
    {
        _id: false,
        variant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Variant',
            required: true
        },
        quantity: {
            type: Number,
            required: true,
            min: 1
        },
        price: {
            type: Number,
            required: true,
            min: 0
        },
        discount: {
            type: Number,
            min: 0,
            default: 0
        },
        total: {
            type: Number,
            required: true,
            min: 0
        },
        stock: [{
            stockId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Stock',
                required: true
            },
            quantity: {
                type: Number,
                required: true,
                min: 1
            }
        }]

    }
);

const saleSchema = new mongoose.Schema(
    {
        customSaleId: {
            type: String,
            required: true,
            unique: true,
            maxLength: 8
        },
        branch: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Branch',
            required: false
        },
        warehouse: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Warehouse',
            required: false
        },
        salesman: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Salesman',
            required: true
        },
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Customer',
            required: true
        },
        isParentSale: {
            type: Boolean,
            default: false
        },
        parentSale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Sale',
            required: false
        },
        paymentStatus: { type: String, enum: Object.values(CONSTANT_ENUM.PAYMENT_STATUS), default: CONSTANT_ENUM.PAYMENT_STATUS.UNPAID },
        saleLines: [saleLineSchema],
        subTotal: {
            type: Number,
            min: 0,
            default: 0
        },
        discount: {
            type: Number,
            min: 0,
            default: 0
        },        
        favExtraDiscount: {
            type: Number,
            min: 0,
            default: 0
        },
        gstEnabled: {
            type: Boolean,
            default: true
        },
        gstPercentage: {
            type: Number,
            min: 0,
            max: 100,
            default: 0
        },
        gstAmount: {
            type: Number,
            min: 0,
            default: 0
        },
        /** Extra invoice lines (delivery, fees, etc.) — amounts added before GST */
        otherCharges: [
            {
                _id: false,
                name: { type: String, required: true, trim: true, maxLength: 120 },
                amount: { type: Number, required: true, min: 0 }
            }
        ],
        grandTotal: {
            type: Number,
            min: 0,
            default: 0
        },
        customerPayment: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'CustomerPayment',
            required: false
        }],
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
        },
        createCredit: {
            type: Boolean,
            default: false
        },
        totalPaidAmount: { type: Number, default: 0, min: 0 },
        lastPaymentDate: { type: Date, default: null },
        dueDate: { type: Date },
        isOverdue: { type: Boolean, default: false }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Index already defined in schema field definition

// Add virtual field for backward compatibility
saleSchema.virtual('saleDate').get(function() {
    return this.createdAt;
});

const Sale = mongoose.model('Sale', saleSchema);
module.exports = Sale;
