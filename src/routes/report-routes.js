const express = require('express');
const reportRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const ReportValidator = require('../request-schemas/report-schema.js');
const ReportController = require('../controllers/report-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');

const API = {
    GENERATE_PROFIT_LOSS: '/profit-loss',
    GENERATE_CASH_BOOK: '/cash-book'
};

// Generate Profit & Loss Report
reportRouter.post(API.GENERATE_PROFIT_LOSS, checkAuth, authorizePermissions(PERMISSION_SCOPES.dashboard), audit, celebrate(ReportValidator.generateProfitLoss), ReportController.generateProfitLoss);

reportRouter.post(API.GENERATE_CASH_BOOK, checkAuth, authorizePermissions(PERMISSION_SCOPES.expenses), audit, celebrate(ReportValidator.generateCashBook), ReportController.generateCashBook);

module.exports = reportRouter;
