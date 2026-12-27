const mongoose = require('mongoose');

const customerCreditSchema = new mongoose.Schema({
    // Credit amount details
    creditAmount: {
        type: Number,
        required: true,
        min: 0
    },
    remainingCredit: {
        type: Number,
        default: 0,
        min: 0
    },
    appliedAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    
    // Source of credit (sale that created it)
    sourceSale: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sale',
        required: true
    },
    
    // Customer payment that created this credit
    sourcePayment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerPayment',
        required: true
    },
    
    // Sale where credit is being applied (if any)
    appliedToSale: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sale',
        required: false
    },
    
    // Status management
    status: {
        type: String,
        enum: ['available', 'applied', 'partiallyApplied'],
        default: 'available'
    },
    
    // Customer reference
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: true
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

// Pre-save middleware to set remaining credit
customerCreditSchema.pre('save', function(next) {
    if (this.isNew) {
        this.remainingCredit = this.creditAmount;
    }
    next();
});

// Method to apply credit to a sale
customerCreditSchema.methods.applyToSale = async function(saleId, amountToApply) {
    if (this.status === 'applied') {
        throw new Error('Credit is not available for application');
    }
    
    if (amountToApply > this.remainingCredit) {
        throw new Error('Insufficient credit available');
    }
    
    this.appliedAmount += amountToApply;
    this.remainingCredit = this.creditAmount - this.appliedAmount;
    this.appliedToSale = saleId;
    
    if (this.remainingCredit === 0) {
        this.status = 'applied';
    } else {
        this.status = 'partiallyApplied';
    }
    
    return this.save();
};

// Method to get available credit amount
customerCreditSchema.methods.getAvailableAmount = function() {
    return this.remainingCredit;
};

// Indexes for better query performance
customerCreditSchema.index({ customer: 1, status: 1 });
customerCreditSchema.index({ organization: 1, customer: 1 });
customerCreditSchema.index({ sourceSale: 1 });
customerCreditSchema.index({ appliedToSale: 1 });
customerCreditSchema.index({ organization: 1, status: 1 });
customerCreditSchema.index({ createdAt: -1 });

const CustomerCredit = mongoose.model('CustomerCredit', customerCreditSchema);
module.exports = CustomerCredit;
