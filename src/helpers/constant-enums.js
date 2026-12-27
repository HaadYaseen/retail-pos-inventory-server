const USER_ROLE = {
    CUSTOMER: 'customer',
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    USER: 'user',
    MANAGER: 'manager',
    WAREHOUSE_MANAGER: 'warehouse_manager',
    ASSISTANT_MANAGER: 'assistant_manager',
    INVENTORY_TRANSFER_MANAGER: 'inventory_transfer_manager',
    SALESMAN: 'salesman',
};

const SUBSCRIPTION_TYPE = {
    FREE: 'free',
    ONE_TIME: 'one_time',
    MONTHLY: 'monthly',
    YEARLY: 'yearly',
}

const SUPPLIER_BUSINESS_TYPE = {
    MANUFACTURER: 'manufacturer',
    WHOLESALER: 'wholesaler',
    DISTRIBUTOR: 'distributor',
    RETAILER: 'retailer',
    IMPORTER: 'importer',
    EXPORTER: 'exporter',
    OTHER: 'other'
};

const PAYMENT_METHODS = {
    CASH: 'cash',
    BANK_TRANSFER: 'bank_transfer',
    CHEQUE: 'cheque',
    ONLINE_PAYMENT: 'online_payment',
    DIGITAL: 'digital',
    CREDIT: 'credit',
    OTHER: 'other',
    /** Paid using both cash and non-cash in one receipt */
    MIXED: 'mixed'
};

const PURCHASE_TYPE = {
    PURCHASE: 'purchase'
};

const PAYMENT_STATUS = {
    UNPAID: 'unpaid',
    PARTIALLY_PAID: 'partially_paid',
    PAID: 'paid'
};

const SUPPLIER_PAYMENT_TERMS = {
    CASH: 'cash',
    SEVEN_DAYS: '7_days',
    FIFTEEN_DAYS: '15_days',
    THIRTY_DAYS: '30_days',
    FORTY_FIVE_DAYS: '45_days',
    SIXTY_DAYS: '60_days',
    NINETY_DAYS: '90_days',
    OTHER: 'other'
};

const PURCHASE_STATUS = {
    DRAFT: 'draft',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
    PARTIALLY_RETURNED: 'partially_returned'
};

const TRANSFER_STATUS = {
    PENDING: 'pending',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled'
};

// const GENDER = {
//     MALE: 'MALE',
//     FEMALE: 'FEMALE'
// };

// const STATUS = {
//     PENDING: 'PENDING',
//     PROCESSING: 'PROCESSING',
//     APPROVED: 'APPROVED',
//     REJECTED: 'REJECTED',
//     SHIPPED: 'SHIPPED'
// };

Object.freeze(USER_ROLE);
Object.freeze(SUPPLIER_BUSINESS_TYPE);
Object.freeze(SUPPLIER_PAYMENT_TERMS);
Object.freeze(PAYMENT_STATUS);
Object.freeze(PAYMENT_METHODS);
Object.freeze(PURCHASE_TYPE);
Object.freeze(PURCHASE_STATUS);
Object.freeze(TRANSFER_STATUS);
// Object.freeze(GENDER);

const CONSTANT_ENUM = {
    USER_ROLE,
    SUBSCRIPTION_TYPE,
    SUPPLIER_BUSINESS_TYPE,
    SUPPLIER_PAYMENT_TERMS,
    PAYMENT_STATUS,
    PAYMENT_METHODS,
    PURCHASE_TYPE,
    PURCHASE_STATUS,
    TRANSFER_STATUS
    // GENDER,
    // STATUS
};

module.exports = CONSTANT_ENUM;
