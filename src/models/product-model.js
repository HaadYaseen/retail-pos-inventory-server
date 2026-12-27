const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            maxLength: 150
        },
        description: {
            type: String,
            required: false
        },
        categories: {
            type: [mongoose.Schema.Types.ObjectId],
            ref: 'Category',
            required: false
        },
        subcategories: {
            type: [mongoose.Schema.Types.ObjectId],
            ref: 'Subcategory',
            required: false
        },
        // New fields for standalone products
        isStandalone: {
            type: Boolean,
            default: false
        },
        // Standalone product fields (same as variant schema)
        size: {
            type: String,
            maxLength: 100
        },
        design: {
            type: String,
            maxLength: 100
        },
        unit: {
            type: String,
            enum: ['mm', 'cm', 'inches', 'ft', 'm'],
            default: 'cm'
        },
        length: Number,
        purchasePrice: {
            type: Number,
            min: 0
        },
        salePrice: {
            type: Number,
            min: 0
        },
        colour: {
            type: String,
            maxLength: 100
        },
        material: {
            type: String,
            maxLength: 100
        },
        media: [String], // Optional media for standalone products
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
        },
        // Stock management setting
        stockSetting: {
            type: String,
            enum: ['fifo', 'lifo', 'avg'],
            default: 'fifo'
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

productSchema.virtual('variants', {
    ref: 'Variant',
    localField: '_id',
    foreignField: 'product'
});

// Virtual field for barcode (for standalone products)
productSchema.virtual('barcode', {
    ref: 'Barcode',
    localField: '_id',
    foreignField: 'product',
    justOne: true
});

productSchema.index({ categories: 1 });
productSchema.index({ subcategories: 1 });
productSchema.index({ isStandalone: 1 }); // Index for standalone products

const Product = mongoose.model('Product', productSchema);
module.exports = Product;
