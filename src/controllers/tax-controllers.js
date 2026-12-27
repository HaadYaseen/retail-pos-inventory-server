const Tax = require('../models/tax-model.js');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ status: true, data, message });
};

const createTax = wrapAsync(async (req, res) => {
    const session = await require('mongoose').startSession();
    const user = req.user;

    try {
        await session.withTransaction(async () => {
            // Delete any existing tax documents for this organization
            const organizationFilter = createOrganizationFilter(user);
            await Tax.deleteMany(organizationFilter).session(session);

            // Create new tax document
            const taxData = {
                ...req.body,
                organization: user?.organization?._id || user?.organization,
                addedBy: user._id
            };
            const tax = new Tax(taxData);
            await tax.save({ session });
        });

        // Fetch the created tax document
        const organizationFilter = createOrganizationFilter(user);
        const createdTax = await Tax.findOne(organizationFilter);

        sendResponse(res, createdTax, 'Tax settings created successfully');
    } catch (error) {
        throw error;
    } finally {
        session.endSession();
    }
});

const getTax = wrapAsync(async (req, res) => {
    const user = req.user;
    
    const organizationFilter = createOrganizationFilter(user);
    const tax = await Tax.findOne(organizationFilter);

    if (!tax) {
        // If no tax record exists, create a default one for this organization
        const defaultTax = new Tax({ 
            taxPercentage: 0,
            organization: user?.organization?._id || user?.organization,
            addedBy: user._id
        });
        await defaultTax.save();
        sendResponse(res, defaultTax, 'Default tax settings created');
        return;
    }

    sendResponse(res, tax, 'Tax settings retrieved successfully');
});

module.exports = {
    createTax,
    getTax
};
