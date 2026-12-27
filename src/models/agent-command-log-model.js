const mongoose = require('mongoose');

const agentCommandLogSchema = new mongoose.Schema(
    {
        provider: {
            type: String,
            required: true,
            trim: true
        },
        model: {
            type: String,
            required: true,
            trim: true
        },
        classifierModel: {
            type: String,
            required: false,
            trim: true
        },
        fallbackProvider: {
            type: String,
            required: false,
            trim: true
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: false
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: false
        },
        prompt: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000
        },
        promptAdditional: {
            type: String,
            required: false,
            trim: true,
            maxlength: 12000
        },
        promptFinal: {
            type: String,
            required: false,
            trim: true,
            maxlength: 30000
        },
        promptClassifierAdditional: {
            type: String,
            required: false,
            trim: true,
            maxlength: 12000
        },
        promptClassifierFinal: {
            type: String,
            required: false,
            trim: true,
            maxlength: 30000
        },
        promptStreamAdditional: {
            type: String,
            required: false,
            trim: true,
            maxlength: 12000
        },
        promptStreamFinal: {
            type: String,
            required: false,
            trim: true,
            maxlength: 30000
        },
        currentPath: {
            type: String,
            required: false,
            trim: true,
            maxlength: 500
        },
        commandKind: {
            type: String,
            enum: ['frontend', 'backend', 'clarify'],
            required: true
        },
        intent: {
            type: String,
            required: true,
            trim: true
        },
        requiresConfirmation: {
            type: Boolean,
            default: false
        },
        confirmed: {
            type: Boolean,
            default: false
        },
        status: {
            type: String,
            enum: ['prepared', 'confirmed', 'failed'],
            default: 'prepared'
        },
        traceId: {
            type: String,
            required: false,
            trim: true
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        }
    },
    {
        timestamps: true
    }
);

agentCommandLogSchema.index({ createdAt: -1 });
agentCommandLogSchema.index({ user: 1, createdAt: -1 });
agentCommandLogSchema.index({ provider: 1, createdAt: -1 });

const AgentCommandLog = mongoose.model('AgentCommandLog', agentCommandLogSchema);

module.exports = AgentCommandLog;
