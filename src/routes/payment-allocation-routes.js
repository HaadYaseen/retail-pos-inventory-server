// const express = require('express');
// const paymentAllocationRouter = express.Router();
// const audit = require('../middleware/audit');
// const SalePaymentAllocationController = require('../controllers/payment-allocation-controller.js');
// const checkAuth = require('../middleware/check-auth.js');
// const authorizedRoles = require('../middleware/authorized-roles.js');
// const CONSTANT_ENUM = require('../helpers/constant-enums.js');

// const API = {
//     CREATE_PAYMENT_WITH_ALLOCATION: '/createPaymentWithAllocation',
//     MAKE_PAYMENT_FOR_SALE: '/makePaymentForSale/:saleId',
//     GET_SALE_PAYMENT_HISTORY: '/salePaymentHistory/:saleId',
//     GET_CUSTOMER_SALES_WITH_PAYMENTS: '/customerSalesWithPayments/:customerId',
//     GET_UNPAID_SALES: '/unpaidSales',
//     REALLOCATE_PAYMENT: '/reallocatePayment/:paymentId',
//     GET_PAYMENT_ALLOCATION_SUMMARY: '/paymentAllocationSummary',
//     GET_OVERDUE_SALES_REPORT: '/overdueSalesReport'
// };

// // Create payment with automatic allocation
// paymentAllocationRouter.post(
//     API.CREATE_PAYMENT_WITH_ALLOCATION,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.createPaymentWithAutoAllocation
// );

// // Make payment for a specific sale
// paymentAllocationRouter.post(
//     API.MAKE_PAYMENT_FOR_SALE,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.makePaymentForSale
// );

// // Get payment history for a specific sale
// paymentAllocationRouter.get(
//     API.GET_SALE_PAYMENT_HISTORY,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.getSalePaymentHistory
// );

// // Get customer sales with payment status
// paymentAllocationRouter.get(
//     API.GET_CUSTOMER_SALES_WITH_PAYMENTS,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.getCustomerSalesWithPayments
// );

// // Get all unpaid/overdue sales
// paymentAllocationRouter.get(
//     API.GET_UNPAID_SALES,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.getUnpaidSales
// );

// // Reallocate payment to different sales
// paymentAllocationRouter.put(
//     API.REALLOCATE_PAYMENT,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.reallocatePayment
// );

// // Get payment allocation summary
// paymentAllocationRouter.get(
//     API.GET_PAYMENT_ALLOCATION_SUMMARY,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.getPaymentAllocationSummary
// );

// // Get overdue sales report
// paymentAllocationRouter.get(
//     API.GET_OVERDUE_SALES_REPORT,
//     audit,
//     checkAuth,
//     authorizedRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]),
//     SalePaymentAllocationController.getOverdueSalesReport
// );

// module.exports = paymentAllocationRouter;