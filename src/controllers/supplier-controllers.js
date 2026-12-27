const Supplier = require('../models/supplier');
const SupplierServices = require('../services/supplier-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership } = require('../utils/common');
const { isOpeningBalanceLocked, markOpeningBalanceFinalized } = require('../utils/opening-balance-lock');

/** Remove blank phone/email from DB (legacy rows) */
const repairSupplierEmptyUniqueFields = async (organizationId) => {
    const orgFilter = { organization: organizationId };
    await Supplier.updateMany(
        {
            ...orgFilter,
            $or: [{ phone: null }, { phone: '' }, { phone: /^\s*$/ }]
        },
        { $unset: { phone: 1 } }
    );
    await Supplier.updateMany(
        {
            ...orgFilter,
            $or: [{ email: null }, { email: '' }, { email: /^\s*$/ }]
        },
        { $unset: { email: 1 } }
    );
};

const assertUniqueSupplierFields = async (organizationId, fields, excludeSupplierId = null) => {
    const baseFilter = { organization: organizationId };
    if (excludeSupplierId) {
        baseFilter._id = { $ne: excludeSupplierId };
    }

    const phone = fields.phone != null ? String(fields.phone).trim() : '';
    if (phone) {
        const existing = await Supplier.findOne({ ...baseFilter, phone })
            .select('name phone')
            .lean();
        if (existing) {
            throw new ErrorHandler(409, `A supplier named "${existing.name}" already uses phone number ${phone}.`, {
                field: 'phone',
                fieldErrors: { phone: `Phone number ${phone} is already used by ${existing.name}.` }
            });
        }
    }

    const email = fields.email != null ? String(fields.email).trim().toLowerCase() : '';
    if (email) {
        const existing = await Supplier.findOne({ ...baseFilter, email })
            .select('name email')
            .lean();
        if (existing) {
            throw new ErrorHandler(409, `A supplier named "${existing.name}" already uses email ${email}.`, {
                field: 'email',
                fieldErrors: { email: `Email ${email} is already used by ${existing.name}.` }
            });
        }
    }
};

const stripOptionalUniqueFields = (data) => {
    const next = { ...data };
    for (const field of ['phone', 'email']) {
        const value = next[field];
        if (value == null || (typeof value === 'string' && value.trim() === '')) {
            delete next[field];
        } else if (typeof value === 'string') {
            next[field] = field === 'email' ? value.trim().toLowerCase() : value.trim();
        }
    }
    return next;
};

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Helper function to clean empty strings from data
const cleanEmptyStrings = (obj) => {
    if (typeof obj !== 'object' || obj === null) return obj;

    const cleaned = {};
    for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'string' && value.trim() === '') {
            // Skip empty strings
            continue;
        } else if (value === null || value === undefined) {
            continue;
        } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
            // Recursively clean nested objects
            const cleanedNested = cleanEmptyStrings(value);
            if (Object.keys(cleanedNested).length > 0) {
                cleaned[key] = cleanedNested;
            }
        } else {
            cleaned[key] = value;
        }
    }
    return cleaned;
};

// Get all suppliers with pagination and search
const getAllSuppliers = wrapAsync(async (req, res) => {
    const { page = 1, limit = 10, search = '', sortBy = 'name', sortOrder = 'asc' } = req.query;
    const user = req.user;

    // Build search query
    const searchQuery = { organization: user?.organization?._id || user?.organization };
    if (search) {
        searchQuery.$or = [
            { name: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } }
        ];
    }

    // Build sort object
    const sortObject = {};
    sortObject[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const suppliers = await SupplierServices.getAllSuppliers(searchQuery);
    const totalCount = await Supplier.countDocuments(searchQuery);

    // Manual pagination since we need to sort and paginate
    const sortedSuppliers = suppliers.sort((a, b) => {
        let valA = a[sortBy];
        let valB = b[sortBy];

        if (typeof valA === 'string') {
            return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return sortOrder === 'asc' ? valA - valB : valB - valA;
    });

    const paginatedSuppliers = sortedSuppliers.slice((page - 1) * limit, page * limit);

    const response = {
        suppliers: paginatedSuppliers,
        pagination: {
            currentPage: parseInt(page),
            totalPages: Math.ceil(totalCount / parseInt(limit)),
            totalCount,
            limit: parseInt(limit)
        }
    };

    sendResponse(res, response, '');
});

// Get supplier by ID
const getSupplierById = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const supplier = await SupplierServices.getSupplier({
        _id: id,
        organization: user?.organization?._id || user?.organization
    });

    if (!supplier) {
        throw new ErrorHandler(404, 'Supplier not found');
    }

    sendResponse(res, supplier, '');
});

