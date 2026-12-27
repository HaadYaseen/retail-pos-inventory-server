const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const supplierSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            maxLength: 100
        },
        companyName: {
            type: String,
            required: false,
            maxLength: 150
        },
        phone: {
            type: String,
            required: false,
            maxLength: 15
        },
        email: {
            type: String,
            required: false,
            maxLength: 100,
            lowercase: true
        },
        address: {
            street: {
                type: String,
                maxLength: 200
            },
            city: {
                type: String,
                maxLength: 50
            },
            state: {
                type: String,
                maxLength: 50
            },
            country: {
                type: String,
                maxLength: 50,
                default: 'Pakistan'
            },
            postalCode: {
                type: String,
                maxLength: 10
            }
        },
        contactPerson: {
            name: {
                type: String,
                maxLength: 100
            },
            phone: {
                type: String,
                maxLength: 15
            },
            email: {
                type: String,
                maxLength: 100,
                lowercase: true
            }
        },
        // Business Information
        businessType: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.SUPPLIER_BUSINESS_TYPE),
            default: CONSTANT_ENUM.SUPPLIER_BUSINESS_TYPE.OTHER
        },
        taxNumber: {
            type: String,
            maxLength: 50
        },
        ntnNumber: {
            type: String,
            maxLength: 50
        },
        strnNumber: {
            type: String,
            maxLength: 50
        },
        // Financial Information
        creditLimit: {
            type: Number,
            min: 0,
            default: 0
        },
        /**
         * Signed opening balance:
         * +ve => we owe supplier
         * -ve => supplier owes us
         */
        openingBalance: {
            type: Number,
            default: 0
        },
        openingBalanceDate: {
            type: Date,
            default: Date.now
        },
        openingBalanceFinalized: {
            type: Boolean,
            default: false
        },
        /** +opening balance: cumulative amount paid to supplier toward opening payable. */
        openingBalancePaidDown: {
            type: Number,
            default: 0,
            min: 0
        },
        /** Negative opening: cumulative amount received from supplier (they pay us). */
        openingBalanceCreditSettled: {
            type: Number,
            default: 0,
            min: 0
        },
        paymentTerms: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.SUPPLIER_PAYMENT_TERMS),
            default: CONSTANT_ENUM.SUPPLIER_PAYMENT_TERMS.CASH
        },
        // Status and Preferences
        isActive: {
            type: Boolean,
            default: true
        },
        isPreferred: {
            type: Boolean,
            default: false
        },
        rating: {
            type: Number,
            min: 1,
            max: 5,
            default: 3
        },
        notes: {
            type: String,
            maxLength: 500
        },
        // Categories of products they supply
        productCategories: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Category'
            }
        ],
        // Bank Information
        bankDetails: {
            bankName: {
                type: String,
                maxLength: 100
            },
            accountNumber: {
                type: String,
                maxLength: 50
            },
            accountTitle: {
                type: String,
                maxLength: 100
            },
            iban: {
                type: String,
                maxLength: 50
            }
        },
        // Social Media/Website
        website: {
            type: String,
            maxLength: 200
        },
        socialMedia: {
            facebook: {
                type: String,
                maxLength: 200
            },
            instagram: {
                type: String,
                maxLength: 200
            },
            linkedin: {
                type: String,
                maxLength: 200
            }
        },
        // System Fields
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
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Virtual for purchases
supplierSchema.virtual('purchases', {
    ref: 'Purchase',
    localField: '_id',
    foreignField: 'supplier'
});

// Virtual for purchase returns
supplierSchema.virtual('purchaseReturns', {
    ref: 'PurchaseReturn',
    localField: '_id',
    foreignField: 'supplier'
});

// Virtual for payments
supplierSchema.virtual('payments', {
    ref: 'Payment',
    localField: '_id',
    foreignField: 'supplier'
});

// Indexes for better query performance
supplierSchema.index({ name: 1 });
supplierSchema.index({ isActive: 1 });
supplierSchema.index({ isPreferred: 1 });
supplierSchema.index({ organization: 1 });
supplierSchema.index({ productCategories: 1 });

// Query indexes only — uniqueness enforced in controller when phone/email are provided
supplierSchema.index({ organization: 1, phone: 1 });
supplierSchema.index({ organization: 1, email: 1 });

const Supplier = mongoose.model('Supplier', supplierSchema);
module.exports = Supplier;
