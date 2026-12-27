const mongoose = require('mongoose');
const { PERMISSION_SCOPES } = require('../utils/common');

const systemRolesSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },
        permissions: {
            type: [String],
            enum: [...Object.values(PERMISSION_SCOPES), 'User'],
            default: []
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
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

// Index for efficient queries
systemRolesSchema.index({ organization: 1, isDeleted: 1 });
systemRolesSchema.index({ name: 1, organization: 1 }, { unique: true });

module.exports = mongoose.model('SystemRoles', systemRolesSchema);
