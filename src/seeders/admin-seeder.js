const mongoose = require('mongoose');
require('dotenv').config();
const UserServices = require('../services/user-services');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const User = require('../models/user-model');

const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.ADMIN_PASSWORD || '12345678';
const adminName = process.env.ADMIN_NAME || 'Admin';
const adminPhoneNumber = process.env.ADMIN_PHONE || 1234567890;
const adminAccountId = process.env.ADMIN_ACCOUNT_ID || 123456;
const MONGO_DB_URL = process.env.MONGO_DB_URL;

// Seed admin user function
async function seedAdmin() {
    try {
        let adminUser = await User.findOne({ email: adminEmail, role: CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN });
        if (!adminUser) {
            adminUser = await User.create({
                name: adminName,
                email: adminEmail,
                phoneNumber: String(adminPhoneNumber),
                password: adminPassword,
                role: CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN,
                isVerified: true,
                lastVisit: new Date()
            });

            console.log('Admin user created successfully:', adminUser);
        } else {
            console.log('Admin user already exists:', adminUser.email);
        }
    } catch (error) {
        console.error('Error seeding admin user:', error);
        throw error;
    }
}

(async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGO_DB_URL);
        console.log('Connected to MongoDB.');
        await seedAdmin();
        console.log('Admin seeding completed.');
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB.');
    } catch (error) {
        console.error('Admin seeding failed:', error);
    }
})();
