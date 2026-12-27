const { Joi, Segments } = require('celebrate');

const invoiceTemplateSettingsBody = {
    [Segments.BODY]: Joi.object({
        titleText: Joi.string().allow('').required(),
        businessDisplayName: Joi.string().allow('').required(),
        receiptNoLabel: Joi.string().allow('').required(),
        dateLabel: Joi.string().allow('').required(),
        customerLabel: Joi.string().allow('').required(),
        phoneLabel: Joi.string().allow('').required(),
        deliveryChallanFootnote: Joi.string().allow('').required(),
        invoiceClosingLine1: Joi.string().allow('').required(),
        invoiceClosingLine2: Joi.string().allow('').required(),
        invoiceTermsHeading: Joi.string().allow('').required(),
        invoiceTermsText: Joi.string().allow('').required()
    })
};

module.exports = {
    invoiceTemplateSettingsBody
};
