const express = require('express');
const salesmanRouter = express.Router();
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const SalesmanController = require('../controllers/salesman-controllers.js');
const { celebrate } = require('celebrate');
const salesmanPerformanceSchema = require('../request-schemas/salesman-schema.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    GET_ALL_SALESMEN: '/all',
    GET_PERFORMANCE: '/performance',
    GET_SALESMAN: '/get/:id',
    CREATE_SALESMAN: '/create',
    UPDATE_SALESMAN: '/update/:id',
    DELETE_SALESMAN: '/delete/:id'
};

salesmanRouter.get(
    API.GET_ALL_SALESMEN,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    SalesmanController.getAllSalesmen
);

// Salesman performance route
salesmanRouter.get(
    API.GET_PERFORMANCE,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
        CONSTANT_ENUM.USER_ROLE.USER,
        CONSTANT_ENUM.USER_ROLE.SALESMAN
    ]),
    celebrate(salesmanPerformanceSchema.getSalesmanPerformance),
    SalesmanController.getSalesmanPerformance
);

// Get salesman by ID
salesmanRouter.get(
    API.GET_SALESMAN,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER,
        CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER
    ]),
    celebrate(salesmanPerformanceSchema.getSalesmanById),
    SalesmanController.getSalesmanById
);

// Create salesman
salesmanRouter.post(
    API.CREATE_SALESMAN,
    checkAuth,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER
    ]),
    celebrate(salesmanPerformanceSchema.createSalesman),
    SalesmanController.createSalesman
);

// Update salesman
salesmanRouter.put(
    API.UPDATE_SALESMAN,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN,
        CONSTANT_ENUM.USER_ROLE.MANAGER
    ]),
    celebrate(salesmanPerformanceSchema.updateSalesman),
    SalesmanController.updateSalesman
);

// Delete salesman
salesmanRouter.delete(
    API.DELETE_SALESMAN,
    checkAuth,
    checkObjectId,
    authorizedRoles([
        CONSTANT_ENUM.USER_ROLE.ADMIN
    ]),
    celebrate(salesmanPerformanceSchema.deleteSalesman),
    SalesmanController.deleteSalesman
);

module.exports = salesmanRouter;
