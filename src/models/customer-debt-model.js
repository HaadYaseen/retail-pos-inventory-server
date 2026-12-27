const mongoose = require('mongoose');

const customerDebtSchema = new mongoose.Schema({
    // Debt amount details
    debtAmount: {
        type: Number,
        required: true,
        min: 0
    },
    remainingDebt: {
        type: Number,
        default: 0,
        min: 0
    },
    paidAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    
    // Source of debt (sale that created it)
    sourceSale: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sale',
        required: true
    },
    
    // Customer payment that created this debt (if any)
    sourcePayment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerPayment',
        required: false
    },
    
    // Status management
    status: {
        type: String,
        enum: ['outstanding', 'partiallyPaid', 'paid'],
        default: 'outstanding'
    },
    
    // Customer reference
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: true
    },
    
    // Due date for debt
    dueDate: {
        type: Date,
        required: false
    },
    
    // Audit fields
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

// Pre-save middleware to set remaining debt
customerDebtSchema.pre('save', function(next) {
    if (this.isNew) {
        this.remainingDebt = this.debtAmount;
    }
    
    next();
});

// Method to pay debt
customerDebtSchema.methods.payDebt = async function(amountToPay) {
    if (this.status === 'paid') {
        throw new Error('Debt is already paid');
    }
    
    if (amountToPay > this.remainingDebt) {
        throw new Error('Payment amount exceeds remaining debt');
    }
    
    this.remainingDebt -= amountToPay;
    this.paidAmount += amountToPay;
    
    // Update status
    if (this.remainingDebt === 0) {
        this.status = 'paid';
    } else if (this.paidAmount > 0) {
        this.status = 'partiallyPaid';
    }
    
    return this.save();
};

// Method to get total debt amount
customerDebtSchema.methods.getTotalDebt = function() {
    return this.remainingDebt;
};

// Indexes for better query performance
customerDebtSchema.index({ customer: 1, status: 1 });
customerDebtSchema.index({ organization: 1, customer: 1 });
customerDebtSchema.index({ sourceSale: 1 });
customerDebtSchema.index({ organization: 1, status: 1 });
customerDebtSchema.index({ dueDate: 1 });
customerDebtSchema.index({ createdAt: -1 });
customerDebtSchema.index({ organization: 1, dueDate: 1 });

const CustomerDebt = mongoose.model('CustomerDebt', customerDebtSchema);
module.exports = CustomerDebt;
