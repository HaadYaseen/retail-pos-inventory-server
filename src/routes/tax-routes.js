const express = require('express');
const taxRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const TaxValidator = require('../request-schemas/tax-schema.js');
const TaxController = require('../controllers/tax-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');

const API = {
    CREATE_TAX: '/create',
    GET_TAX: '/get',
};

// Create tax settings
taxRouter.post(
    API.CREATE_TAX,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.invoices),
    audit,
    celebrate(TaxValidator.createTax),
    TaxController.createTax
);

// Get tax settings
taxRouter.get(
    API.GET_TAX,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.invoices),
    audit,
    celebrate(TaxValidator.getTax),
    TaxController.getTax
);

module.exports = taxRouter; 
