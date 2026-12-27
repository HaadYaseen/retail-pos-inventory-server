const mongoose = require('mongoose');

const agentMessageSchema = new mongoose.Schema(
    {
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'AgentConversation',
            required: true
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true
        },
        role: {
            type: String,
            enum: ['user', 'assistant', 'system'],
            required: true
        },
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: 8000
        },
        meta: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        }
    },
    {
        timestamps: true
    }
);

agentMessageSchema.index({ conversation: 1, createdAt: 1 });
agentMessageSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('AgentMessage', agentMessageSchema);
