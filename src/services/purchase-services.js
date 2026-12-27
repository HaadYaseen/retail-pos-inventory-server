const Purchase = require('../models/purchase-model');

const createPurchase = async (purchaseData, session) => {
    const purchase = new Purchase(purchaseData);
    await purchase.save({ session });
    return purchase;
};

module.exports = {
    createPurchase
};