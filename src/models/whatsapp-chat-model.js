const mongoose = require('mongoose');

const whatsappChatSchema = new mongoose.Schema(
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
            trim: true
        },
        name: {
            type: String,
            default: ''
        },
        lastMessagePreview: {
            type: String,
            default: ''
        },
        lastMessageAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

whatsappChatSchema.index({ connection: 1, chatJid: 1 }, { unique: true });
whatsappChatSchema.index({ organization: 1, lastMessageAt: -1 });

module.exports = mongoose.models.WhatsAppChat || mongoose.model('WhatsAppChat', whatsappChatSchema);
