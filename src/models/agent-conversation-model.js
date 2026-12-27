const mongoose = require('mongoose');

const agentConversationSchema = new mongoose.Schema(
    {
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
        title: {
            type: String,
            trim: true,
            default: 'New Chat'
        },
        channel: {
            type: String,
            enum: ['web', 'whatsapp'],
            default: 'web',
            index: true
        },
        whatsapp: {
            connection: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'WhatsAppConnection'
            },
            chatJid: {
                type: String,
                trim: true
            }
        },
        isArchived: {
            type: Boolean,
            default: false
        },
        lastMessageAt: {
            type: Date,
            default: Date.now
        },
        uiState: {
            embeddedPath: {
                type: String,
                trim: true,
                default: ''
            },
            embeddedFilters: {
                type: mongoose.Schema.Types.Mixed,
                default: {}
            }
        }
    },
    {
        timestamps: true
    }
);

agentConversationSchema.index({ user: 1, createdAt: -1 });
agentConversationSchema.index({ organization: 1, lastMessageAt: -1 });
agentConversationSchema.index(
    { organization: 1, channel: 1, 'whatsapp.connection': 1, 'whatsapp.chatJid': 1 },
    {
        unique: true,
        partialFilterExpression: {
            channel: 'whatsapp',
            'whatsapp.connection': { $exists: true },
            'whatsapp.chatJid': { $exists: true }
        }
    }
);

module.exports = mongoose.model('AgentConversation', agentConversationSchema);
