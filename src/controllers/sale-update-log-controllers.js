const SaleUpdateLogServices = require('../services/sale-update-log-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { default: mongoose } = require('mongoose');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

// Get all sale update logs with filters
const getAllSaleUpdateLogs = wrapAsync(async (req, res) => {
    const { 
        page = 1, 
        limit = 20, 
        branch, 
        updatedBy, 
        sale, 
        startDate, 
        endDate,
        minValueChange,
        maxValueChange
    } = req.query;

    const filters = {};
    
    // Apply role-based filtering
    if (req.user.role === 'admin') {
        // Admin can see all logs, apply any filters they specify
        if (branch) filters.branch = branch;
        if (updatedBy) filters.updatedBy = updatedBy;
        if (sale) filters.sale = sale;
    } else if (['manager', 'assistant_manager', 'user'].includes(req.user.role)) {
        // Staff can see organization logs; branch filter applies when the user is assigned to one
        if (req.user.branch?._id) {
            filters.branch = req.user.branch._id;
        }
        if (updatedBy) filters.updatedBy = updatedBy;
        if (sale) filters.sale = sale;
    } else {
        // Other roles cannot access logs
        throw new ErrorHandler(403, 'Unauthorized access to sale update logs');
    }

    // Apply date and value filters for all authorized users
    if (startDate || endDate) {
        if (startDate) filters.startDate = startDate;
        if (endDate) filters.endDate = endDate;
    }
    if (minValueChange) filters.minValueChange = parseFloat(minValueChange);
    if (maxValueChange) filters.maxValueChange = parseFloat(maxValueChange);

    const result = await SaleUpdateLogServices.getAllUpdateLogs(
        filters, 
        parseInt(page), 
        parseInt(limit)
    );

    sendResponse(res, result);
});

// Get sale update logs for a specific sale
const getSaleUpdateLogs = wrapAsync(async (req, res) => {
    const { saleId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Check permissions - admin can view all, others can only view their branch
    if (req.user.role !== 'admin') {
        // For non-admin users, we need to verify the sale belongs to their branch
        const Sale = require('../models/new-sales-model');
        const sale = await Sale.findById(saleId).select('branch');
        
        if (!sale) {
            throw new ErrorHandler(404, 'Sale not found');
        }
        
        if (req.user.branch?._id && sale.branch && sale.branch.toString() !== req.user.branch._id.toString()) {
            throw new ErrorHandler(403, 'Unauthorized access to sale update logs');
        }
    }

    const result = await SaleUpdateLogServices.getSaleUpdateLogs(
        saleId, 
        parseInt(page), 
        parseInt(limit)
    );

    sendResponse(res, result);
});

// Get specific sale update log by ID
const getSaleUpdateLogById = wrapAsync(async (req, res) => {
    const { logId } = req.params;

    // Check permissions - admin can view all, others can only view their branch
    if (req.user.role !== 'admin') {
        // For non-admin users, we need to verify the log belongs to their branch
        const SaleUpdateLog = require('../models/sale-update-log-model');
        const log = await SaleUpdateLog.findById(logId).select('branch');
        
        if (!log) {
            throw new ErrorHandler(404, 'Update log not found');
        }
        
        if (req.user.branch?._id && log.branch && log.branch.toString() !== req.user.branch._id.toString()) {
            throw new ErrorHandler(403, 'Unauthorized access to update log');
        }
    }

    const log = await SaleUpdateLogServices.getUpdateLogById(logId);
    sendResponse(res, log);
});

// Get sale update logs summary/statistics
const getSaleUpdateLogsSummary = wrapAsync(async (req, res) => {
    const { startDate, endDate, branch } = req.query;

    // Check permissions
    if (!['admin', 'manager', 'assistant_manager', 'user'].includes(req.user.role)) {
        throw new ErrorHandler(403, 'Unauthorized access to sale update logs summary');
    }

    const SaleUpdateLog = require('../models/sale-update-log-model');
    
    // Build query
    const query = {};
    if (startDate && endDate) {
        query.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
        };
    }
    
    // Apply role-based filtering
    if (req.user.role === 'admin') {
        // Admin can see all branches or filter by specific branch
        if (branch) {
            query.branch = branch;
        }
    } else {
        // Branch managers and assistant managers can only see their branch
        if (req.user.branch?._id) {
            query.branch = req.user.branch._id;
        }
    }

    // Get summary statistics
    const [
        totalUpdates,
        totalValueChange,
        averageValueChange,
        updatesByBranch,
        updatesByUser,
        recentUpdates
    ] = await Promise.all([
        // Total number of updates
        SaleUpdateLog.countDocuments(query),
        
        // Total value change
        SaleUpdateLog.aggregate([
            { $match: query },
            { $group: { _id: null, total: { $sum: '$changes.summary.totalValueChange' } } }
        ]),
        
        // Average value change
        SaleUpdateLog.aggregate([
            { $match: query },
            { $group: { _id: null, avg: { $avg: '$changes.summary.totalValueChange' } } }
        ]),
        
        // Updates by branch
        SaleUpdateLog.aggregate([
            { $match: query },
            { $group: { _id: '$branch', count: { $sum: 1 } } },
            { $lookup: { from: 'branches', localField: '_id', foreignField: '_id', as: 'branch' } },
            { $unwind: '$branch' },
            { $project: { branchName: '$branch.name', count: 1 } }
        ]),
        
        // Updates by user
        SaleUpdateLog.aggregate([
            { $match: query },
            { $group: { _id: '$updatedBy', count: { $sum: 1 } } },
            { $lookup: { from: 'User', localField: '_id', foreignField: '_id', as: 'user' } },
            { $unwind: '$user' },
            { $project: { userName: '$user.name', count: 1 } }
        ]),
        
        // Recent updates (last 10)
        SaleUpdateLog.find(query)
            .populate('sale', 'customSaleId')
            .populate('updatedBy', 'name')
            .populate('branch', 'name')
            .sort({ createdAt: -1 })
            .limit(10)
            .lean()
    ]);

    const summary = {
        totalUpdates,
        totalValueChange: totalValueChange[0]?.total || 0,
        averageValueChange: averageValueChange[0]?.avg || 0,
        updatesByBranch,
        updatesByUser,
        recentUpdates
    };

    sendResponse(res, summary);
});

module.exports = {
    getAllSaleUpdateLogs,
    getSaleUpdateLogs,
    getSaleUpdateLogById,
    getSaleUpdateLogsSummary
}; 