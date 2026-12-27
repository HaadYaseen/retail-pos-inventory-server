const mongoose = require('mongoose');

const barcodeSchema = new mongoose.Schema(
    {
        variant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Variant',
            required: false
        },
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: false
        },
        barcodeNumber: {
            type: Number,
            required: true,
            validate: {
                validator: (value) => Number.isInteger(value) && value >= 100000 && value <= 999999,
                message: 'Barcode number must be a 6-digit integer'
            }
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
    {
        timestamps: true
    }
);

// Ensure either variant or product is provided, but not both
barcodeSchema.pre('validate', function(next) {
    if (!this.variant && !this.product) {
        return next(new Error('Either variant or product must be provided'));
    }
    if (this.variant && this.product) {
        return next(new Error('Cannot have both variant and product'));
    }
    next();
});

barcodeSchema.index({ variant: 1 });
barcodeSchema.index({ product: 1 });
barcodeSchema.index({ organization: 1, barcodeNumber: 1 }, { unique: true });

const Barcode = mongoose.model('Barcode', barcodeSchema);
module.exports = Barcode;
