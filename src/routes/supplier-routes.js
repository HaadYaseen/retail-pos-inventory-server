const express = require('express');
const supplierRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const supplierSchema = require('../request-schemas/supplier-schema.js');
const SupplierController = require('../controllers/supplier-controllers.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    GET_ALL_SUPPLIERS: '/all',
    GET_SUPPLIER_BY_ID: '/get/:id',
    CREATE_SUPPLIER: '/create',
    UPDATE_SUPPLIER: '/update/:id',
    DELETE_SUPPLIER: '/delete/:id',
    GET_SUPPLIERS_DROPDOWN: '/dropdown'
};

// Get all suppliers with pagination and search
supplierRouter.get(
    API.GET_ALL_SUPPLIERS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    SupplierController.getAllSuppliers
);

// Get suppliers for dropdown
supplierRouter.get(
    API.GET_SUPPLIERS_DROPDOWN,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    SupplierController.getSuppliersForDropdown
);

// Get supplier by ID
supplierRouter.get(
    API.GET_SUPPLIER_BY_ID,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    celebrate(supplierSchema.getSupplier),
    SupplierController.getSupplierById
);

// Create new supplier
supplierRouter.post(
    API.CREATE_SUPPLIER,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    celebrate(supplierSchema.createSupplier),
    SupplierController.createSupplier
);

// Update supplier
supplierRouter.put(
    API.UPDATE_SUPPLIER,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    celebrate(supplierSchema.updateSupplier),
    SupplierController.updateSupplier
);

// Delete supplier
supplierRouter.delete(
    API.DELETE_SUPPLIER,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.suppliers),
    audit,
    celebrate(supplierSchema.deleteSupplier),
    SupplierController.deleteSupplier
);

module.exports = supplierRouter; 