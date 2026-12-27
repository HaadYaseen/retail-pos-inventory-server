const mongoose = require('mongoose');

const STATUS = ['disconnected', 'qr_pending', 'connecting', 'connected', 'logged_out', 'error'];

const whatsappConnectionSchema = new mongoose.Schema(
    {
        /** Organizations that may use this line (shared pool). Legacy: single `organization` kept in sync. */
        organizations: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Organization' }],
            default: []
        },
        /**
         * Stable namespace for Baileys auth keys + media folder (set to first org at create; do not change when sharing).
         */
        authStorageOrgId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: false,
            index: true
        },
        /** @deprecated Mirror of organizations[0] for legacy queries; maintained in pre-validate. */
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: false,
            index: true
        },
        label: {
            type: String,
            trim: true,
            default: '',
            maxlength: 120
        },
        status: {
            type: String,
            enum: STATUS,
            default: 'disconnected',
            index: true
        },
        /** WhatsApp user id (e.g. 92300...@s.whatsapp.net) when connected */
        waUserId: {
            type: String,
            default: ''
        },
        /** Display phone digits when known */
        phoneNumber: {
            type: String,
            default: ''
        },
        lastError: {
            type: String,
            default: ''
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        }
    },
    { timestamps: true }
);

whatsappConnectionSchema.pre('validate', function (next) {
    const orgs = this.organizations;
    const hasOrgs = Array.isArray(orgs) && orgs.length > 0;
    if (hasOrgs) {
        this.organization = orgs[0];
        if (!this.authStorageOrgId) {
            this.authStorageOrgId = orgs[0];
        }
    } else if (this.organization && (!orgs || orgs.length === 0)) {
        this.organizations = [this.organization];
        if (!this.authStorageOrgId) {
            this.authStorageOrgId = this.organization;
        }
    }
    next();
});

whatsappConnectionSchema.index({ organization: 1, createdAt: -1 });
whatsappConnectionSchema.index({ organizations: 1, createdAt: -1 });

module.exports = mongoose.models.WhatsAppConnection || mongoose.model('WhatsAppConnection', whatsappConnectionSchema);
