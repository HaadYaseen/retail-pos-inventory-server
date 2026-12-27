const Customer = require('../models/customer-model');
const User = require('../models/user-model');
const { default: mongoose } = require('mongoose');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { cleanEmptyStrings, validateOrganizationOwnership } = require('../utils/common');
const { isOpeningBalanceLocked, markOpeningBalanceFinalized } = require('../utils/opening-balance-lock');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

const getPaginatedCustomers = wrapAsync(async (req, res) => {
    const { page, limit, search } = res.locals.jsonReq;
    const organization = req?.user?.organization?._id || req?.user?.organization;

    // Build search query
    const searchQuery = {
        organization: organization,
        isDeleted: { $ne: true } // Exclude soft-deleted customers
    };

    // Add search functionality
    if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        searchQuery.$or = [{ name: { $regex: searchRegex } }, { phone: { $regex: searchRegex } }, { email: { $regex: searchRegex } }, { userName: { $regex: searchRegex } }];
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute query with pagination
    const [customers, totalCount] = await Promise.all([
        Customer.find(searchQuery)
            .select('name phone email userName isFavCustomer openingBalance openingBalanceDate totalOutstandingDebt totalAvailableCredit totalAppliedCredit createdAt')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Customer.countDocuments(searchQuery)
    ]);

    // Format response
    const responseData = {
        customers: customers,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalCount / limit),
            totalCount: totalCount,
            limit: limit,
            hasNext: skip + customers.length < totalCount,
            hasPrev: page > 1
        },
        searchTerm: search || null
    };

    sendResponse(res, responseData, 'Customers fetched successfully');
});

const updateCustomerOpeningBalance = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { openingBalance } = req.body;
    const organization = req?.user?.organization?._id || req?.user?.organization;

    const customer = await Customer.findOne({
        _id: id,
        organization,
        isDeleted: { $ne: true }
    });
    if (!customer) {
        throw new ErrorHandler(404, 'Customer not found');
    }

    if (isOpeningBalanceLocked(customer)) {
        throw new ErrorHandler(400, 'Opening balance cannot be changed once it has been set.');
    }

    customer.openingBalance = Number(openingBalance || 0);
    // Business rule: opening balance effective date remains customer creation date.
    customer.openingBalanceDate = customer.createdAt;
    markOpeningBalanceFinalized(customer);
    await customer.save();

    sendResponse(
        res,
        {
            _id: customer._id,
            openingBalance: customer.openingBalance,
            openingBalanceDate: customer.openingBalanceDate
        },
        'Customer opening balance updated successfully'
    );
});

const createCustomer = wrapAsync(async (req, res) => {
    const payload = cleanEmptyStrings(req.body);
    const organization = req?.user?.organization?._id || req?.user?.organization;
    const addedBy = req.user._id;

    const customerUser = await User.create({
        name: payload.name,
        phoneNumber: payload.phone,
        role: CONSTANT_ENUM.USER_ROLE.CUSTOMER,
        password: 'password123',
        addedBy,
        organization
    });

    const obNum = Number(payload.openingBalance || 0);
    const customer = await Customer.create({
        user: customerUser._id,
        name: payload.name,
        phone: payload.phone,
        openingBalance: Number.isNaN(obNum) ? 0 : obNum,
        openingBalanceDate: new Date(),
        openingBalanceFinalized: Math.abs(Number.isNaN(obNum) ? 0 : obNum) > 1e-9,
        addedBy,
        organization
    });

    sendResponse(res, customer, 'Customer created successfully');
});

const updateCustomer = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const payload = cleanEmptyStrings(req.body);
    const customer = await Customer.findOne({
        _id: id,
        isDeleted: { $ne: true }
    });

    if (!customer) {
        throw new ErrorHandler(404, 'Customer not found');
    }

    validateOrganizationOwnership(req.user, customer);

    customer.name = payload.name;
    customer.phone = payload.phone;

    if (Object.prototype.hasOwnProperty.call(payload, 'openingBalance')) {
        if (isOpeningBalanceLocked(customer)) {
            // Ignore opening balance changes when locked
        } else {
            const nextOb = Number(payload.openingBalance || 0);
            customer.openingBalance = Number.isNaN(nextOb) ? 0 : nextOb;
            customer.openingBalanceDate = customer.createdAt;
            markOpeningBalanceFinalized(customer);
        }
    }

    await customer.save();

    if (customer.user) {
        await User.findByIdAndUpdate(customer.user, {
            name: payload.name,
            phoneNumber: payload.phone
        });
    }

    sendResponse(res, customer, 'Customer updated successfully');
});

const deleteCustomer = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const customer = await Customer.findOne({
        _id: id,
        isDeleted: { $ne: true }
    });

    if (!customer) {
        throw new ErrorHandler(404, 'Customer not found');
    }

    validateOrganizationOwnership(req.user, customer);

    customer.isDeleted = true;
    customer.deletedAt = new Date();
    customer.deletedBy = req.user._id;
    await customer.save();

    if (customer.user) {
        await User.findByIdAndUpdate(customer.user, {
            isDeleted: true,
            deletedAt: new Date(),
            deletedBy: req.user._id
        });
    }

    sendResponse(res, null, 'Customer deleted successfully');
});

module.exports = {
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getPaginatedCustomers,
    updateCustomerOpeningBalance
};
