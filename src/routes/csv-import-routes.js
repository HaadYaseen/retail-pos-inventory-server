const express = require('express');
const csvImportRouter = express.Router();
const audit = require('../middleware/audit');
const checkAuth = require('../middleware/check-auth');
const { authorizePermissions } = require('../middleware/authorized-permissions');
const { PERMISSION_SCOPES } = require('../utils/common');
const { importCSV, getImportTemplate, upload } = require('../controllers/csv-import-controller');

const API = {
    IMPORT_CSV: '/import',
    GET_TEMPLATE: '/template'
};

// Import CSV file (requires products permission)
csvImportRouter.post(
    API.IMPORT_CSV,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    upload.single('csvFile'),
    importCSV
);

// Download CSV template (requires products permission)
csvImportRouter.get(
    API.GET_TEMPLATE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    getImportTemplate
);

module.exports = csvImportRouter;
