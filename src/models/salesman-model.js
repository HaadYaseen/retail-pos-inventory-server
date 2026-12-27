const mongoose = require('mongoose');

const salesmanSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            maxLength: 100
        },
        phone: {
            type: String,
            required: false,
            maxLength: 15,
            set: function (value) {
                if (!value || value.trim() === '') {
                    return undefined;
                }
                return value.trim();
            }
        },
        // email: {
        //     type: String,
        //     maxLength: 100
        // },
        branch: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Branch',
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
    { timestamps: true }
);

// Create organization-scoped compound indexes for uniqueness
salesmanSchema.index(
    { organization: 1, phone: 1 },
    {
        unique: true,
        sparse: true,
        partialFilterExpression: { phone: { $exists: true, $nin: [null, ''] } }
    }
);

const Salesman = mongoose.model('Salesman', salesmanSchema);
module.exports = Salesman;
