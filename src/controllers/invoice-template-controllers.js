const Organization = require('../models/organization');
const InvoiceTemplateSettings = require('../models/invoice-template-settings-model');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { USER_ROLE } = require('../helpers/constant-enums');
const { defaultInvoiceTemplateSettings, INVOICE_TEMPLATE_SETTING_KEYS, mergeInvoiceTemplateSettings, pickInvoiceTemplateSettings } = require('../utils/invoice-template-defaults');

const sendResponse = (res, data, message = 'OK') => {
    res.status(200).json({ status: true, data, message });
};

const orgIdFromUser = (user) => {
    if (!user?.organization) {
        throw new ErrorHandler(403, 'User must be associated with an organization');
    }
    return user.organization._id || user.organization;
};

const readStoredSettings = async (orgId) => {
    const doc = await InvoiceTemplateSettings.findOne({ organization: orgId }).lean();
    if (doc) {
        return mergeInvoiceTemplateSettings(doc);
    }

    const org = await Organization.findById(orgId).select('invoiceTemplateSettings').lean();
    if (org?.invoiceTemplateSettings) {
        return mergeInvoiceTemplateSettings(org.invoiceTemplateSettings);
    }

    return defaultInvoiceTemplateSettings;
};

const getInvoiceTemplateSettings = wrapAsync(async (req, res) => {
    const { user } = req;
    if (user.role === USER_ROLE.SUPER_ADMIN) {
        sendResponse(res, defaultInvoiceTemplateSettings, 'OK');
        return;
    }

    const orgId = orgIdFromUser(user);
    const org = await Organization.findById(orgId).select('_id').lean();
    if (!org) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    sendResponse(res, await readStoredSettings(orgId), 'OK');
});

const saveInvoiceTemplateSettings = wrapAsync(async (req, res) => {
    const { user } = req;
    if (user.role === USER_ROLE.SUPER_ADMIN) {
        throw new ErrorHandler(403, 'Sign in as an organization user to save template settings.');
    }

    const orgId = orgIdFromUser(user);
    const org = await Organization.findById(orgId).select('_id').lean();
    if (!org) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    const settings = pickInvoiceTemplateSettings(req.body || {});
    const doc = await InvoiceTemplateSettings.findOneAndUpdate(
        { organization: orgId },
        {
            $set: {
                ...settings,
                organization: orgId,
                updatedBy: user._id
            }
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    sendResponse(res, mergeInvoiceTemplateSettings(doc), 'Saved');
});

module.exports = {
    getInvoiceTemplateSettings,
    saveInvoiceTemplateSettings
};
