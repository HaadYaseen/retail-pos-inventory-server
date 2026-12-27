const express = require('express');
const saleRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const SaleValidator = require('../request-schemas/new-sale-schema.js');
const SaleController = require('../controllers/new-sale-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_SALE: '/create',
    UPDATE_SALE: '/update/:id',
    DELETE_SALE: '/delete/:id',
    GET_SALE: '/get/:id',
    GET_SALE_BY_CUSTOM_ID: '/get-by-custom-id/:customSaleId',
    GET_SALES_FILTER: '/filter',
    GET_ALL_SALES: '/all',
    // UPDATE_SALE_WITH_LINES: '/update-with-lines/:id'
};

saleRouter.get(
    API.GET_SALE,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.getSale),
    SaleController.getSale
);

saleRouter.get(
    API.GET_SALE_BY_CUSTOM_ID,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    SaleController.getSaleByCustomId
);

saleRouter.post(
    API.CREATE_SALE,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.createSale),
    SaleController.createSale
);

saleRouter.put(
    API.UPDATE_SALE,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.updateSale),
    SaleController.updateSale
);

saleRouter.delete(
    API.DELETE_SALE,
    checkAuth,
    checkObjectId,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.deleteSale),
    SaleController.deleteSale
);

saleRouter.put(
    API.GET_SALES_FILTER,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.getSalesByFilter),
    SaleController.getSalesByFilter
);

saleRouter.get( // being used in the frontend
    API.GET_ALL_SALES,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    audit,
    celebrate(SaleValidator.getAllSales),
    SaleController.getAllSales
);

// saleRouter.put(
//     API.UPDATE_SALE_WITH_LINES,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER,
//         //  CONSTANT_ENUM.USER_ROLE.SALES_PERSON
//     ]),
//     audit,
//     celebrate(SaleValidator.updateSaleWithLines),
//     SaleController.updateSaleWithLines
// );

module.exports = saleRouter;
