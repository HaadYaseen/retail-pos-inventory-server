const Supplier = require('../models/supplier');

const createSupplier = async (postData) => {
    return await Supplier.create(postData);
};

const getAllSuppliers = async (filter = {}) => {
    const suppliers = await Supplier.find(filter)
        .populate('addedBy', 'name')
        .populate('productCategories', 'name')
        .sort({ createdAt: -1 })
        .lean();
    return suppliers;
};

const getSupplierById = async (id) => {
    return await Supplier.findById(id)
        .populate('addedBy', 'name')
        .populate('productCategories', 'name')
        .lean();
};

const getSupplier = async (filter) => {
    return await Supplier.findOne({ ...filter })
        .populate('addedBy', 'name')
        .populate('productCategories', 'name')
        .lean();
};

const updateSupplierById = async (id, update) => {
    return await Supplier.findByIdAndUpdate(id, update, { new: true })
        .populate('addedBy', 'name')
        .populate('productCategories', 'name')
        .lean();
};

const deleteSupplierById = async (id) => {
    return await Supplier.findByIdAndDelete(id);
};

const getSuppliersForDropdown = async (filter = {}) => {
    const suppliers = await Supplier.find(filter)
        .select('_id name companyName phone')
        .sort({ name: 1 })
        .lean();
    return suppliers;
};

const SupplierServices = {
    createSupplier,
    getAllSuppliers,
    getSupplierById,
    getSupplier,
    updateSupplierById,
    deleteSupplierById,
    getSuppliersForDropdown
};

module.exports = SupplierServices; 