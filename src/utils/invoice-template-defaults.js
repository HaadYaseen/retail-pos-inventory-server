const defaultDeliveryChallanFootnote = 'This document is a delivery challan only and does not show prices. It is not a tax invoice.';

const defaultInvoiceTemplateSettings = {
    titleText: 'TAX INVOICE',
    businessDisplayName: '',
    receiptNoLabel: 'Receipt No',
    dateLabel: 'Date',
    customerLabel: 'Customer',
    phoneLabel: 'Phone',
    deliveryChallanFootnote: defaultDeliveryChallanFootnote,
    invoiceClosingLine1: '',
    invoiceClosingLine2: '',
    invoiceTermsHeading: 'Terms & Conditions',
    invoiceTermsText: [
        'No Cash Refunds on purchased items.',
        'Exchange within 3 days for jewelry, handbags, and watches, provided the item is unused and the original receipt is presented (one-time exchange only).',
        'Verify your purchase at the time of payment; we are not responsible afterwards.',
        'No warranty/guarantee due to the delicate nature of our products. Proper care is required, especially for jewelry plating.',
        'After-sales service available for jewelry under specific conditions and charges. Handbags and Watches are not eligible for repairs.',
        'We value your satisfaction and maintain fair policies for all customers. Please refrain from requesting exceptions.'
    ].join('\n')
};

const INVOICE_TEMPLATE_SETTING_KEYS = Object.keys(defaultInvoiceTemplateSettings);

const hasStoredValue = (stored, key) => stored && Object.prototype.hasOwnProperty.call(stored, key) && stored[key] != null;

const mergeInvoiceTemplateSettings = (stored) => {
    if (!stored) {
        return { ...defaultInvoiceTemplateSettings };
    }

    const merged = { ...defaultInvoiceTemplateSettings };
    INVOICE_TEMPLATE_SETTING_KEYS.forEach((key) => {
        if (hasStoredValue(stored, key)) {
            merged[key] = String(stored[key]);
        }
    });
    return merged;
};

const pickInvoiceTemplateSettings = (body = {}) =>
    Object.fromEntries(
        INVOICE_TEMPLATE_SETTING_KEYS.map((key) => [key, Object.prototype.hasOwnProperty.call(body, key) ? (body[key] == null ? '' : String(body[key])) : defaultInvoiceTemplateSettings[key]])
    );

module.exports = {
    defaultInvoiceTemplateSettings,
    INVOICE_TEMPLATE_SETTING_KEYS,
    mergeInvoiceTemplateSettings,
    pickInvoiceTemplateSettings
};
