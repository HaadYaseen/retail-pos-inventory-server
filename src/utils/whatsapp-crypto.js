const crypto = require('crypto');
const config = require('../config/config');

const ALGO = 'aes-256-gcm';

function deriveKey() {
    const env = config.server.whatsappAuthEncryptionKey;
    if (env && /^[0-9a-fA-F]{64}$/.test(env)) {
        return Buffer.from(env, 'hex');
    }
    if (env && env.length >= 32) {
        return crypto.scryptSync(env, 'bhatti-wa-auth-v1', 32);
    }
    return crypto.scryptSync(String(config.server.jwtSecretKey || 'dev-insecure'), 'bhatti-wa-auth-v1', 32);
}

function encryptString(plain) {
    const key = deriveKey();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGO, key, iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decryptString(b64) {
    const key = deriveKey();
    const buf = Buffer.from(b64, 'base64');
    const iv = buf.subarray(0, 16);
    const tag = buf.subarray(16, 32);
    const enc = buf.subarray(32);
    const decipher = crypto.createDecipheriv(ALGO, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}

module.exports = { encryptString, decryptString };
