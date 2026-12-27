const mongoose = require('mongoose');

const MESSAGE_TYPES = ['text', 'audio', 'image', 'video', 'document', 'other'];
const MESSAGE_CATEGORIES = ['test', 'sent_by_us', 'business'];

const whatsappMessageSchema = new mongoose.Schema(
    {
        connection: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'WhatsAppConnection',
            required: true,
            index: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
            index: true
        },
        chatJid: {
            type: String,
            required: true,
            index: true
        },
        direction: {
            type: String,
            enum: ['in', 'out'],
            required: true
        },
        waMessageId: {
            type: String,
            required: true
        },
        type: {
            type: String,
            enum: MESSAGE_TYPES,
            default: 'text'
        },
        text: {
            type: String,
            default: ''
        },
        mimetype: {
            type: String,
            default: ''
        },
        /** Relative path under media base dir (not exposed directly) */
        mediaRelativePath: {
            type: String,
            default: ''
        },
        /** Public-ish path for optional static serve / proxy */
        mediaPublicPath: {
            type: String,
            default: ''
        },
        durationSeconds: {
            type: Number,
            default: null
        },
        category: {
            type: String,
            enum: MESSAGE_CATEGORIES,
            default: 'business',
            index: true
        },
        rawPayload: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    { timestamps: true }
);

whatsappMessageSchema.index({ connection: 1, chatJid: 1, createdAt: -1 });
whatsappMessageSchema.index({ organization: 1, createdAt: -1 });
whatsappMessageSchema.index({ connection: 1, waMessageId: 1 }, { unique: true });

module.exports = mongoose.models.WhatsAppMessage || mongoose.model('WhatsAppMessage', whatsappMessageSchema);
