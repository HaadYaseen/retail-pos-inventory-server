const express = require('express');
const customerRouter = express.Router();
const checkAuth = require('../middleware/check-auth.js');
const authorizedRoles = require('../middleware/authorized-roles.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const audit = require('../middleware/audit.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const Customer = require('../models/customer-model');
const { celebrate } = require('celebrate');
const customerSchema = require('../request-schemas/customer-schema.js');
const customerPurchaseHistorySchema = require('../request-schemas/customer-schema.js');
const Sale = require('../models/new-sales-model.js');
const CustomerController = require('../controllers/customer-controllers.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');

const API = {
    GET_MY_CUSTOMER_PORTAL: '/me',
    GET_ALL_CUSTOMERS: '/all',
    GET_PAGINATED_CUSTOMERS: '/get-paginated-customers',
    GET_CUSTOMER_PURCHASE_HISTORY: '/purchase-history',
    UPDATE_CUSTOMER_OPENING_BALANCE: '/opening-balance/:id',
    CREATE_CUSTOMER: '/create',
    UPDATE_CUSTOMER: '/update/:id',
    DELETE_CUSTOMER: '/delete/:id'
};

customerRouter.get(API.GET_MY_CUSTOMER_PORTAL, checkAuth, async (req, res) => {
    try {
        if (req.user.role !== CONSTANT_ENUM.USER_ROLE.CUSTOMER) {
            return res.status(403).json({ message: 'Customer portal is only available to customer accounts' });
        }

        const organization = req?.user?.organization?._id || req?.user?.organization;
        const customer = await Customer.findOne({
            user: req.user._id,
            organization,
            isDeleted: { $ne: true }
        }).lean();

        if (!customer) {
            return res.status(404).json({ message: 'Customer profile not found' });
        }

        const sales = await Sale.find({
            customer: customer._id,
            organization,
            $or: [{ isParentSale: true }, { parentSale: { $exists: false } }, { parentSale: null }]
        })
            .populate('branch', 'name')
            .populate('salesman', 'name phone')
            .sort({ createdAt: -1 })
            .limit(20)
            .lean();

        res.status(200).json({
            status: true,
            data: {
                customer,
                sales,
                totals: {
                    purchases: sales.length,
                    spent: sales.reduce((sum, sale) => sum + (sale.grandTotal || 0), 0),
                    outstanding: customer.totalOutstandingDebt || 0,
                    credit: customer.totalAvailableCredit || 0
                }
            }
        });
    } catch (error) {
        res.status(500).json({ message: 'Failed to load customer portal', error: error.message });
    }
});

customerRouter.get(
    API.GET_PAGINATED_CUSTOMERS,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.customers),
    audit,
    celebrate(customerSchema.getPaginatedCustomers),
    CustomerController.getPaginatedCustomers
);

customerRouter.patch(
    API.UPDATE_CUSTOMER_OPENING_BALANCE,
    checkAuth,
    authorizePermissions(PERMISSION_SCOPES.customers),
    audit,
    celebrate(customerSchema.updateCustomerOpeningBalance),
    CustomerController.updateCustomerOpeningBalance
);

customerRouter.post(API.CREATE_CUSTOMER, checkAuth, authorizePermissions(PERMISSION_SCOPES.customers), audit, celebrate(customerSchema.createCustomer), CustomerController.createCustomer);

customerRouter.put(API.UPDATE_CUSTOMER, checkAuth, authorizePermissions(PERMISSION_SCOPES.customers), audit, celebrate(customerSchema.updateCustomer), CustomerController.updateCustomer);

customerRouter.delete(API.DELETE_CUSTOMER, checkAuth, authorizePermissions(PERMISSION_SCOPES.customers), audit, celebrate(customerSchema.deleteCustomer), CustomerController.deleteCustomer);

customerRouter.get(
    API.GET_ALL_CUSTOMERS,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    async (req, res) => {
        try {
            const CustomerCredit = require('../models/customer-credit-model');
            const CustomerDebt = require('../models/customer-debt-model');

            const organization = req?.user?.organization?._id || req?.user?.organization;

            // Get customers with basic info
            const customers = await Customer.find({
                organization: organization,
                isDeleted: false
            }).select(
                'name phone email isFavCustomer totalAvailableCredit totalAppliedCredit totalOutstandingDebt openingBalance openingBalanceDate openingBalanceFinalized'
            );

            // Get credit and debt summaries for each customer
            const customersWithFinancials = await Promise.all(
                customers.map(async (customer) => {
                    // Get available credits
                    const availableCredits = await CustomerCredit.find({
                        customer: customer._id,
                        organization: organization,
                        status: 'available',
                        isDeleted: false
                    }).select('creditAmount remainingCredit createdAt');

                    // Get outstanding debts
                    const outstandingDebts = await CustomerDebt.find({
                        customer: customer._id,
                        organization: organization,
                        status: { $ne: 'paid' },
                        isDeleted: false
                    }).select('debtAmount remainingDebt createdAt');

                    return {
                        _id: customer._id,
                        name: customer.name,
                        phone: customer.phone,
                        email: customer.email,
                        isFavCustomer: customer.isFavCustomer,
                        totalAvailableCredit: customer.totalAvailableCredit,
                        totalAppliedCredit: customer.totalAppliedCredit,
                        totalOutstandingDebt: customer.totalOutstandingDebt,
                        openingBalance: customer.openingBalance || 0,
                        openingBalanceDate: customer.openingBalanceDate || customer.createdAt || null,
                        openingBalanceFinalized: Boolean(customer.openingBalanceFinalized),
                        availableCredits: availableCredits,
                        outstandingDebts: outstandingDebts,
                        hasAvailableCredits: customer.totalAvailableCredit > 0,
                        hasOutstandingDebts: customer.totalOutstandingDebt > 0
                    };
                })
            );

            res.status(200).json(customersWithFinancials);
        } catch (error) {
            res.status(500).json({ message: 'Failed to fetch customers', error });
        }
    }
);

