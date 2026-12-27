// const SalePaymentAllocationService = require('../services/payment-allocation-services');
// const Customer = require('../models/customer-model');
// const Sale = require('../models/new-sales-model');
// const Payment = require('../models/ledger-model').Payment;
// const { ErrorHandler } = require('../utils/error-handler');
// const { wrapAsync } = require('../utils/wrapAsync');

// const sendResponse = (res, data, message = '') => {
//     res.status(200).json({ data, message });
// };

// // =====================================================
// // PAYMENT WITH AUTOMATIC ALLOCATION
// // =====================================================

// // Create payment with automatic allocation to oldest unpaid sales
// const createPaymentWithAutoAllocation = wrapAsync(async (req, res) => {
//     const organization = req?.user?.organization?._id || req?.user?.organization;
//     const addedBy = req?.user?._id || req?.user?.systemRole?.user;

//     const {
//         customerId,
//         amount,
//         paymentDate = new Date(),
//         paymentMethod = 'cash',
//         digitalPaymentMethod,
//         transactionId,
//         notes
//     } = req.body;

//     // Validate customer
//     const customer = await Customer.findOne({
//         _id: customerId,
//         organization,
//         isDeleted: false
//     });

//     if (!customer) {
//         throw new ErrorHandler(404, 'Customer not found');
//     }

//     if (!amount || amount <= 0) {
//         throw new ErrorHandler(400, 'Payment amount must be greater than 0');
//     }

//     const paymentData = {
//         customer: customerId,
//         amount: parseFloat(amount),
//         paymentDate: new Date(paymentDate),
//         paymentMethod,
//         digitalPaymentMethod,
//         transactionId,
//         notes,
//         receivedBy: addedBy,
//         addedBy,
//         organization
//     };

//     const result = await SalePaymentAllocationService.processPaymentWithAllocation(paymentData);

//     // Populate the response
//     const populatedPayment = await Payment.findById(result.payment._id)
//         .populate('customer', 'name phone')
//         .populate('receivedBy', 'name');

//     sendResponse(res, {
//         payment: populatedPayment,
//         allocations: result.allocations,
//         unallocatedAmount: result.unallocatedAmount,
//         ledger: result.ledger
//     }, 'Payment processed and allocated successfully');
// });

// // =====================================================
// // PAYMENT FOR SPECIFIC SALE
// // =====================================================

// // Make payment for a specific sale
// const makePaymentForSale = wrapAsync(async (req, res) => {
//     const { saleId } = req.params;
//     const organization = req?.user?.organization?._id || req?.user?.organization;
//     const addedBy = req?.user?._id || req?.user?.systemRole?.user;

//     const {
//         amount,
//         paymentDate = new Date(),
//         paymentMethod = 'cash',
//         digitalPaymentMethod,
//         transactionId,
//         notes
//     } = req.body;

//     // Validate sale exists and belongs to organization
//     const sale = await Sale.findOne({
//         _id: saleId,
//         organization,
//         isDeleted: false
//     });

//     if (!sale) {
//         throw new ErrorHandler(404, 'Sale not found');
//     }

//     if (!amount || amount <= 0) {
//         throw new ErrorHandler(400, 'Payment amount must be greater than 0');
//     }

//     const paymentData = {
//         customer: sale.customer,
//         amount: parseFloat(amount),
//         paymentDate: new Date(paymentDate),
//         paymentMethod,
//         digitalPaymentMethod,
//         transactionId,
//         notes,
//         receivedBy: addedBy,
//         addedBy,
//         organization
//     };

//     const result = await SalePaymentAllocationService.makePaymentForSale(saleId, paymentData);

//     sendResponse(res, {
//         payment: result.payment,
//         allocation: result.allocation,
//         sale: result.sale,
//         ledger: result.ledger
//     }, 'Payment made for sale successfully');
// });

// // =====================================================
// // SALE PAYMENT TRACKING
// // =====================================================

// // Get payment history for a specific sale
// const getSalePaymentHistory = wrapAsync(async (req, res) => {
//     const { saleId } = req.params;
//     const organization = req?.user?.organization?._id || req?.user?.organization;

//     const result = await SalePaymentAllocationService.getSalePaymentHistory(saleId, organization);

//     sendResponse(res, result, 'Sale payment history retrieved successfully');
// });

// // Get customer sales with payment status
// const getCustomerSalesWithPayments = wrapAsync(async (req, res) => {
//     const { customerId } = req.params;
//     const organization = req?.user?.organization?._id || req?.user?.organization;
    
//     const {
//         paymentStatus,
//         startDate,
//         endDate,
//         sortBy = 'saleDate',
//         sortOrder = -1,
//         limit = 50,
//         skip = 0
//     } = req.query;

//     // Verify customer exists
//     const customer = await Customer.findOne({
//         _id: customerId,
//         organization,
//         isDeleted: false
//     });

//     if (!customer) {
//         throw new ErrorHandler(404, 'Customer not found');
//     }

