const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const OPENING_SETTLEMENT_FLOW = {
    CUSTOMER_RECEIVE_OPENING_DEBT: 'customer_receive_opening_debt',
    CUSTOMER_PAYOUT_OPENING_CREDIT: 'customer_payout_opening_credit',
    SUPPLIER_PAY_OPENING_DEBT: 'supplier_pay_opening_debt',
    SUPPLIER_RECEIVE_OPENING_CREDIT: 'supplier_receive_opening_credit'
};

const openingBalanceSettlementSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Customer',
            sparse: true
        },
        supplier: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Supplier',
            sparse: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true
        },
        amount: {
            type: Number,
            required: true,
            min: 0
        },
        flow: {
            type: String,
            enum: Object.values(OPENING_SETTLEMENT_FLOW),
            required: true
        },
        paymentMethod: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.PAYMENT_METHODS),
            default: CONSTANT_ENUM.PAYMENT_METHODS.CASH
        },
        cashAmount: { type: Number, default: 0, min: 0 },
        digitalAmount: { type: Number, default: 0, min: 0 },
        digitalTransactionId: { type: String, default: '', maxLength: 500 },
        paymentMethodDetails: { type: String, default: '', maxLength: 500 },
        media: { type: String, default: '', maxLength: 500 },
        notes: { type: String, default: '', maxLength: 500 },
        addedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        isDeleted: { type: Boolean, default: false }
    },
    { timestamps: true }
);

openingBalanceSettlementSchema.index({ organization: 1, customer: 1, createdAt: -1 });
openingBalanceSettlementSchema.index({ organization: 1, supplier: 1, createdAt: -1 });

const OpeningBalanceSettlement = mongoose.model('OpeningBalanceSettlement', openingBalanceSettlementSchema);

module.exports = { OpeningBalanceSettlement, OPENING_SETTLEMENT_FLOW };
