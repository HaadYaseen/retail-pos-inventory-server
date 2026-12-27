const mongoose = require('mongoose');

const taxSchema = new mongoose.Schema(
    {
        taxPercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
            default: 0
        },
        isActive: {
            type: Boolean,
            default: true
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

// One tax record per organization
taxSchema.index({ organization: 1 }, { unique: true });

const Tax = mongoose.model('Tax', taxSchema);
module.exports = Tax; 