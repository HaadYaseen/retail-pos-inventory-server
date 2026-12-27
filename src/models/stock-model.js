const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// rename to stock
const stockSchema = new Schema(
    {
        barcode: { type: Schema.Types.ObjectId, ref: 'Barcode', required: true },
        supplier: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
        purchase: { type: Schema.Types.ObjectId, ref: 'Purchase', default: null },
        parentInitialQuantity: { type: Number, required: true, },
        quantity: { type: Number, required: true, min: [0, 'Quantity must be at least 0'] },
        price: { type: Number, min: 0, required: true },
        pricePerUnit: { type: Number, min: 0, required: true },
        // Location tracking
        locationType: {
            type: String,
            enum: ['warehouse', 'branch'],
            required: true
        },
        location: {
            type: Schema.Types.ObjectId,
            required: true,
            refPath: 'locationType'
        },

        // Dates
        purchaseDate: { type: Date, default: Date.now },
        addedAt: { type: Date, default: Date.now },
        dueDate: { type: Date, default: null },
        // for transfer
        isParentStock: { type: Boolean, default: false },
        parentStock: { type: Schema.Types.ObjectId, ref: 'Stock', default: null },
        transferedQuantity: { type: Number, default: 0 },
        transferedDate: { type: Date, default: null },
        transferedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        transferReason: { type: String, maxLength: 500, default: null },
        receivedFromType: {
            type: String,
            enum: ['warehouse', 'branch'],
            default: null
        },
        receivedFrom: {
            type: Schema.Types.ObjectId,
            refPath: 'receivedFromType',
            default: null
        },
        notes: { type: String, maxLength: 500, default: null },
        returnNotes: { type: String, maxLength: 500, default: null },
        returnDate: { type: Date, default: null },

        returnedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        returnedReason: { type: String, maxLength: 500, default: null },
        purchaseReturn: { type: Schema.Types.ObjectId, ref: 'PurchaseReturn', default: null },

        // Audit fields
        addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        organization: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },

        isDeleted: { type: Boolean, default: false },
        deletedAt: { type: Date, default: null },
        deletedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Virtual for calculated price per unit
stockSchema.virtual('calculatedPricePerUnit').get(function () {
    if (this.pricePerUnit && this.pricePerUnit > 0) return this.pricePerUnit;
    if (this.price && this.quantity) return this.price / this.quantity;
    return 0;
});



// Virtual for available quantity for transfer
stockSchema.virtual('availableForTransfer').get(function () {
    if (this.isParentStock) {
        return this.quantity - this.transferedQuantity;
    }
    return this.quantity;
});


// Indexes for better performance
stockSchema.index({ organization: 1, locationType: 1, location: 1 });
stockSchema.index({ organization: 1, barcode: 1 });
stockSchema.index({ parentStock: 1 });
stockSchema.index({ isParentStock: 1 });

// Pre-save validation
stockSchema.pre('save', function(next) {
    // Ensure child stocks have a parent
    if (!this.isParentStock && !this.parentStock) {
        return next(new Error('Child stocks must have a parent stock reference'));
    }

    // Ensure parent stocks don't have a parent
    if (this.isParentStock && this.parentStock) {
        return next(new Error('Parent stocks cannot have a parent stock reference'));
    }

    // Validate transfer fields
    if (this.transferedQuantity > this.quantity) {
        return next(new Error('Transferred quantity cannot exceed current quantity'));
    }

    next();
});

module.exports = mongoose.model('Stock', stockSchema);