/**
 * Drops legacy unique supplier phone/email indexes and syncs schema indexes.
 * Mongoose would otherwise recreate unique indexes from older schema versions.
 */
const syncSupplierIndexes = async () => {
    try {
        const Supplier = require('../models/supplier');
        const collection = Supplier.collection;
        const indexes = await collection.indexes();

        for (const index of indexes) {
            const name = index.name;
            if (!name || name === '_id_') continue;

            const keys = index.key || {};
            const isOrgPhone = keys.organization === 1 && keys.phone === 1;
            const isOrgEmail = keys.organization === 1 && keys.email === 1;

            if (index.unique && (isOrgPhone || isOrgEmail)) {
                await collection.dropIndex(name).catch(() => {});
                console.log(`Dropped legacy supplier unique index: ${name}`);
            }
        }

        await Supplier.syncIndexes();
        console.log('Supplier indexes synced (non-unique phone/email)');
    } catch (err) {
        console.warn('Supplier index sync warning:', err.message);
    }
};

module.exports = syncSupplierIndexes;
