/* eslint-disable prettier/prettier */
const mongoose = require('mongoose');
const SubscriptionServices = require('../services/subscription-service');
require('dotenv').config();

const MONGO_DB_URL = process.env.MONGO_DB_URL;

const plans = [
    {
        name: 'Guard +',
        price: 12,
        interval: 'month',
        description: '12$ per month, 10 screen protectors per year, 1 claim per month. Register 1 device to protect.',
        numberOfProtectorsPerYear: 10,
        maxNumberOfDevices: 1,
        claimsPerMonth: 2
    },
    {
        name: 'Guard Ultra',
        price: 20,
        interval: 'month',
        description: '20$ per month, 20 screen protectors per year, 2 claims per month. Maximum register 2 devices to protect.',
        numberOfProtectorsPerYear: 20,
        maxNumberOfDevices: 2,
        claimsPerMonth: 2
    },
    {
        name: 'Guard Unlimited',
        price: 25,
        interval: 'month',
        description: '25$ per month, 20 screen protectors per year, 3 claims per month then UNLIMITED 50% OFF on all screen protectors',
        numberOfProtectorsPerYear: 20,
        maxNumberOfDevices: null,
        claimsPerMonth: 3
    }
];

// Seed subscriptions function
async function seedSubscriptions() {
    try {
        for (const plan of plans) {
            const createdPlan = await SubscriptionServices.createSubscription(plan);
            console.log('Created subscription:', createdPlan);
        }
        console.log('Subscription seeding complete.');
    } catch (error) {
        console.error('Error seeding subscriptions:', error);
    }
}

(async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGO_DB_URL);
        console.log('Connected to MongoDB.');
        await seedSubscriptions();
        console.log('Subscriptions seeding completed.');
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB.');
    } catch (error) {
        console.error('Subscriptions seeding failed:', error);
    }
})();
