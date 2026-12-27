const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const inventoryPaymentSchema = new mongoose.Schema({
    type: {
        type: String,
        required: true,
        enum: ['payment', 'receipt'],
        default: 'payment'
    },
    purchase: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Purchase',
        required: false
    },
    supplier: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Supplier',
        required: false
    },
    stock: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Stock',
        required: false
    },
    quantity: {
        type: Number,
        required: true,
        min: 0
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    paymentNumber: {
        type: Number,
        default: 1
    },
    paidAmount: {
        type: Number,
        required: true,
        min: 0
    },
    cashAmount: {
        type: Number,
        min: 0,
        default: 0
    },
    digitalAmount: {
        type: Number,
        min: 0,
        default: 0
    },
    appliedCredits: [{
        type: [mongoose.Schema.Types.ObjectId],
        ref: 'AppliedCredit',
        required: false
    }],
    stockReturn: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PurchaseReturn',
        required: false
    },
    paymentMethod: {
        type: String,
        enum: Object.values(CONSTANT_ENUM.PAYMENT_METHODS),
        default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
    },
    digitalTransactionId:{
        type: String,
        maxLength: 500,
        default: ''
    },
    paymentMethodDetails:{
        type: String,
        maxLength: 500,
        default: ''
    },
    media:{
        type: String,
        maxLength: 500,
        default: ''
    },
    notes: {
        type: String,
        maxLength: 500,
        default: ''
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

// Get installments for a purchase (sorted by paymentNumber)
inventoryPaymentSchema.index({ organization: 1, purchase: 1, paymentNumber: 1, stock: 1 }, { unique: true });

// Supplier-specific lookups
inventoryPaymentSchema.index({ organization: 1, supplier: 1, createdAt: -1, stock: 1 });

// For chronological reports
inventoryPaymentSchema.index({ organization: 1, createdAt: -1, stock: 1 });

// Pre-save middleware to generate payment number
inventoryPaymentSchema.pre('save', async function(next) {
    if (this.isNew && !this.paymentNumber) {
        const count = await this.constructor.countDocuments({
            organization: this.organization,
            stock: this.stock
        });
        this.paymentNumber = `PY-${String(count + 1).padStart(6, '0')}`;
    }
    next();
});

module.exports = mongoose.model('InventoryPayment', inventoryPaymentSchema);