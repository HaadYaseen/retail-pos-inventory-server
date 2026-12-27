const express = require('express');
const productVariantRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const VariantController = require('../controllers/variant-controllers.js');
const VariantValidator = require('../request-schemas/variant-schema.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');

const API = {
    CREATE_PRODUCT_VARIANT: '/create',
    UPDATE_PRODUCT_VARIANT: '/update/:id',
    DELETE_PRODUCT_VARIANT: '/delete/:id',
    GET_PRODUCT_VARIANT_VIA_BARCODE: '/get/:barcode',
    GET_ALL_PRODUCT_VARIANTS: '/all',
    GET_PRODUCT_VARIANTS_BY_PRODUCT_ID: '/get-by-product-id/:id',
    GET_ALL_BARCODES: '/get-all-barcodes',
    GET_PAGINATED_BARCODES: '/get-paginated-barcodes',
    SEARCH_VARIANTS: '/search',
    SEARCH_BY_BARCODE: '/search-barcode'
};

// Get a single product variant by ID
productVariantRouter.get(
    API.GET_PRODUCT_VARIANT_VIA_BARCODE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.getProductVariantViaBarcode),
    VariantController.getProductVariantViaBarcode
);

// Create a new product variant
productVariantRouter.post(
    API.CREATE_PRODUCT_VARIANT,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.createProductVariant),
    VariantController.createProductVariant
);

// Update a product variant
productVariantRouter.put(
    API.UPDATE_PRODUCT_VARIANT,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.updateProductVariant),
    VariantController.updateProductVariant
);

// Delete a product variant
productVariantRouter.delete(
    API.DELETE_PRODUCT_VARIANT,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.deleteProductVariant),
    VariantController.deleteProductVariant
);

// Get all product variants
productVariantRouter.put(
    API.GET_ALL_PRODUCT_VARIANTS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.getAllProductVariants),
    VariantController.getAllProductVariants
);

// Get product variants by product ID
productVariantRouter.get(
    API.GET_PRODUCT_VARIANTS_BY_PRODUCT_ID,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.getProductVariantsByProductID),
    VariantController.getProductVariantsByProductID
);

// Get all barcodes
productVariantRouter.put(
    API.GET_ALL_BARCODES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.getAllBarcodes),
    VariantController.getAllBarcodes
);

productVariantRouter.get(
    API.GET_PAGINATED_BARCODES,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.getPaginatedBarcodes),
    VariantController.getPaginatedBarcodes
);

// Search variants and standalone products
productVariantRouter.put(
    API.SEARCH_VARIANTS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.searchVariants),
    VariantController.searchVariants
);

// Search by barcode specifically
productVariantRouter.put(
    API.SEARCH_BY_BARCODE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(VariantValidator.searchByBarcode),
    VariantController.searchByBarcode
);

module.exports = productVariantRouter;
