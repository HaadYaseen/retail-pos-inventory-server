const mongoose = require('mongoose');
// const CONSTANT_ENUM = require('../helpers/constant-enums');

const appliedCreditSchema = new mongoose.Schema({
    // balance credit after the transaction  
    creditAmount: {
        type: Number,
        required: true,
        min: 0
    },
    // The original purchase that created the credit (return scenario)
    purchase: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Purchase',
        required: true
    },
    // The return that generated the credit (if applicable)
    return: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PurchaseReturn',
        required: false
    },
    // The purchase where credit is being applied
    appliedToPurchase: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Purchase',
        required: false
    },    
    // Add remaining credit amount for partial applications
    remainingCredit: {
        type: Number,
        default: 0,
        min: 0
    },
    // Add applied amount for this specific application
    appliedAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    cashedAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    cashedAt: {
        type: Date,
        default: null
    },
    cashedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    cashedNotes: {
        type: String,
        maxLength: 500,
        default: ''
    },
    // Payment transaction (if credit was converted to cash)
    paymentTransaction: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InventoryPayment',
        required: false
    },
    // Supplier involved in the credit transaction
    supplier: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Supplier',
        required: true
    },
    // Current status of the credit
    status: {
        type: String,
        enum: ['available', 'applied', 'cashed', 'partiallyApplied', 'partiallyCashed'],
        default: 'available'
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

// Pre-save middleware to set remaining credit
appliedCreditSchema.pre('save', function(next) {
    if (this.isNew) {
        this.remainingCredit = this.creditAmount;
    }
    next();
});

// Method to apply credit to a purchase
appliedCreditSchema.methods.applyToPurchase = async function(purchaseId, amountToApply) {
    if (this.status === 'applied' || this.status === 'cashed') {
        throw new Error('Credit is not available for application');
    }
    
    if (amountToApply > this.remainingCredit) {
        throw new Error('Insufficient credit available');
    }
    
    this.appliedAmount += amountToApply;
    this.remainingCredit = this.creditAmount - this.appliedAmount;
    this.appliedToPurchase = purchaseId;
    
    if (this.remainingCredit === 0) {
        this.status = 'applied';
    } else {
        this.status = 'partiallyApplied';
    }
    
    return this.save();
};

// Method to get available credit amount
appliedCreditSchema.methods.getAvailableAmount = function() {
    return this.remainingCredit;
};

// Indexes for better query performance
appliedCreditSchema.index({ organization: 1, supplier: 1 });
appliedCreditSchema.index({ organization: 1, status: 1 });
appliedCreditSchema.index({ organization: 1, sourcePurchase: 1 });
appliedCreditSchema.index({ organization: 1, appliedToPurchase: 1 });

const AppliedCredit = mongoose.model('AppliedCredit', appliedCreditSchema);
module.exports = AppliedCredit;