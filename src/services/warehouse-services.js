const Warehouse = require('../models/Warehouse');

const createWarehouse = async (postData) => {
    return await Warehouse.create(postData);
};

const getAllWarehouses = async (filter = {}) => {
    const warehouses = await Warehouse.find(filter).sort({ createdAt: -1 }).lean();
    return warehouses;
};

const getWarehouseById = async (id) => await Warehouse.findById(id).lean();

const updateWarehouseById = async (id, update) => {
    return await Warehouse.findByIdAndUpdate(id, update, { new: true }).lean();
};

const deleteWarehouseById = async (id) => await Warehouse.findByIdAndDelete(id);

const WarehouseServices = {
    createWarehouse,
    getAllWarehouses,
    getWarehouseById,
    updateWarehouseById,
    deleteWarehouseById
};

module.exports = WarehouseServices;
