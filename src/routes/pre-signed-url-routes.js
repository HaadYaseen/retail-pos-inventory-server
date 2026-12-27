/* eslint-disable prettier/prettier */
const express = require('express');
const preSignedUrlRouter = express.Router();
const audit = require('../middleware/audit.js');
const { celebrate } = require('celebrate');
const PreSignedUrlController = require('../controllers/pre-signed-url-controllers.js');
const ImageValidator = require('../request-schemas/pre-signed-url-schema.js');
// const checkAuth = require('../middleware/check-auth.js');
// const authorizedRoles = require('../middleware/authorized-roles.js');

const API = {
    PRESIGNED_URL_FOR_IMAGE_UPLOAD: '/files/upload'
};

preSignedUrlRouter.post(
    // check the method
    API.PRESIGNED_URL_FOR_IMAGE_UPLOAD,
    // checkAuth, // removed this because when a new user signs up he will not have a token
    // authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.WAREHOUSE_MANAGER]),
    audit,
    celebrate(ImageValidator.preSignedUrlForImageUpload),
    PreSignedUrlController.getPreSignedUrlsForMultipleImageUpload
);

module.exports = preSignedUrlRouter;
