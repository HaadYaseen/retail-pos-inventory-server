const mongoose = require('mongoose');

const whatsAppAuthKeySchema = new mongoose.Schema(
    {
        name: { type: String, required: true, unique: true, index: true },
        encryptedPayload: { type: String, required: true }
    },
    { timestamps: true }
);

module.exports = mongoose.models.WhatsAppAuthKey || mongoose.model('WhatsAppAuthKey', whatsAppAuthKeySchema);
