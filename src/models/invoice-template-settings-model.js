const mongoose = require('mongoose');

const invoiceTemplateSettingsSchema = new mongoose.Schema(
    {
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
            unique: true
        },
        titleText: { type: String, trim: true, default: '' },
        businessDisplayName: { type: String, trim: true, default: '' },
        receiptNoLabel: { type: String, trim: true, default: '' },
        dateLabel: { type: String, trim: true, default: '' },
        customerLabel: { type: String, trim: true, default: '' },
        phoneLabel: { type: String, trim: true, default: '' },
        deliveryChallanFootnote: { type: String, trim: true, default: '' },
        invoiceClosingLine1: { type: String, trim: true, default: '' },
        invoiceClosingLine2: { type: String, trim: true, default: '' },
        invoiceTermsHeading: { type: String, trim: true, default: '' },
        invoiceTermsText: { type: String, trim: true, default: '' },
        updatedBy: {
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

const InvoiceTemplateSettings = mongoose.model('InvoiceTemplateSettings', invoiceTemplateSettingsSchema);
module.exports = InvoiceTemplateSettings;
