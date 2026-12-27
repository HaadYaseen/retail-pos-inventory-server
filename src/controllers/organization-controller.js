const Organization = require('../models/organization');
const { ErrorHandler } = require('../utils/error-handler');
const { seedByOrganization } = require('../services/seeder-service');
const { wrapAsync } = require('../utils/wrapAsync');
const { hardDeleteOrganizationAndChildren, checkOrganizationChildData } = require('../utils/organization-deletion-utils');
const { getOrganizationDataSchemas, clearOrganizationDataSchema, SCHEMA_DEFINITIONS } = require('../utils/organization-data-schema-utils');
const { USER_ROLE } = require('../helpers/constant-enums');

const sendResponse = (res, data, message) => {
    res.status(200).json({ status: true, data, message });
};

const resolveOrganizationIdForDataSchemas = (req) => {
    const { user } = req;
    if (user.role === USER_ROLE.SUPER_ADMIN) {
        const organizationId = req.query.organizationId || req.body?.organizationId;
        if (!organizationId) {
            throw new ErrorHandler(400, 'organizationId is required for super admin');
        }
        return organizationId;
    }
    if (!user.organization?._id) {
        throw new ErrorHandler(403, 'User is not associated with an organization');
    }
    // Org users may only act on their own organization — ignore any client-supplied org id
    if (req.query.organizationId || req.body?.organizationId) {
        throw new ErrorHandler(403, 'Cannot manage data for another organization');
    }
    return user.organization._id;
};

// Create organization
const createOrganization = wrapAsync(async (req, res) => {
    const {
        organizationName,
        organizationAddress = '',
        organizationPhoneNumber = '',
        organizationEmail = '',
        organizationLogo = '',
        subscriptionType = 'free',
        subscriptionPrice = 0,
        currency = 'PKR'
    } = req.body;

    // Only check for duplicates if email/phone are not empty
    if (organizationEmail && organizationEmail.trim() !== '') {
        const findEmail = await Organization.findOne({ organizationEmail });
        if (findEmail) {
            throw new ErrorHandler(400, 'An organization with this email already exists');
        }
    }

    if (organizationPhoneNumber && organizationPhoneNumber.trim() !== '') {
        const findPhone = await Organization.findOne({ organizationPhoneNumber });
        if (findPhone) {
            throw new ErrorHandler(400, 'An organization with this phone number already exists');
        }
    }

    const organization = await Organization.create({
        organizationName,
        organizationAddress,
        organizationPhoneNumber,
        organizationEmail,
        organizationLogo,
        subscriptionType,
        subscriptionPrice,
        currency
    });

    console.log('Organization created successfully, now seeding the rest of the data');
    await seedByOrganization(organization?._id);

    sendResponse(res, organization, 'Organization created successfully, data seeded successfully');
});

// Get all organizations
const getAllOrganizations = wrapAsync(async (req, res) => {
    const organizations = await Organization.find({}).sort({ createdAt: -1 });
    sendResponse(res, organizations, 'Organizations retrieved successfully');
});

// Get organization by ID
const getOrganizationById = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const organization = await Organization.findById(id);

    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    sendResponse(res, organization, 'Organization retrieved successfully');
});

// Update organization
const updateOrganization = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { organizationName, organizationAddress, organizationPhoneNumber, organizationEmail, organizationLogo, subscriptionType, subscriptionPrice, currency } = req.body;

    const organization = await Organization.findById(id);
    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    // Check if name is being changed and if it conflicts with existing organization
    if (organizationName && organizationName !== organization.organizationName) {
        const nameExists = await Organization.findOne({
            organizationName,
            _id: { $ne: id }
        });
        if (nameExists) {
            throw new ErrorHandler(400, 'An organization with this name already exists');
        }
    }

    // Check if email is being changed and if it conflicts with existing organization
    if (organizationEmail && organizationEmail.trim() !== '' && organizationEmail !== organization.organizationEmail) {
        const emailExists = await Organization.findOne({
            organizationEmail,
            _id: { $ne: id }
        });
        if (emailExists) {
            throw new ErrorHandler(400, 'An organization with this email already exists');
        }
    }

    // Check if phone is being changed and if it conflicts with existing organization
    if (organizationPhoneNumber && organizationPhoneNumber.trim() !== '' && organizationPhoneNumber !== organization.organizationPhoneNumber) {
        const phoneExists = await Organization.findOne({
            organizationPhoneNumber,
            _id: { $ne: id }
        });
        if (phoneExists) {
            throw new ErrorHandler(400, 'An organization with this phone number already exists');
        }
    }

    const updatedOrganization = await Organization.findByIdAndUpdate(
        id,
        {
            organizationName,
            organizationAddress,
            organizationPhoneNumber,
            organizationEmail,
            organizationLogo,
            subscriptionType,
            subscriptionPrice,
            currency
        },
        { new: true, runValidators: true }
    );

    sendResponse(res, updatedOrganization, 'Organization updated successfully');
});

// Delete organization
const deleteOrganization = wrapAsync(async (req, res) => {
    const { id } = req.params;

    const organization = await Organization.findById(id);
    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    await Organization.findByIdAndDelete(id);
    sendResponse(res, null, 'Organization deleted successfully');
});

// Hard delete organization and all child data
const hardDeleteOrganization = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { user } = req; // Get the user performing the deletion

    if (!user) {
        throw new ErrorHandler(401, 'User not authenticated');
    }

    const result = await hardDeleteOrganizationAndChildren(id, user._id);
    sendResponse(res, result, 'Organization and all child data permanently deleted successfully');
});

// Check organization child data before deletion
const checkOrganizationData = wrapAsync(async (req, res) => {
    const { id } = req.params;

    const summary = await checkOrganizationChildData(id);
    sendResponse(res, summary, 'Organization child data summary retrieved successfully');
});

// List per-schema record counts for the current organization
const getDataSchemas = wrapAsync(async (req, res) => {
    const organizationId = resolveOrganizationIdForDataSchemas(req);
    const data = await getOrganizationDataSchemas(organizationId, {
        excludeUserId: req.user._id
    });
    sendResponse(res, data, 'Organization data schemas retrieved successfully');
});

// Permanently delete all records in one schema for the organization
const clearDataSchema = wrapAsync(async (req, res) => {
    const organizationId = resolveOrganizationIdForDataSchemas(req);
    const { schemaKey } = req.params;
    const validKeys = SCHEMA_DEFINITIONS.map((s) => s.key);
    if (!validKeys.includes(schemaKey)) {
        throw new ErrorHandler(400, `Invalid schema key. Allowed: ${validKeys.join(', ')}`);
    }

    const data = await clearOrganizationDataSchema(organizationId, schemaKey, {
        excludeUserId: req.user._id
    });
    sendResponse(res, data, `${data.label} data cleared successfully (${data.deletedCount} records removed)`);
});

// Toggle organization active status
const toggleOrganizationActive = wrapAsync(async (req, res) => {
    const { id } = req.params;

    const organization = await Organization.findById(id);
    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    organization.isActive = !organization.isActive;
    await organization.save();

    sendResponse(res, organization, `Organization ${organization.isActive ? 'activated' : 'deactivated'} successfully`);
});

module.exports = {
    createOrganization,
    getAllOrganizations,
    getOrganizationById,
    updateOrganization,
    deleteOrganization,
    hardDeleteOrganization,
    checkOrganizationData,
    getDataSchemas,
    clearDataSchema,
    toggleOrganizationActive
};
