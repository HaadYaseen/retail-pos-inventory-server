const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const organizationSchema = new mongoose.Schema(
    {
        organizationId: {
            type: String,
            default: uuidv4
        },
        organizationName: {
            type: String,
            required: true,
            trim: true
        },
        organizationAddress: {
            type: String,
            trim: true
        },
        organizationPhoneNumber: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
            partialFilterExpression: {
                organizationPhoneNumber: {
                    $type: 'string',
                    $ne: '',
                    $exists: true
                }
            }
        },
        organizationEmail: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
            partialFilterExpression: {
                organizationEmail: {
                    $type: 'string',
                    $ne: '',
                    $exists: true
                }
            }
        },
        isActive: {
            type: Boolean,
            default: true
        },
        organizationLogo: {
            type: String,
            trim: true
        },
        subscriptionType: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.SUBSCRIPTION_TYPE),
            default: CONSTANT_ENUM.SUBSCRIPTION_TYPE.ONE_TIME
        },
        subscriptionPrice: {
            type: Number,
            default: 0
        },
        currency: {
            type: String,
            default: 'PKR'
        },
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
        },
        /** Customer WhatsApp number (digits) org admins use for tests & messaging; lines are provisioned by super_admin. */
        whatsappCustomerPhone: {
            type: String,
            trim: true,
            default: ''
        },
        /** Invoice / delivery challan template text used in print and PDF. */
        invoiceTemplateSettings: {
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
            invoiceTermsText: { type: String, trim: true, default: '' }
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

const Organization = mongoose.model('Organization', organizationSchema);
module.exports = Organization;
