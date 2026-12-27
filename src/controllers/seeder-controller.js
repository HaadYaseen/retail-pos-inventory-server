const { seedByOrganization } = require('../services/seeder-service');
const { wrapAsync } = require('../utils/wrapAsync');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

const initSeeder = wrapAsync(async (req, res) => {
    const organizationId = req.params.organizationId;

    const result = await seedByOrganization(organizationId);
    sendResponse(res, result, 'Seeder initialized successfully');
});

module.exports = { initSeeder };
