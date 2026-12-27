const jwt = require('jsonwebtoken');
const config = require('../config/config');

const generateToken = (id, role, organization, expiresIn) => {
    return jwt.sign({ id, role, organization }, config.server.jwtSecretKey, {
        expiresIn
    });
};

module.exports = generateToken;
