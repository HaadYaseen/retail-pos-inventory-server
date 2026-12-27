const UserServices = require('../services/user-services');
const config = require('../config/config');
const { ErrorHandler } = require('../utils/error-handler');
const { isEmpty } = require('../utils/utils');
const jwt = require('jsonwebtoken');
const { USER_ROLE } = require('../helpers/constant-enums');

// Middleware to validate user existence by email and JWT
module.exports = async (req, res, next) => {
    try {
        // Validate the JWT
        const token = req.headers.authorization?.split(' ')[1];
        if (isEmpty(token)) {
            return next(new ErrorHandler(403, 'Token is missing'));
        }

        const decoded = jwt.verify(token, config.server.jwtSecretKey); // Verify JWT using the private key
        const userExist = await UserServices.getUserById(decoded.id, true); // Include password for middleware check
        if (!userExist) {
            return next(new ErrorHandler(404, "Couldn't find your account, please create an account"));
        }

        if (userExist.role !== USER_ROLE.SUPER_ADMIN) {
            // Organization must exist and be active
            if (!userExist.organization) {
                return next(new ErrorHandler(403, "User account is not associated with any organization"));
            }
            if (!userExist.organization.isActive) {
                return next(new ErrorHandler(403, "Your organization is inactive. Contact your administrator."));
            }
        }

        // Customers and salesmen are first-class login roles and do not use system roles
        const rolesWithoutSystemRole = [USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN, USER_ROLE.CUSTOMER, USER_ROLE.SALESMAN];
        if (!rolesWithoutSystemRole.includes(userExist.role)) {
            if (!userExist.systemRole) {
                return next(new ErrorHandler(403, "User has no assigned system role"));
            }
        }

        req.user = userExist;
        next();

    } catch (err) {
        return next(new ErrorHandler(401, "Couldn't verify your identity, please try logging in again"));
    }
};
