const express = require('express');
const saleUpdateLogRouter = express.Router();
const audit = require('../middleware/audit.js');
const SaleUpdateLogController = require('../controllers/sale-update-log-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');
const { celebrate } = require('celebrate');
const saleUpdateLogSchema = require('../request-schemas/sale-update-log-schema.js');

const API = {
    GET_ALL_LOGS: '/all',
    GET_SALE_LOGS: '/sale/:saleId',
    GET_LOG_BY_ID: '/get/:logId',
    GET_SUMMARY: '/summary'
};

// Get all sale update logs (admin only)
saleUpdateLogRouter.get(
    API.GET_ALL_LOGS,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER]),
    celebrate(saleUpdateLogSchema.getAllSaleUpdateLogs),
    audit,
    SaleUpdateLogController.getAllSaleUpdateLogs
);

// Get sale update logs for a specific sale
saleUpdateLogRouter.get(
    API.GET_SALE_LOGS,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN, 
        CONSTANT_ENUM.USER_ROLE.MANAGER, 
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
    ]),
    celebrate(saleUpdateLogSchema.getSaleUpdateLogs),
    audit,
    SaleUpdateLogController.getSaleUpdateLogs
);

// Get specific sale update log by ID
saleUpdateLogRouter.get(
    API.GET_LOG_BY_ID,
    checkAuth,
    // checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN, 
        CONSTANT_ENUM.USER_ROLE.MANAGER, 
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER
    ]),
    celebrate(saleUpdateLogSchema.getSaleUpdateLogById),
    audit,
    SaleUpdateLogController.getSaleUpdateLogById
);

// Get sale update logs summary/statistics (admin only)
saleUpdateLogRouter.get(
    API.GET_SUMMARY,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER]),
    audit,
    SaleUpdateLogController.getSaleUpdateLogsSummary
);

module.exports = saleUpdateLogRouter; 