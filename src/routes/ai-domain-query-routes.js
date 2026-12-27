const express = require('express');
const checkAuth = require('../middleware/check-auth.js');
const { authorizeAnyPermission } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const AiDomainQueryController = require('../controllers/ai-domain-query-controller.js');

const router = express.Router();

const readPermissions = [
    PERMISSION_SCOPES.dashboard,
    PERMISSION_SCOPES.sales,
    PERMISSION_SCOPES.stocks,
    PERMISSION_SCOPES.customers,
    PERMISSION_SCOPES.suppliers,
    PERMISSION_SCOPES.customer_payments,
    PERMISSION_SCOPES.supplier_payments
];

router.get('/domains', checkAuth, authorizeAnyPermission(readPermissions), AiDomainQueryController.listDomains);

router.get('/:domain/query', checkAuth, authorizeAnyPermission(readPermissions), AiDomainQueryController.queryDomain);

module.exports = router;
