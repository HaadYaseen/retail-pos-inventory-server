const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const expenseSchema = new mongoose.Schema(
    {
        entityType: {
            type: String,
            required: true,
            enum: ['Branch', 'Warehouse', 'General']
        },
        entity: {
            type: mongoose.Schema.Types.ObjectId,
            required: function () {
                // Entity is required only if entityType is not 'General'
                return this.entityType !== 'General';
            },
            ref: function () {
                // Only set ref if entityType is not 'General'
                if (this.entityType === 'Branch') return 'Branch';
                if (this.entityType === 'Warehouse') return 'Warehouse';
                return undefined; // No ref for General
            }
        },
        amount: {
            type: Number,
            required: true,
            min: 0
        },
        paymentMethod: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.PAYMENT_METHODS),
            default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
        },
        cashAmount: {
            type: Number,
            default: 0,
            min: 0
        },
        digitalAmount: {
            type: Number,
            default: 0,
            min: 0
        },
        digitalPaymentMethod: {
            type: String,
            default: '',
            maxLength: 200
        },
        transactionId: {
            type: String,
            default: '',
            maxLength: 500
        },
        category: {
            type: String,
            required: true
        },
        proofImage: String,
        expenseDate: {
            type: Date,
            required: true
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
    { timestamps: true }
);

const Expense = mongoose.model('Expense', expenseSchema);
module.exports = Expense;
