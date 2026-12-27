const Stock = require('../models/stock-model');

const createStock = async (stockData, session) => {
    const stock = new Stock(stockData);
    await stock.save({ session });
    return stock;
};

module.exports = {
    createStock
};