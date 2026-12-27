const mongoose = require('mongoose');

const agentPdfExportSchema = new mongoose.Schema(
    {
        token: {
            type: String,
            required: true,
            unique: true,
            index: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
            index: true
        },
        title: {
            type: String,
            default: 'Report',
            trim: true,
            maxlength: 200
        },
        userQuery: {
            type: String,
            default: '',
            trim: true,
            maxlength: 2000
        },
        payload: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        actionId: {
            type: String,
            default: ''
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

agentPdfExportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AgentPdfExport', agentPdfExportSchema);
