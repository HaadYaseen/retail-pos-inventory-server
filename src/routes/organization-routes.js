const express = require('express');
const organizationRouter = express.Router();
const audit = require('../middleware/audit');
const OrganizationController = require('../controllers/organization-controller.js');
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id');

const API = {
    CREATE_ORGANIZATION: '/create',
    GET_ALL_ORGANIZATIONS: '/all',
    GET_ORGANIZATION: '/get/:id',
    UPDATE_ORGANIZATION: '/update/:id',
    DELETE_ORGANIZATION: '/delete/:id',
    HARD_DELETE_ORGANIZATION: '/hard-delete/:id',
    CHECK_ORGANIZATION_DATA: '/check-data/:id',
    DATA_SCHEMAS: '/data-schemas',
    CLEAR_DATA_SCHEMA: '/data-schemas/:schemaKey',
    TOGGLE_ACTIVE: '/toggle-active/:id'
};

// Protected routes - require authentication and admin role
organizationRouter.post(API.CREATE_ORGANIZATION, audit, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), OrganizationController.createOrganization);
organizationRouter.get(API.GET_ALL_ORGANIZATIONS, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), OrganizationController.getAllOrganizations);
organizationRouter.get(API.GET_ORGANIZATION, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, OrganizationController.getOrganizationById);
organizationRouter.put(API.UPDATE_ORGANIZATION, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, audit, OrganizationController.updateOrganization);
organizationRouter.delete(API.DELETE_ORGANIZATION, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, audit, OrganizationController.deleteOrganization);
organizationRouter.delete(API.HARD_DELETE_ORGANIZATION, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, audit, OrganizationController.hardDeleteOrganization);
organizationRouter.get(API.CHECK_ORGANIZATION_DATA, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, OrganizationController.checkOrganizationData);
// Any authenticated org member can view/clear their own organization's data (scoped in controller)
organizationRouter.get(API.DATA_SCHEMAS, checkAuth, OrganizationController.getDataSchemas);
organizationRouter.delete(API.CLEAR_DATA_SCHEMA, checkAuth, audit, OrganizationController.clearDataSchema);
organizationRouter.put(API.TOGGLE_ACTIVE, checkAuth, authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]), checkObjectId, audit, OrganizationController.toggleOrganizationActive);

module.exports = organizationRouter;
