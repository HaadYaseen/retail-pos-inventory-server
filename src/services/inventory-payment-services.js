const InventoryPayment = require('../models/inventory-payment-model');

const createInventoryPayment = async (paymentData, session) => {
    const payment = new InventoryPayment(paymentData);
    await payment.save({ session });
    return payment;
};

module.exports = {
    createInventoryPayment
};