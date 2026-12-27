const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        name: {
            type: String,
            required: true,
            maxLength: 100
        },
        phone: {
            type: String,
            required: false,
            maxLength: 15,
            set: function (value) {
                if (!value || value.trim() === '') {
                    return undefined;
                }
                return value.trim();
            }
        },
        isFavCustomer: {
            type: Boolean,
            default: false
        },
        /**
         * Signed opening balance:
         * +ve => customer owes us
         * -ve => we owe customer
         */
        openingBalance: {
            type: Number,
            default: 0
        },
        /**
         * Effective date for opening balance in ledgers.
         * If edited later, business rule keeps this as customer created date.
         */
        openingBalanceDate: {
            type: Date,
            default: Date.now
        },
        /** Once true, opening balance cannot be changed via API. */
        openingBalanceFinalized: {
            type: Boolean,
            default: false
        },
        /** Amount of +opening balance settled by customer payments toward opening (not sale-linked). */
        openingBalancePaidDown: {
            type: Number,
            default: 0,
            min: 0
        },
        /** Amount of |negative opening| settled by payouts to customer (shop paying customer credit). */
        openingBalanceCreditSettled: {
            type: Number,
            default: 0,
            min: 0
        },
        // Debt tracking fields
        totalDebt: {
            type: Number,
            default: 0
        },
        totalPaidDebt: {
            type: Number,
            default: 0
        },
        totalOutstandingDebt: {
            type: Number,
            default: 0
        },
        // Credit tracking fields
        totalAvailableCredit: {
            type: Number,
            default: 0
        },
        totalAppliedCredit: {
            type: Number,
            default: 0
        },
        // we have a virtual field
        // purchases: [{
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: 'Sale',
        //     required: false
        // }],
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
        // email: {
        //     type: String,
        //     required: false,
        //     maxLength: 100
        // }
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
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

customerSchema.virtual('sales', {
    ref: 'Sale',
    localField: '_id',
    foreignField: 'customer'
});

customerSchema.virtual('credits', {
    ref: 'CustomerCredit',
    localField: '_id',
    foreignField: 'customer'
});

customerSchema.virtual('debts', {
    ref: 'CustomerDebt',
    localField: '_id',
    foreignField: 'customer'
});

// Method to update customer financial summary
customerSchema.methods.updateFinancialSummary = async function (session = null) {
    const CustomerCredit = require('./customer-credit-model');
    const CustomerDebt = require('./customer-debt-model');

    // Calculate credit totals
    const credits = await CustomerCredit.find({
        customer: this._id,
        organization: this.organization,
        isDeleted: false
    }).session(session);

    this.totalAvailableCredit = credits.filter((credit) => credit.status === 'available').reduce((sum, credit) => sum + credit.remainingCredit, 0);

    this.totalAppliedCredit = credits.filter((credit) => credit.status === 'applied').reduce((sum, credit) => sum + credit.appliedAmount, 0);

    // Calculate debt totals
    const debts = await CustomerDebt.find({
        customer: this._id,
        organization: this.organization,
        isDeleted: false
    }).session(session);

    this.totalDebt = debts.reduce((sum, debt) => sum + debt.debtAmount, 0);
    this.totalPaidDebt = debts.reduce((sum, debt) => sum + debt.paidAmount, 0);
    this.totalOutstandingDebt = debts.reduce((sum, debt) => sum + debt.getTotalDebt(), 0);

    return this.save({ session });
};

// Create organization-scoped compound indexes for uniqueness
customerSchema.index(
    { organization: 1, phone: 1 },
    {
        unique: true,
        sparse: true,
        partialFilterExpression: { phone: { $exists: true, $nin: [null, ''] } }
    }
);

const Customer = mongoose.model('Customer', customerSchema);
module.exports = Customer;