// Create new supplier
const createSupplier = wrapAsync(async (req, res) => {
    const supplierData = stripOptionalUniqueFields(cleanEmptyStrings(req.body));
    const user = req.user;
    const organizationId = user?.organization?._id || user?.organization;

    await repairSupplierEmptyUniqueFields(organizationId);
    await assertUniqueSupplierFields(organizationId, supplierData);

    const openingBalance = supplierData.openingBalance != null ? Number(supplierData.openingBalance) : supplierData.currentBalance != null ? Number(supplierData.currentBalance) : 0;

    const obVal = Number.isNaN(openingBalance) ? 0 : openingBalance;
    const supplier = await SupplierServices.createSupplier({
        ...supplierData,
        openingBalance: obVal,
        openingBalanceDate: new Date(),
        openingBalanceFinalized: Math.abs(obVal) > 1e-9,
        addedBy: user._id,
        organization: organizationId
    });

    const populatedSupplier = await SupplierServices.getSupplierById(supplier._id);
    sendResponse(res, populatedSupplier, 'Supplier created successfully');
});

// Update supplier
const updateSupplier = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const updateData = stripOptionalUniqueFields(cleanEmptyStrings(req.body));
    const user = req.user;
    const organizationId = user?.organization?._id || user?.organization;

    await repairSupplierEmptyUniqueFields(organizationId);

    // First check if supplier exists and belongs to user's organization
    const existingSupplier = await SupplierServices.getSupplierById(id);
    if (!existingSupplier) {
        throw new ErrorHandler(404, 'Supplier not found');
    }

    validateOrganizationOwnership(user, existingSupplier);

    const nextPhone = Object.prototype.hasOwnProperty.call(req.body, 'phone') ? updateData.phone || '' : existingSupplier.phone || '';
    const nextEmail = Object.prototype.hasOwnProperty.call(req.body, 'email') ? updateData.email || '' : existingSupplier.email || '';
    await assertUniqueSupplierFields(organizationId, { phone: nextPhone, email: nextEmail }, id);

    const setPatch = { ...updateData };
    const unsetPatch = {};
    // Clearing phone/email in the form should remove the field, not store a blank value
    if (Object.prototype.hasOwnProperty.call(req.body, 'phone') && !updateData.phone) {
        unsetPatch.phone = 1;
        delete setPatch.phone;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'email') && !updateData.email) {
        unsetPatch.email = 1;
        delete setPatch.email;
    }
    const openingBalanceProvided = Object.prototype.hasOwnProperty.call(updateData, 'openingBalance') || Object.prototype.hasOwnProperty.call(updateData, 'currentBalance');
    if (openingBalanceProvided) {
        if (isOpeningBalanceLocked(existingSupplier)) {
            delete setPatch.openingBalance;
            delete setPatch.currentBalance;
            delete setPatch.openingBalanceDate;
        } else {
            const nextOpening = updateData.openingBalance != null ? Number(updateData.openingBalance) : Number(updateData.currentBalance);
            setPatch.openingBalance = Number.isNaN(nextOpening) ? 0 : nextOpening;
            // Business rule: opening balance is effective on supplier creation date.
            setPatch.openingBalanceDate = existingSupplier.createdAt;
            setPatch.openingBalanceFinalized = true;
        }
    }

    const mongoUpdate = {
        ...(Object.keys(setPatch).length > 0 ? { $set: setPatch } : {}),
        ...(Object.keys(unsetPatch).length > 0 ? { $unset: unsetPatch } : {})
    };

    const supplier = await SupplierServices.updateSupplierById(id, mongoUpdate);
    sendResponse(res, supplier, 'Supplier updated successfully');
});

// Delete supplier
const deleteSupplier = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const supplier = await SupplierServices.getSupplierById(id);
    if (!supplier) {
        throw new ErrorHandler(404, 'Supplier not found');
    }

    validateOrganizationOwnership(user, supplier);

    await SupplierServices.deleteSupplierById(id);
    sendResponse(res, null, 'Supplier deleted successfully');
});

// Get suppliers for dropdown (simplified data)
const getSuppliersForDropdown = wrapAsync(async (req, res) => {
    const user = req.user;

    const suppliers = await SupplierServices.getSuppliersForDropdown({
        organization: user?.organization?._id || user?.organization,
        isActive: true
    });

    sendResponse(res, suppliers, '');
});

module.exports = {
    getAllSuppliers,
    getSupplierById,
    createSupplier,
    updateSupplier,
    deleteSupplier,
    getSuppliersForDropdown
};