//     const result = await SalePaymentAllocationService.getCustomerSalesWithPayments(
//         customerId,
//         organization,
//         {
//             paymentStatus,
//             startDate,
//             endDate,
//             sortBy,
//             sortOrder: parseInt(sortOrder),
//             limit: parseInt(limit),
//             skip: parseInt(skip)
//         }
//     );

//     sendResponse(res, result, 'Customer sales with payment status retrieved successfully');
// });

// // Get all unpaid/overdue sales across organization
// const getUnpaidSales = wrapAsync(async (req, res) => {
//     const organization = req?.user?.organization?._id || req?.user?.organization;
    
//     const {
//         paymentStatus = 'unpaid',
//         includeOverdue = true,
//         customerId,
//         sortBy = 'dueDate',
//         sortOrder = 1,
//         limit = 100,
//         skip = 0
//     } = req.query;

//     const query = {
//         organization,
//         isDeleted: false,
//         $or: []
//     };

//     // Add payment status conditions
//     if (paymentStatus === 'unpaid') {
//         query.$or.push({ paymentStatus: 'unpaid' });
//     } else if (paymentStatus === 'partial') {
//         query.$or.push({ paymentStatus: 'partial' });
//     } else {
//         query.$or.push(
//             { paymentStatus: 'unpaid' },
//             { paymentStatus: 'partial' }
//         );
//     }

//     // Include overdue sales
//     if (includeOverdue) {
//         query.$or.push({ isOverdue: true });
//     }

//     // Filter by customer if specified
//     if (customerId) {
//         query.customer = customerId;
//     }

//     const sales = await Sale.find(query)
//         .populate('customer', 'name phone')
//         .populate('salesman', 'name')
//         .sort({ [sortBy]: parseInt(sortOrder) })
//         .limit(parseInt(limit))
//         .skip(parseInt(skip));

//     const totalCount = await Sale.countDocuments(query);

//     // Calculate summary
//     const summary = await Sale.aggregate([
//         { $match: query },
//         {
//             $group: {
//                 _id: null,
//                 totalSales: { $sum: '$grandTotal' },
//                 totalOutstanding: { $sum: '$outstandingAmount' },
//                 totalPaid: { $sum: '$totalPaidAmount' },
//                 saleCount: { $sum: 1 },
//                 overdueCount: {
//                     $sum: { $cond: ['$isOverdue', 1, 0] }
//                 }
//             }
//         }
//     ]);

//     sendResponse(res, {
//         sales,
//         totalCount,
//         summary: summary[0] || {
//             totalSales: 0,
//             totalOutstanding: 0,
//             totalPaid: 0,
//             saleCount: 0,
//             overdueCount: 0
//         }
//     }, 'Unpaid sales retrieved successfully');
// });

// // =====================================================
// // PAYMENT REALLOCATION
// // =====================================================

// // Reallocate payment to different sales
// const reallocatePayment = wrapAsync(async (req, res) => {
//     const { paymentId } = req.params;
//     const organization = req?.user?.organization?._id || req?.user?.organization;
//     const updatedBy = req?.user?._id || req?.user?.systemRole?.user;

//     const { allocations } = req.body;

//     // Validate payment exists
//     const payment = await Payment.findOne({
//         _id: paymentId,
//         organization,
//         isDeleted: false
//     });

//     if (!payment) {
//         throw new ErrorHandler(404, 'Payment not found');
//     }

//     if (!Array.isArray(allocations) || allocations.length === 0) {
//         throw new ErrorHandler(400, 'Allocations array is required');
//     }

//     // Validate allocations format and totals
//     const totalAllocationAmount = allocations.reduce((sum, alloc) => {
//         if (!alloc.saleId || !alloc.amount || alloc.amount <= 0) {
//             throw new ErrorHandler(400, 'Invalid allocation format');
//         }
//         return sum + alloc.amount;
//     }, 0);

//     if (totalAllocationAmount > payment.amount) {
//         throw new ErrorHandler(400, 'Total allocation amount exceeds payment amount');
//     }

//     const result = await SalePaymentAllocationService.reallocatePayment(
//         paymentId,
//         allocations,
//         updatedBy,
//         organization
//     );

//     sendResponse(res, result, 'Payment reallocated successfully');
// });

// // =====================================================
// // REPORTING AND ANALYTICS
// // =====================================================

// // Get payment allocation summary
// const getPaymentAllocationSummary = wrapAsync(async (req, res) => {
//     const organization = req?.user?.organization?._id || req?.user?.organization;
//     const {
//         startDate,
//         endDate,
//         customerId
//     } = req.query;

//     const matchQuery = {
//         organization,
//         isDeleted: false
//     };

//     if (startDate || endDate) {
//         matchQuery.allocationDate = {};
//         if (startDate) matchQuery.allocationDate.$gte = new Date(startDate);
//         if (endDate) matchQuery.allocationDate.$lte = new Date(endDate);
//     }

//     if (customerId) {
//         matchQuery.customer = customerId;
//     }

