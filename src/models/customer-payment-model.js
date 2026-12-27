const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const customerPaymentSchema = new mongoose.Schema(
    {
        paymentStatus: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.PAYMENT_STATUS),
            default: CONSTANT_ENUM.PAYMENT_STATUS.UNPAID
        },
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Customer',
            required: true
        },
        sale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Sale',
            required: true
        },
        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },
        paidAmount: {
            type: Number,
            required: true,
            min: 0
        },
        amountLeft: {
            type: Number,
            required: true,
            min: 0
        },
        credit: {
            type: Number,
            default: 0,
            min: 0
        },
        paymentMethod: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.PAYMENT_METHODS),
            default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
        },
        transactionId: {
            type: String,
            maxLength: 500,
            default: ''
        },
        paymentMethodDetails: {
            type: String,
            maxLength: 500,
            default: ''
        },
        media: {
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
        },
        paymentCount: {
            type: Number,
            default: 0,
            min: 0
        },
        /** Per-payment ledger (create sale + each installment). Sums should match paidAmount when possible. */
        installments: [
            {
                _id: false,
                amount: { type: Number, required: true, min: 0 },
                cashAmount: { type: Number, default: 0, min: 0 },
                digitalAmount: { type: Number, default: 0, min: 0 },
                paymentMethod: {
                    type: String,
                    enum: [...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)],
                    default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
                },
                digitalPaymentMethod: { type: String, maxLength: 200, default: '' },
                transactionId: { type: String, maxLength: 500, default: '' },
                media: { type: String, maxLength: 500, default: '' },
                notes: { type: String, maxLength: 500, default: '' },
                addedBy: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: 'User',
                    required: false
                },
                createdAt: { type: Date, default: Date.now }
            }
        ],
        /** Cash/digital payouts to the customer (e.g. after a return) — does not reduce installments totals. */
        refundsToCustomer: [
            {
                _id: false,
                amount: { type: Number, required: true, min: 0 },
                cashAmount: { type: Number, default: 0, min: 0 },
                digitalAmount: { type: Number, default: 0, min: 0 },
                paymentMethod: {
                    type: String,
                    enum: [...Object.values(CONSTANT_ENUM.PAYMENT_METHODS)],
                    default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
                },
                digitalPaymentMethod: { type: String, maxLength: 200, default: '' },
                transactionId: { type: String, maxLength: 500, default: '' },
                media: { type: String, maxLength: 500, default: '' },
                notes: { type: String, maxLength: 500, default: '' },
                addedBy: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: 'User',
                    required: false
                },
                createdAt: { type: Date, default: Date.now }
            }
        ]
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Add performance indexes
customerPaymentSchema.index({ customer: 1 });
customerPaymentSchema.index({ sale: 1 });
customerPaymentSchema.index({ organization: 1 });
customerPaymentSchema.index({ paymentStatus: 1 });
customerPaymentSchema.index({ createdAt: -1 });
customerPaymentSchema.index({ organization: 1, paymentStatus: 1 });
customerPaymentSchema.index({ customer: 1, createdAt: -1 });
customerPaymentSchema.index({ sale: 1, organization: 1 }, { unique: true });

module.exports = mongoose.model('CustomerPayment', customerPaymentSchema);