const mongoose = require('mongoose');

const variantSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },
        size: {
            type: String,
            maxLength: 100,
            required: false
        },
        design: {
            type: String,
            maxLength: 100,
            required: false
        },
        unit: {
            type: String,
            enum: ['mm', 'cm', 'inches', 'ft', 'm'],
            default: 'cm',
            required: false
        },
        length: {
            type: Number,
            required: false
        },
        width: {
            type: Number,
            required: false
        },
        purchasePrice: {
            type: Number,
            required: true,
            min: 0
        },
        salePrice: {
            type: Number,
            required: true,
            min: 0
        },
        colour: {
            type: String,
            maxLength: 100,
            required: false
        },
        material: {
            type: String,
            maxLength: 100,
            required: false
        },
        media: {
            type: [String],
            required: false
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
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Virtual fields
variantSchema.virtual('saleLines', {
    ref: 'SaleLine',
    localField: '_id',
    foreignField: 'variant'
});

variantSchema.virtual('barcode', {
    ref: 'Barcode',
    localField: '_id',
    foreignField: 'variant', // Changed to lowercase
    justOne: true
});

variantSchema.index({ product: 1 }); // For product-variant queries

const Variant = mongoose.model('Variant', variantSchema);
module.exports = Variant;
