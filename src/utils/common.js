const { ErrorHandler } = require('./error-handler');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const PERMISSION_SCOPES = {
    dashboard: 'dashboard',
    roles: 'roles',
    warehouses: 'warehouses',
    branches: 'branches',
    categories: 'categories',
    sub_categories: 'sub_categories',
    products: 'products',
    labels: 'labels',
    sales: 'sales',
    invoices: 'invoices',
    templates: 'templates',
    expenses: 'expenses',
    users: 'users',
    customers: 'customers',
    suppliers: 'suppliers',
    supplier_payments: 'supplier_payments',
    customer_payments: 'customer_payments',
    inventory_transfers: 'inventory_transfers',
    sale_update_logs: 'sale_update_logs',
    backup: 'backup',
    organizations: 'organizations',
    stocks: 'stocks',
    ai_agent: 'ai_agent',
    whatsapp: 'whatsapp'
};

// Utility function to check if user has a specific permission
const SALESMAN_PERMISSIONS = [
    PERMISSION_SCOPES.dashboard,
    PERMISSION_SCOPES.sales,
    PERMISSION_SCOPES.invoices,
    PERMISSION_SCOPES.customers,
    PERMISSION_SCOPES.products,
    PERMISSION_SCOPES.labels,
    PERMISSION_SCOPES.customer_payments,
    PERMISSION_SCOPES.templates
];

const hasPermission = (user, permission) => {
    if (user.role === 'admin') return true;
    if (user.role === 'super_admin') return true;
    if (user.role === 'salesman' && SALESMAN_PERMISSIONS.includes(permission)) return true;
    const permissions = user.systemRole?.permissions || [];
    if (permissions.includes(permission)) return true;
    // Older roles stored the users permission as "User"
    if (permission === 'users' && permissions.includes('User')) return true;
    if (permission === 'User' && permissions.includes('users')) return true;
    return false;
};

// Middleware factory to require specific permission
const requirePermission = (permission) => {
    return (req, res, next) => {
        if (!hasPermission(req.user, permission)) {
            return next(new ErrorHandler(403, 'Insufficient permissions'));
        }
        next();
    };
};

// Utility function to create organization-based filter
const createOrganizationFilter = (user) => {
    if (!user || !user.organization) {
        throw new ErrorHandler(403, 'User must be associated with an organization');
    }
    return { organization: user.organization._id || user.organization };
};

// Utility function to validate organization ownership
const validateOrganizationOwnership = (user, resource) => {
    if (!user || !user.organization) {
        throw new ErrorHandler(403, 'User must be associated with an organization');
    }

    if (!resource || !resource.organization) {
        throw new ErrorHandler(404, 'Resource not found');
    }

    const userOrgId = user.organization._id || user.organization;
    const resourceOrgId = resource.organization._id || resource.organization;

    if (resourceOrgId.toString() !== userOrgId.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access');
    }
};

const calculatePaymentStatus = (paid, remaining, total) => {
    if (paid >= total) return CONSTANT_ENUM.PAYMENT_STATUS.PAID;
    if (paid > 0 && paid < total) return CONSTANT_ENUM.PAYMENT_STATUS.PARTIAL;
    if (remaining > 0) return CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
    return CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
};

// create unique reference number
const createUniqueReferenceNumber = (supplier, warehouse, date) => {
    const randomNumber = Math.floor(1000 + Math.random() * 9000);
    return `${supplier.name}-${warehouse.name}-${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}-${date.getHours()}-${date.getMinutes()}-${date.getSeconds()}-${randomNumber}`;
};

//a function to convert string into respective ennum for payment method
const convertStringToPaymentMethodEnum = (string) => {
    if (string === 'cash') return CONSTANT_ENUM.PAYMENT_METHODS.CASH;
    if (string === 'credit') return CONSTANT_ENUM.PAYMENT_METHODS.CREDIT;
    if (string === 'bank_transfer') return CONSTANT_ENUM.PAYMENT_METHODS.BANK_TRANSFER;
    if (string === 'cheque') return CONSTANT_ENUM.PAYMENT_METHODS.CHEQUE;
    if (string === 'online_payment') return CONSTANT_ENUM.PAYMENT_METHODS.ONLINE_PAYMENT;
    return CONSTANT_ENUM.PAYMENT_METHODS.OTHER;
};

// Utility function to clean empty strings from request body
const cleanEmptyStrings = (obj) => {
    if (obj === null || obj === undefined) return obj;

    if (typeof obj === 'string') {
        return obj.trim() === '' ? null : obj.trim();
    }

    if (Array.isArray(obj)) {
        return obj.map(cleanEmptyStrings).filter((item) => item !== null);
    }

    if (typeof obj === 'object') {
        const cleaned = {};
        for (const [key, value] of Object.entries(obj)) {
            const cleanedValue = cleanEmptyStrings(value);
            if (cleanedValue !== null) {
                cleaned[key] = cleanedValue;
            }
        }
        return cleaned;
    }

    return obj;
};

module.exports = {
    PERMISSION_SCOPES,
    hasPermission,
    requirePermission,
    createOrganizationFilter,
    validateOrganizationOwnership,
    calculatePaymentStatus,
    createUniqueReferenceNumber,
    convertStringToPaymentMethodEnum,
    cleanEmptyStrings
};
