const mongoose = require('mongoose');
require('dotenv').config();
const syncSupplierIndexes = require('./sync-supplier-indexes');

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_DB_URL);

        console.log(`MongoDB Connected: ${conn.connection.host}`);
        await syncSupplierIndexes();
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

module.exports = connectDB;
