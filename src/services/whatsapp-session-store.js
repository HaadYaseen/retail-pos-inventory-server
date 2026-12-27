const { Mutex } = require('async-mutex');
const { BufferJSON, initAuthCreds, proto } = require('@whiskeysockets/baileys');
const { encryptString, decryptString } = require('../utils/whatsapp-crypto');
const WhatsAppAuthKey = require('../models/whatsapp-auth-key-model');

function fixFileName(file) {
    return String(file || '')
        .replace(/\//g, '__')
        .replace(/:/g, '-');
}

function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function keyPrefixFor(orgId, connectionId) {
    return fixFileName(`${orgId}/${connectionId}`);
}

function storageKey(orgId, connectionId, relativePath) {
    const base = keyPrefixFor(orgId, connectionId);
    return `${base}__${fixFileName(relativePath)}`;
}

const locks = new Map();

function getLock(name) {
    let m = locks.get(name);
    if (!m) {
        m = new Mutex();
        locks.set(name, m);
    }
    return m;
}

async function writeData(data, storageName) {
    const mutex = getLock(storageName);
    await mutex.runExclusive(async () => {
        const json = JSON.stringify(data, BufferJSON.replacer);
        const enc = encryptString(json);
        await WhatsAppAuthKey.findOneAndUpdate({ name: storageName }, { name: storageName, encryptedPayload: enc }, { upsert: true });
    });
}

async function readData(storageName) {
    const mutex = getLock(storageName);
    return mutex.runExclusive(async () => {
        const doc = await WhatsAppAuthKey.findOne({ name: storageName }).lean();
        if (!doc?.encryptedPayload) return null;
        const json = decryptString(doc.encryptedPayload);
        return JSON.parse(json, BufferJSON.reviver);
    });
}

async function removeData(storageName) {
    const mutex = getLock(storageName);
    await mutex.runExclusive(async () => {
        await WhatsAppAuthKey.deleteOne({ name: storageName });
    });
}

/**
 * Mongo-backed Baileys auth for one WhatsApp connection (namespaced by org + connection id).
 * Mirrors shopify-cod session.store.ts.
 */
async function createMongoAuthState(orgId, connectionId) {
    const keyFor = (rel) => storageKey(orgId, connectionId, rel);
    const credsName = keyFor('creds.json');
    const creds = (await readData(credsName)) || initAuthCreds();

    const keys = {
        get: async (type, ids) => {
            const data = {};
            await Promise.all(
                ids.map(async (id) => {
                    let value = await readData(keyFor(`${type}-${id}.json`));
                    if (type === 'app-state-sync-key' && value) {
                        value = proto.Message.AppStateSyncKeyData.fromObject(value);
                    }
                    if (value !== null && value !== undefined) {
                        data[id] = value;
                    }
                })
            );
            return data;
        },
        set: async (data) => {
            const tasks = [];
            for (const category of Object.keys(data)) {
                const bucket = data[category];
                if (!bucket) continue;
                for (const id of Object.keys(bucket)) {
                    const value = bucket[id];
                    const file = `${category}-${id}.json`;
                    tasks.push(value ? writeData(value, keyFor(file)) : removeData(keyFor(file)));
                }
            }
            await Promise.all(tasks);
        }
    };

    const state = { creds, keys };

    return {
        state,
        saveCreds: () => writeData(creds, credsName)
    };
}

async function clearWhatsAppAuthState(orgId, connectionId) {
    const prefix = `${keyPrefixFor(orgId, connectionId)}__`;
    await WhatsAppAuthKey.deleteMany({ name: new RegExp(`^${escapeRegex(prefix)}`) });
}

module.exports = {
    createMongoAuthState,
    clearWhatsAppAuthState,
    storageKey,
    keyPrefixFor
};
