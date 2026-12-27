const mongoose = require('mongoose');

/**
 * Detects if MongoDB supports transactions
 * This works with both regular replica sets and MongoDB Atlas (which uses SRV connections)
 * 
 * @returns {Promise<boolean>} - True if transactions are supported
 */
const detectTransactionSupport = async () => {
    // Check if connection is ready
    if (mongoose.connection.readyState !== 1) {
        return false;
    }

    // Method 1: Check if connection string is Atlas (mongodb+srv://)
    // Atlas always uses replica sets, so transactions are supported
    const connectionString = process.env.MONGO_DB_URL || '';
    if (connectionString.includes('mongodb+srv://')) {
        // Atlas connection - always supports transactions
        return true;
    }

    // Method 2: Try to detect replica set from connection topology
    try {
        const topology = mongoose.connection.db?.topology;
        if (topology) {
            // Check if it's a replica set topology
            const topologyType = topology.constructor?.name;
            if (topologyType === 'ReplSet' || topologyType === 'NativeTopology') {
                return true;
            }
            
            // For newer MongoDB drivers, check topology description
            if (topology.s?.description?.type === 'ReplicaSetNoPrimary' || 
                topology.s?.description?.type === 'ReplicaSetWithPrimary') {
                return true;
            }
        }
    } catch (error) {
        // Ignore errors and try next method
    }

    // Method 3: Try to start a session and transaction (most reliable)
    // This is the definitive way to check if transactions work
    let session = null;
    try {
        session = await mongoose.startSession();
        
        // Try to start a transaction
        session.startTransaction();
        
        // If we get here, transactions are supported
        await session.abortTransaction();
        await session.endSession();
        return true;
    } catch (error) {
        // If starting transaction fails, transactions are not supported
        if (session) {
            try {
                await session.endSession();
            } catch (e) {
                // Ignore cleanup errors
            }
        }
        
        // Check if error indicates transaction not supported
        const errorMessage = error.message?.toLowerCase() || '';
        if (errorMessage.includes('transaction') && 
            (errorMessage.includes('not supported') || errorMessage.includes('requires a replica set'))) {
            return false;
        }
        
        // For other errors, assume transactions might work (could be a temporary issue)
        // Return false to be safe
        return false;
    }
};

/**
 * Safely start a MongoDB transaction session
 * Returns null if transactions are not supported (graceful fallback)
 * 
 * @returns {Promise<{session: mongoose.ClientSession | null, useTransactions: boolean}>}
 */
const startTransactionSession = async () => {
    const supportsTransactions = await detectTransactionSupport();
    
    if (!supportsTransactions) {
        return { session: null, useTransactions: false };
    }

    try {
        const session = await mongoose.startSession();
        session.startTransaction();
        return { session, useTransactions: true };
    } catch (error) {
        console.error('Failed to start transaction session:', error.message);
        return { session: null, useTransactions: false };
    }
};

module.exports = {
    detectTransactionSupport,
    startTransactionSession
};

