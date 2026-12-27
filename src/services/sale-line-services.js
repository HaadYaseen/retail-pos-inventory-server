const SaleLine = require('../models/SaleLine');

const createSaleLine = async (postData) => {
    return await SaleLine.create(postData);
};

module.exports = {
    createSaleLine
};
