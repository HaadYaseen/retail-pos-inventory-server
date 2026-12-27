const mongoose = require('mongoose');

const warehouseSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            maxLength: 100
        },
        location: {
            type: String,
            required: false
        },
        contact: {
            type: String,
            required: false,
            maxLength: 15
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

warehouseSchema.virtual('expenses', {
    ref: 'Expense',
    localField: '_id',
    foreignField: 'entity',
    match: { entityType: 'Warehouse' }
});

warehouseSchema.virtual('transfers', {
    ref: 'Transfer',
    localField: '_id',
    foreignField: 'warehouse'
});

const Warehouse = mongoose.model('Warehouse', warehouseSchema);
module.exports = Warehouse;
