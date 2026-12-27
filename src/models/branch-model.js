const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema(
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

branchSchema.virtual('expenses', {
    ref: 'Expense',
    localField: '_id',
    foreignField: 'entity',
    match: { entityType: 'Branch' }
});

branchSchema.virtual('sales', {
    ref: 'Sale',
    localField: '_id',
    foreignField: 'branch'
});

const Branch = mongoose.model('Branch', branchSchema);
module.exports = Branch;