//     const { SalePaymentAllocation } = require('../models/payment-allocation-model');

//     const summary = await SalePaymentAllocation.aggregate([
//         { $match: matchQuery },
//         {
//             $group: {
//                 _id: null,
//                 totalAllocations: { $sum: '$allocatedAmount' },
//                 allocationCount: { $sum: 1 },
//                 averageAllocation: { $avg: '$allocatedAmount' },
//                 autoAllocations: {
//                     $sum: { $cond: [{ $eq: ['$allocationType', 'auto'] }, 1, 0] }
//                 },
//                 manualAllocations: {
//                     $sum: { $cond: [{ $eq: ['$allocationType', 'manual'] }, 1, 0] }
//                 }
//             }
//         }
//     ]);

//     // Get top customers by allocation amount
//     const topCustomers = await SalePaymentAllocation.aggregate([
//         { $match: matchQuery },
//         {
//             $group: {
//                 _id: '$customer',
//                 totalAllocations: { $sum: '$allocatedAmount' },
//                 allocationCount: { $sum: 1 }
//             }
//         },
//         {
//             $lookup: {
//                 from: 'customers',
//                 localField: '_id',
//                 foreignField: '_id',
//                 as: 'customer'
//             }
//         },
//         { $unwind: '$customer' },
//         { $sort: { totalAllocations: -1 } },
//         { $limit: 10 },
//         {
//             $project: {
//                 customer: { name: '$customer.name', phone: '$customer.phone' },
//                 totalAllocations: 1,
//                 allocationCount: 1
//             }
//         }
//     ]);

//     sendResponse(res, {
//         summary: summary[0] || {
//             totalAllocations: 0,
//             allocationCount: 0,
//             averageAllocation: 0,
//             autoAllocations: 0,
//             manualAllocations: 0
//         },
//         topCustomers
//     }, 'Payment allocation summary retrieved successfully');
// });

// // Get overdue sales report
// const getOverdueSalesReport = wrapAsync(async (req, res) => {
//     const organization = req?.user?.organization?._id || req?.user?.organization;
//     const {
//         minDaysOverdue = 1,
//         sortBy = 'daysOverdue',
//         sortOrder = -1,
//         limit = 50,
//         skip = 0
//     } = req.query;

//     const currentDate = new Date();
    
//     const pipeline = [
//         {
//             $match: {
//                 organization,
//                 isDeleted: false,
//                 paymentStatus: { $in: ['unpaid', 'partial'] },
//                 dueDate: { $lt: currentDate }
//             }
//         },
//         {
//             $addFields: {
//                 daysOverdue: {
//                     $divide: [
//                         { $subtract: [currentDate, '$dueDate'] },
//                         1000 * 60 * 60 * 24
//                     ]
//                 }
//             }
//         },
//         {
//             $match: {
//                 daysOverdue: { $gte: parseInt(minDaysOverdue) }
//             }
//         },
//         {
//             $lookup: {
//                 from: 'customers',
//                 localField: 'customer',
//                 foreignField: '_id',
//                 as: 'customer'
//             }
//         },
//         { $unwind: '$customer' },
//         { $sort: { [sortBy]: parseInt(sortOrder) } },
//         { $skip: parseInt(skip) },
//         { $limit: parseInt(limit) }
//     ];

//     const overdueSales = await Sale.aggregate(pipeline);

//     // Get summary
//     const summaryPipeline = [
//         {
//             $match: {
//                 organization,
//                 isDeleted: false,
//                 paymentStatus: { $in: ['unpaid', 'partial'] },
//                 dueDate: { $lt: currentDate }
//             }
//         },
//         {
//             $addFields: {
//                 daysOverdue: {
//                     $divide: [
//                         { $subtract: [currentDate, '$dueDate'] },
//                         1000 * 60 * 60 * 24
//                     ]
//                 }
//             }
//         },
//         {
//             $match: {
//                 daysOverdue: { $gte: parseInt(minDaysOverdue) }
//             }
//         },
//         {
//             $group: {
//                 _id: null,
//                 totalOverdue: { $sum: '$outstandingAmount' },
//                 salesCount: { $sum: 1 },
//                 avgDaysOverdue: { $avg: '$daysOverdue' },
//                 maxDaysOverdue: { $max: '$daysOverdue' }
//             }
//         }
//     ];

//     const summaryResult = await Sale.aggregate(summaryPipeline);

//     sendResponse(res, {
//         overdueSales,
//         summary: summaryResult[0] || {
//             totalOverdue: 0,
//             salesCount: 0,
//             avgDaysOverdue: 0,
//             maxDaysOverdue: 0
//         }
//     }, 'Overdue sales report generated successfully');
// });

// module.exports = {
//     createPaymentWithAutoAllocation,
//     makePaymentForSale,
//     getSalePaymentHistory,
//     getCustomerSalesWithPayments,
//     getUnpaidSales,
//     reallocatePayment,
//     getPaymentAllocationSummary,
//     getOverdueSalesReport
// };