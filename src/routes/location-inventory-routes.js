const express = require('express');
const locationInventoryRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const LocationInventoryController = require('../controllers/location-inventory-controller.js');
const LocationInventoryValidator = require('../request-schemas/location-inventory-schema.js');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');

const API = {
    SEARCH_VARIANTS_BY_LOCATION: '/search-by-location',
    SEARCH_BARCODE_BY_LOCATION: '/search-barcode-by-location',
    SEARCH_BARCODE_INVENTORY_ALL_LOCATIONS: '/search-barcode-inventory-all-locations'
};

const searchVariantsHandlers = [
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(LocationInventoryValidator.searchVariantsByLocationSchema),
    LocationInventoryController.searchVariantsByLocation
];

const searchBarcodeHandlers = [
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(LocationInventoryValidator.searchBarcodeByLocationSchema),
    LocationInventoryController.searchBarcodeByLocation
];

const searchBarcodeAllLocsHandlers = [
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.products),
    audit,
    celebrate(LocationInventoryValidator.searchBarcodeByLocationSchema),
    LocationInventoryController.searchBarcodeInventoryAllLocations
];

// Search variants and standalone products with location-based inventory
locationInventoryRouter.put(API.SEARCH_VARIANTS_BY_LOCATION, ...searchVariantsHandlers);
locationInventoryRouter.post(API.SEARCH_VARIANTS_BY_LOCATION, ...searchVariantsHandlers);

// Search by barcode with location-based inventory
locationInventoryRouter.put(API.SEARCH_BARCODE_BY_LOCATION, ...searchBarcodeHandlers);
locationInventoryRouter.post(API.SEARCH_BARCODE_BY_LOCATION, ...searchBarcodeHandlers);

// Search by barcode and get inventory across all locations
locationInventoryRouter.put(API.SEARCH_BARCODE_INVENTORY_ALL_LOCATIONS, ...searchBarcodeAllLocsHandlers);
locationInventoryRouter.post(API.SEARCH_BARCODE_INVENTORY_ALL_LOCATIONS, ...searchBarcodeAllLocsHandlers);

module.exports = locationInventoryRouter;