customerRouter.get(
    API.GET_CUSTOMER_PURCHASE_HISTORY,
    checkAuth,
    authorizedRoles([CONSTANT_ENUM.USER_ROLE.ADMIN, CONSTANT_ENUM.USER_ROLE.MANAGER, CONSTANT_ENUM.USER_ROLE.ASSISTANT_MANAGER, CONSTANT_ENUM.USER_ROLE.USER, CONSTANT_ENUM.USER_ROLE.SALESMAN]),
    celebrate(customerPurchaseHistorySchema.getCustomerPurchaseHistory),
    async (req, res) => {
        try {
            const { page = 1, limit = 10, search = '', sortBy = 'totalSpent', sortOrder = 'desc' } = req.query;
            console.log('req.query: ', req.query);
            // Build search query
            const searchQuery = { organization: req?.user?.organization?._id || req?.user?.organization };
            if (search) {
                searchQuery.$or = [{ name: { $regex: search, $options: 'i' } }, { phone: { $regex: search, $options: 'i' } }];
            }

            const customers = await Customer.find(searchQuery).lean();

            // First get parent sales to avoid duplicates
            const parentSales = await Sale.find({
                customer: { $in: customers.map((c) => c._id) },
                organization: req?.user?.organization?._id || req?.user?.organization,
                isParentSale: true // Only fetch parent sales to avoid duplicate entries from updates
            })
                .populate('salesman', 'name phone')
                .populate('branch', 'name')
                .populate({
                    path: 'saleLines.variant',
                    select: 'size design colour material salePrice product',
                    populate: {
                        path: 'product',
                        select: 'name'
                    }
                })
                .lean();

            // For each parent sale, get the most recent child sale to get current state
            const sales = await Promise.all(
                parentSales.map(async (parentSale) => {
                    const latestChildSale = await Sale.findOne({
                        parentSale: parentSale._id,
                        organization: req?.user?.organization?._id || req?.user?.organization
                    })
                        .populate('salesman', 'name phone')
                        .populate('branch', 'name')
                        .populate({
                            path: 'saleLines.variant',
                            select: 'size design colour material salePrice product',
                            populate: {
                                path: 'product',
                                select: 'name'
                            }
                        })
                        .sort({ createdAt: -1 })
                        .lean();

                    // Return the latest child sale if it exists, otherwise return the parent sale
                    return latestChildSale || parentSale;
                })
            );

            const salesByCustomerId = sales.reduce((acc, sale) => {
                const customerId = sale.customer.toString();
                if (!acc[customerId]) {
                    acc[customerId] = [];
                }
                acc[customerId].push(sale);
                return acc;
            }, {});

            let customerData = customers.map((customer) => {
                const customerSales = salesByCustomerId[customer._id.toString()] || [];
                return {
                    ...customer,
                    sales: customerSales,
                    totalSpent: customerSales.reduce((sum, sale) => sum + sale.grandTotal, 0),
                    totalPurchases: customerSales.length,
                    lastPurchaseDate: customerSales.length > 0 ? customerSales.reduce((latest, sale) => (sale.saleDate > latest ? sale.saleDate : latest), customerSales[0].saleDate) : null
                };
            });

            // Sorting
            customerData.sort((a, b) => {
                let valA = a[sortBy];
                let valB = b[sortBy];

                if (sortBy === 'lastPurchaseDate') {
                    valA = a.lastPurchaseDate ? new Date(a.lastPurchaseDate).getTime() : 0;
                    valB = b.lastPurchaseDate ? new Date(b.lastPurchaseDate).getTime() : 0;
                }

                if (typeof valA === 'string') {
                    return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
                }
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            });

            const totalCount = customerData.length;
            const paginatedData = customerData.slice((page - 1) * limit, page * limit);

            res.status(200).json({
                customers: paginatedData,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages: Math.ceil(totalCount / parseInt(limit)),
                    totalCount,
                    limit: parseInt(limit)
                }
            });
        } catch (error) {
            console.error('Error fetching customer purchase history:', error);
            res.status(500).json({ message: 'Failed to fetch customer purchase history', error: error.message });
        }
    }
);

module.exports = customerRouter;
