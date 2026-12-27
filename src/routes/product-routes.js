const express = require('express');
const productRouter = express.Router();
const audit = require('../middleware/audit');
const { celebrate } = require('celebrate');
const ProductController = require('../controllers/product-controllers');
const ProductValidator = require('../request-schemas/product-schema.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const checkObjectId = require('../helpers/check-object-id.js');

const API = {
    CREATE_PRODUCT: '/create',
    UPDATE_PRODUCT: '/update/:id',
    DELETE_PRODUCT: '/delete/:id',
    GET_PRODUCT: '/get/:id',
    GET_ALL_PRODUCTS: '/all',
    GET_STANDALONE_PRODUCTS: '/standalone',
    GET_BY_BARCODE: '/getByBarcode/:barcode'
};

// Get a product by ID
productRouter.get(
    API.GET_PRODUCT,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.getProduct),
    ProductController.getProduct
);

// Create a new product
productRouter.post(
    API.CREATE_PRODUCT,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.createProduct),
    ProductController.createProduct
);

// Update a product by ID
productRouter.put(
    API.UPDATE_PRODUCT,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.updateProduct),
    ProductController.updateProduct
);

// Delete a product by ID
productRouter.delete(
    API.DELETE_PRODUCT,
    checkAuth,
    checkObjectId,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.deleteProduct),
    ProductController.deleteProduct
);

// Get all products
productRouter.put(
    API.GET_ALL_PRODUCTS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.getAllProducts),
    ProductController.getAllProducts
);

// Get standalone products
productRouter.put(
    API.GET_STANDALONE_PRODUCTS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.getStandaloneProducts),
    ProductController.getStandaloneProducts
);

// Get product by barcode
productRouter.get(
    API.GET_BY_BARCODE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(ProductValidator.getByBarcode),
    ProductController.getByBarcode
);

module.exports = productRouter;
