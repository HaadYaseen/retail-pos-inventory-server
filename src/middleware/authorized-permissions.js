const { ErrorHandler } = require('../utils/error-handler');
const { hasPermission } = require('../utils/common');

// Middleware generator function for permission-based authorization
const authorizePermissions = (...requiredPermissions) => {
    const permissions = requiredPermissions.flat().filter(Boolean);
    return (req, res, next) => {
        // Some routes pass more than one scope, e.g. warehouses and branches.
        // Treat extra arguments as "any of these permissions".
        if (permissions.some((permission) => hasPermission(req.user, permission))) {
            next();
        } else {
            return next(new ErrorHandler(403, 'Insufficient permissions'));
        }
    };
};

// Middleware generator function for multiple permissions (user needs ALL permissions)
const authorizeAllPermissions = (requiredPermissions) => {
    return (req, res, next) => {
        const hasAllPermissions = requiredPermissions.every(permission => 
            hasPermission(req.user, permission)
        );
        
        if (hasAllPermissions) {
            next();
        } else {
            return next(new ErrorHandler(403, 'Insufficient permissions'));
        }
    };
};

// Middleware generator function for multiple permissions (user needs ANY permission)
const authorizeAnyPermission = (requiredPermissions) => {
    return (req, res, next) => {
        const hasAnyPermission = requiredPermissions.some(permission => 
            hasPermission(req.user, permission)
        );
        
        if (hasAnyPermission) {
            next();
        } else {
            return next(new ErrorHandler(403, 'Insufficient permissions'));
        }
    };
};

module.exports = {
    authorizePermissions,
    authorizeAllPermissions,
    authorizeAnyPermission
}; 