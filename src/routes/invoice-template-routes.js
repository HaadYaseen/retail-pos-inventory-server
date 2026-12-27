const express = require('express');
const { celebrate } = require('celebrate');
const audit = require('../middleware/audit');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const InvoiceTemplateValidator = require('../request-schemas/invoice-template-schema.js');
const InvoiceTemplateController = require('../controllers/invoice-template-controllers.js');

const router = express.Router();

router.get('/settings', checkAuth, InvoiceTemplateController.getInvoiceTemplateSettings);

router.put(
    '/settings',
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.templates),
    audit,
    celebrate(InvoiceTemplateValidator.invoiceTemplateSettingsBody),
    InvoiceTemplateController.saveInvoiceTemplateSettings
);

module.exports = router;
