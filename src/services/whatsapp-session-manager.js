const path = require('path');
const fs = require('fs').promises;
const pino = require('pino');
const QRCode = require('qrcode');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { DisconnectReason, fetchLatestBaileysVersion, downloadMediaMessage, getContentType, extractMessageContent, jidNormalizedUser, isJidUser, isLidUser } = require('@whiskeysockets/baileys');
const { canonicalizeChatJid } = require('../utils/whatsapp-jid-utils');

const FALLBACK_WA_VERSION = [2, 3000, 1015901307];

const config = require('../config/config');
const { emitWhatsApp } = require('../socket/io-server');
const Organization = require('../models/organization');
const WhatsAppConnection = require('../models/whatsapp-connection-model');
const WhatsAppChat = require('../models/whatsapp-chat-model');
const WhatsAppMessage = require('../models/whatsapp-message-model');
const { connectionOrgIds, authStorageOrgIdString } = require('../utils/whatsapp-connection-utils');
const { createMongoAuthState, clearWhatsAppAuthState } = require('./whatsapp-session-store');

const logger = pino({ level: 'silent' });

/** @typedef {{ sock: import('@whiskeysockets/baileys').WASocket|null, orgId: string, pairStatus: 'offline'|'connecting'|'qr'|'online', lastQr: string|null, reconnectTimer: ReturnType<typeof setTimeout>|null, startChain: Promise<import('@whiskeysockets/baileys').WASocket|null>|null, lastPushedWaId?: string }} WaRow */

/** @type {Map<string, WaRow>} */
const sessionRows = new Map();

/** Bumped on stop / reset so in-flight bootstrap exits (row may be deleted; epoch lives here). */
const epochByConn = new Map();

const manualDisconnect = new Set();

/**
 * Last outbound message protos per connection. Baileys calls `getMessage` when the recipient
 * asks for a retry; the default implementation returns undefined, which leaves their phone stuck on
 * "Waiting for this message. This may take a while."
 */
const MAX_OUTBOUND_PROTO_CACHE = 450;
/** @type {Map<string, Map<string, import('@whiskeysockets/baileys').proto.Message>>} */
const outboundProtoByConnection = new Map();

function outboundCacheKeyFull(key) {
    if (!key?.id) return null;
    return [jidNormalizedUser(String(key.remoteJid || '')), String(key.id), key.fromMe ? '1' : '0', key.participant ? jidNormalizedUser(String(key.participant)) : ''].join('\x01');
}

/** LID / PN mismatch on retry keys — still match by id + fromMe. */
function outboundCacheKeyIdOnly(key) {
    if (!key?.id) return null;
    return `id:${key.fromMe ? '1' : '0'}:${String(key.id)}`;
}

/** Clone Baileys proto for Mongo — recipient retry must get the same shape we sent. */
function cloneMessageProto(msg) {
    if (!msg || typeof msg !== 'object') return null;
    try {
        return JSON.parse(
            JSON.stringify(msg, (_k, val) => {
                if (typeof val === 'bigint') return val.toString();
                return val;
            })
        );
    } catch {
        return null;
    }
}

/**
 * Fallback when cache/DB proto missing. Baileys usually sends long/formatted text as extendedTextMessage.
 */
function textToWaMessageProto(text) {
    const t = String(text || '');
    if (!t) return undefined;
    return { extendedTextMessage: { text: t } };
}

/** All JID forms that may appear on retry keys for the same outbound message. */
function peerJidVariants(connectionId, jid) {
    const out = [];
    const n = jid ? jidNormalizedUser(String(jid)) : '';
    if (!n) return out;
    out.push(n);
    const map = getLidPnMap(connectionId);
    if (isLidUser(n)) {
        const pn = map.get(n);
        if (pn) out.push(pn);
    } else if (isJidUser(n)) {
        for (const [lid, pn] of map.entries()) {
            if (pn === n) out.push(lid);
        }
    }
    return [...new Set(out)];
}

function cacheProtoUnderKeys(bucket, key, message) {
    if (!key?.id || !message) return;
    const k1 = outboundCacheKeyFull(key);
    const k2 = outboundCacheKeyIdOnly(key);
    if (k1) bucket.set(k1, message);
    if (k2) bucket.set(k2, message);
}

/**
 * Prefer @s.whatsapp.net for sends — encrypts for all linked devices (phone + web).
 * Stay on @lid only when no phone JID is known yet.
 */
function resolveOutboundSendJidSync(connectionId, jid) {
    const n = jidNormalizedUser(String(jid || ''));
    if (!n) return n;
    if (isJidUser(n)) return canonicalizeChatJid(n);
    if (isLidUser(n)) {
        const pn = getLidPnMap(connectionId).get(n);
        if (pn) return pn;
        return n;
    }
    return canonicalizeChatJid(n);
}

async function lookupPnForLidJid(connectionId, lidJid) {
    const lidNorm = jidNormalizedUser(String(lidJid || ''));
    if (!isLidUser(lidNorm)) return null;
    const cached = getLidPnMap(connectionId).get(lidNorm);
    if (cached) return cached;

    const row = await WhatsAppMessage.findOne({
        connection: connectionId,
        chatJid: lidNorm,
        'rawPayload.peerPn': { $exists: true, $ne: '' }
    })
        .sort({ createdAt: -1 })
        .select('rawPayload')
        .lean();
    const fromRow = row?.rawPayload?.peerPn;
    if (fromRow && isJidUser(fromRow)) {
        const pn = jidNormalizedUser(String(fromRow));
        getLidPnMap(connectionId).set(lidNorm, pn);
        return pn;
    }

    const withKey = await WhatsAppMessage.findOne({
        connection: connectionId,
        chatJid: lidNorm
    })
        .sort({ createdAt: -1 })
        .select('rawPayload')
        .lean();
    const pnFromKey = pickPnFromMsgKey({ key: withKey?.rawPayload?.baileysKey || {} });
    if (pnFromKey) {
        getLidPnMap(connectionId).set(lidNorm, pnFromKey);
        return pnFromKey;
    }
    return null;
}

async function resolveOutboundSendJid(connectionId, jid) {
    const n = jidNormalizedUser(String(jid || ''));
    if (isLidUser(n)) {
        const pn = await lookupPnForLidJid(connectionId, n);
        if (pn) return pn;
    }
    return resolveOutboundSendJidSync(connectionId, jid);
}

async function prepareOutboundSend(sock, connectionId, jid) {
    const sendJid = await resolveOutboundSendJid(connectionId, jid);
    const sessionJids = peerJidVariants(connectionId, sendJid);
    const orig = jidNormalizedUser(String(jid || ''));
    if (orig && !sessionJids.includes(orig)) {
        sessionJids.push(orig);
    }
    const unique = [...new Set(sessionJids.filter(Boolean))];
    if (sock?.assertSessions && unique.length) {
        try {
            await sock.assertSessions(unique, true);
        } catch (e) {
            logger.error({ err: e, unique }, 'whatsapp assertSessions before outbound send');
        }
    }
    return sendJid;
}

function rememberSentMessageProto(connectionId, sent) {
    if (!sent?.key?.id || !sent.message) return;
    const cid = String(connectionId);
    let bucket = outboundProtoByConnection.get(cid);
    if (!bucket) {
        bucket = new Map();
        outboundProtoByConnection.set(cid, bucket);
    }
    cacheProtoUnderKeys(bucket, sent.key, sent.message);
    for (const alt of peerJidVariants(connectionId, sent.key.remoteJid)) {
        if (alt && alt !== jidNormalizedUser(String(sent.key.remoteJid || ''))) {
            cacheProtoUnderKeys(bucket, { ...sent.key, remoteJid: alt }, sent.message);
        }
    }
    while (bucket.size > MAX_OUTBOUND_PROTO_CACHE) {
        const first = bucket.keys().next().value;
        bucket.delete(first);
    }
}

function makeGetMessageForConnection(connectionId) {
    const cid = String(connectionId);
    return async (key) => {
        const bucket = outboundProtoByConnection.get(cid);
        if (!key?.id) {
            return undefined;
        }
        if (bucket) {
            const tryKeys = [key];
            for (const alt of peerJidVariants(cid, key.remoteJid)) {
                if (alt && alt !== jidNormalizedUser(String(key.remoteJid || ''))) {
                    tryKeys.push({ ...key, remoteJid: alt });
                }
            }
            for (const k of tryKeys) {
                const k1 = outboundCacheKeyFull(k);
                if (k1 && bucket.has(k1)) {
                    return bucket.get(k1);
                }
                const k2 = outboundCacheKeyIdOnly(k);
                if (k2 && bucket.has(k2)) {
                    return bucket.get(k2);
                }
            }
        }
        /** Recipient retry after restart / cache miss — rebuild from stored outbound text. */
        try {
            const doc = await WhatsAppMessage.findOne({
                connection: connectionId,
                waMessageId: String(key.id),
                direction: 'out'
            })
                .select('text rawPayload')
                .lean();
            const stored = doc?.rawPayload?.baileysMessage;
            if (stored && typeof stored === 'object') {
                return stored;
            }
            if (doc?.text) {
                return textToWaMessageProto(doc.text);
            }
        } catch (e) {
            logger.error({ err: e }, 'whatsapp getMessage db fallback');
        }
        return undefined;
    };
}

function clearOutboundProtoCache(connectionId) {
    outboundProtoByConnection.delete(String(connectionId));
}

/** Load LID→phone mappings from recent inbound rows (for PN sends + getMessage). */
async function warmupLidPnMapFromDb(connectionId) {
    try {
        const rows = await WhatsAppMessage.find({
            connection: connectionId,
            direction: 'in',
            chatJid: { $regex: /@lid$/i }
        })
            .sort({ createdAt: -1 })
            .limit(200)
            .select('chatJid rawPayload')
            .lean();
        const map = getLidPnMap(connectionId);
        for (const row of rows) {
            const lid = jidNormalizedUser(String(row.chatJid || ''));
            if (!isLidUser(lid) || map.has(lid)) continue;
            const pn =
                (row.rawPayload?.peerPn && isJidUser(row.rawPayload.peerPn) ? jidNormalizedUser(String(row.rawPayload.peerPn)) : null) ||
                pickPnFromMsgKey({ key: row.rawPayload?.baileysKey || {} });
            if (pn) {
                map.set(lid, pn);
            }
        }
    } catch (e) {
        logger.error({ err: e }, 'whatsapp warmup lid/pn map');
    }
}

/** After restart, refill getMessage cache from recent outbound rows. */
async function warmupOutboundProtoCache(connectionId) {
    try {
        const docs = await WhatsAppMessage.find({
            connection: connectionId,
            direction: 'out',
            'rawPayload.baileysMessage': { $exists: true, $ne: null }
        })
            .sort({ createdAt: -1 })
            .limit(350)
            .select('waMessageId chatJid rawPayload')
            .lean();
        for (const doc of docs) {
            const message = doc.rawPayload?.baileysMessage;
            if (!message || typeof message !== 'object') continue;
            const key = doc.rawPayload?.baileysKey || {
                remoteJid: doc.chatJid,
                id: doc.waMessageId,
                fromMe: true
            };
            rememberSentMessageProto(connectionId, { key, message });
            for (const alt of peerJidVariants(connectionId, key.remoteJid || doc.chatJid)) {
                if (alt && alt !== jidNormalizedUser(String(key.remoteJid || ''))) {
                    rememberSentMessageProto(connectionId, { key: { ...key, remoteJid: alt }, message });
                }
            }
        }
        if (docs.length) {
            logger.info({ connectionId: String(connectionId), count: docs.length }, 'whatsapp outbound proto cache warmed');
        }
    } catch (e) {
        logger.error({ err: e }, 'whatsapp warmup outbound proto cache');
    }
}

/** LID (@lid) → normalized @s.whatsapp.net for the same contact (WhatsApp multi-device). */
const lidPnCache = new Map();

function getLidPnMap(connectionId) {
    const id = String(connectionId);
    if (!lidPnCache.has(id)) {
        lidPnCache.set(id, new Map());
    }
    return lidPnCache.get(id);
}

function clearLidPnMap(connectionId) {
    lidPnCache.delete(String(connectionId));
}

function pickPnFromMsgKey(msg) {
    const k = msg.key || {};
    const candidates = [k.senderPn, k.sender_pn, k.participantPn, k.participant_pn].filter(Boolean);
    for (const c of candidates) {
        const s = String(c);
        if (isJidUser(s)) {
            return jidNormalizedUser(s);
        }
    }
    return null;
}

function resolvePersistChatJid(connectionId, msg) {
    const remoteJid = msg.key.remoteJid;
    const pn = pickPnFromMsgKey(msg);
    const map = getLidPnMap(connectionId);
    if (pn) {
        if (remoteJid && isLidUser(remoteJid)) {
            map.set(jidNormalizedUser(remoteJid), pn);
        }
        return pn;
    }
    if (remoteJid && isLidUser(remoteJid)) {
        const lidKey = jidNormalizedUser(remoteJid);
        const mapped = map.get(lidKey);
        if (mapped) {
            return mapped;
        }
        return lidKey;
    }
    return canonicalizeChatJid(remoteJid);
}

/** Map LID thread id to PN JID for realtime events (typing, etc.). */
function resolvePeerThreadJid(connectionId, jid) {
    if (!jid) return null;
    const n = jidNormalizedUser(String(jid));
    if (isLidUser(n)) {
        const mapped = getLidPnMap(connectionId).get(n);
        return mapped || n;
    }
    return canonicalizeChatJid(n);
}

function bumpSessionEpoch(connectionId) {
    const id = String(connectionId);
    const n = (epochByConn.get(id) || 0) + 1;
    epochByConn.set(id, n);
    return n;
}

function getSessionEpoch(connectionId) {
    return epochByConn.get(String(connectionId)) || 0;
}

const getMediaDir = (orgId, connectionId) => path.join(process.cwd(), config.server.whatsappMediaDir, String(orgId), String(connectionId));

function createRow() {
    return {
        sock: null,
        orgId: '',
        pairStatus: 'offline',
        lastQr: null,
        sessionStartedAtMs: 0,
        reconnectTimer: null,
        startChain: null,
        lastPushedWaId: undefined
    };
}

function toMsFromMessageTimestamp(ts) {
    if (ts == null) return 0;
    const raw = typeof ts === 'object' && typeof ts.toString === 'function' ? ts.toString() : ts;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    // Baileys messageTimestamp is usually epoch-seconds.
    return n > 1e12 ? n : n * 1000;
}

/** @param {string} connectionId */
function getSessionRow(connectionId) {
    const id = String(connectionId);
    if (!sessionRows.has(id)) {
        sessionRows.set(id, createRow());
    }
    return sessionRows.get(id);
}

/** @param {WaRow} row */
function clearReconnectTimer(row) {
    if (row.reconnectTimer) {
        clearTimeout(row.reconnectTimer);
        row.reconnectTimer = null;
    }
}

function phoneDigitsFromJid(jid) {
    const m = /^(\d+)(?::\d+)?@s\.whatsapp\.net$/i.exec(String(jid || ''));
    return m ? m[1] : null;
}

/** Match registered org customer number vs sender (intl/local formats). */
function phoneDigitsMatch(registeredDigits, senderDigits) {
    const a = String(registeredDigits || '').replace(/\D/g, '');
    const b = String(senderDigits || '').replace(/\D/g, '');
    if (!a || !b || a.length < 8) return false;
    if (a === b) return true;
    if (a.endsWith(b) || b.endsWith(a)) {
        return Math.min(a.length, b.length) >= 10;
    }
    if (a.length >= 10 && b.length >= 10 && a.slice(-10) === b.slice(-10)) {
        return true;
    }
    return false;
}

/**
 * Resolve sender phone digits from PN or LID chat JID (for agent allowlist).
 * @param {string} connectionId
 * @param {string} chatJid
 */
async function resolveSenderPhoneDigits(connectionId, chatJid) {
    const n = jidNormalizedUser(String(chatJid || ''));
    if (isJidUser(n)) {
        return phoneDigitsFromJid(n);
    }
    if (isLidUser(n)) {
        const pn = getLidPnMap(connectionId).get(n);
        if (pn) {
            return phoneDigitsFromJid(pn);
        }
        const fromDb = await lookupPnForLidJid(connectionId, n);
        if (fromDb) {
            return phoneDigitsFromJid(fromDb);
        }
    }
    return phoneDigitsFromJid(n);
}

/**
 * Agent auto-reply only for the number saved in WhatsApp settings (organization.whatsappCustomerPhone).
 * @param {string} organizationId
 * @param {string} connectionId
 * @param {string} chatJid
 * @returns {Promise<{ allowed: boolean, reason?: string, registered?: string, sender?: string|null }>}
 */
async function isRegisteredOrgWhatsAppCustomer(organizationId, connectionId, chatJid) {
    const org = await Organization.findById(organizationId).select('whatsappCustomerPhone').lean();
    const registered = String(org?.whatsappCustomerPhone || '').replace(/\D/g, '');
    if (registered.length < 8) {
        return {
            allowed: false,
            reason: 'no whatsappCustomerPhone configured for organization',
            registered: ''
        };
    }
    const sender = await resolveSenderPhoneDigits(connectionId, chatJid);
    if (!sender) {
        return {
            allowed: false,
            reason: 'could not resolve sender phone from chat JID',
            registered,
            sender: null
        };
    }
    if (!phoneDigitsMatch(registered, sender)) {
        return {
            allowed: false,
            reason: 'sender is not the registered customer WhatsApp number',
            registered,
            sender
        };
    }
    return { allowed: true, registered, sender };
}

function pickDisplayPhone(contact) {
    const fromField = contact.phoneNumber?.replace(/\D/g, '');
    if (fromField) return fromField;
    return phoneDigitsFromJid(contact.id);
}

function pickDisplayName(contact) {
    return contact.verifiedName?.trim() || contact.notify?.trim() || contact.name?.trim() || null;
}

/** @param {import('@whiskeysockets/baileys').WASocket} sock */
function buildSessionProfile(sock) {
    const contact = sock.user ?? sock.authState?.creds?.me;
    if (!contact?.id) {
        return {
            jid: null,
            phoneDisplay: null,
            displayName: null,
            notify: null,
            verifiedName: null
        };
    }
    return {
        jid: contact.id,
        phoneDisplay: pickDisplayPhone(contact),
        displayName: pickDisplayName(contact),
        notify: contact.notify?.trim() ?? null,
        verifiedName: contact.verifiedName?.trim() ?? null
    };
}

const parsePhoneFromWaId = (waId) => {
    if (!waId) return '';
    const base = String(waId).split(':')[0].split('@')[0];
    return base.replace(/\D/g, '');
};

const phoneDigitsToJid = (phone) => {
    let d = String(phone || '').replace(/\D/g, '');
    if (!d) return null;
    if (d.startsWith('0')) d = d.slice(1);
    return `${d}@s.whatsapp.net`;
};

const extractText = (msg) => {
    const m = msg.message;
    if (!m) return '';
    if (m.conversation) return m.conversation;
    if (m.extendedTextMessage?.text) return m.extendedTextMessage.text;
    if (m.imageMessage?.caption) return m.imageMessage.caption || '';
    if (m.videoMessage?.caption) return m.videoMessage.caption || '';
    if (m.documentMessage?.caption) return m.documentMessage.caption || '';
    return '';
};

/** Inbound text exactly "Testing" / "testing" (case-insensitive) → test category. */
const inferInboundCategory = (text) => {
    const t = String(text || '')
        .trim()
        .toLowerCase();
    if (t === 'testing') return 'test';
    return 'business';
};

const mapContentTypeToOurType = (ct) => {
    if (!ct) return 'other';
    if (ct === 'audioMessage') return 'audio';
    if (ct === 'imageMessage') return 'image';
    if (ct === 'videoMessage') return 'video';
    if (ct === 'documentMessage') return 'document';
    if (ct === 'conversation' || ct === 'extendedTextMessage') return 'text';
    return 'other';
};

const shouldSkipJid = (jid) => {
    if (!jid) return true;
    if (jid.includes('status@broadcast')) return true;
    if (jid.endsWith('@lid')) return false;
    return false;
};

/**
 * Attribute inbound traffic to the right tenant when a line is shared (match configured customer WhatsApp digits).
 * @param {import('mongoose').LeanDocument|Record<string, unknown>} connLean
 * @param {string} chatJid
 */
const resolveIncomingMessageOrgId = async (connLean, chatJid) => {
    const ids = connectionOrgIds(connLean);
    const fallback = authStorageOrgIdString(connLean) || ids[0];
    if (!fallback) {
        return null;
    }
    if (ids.length <= 1) {
        return fallback;
    }
    const userPart = phoneDigitsFromJid(chatJid);
    if (!userPart) {
        return fallback;
    }
    const orgDocs = await Organization.find({ _id: { $in: ids } })
        .select('whatsappCustomerPhone')
        .lean();
    for (const o of orgDocs) {
        const d = String(o.whatsappCustomerPhone || '').replace(/\D/g, '');
        if (d && d === userPart) {
            return o._id.toString();
        }
    }
    return fallback;
};

const pushConnectedState = async (connectionId, sock) => {
    const me = sock.user || sock.authState?.creds?.me;
    if (!me?.id) {
        return false;
    }
    const waUserId = me.id;
    const row = sessionRows.get(String(connectionId));
    if (row?.lastPushedWaId === waUserId) {
        if (row) {
            row.pairStatus = 'online';
            row.lastQr = null;
        }
        return true;
    }
    const phoneNumber = parsePhoneFromWaId(waUserId);
    await WhatsAppConnection.findByIdAndUpdate(connectionId, {
        status: 'connected',
        waUserId,
        phoneNumber,
        lastError: ''
    });
    if (row) {
        row.lastPushedWaId = waUserId;
        row.pairStatus = 'online';
        row.lastQr = null;
    }
    emitWhatsApp(connectionId, 'whatsapp:status', {
        connectionId: String(connectionId),
        status: 'connected',
        phoneNumber,
        waUserId
    });
    return true;
};

const persistIncomingMessage = async ({ connectionId, organizationId, sock, msg }) => {
    const entry = sessionRows.get(String(connectionId));
    if (!entry || entry.sock !== sock) {
        console.log('[WhatsApp recv] persist abort: session row missing or socket replaced', {
            connectionId: String(connectionId),
            waMessageId: msg.key?.id
        });
        return;
    }
    const remoteJid = msg.key.remoteJid;
    if (shouldSkipJid(remoteJid)) {
        console.log('[WhatsApp recv] persist skip: JID filtered', { remoteJid, waMessageId: msg.key?.id });
        return;
    }
    const chatJid = resolvePersistChatJid(connectionId, msg);

    if (isJidUser(chatJid) && remoteJid && isLidUser(remoteJid)) {
        const lidThread = jidNormalizedUser(remoteJid);
        if (lidThread !== chatJid) {
            try {
                await WhatsAppMessage.updateMany({ connection: connectionId, chatJid: lidThread }, { $set: { chatJid } });
                await WhatsAppChat.deleteMany({ connection: connectionId, chatJid: lidThread });
            } catch (e) {
                logger.error({ err: e }, 'whatsapp merge lid thread');
            }
        }
    }

    const fromMe = Boolean(msg.key.fromMe);
    const direction = fromMe ? 'out' : 'in';
    const waMessageId = msg.key.id;
    if (!waMessageId) {
        console.log('[WhatsApp recv] persist skip: no waMessageId', { chatJid, direction });
        return;
    }
    if (!msg.message) {
        console.log('[WhatsApp recv] persist skip: empty msg.message', { waMessageId, chatJid, direction });
        return;
    }

    /** Unwrap ephemeral / view-once / edited wrappers so plain text is detected and the agent can run. */
    const normalizedContent = extractMessageContent(msg.message) || msg.message;

    let contentType;
    try {
        contentType = getContentType(normalizedContent);
    } catch (e) {
        console.log('[WhatsApp recv] persist skip: getContentType failed', { waMessageId, err: e?.message });
        return;
    }
    const type = mapContentTypeToOurType(contentType);
    const text = extractText({ message: normalizedContent });
    const category = direction === 'in' ? inferInboundCategory(text) : 'business';

    const textPreview = String(text || '').slice(0, 120);
    console.log('[WhatsApp recv] normalized & classified', {
        connectionId: String(connectionId),
        organizationId: String(organizationId),
        chatJid,
        direction,
        waMessageId,
        rawContentType: contentType,
        mappedType: type,
        category,
        textLen: String(text || '').length,
        textPreview: textPreview || '(empty)'
    });

    let mimetype = '';
    let mediaRelativePath = '';
    let mediaPublicPath = '';
    let durationSeconds = null;

    if (type === 'audio' && normalizedContent?.audioMessage) {
        mimetype = normalizedContent.audioMessage.mimetype || 'audio/ogg; codecs=opus';
        durationSeconds = normalizedContent.audioMessage.seconds || null;
    } else if (type === 'image' && normalizedContent?.imageMessage) {
        mimetype = normalizedContent.imageMessage.mimetype || 'image/jpeg';
    } else if (type === 'video' && normalizedContent?.videoMessage) {
        mimetype = normalizedContent.videoMessage.mimetype || 'video/mp4';
    } else if (type === 'document' && normalizedContent?.documentMessage) {
        mimetype = normalizedContent.documentMessage.mimetype || 'application/octet-stream';
    }

    if (['audio', 'image', 'video', 'document'].includes(type) && msg.message) {
        try {
            const buffer = await downloadMediaMessage(
                msg,
                'buffer',
                {},
                {
                    logger,
                    reuploadRequest: sock.updateMediaMessage
                }
            );
            const ext = type === 'audio' ? '.ogg' : type === 'image' ? '.jpg' : type === 'video' ? '.mp4' : path.extname(normalizedContent?.documentMessage?.fileName || '') || '.bin';
            const dir = getMediaDir(organizationId, connectionId);
            await fs.mkdir(dir, { recursive: true });
            const safeName = `${waMessageId.replace(/[^\w.-]/g, '_')}${ext}`;
            const full = path.join(dir, safeName);
            await fs.writeFile(full, buffer);
            mediaRelativePath = `${String(organizationId)}/${String(connectionId)}/${safeName}`;
        } catch (e) {
            logger.error({ err: e }, 'whatsapp media download failed');
        }
    }

    const preview = text || (type === 'audio' ? '[Audio]' : `[${type}]`);
    const peerPn = pickPnFromMsgKey(msg);
    const baileysKeyIn = msg.key ? cloneMessageProto(msg.key) : null;

    let doc;
    try {
        doc = await WhatsAppMessage.create({
            connection: connectionId,
            organization: organizationId,
            chatJid,
            direction,
            waMessageId,
            type,
            text,
            mimetype,
            mediaRelativePath,
            mediaPublicPath,
            durationSeconds,
            category,
            rawPayload:
                baileysKeyIn || peerPn
                    ? {
                          baileysKey: baileysKeyIn || undefined,
                          peerPn: peerPn || undefined
                      }
                    : null
        });
    } catch (e) {
        if (e.code === 11000) {
            console.log('[WhatsApp recv] persist skip: duplicate waMessageId (already stored)', { waMessageId, chatJid });
            return;
        }
        throw e;
    }

    console.log('[WhatsApp recv] stored message', {
        mongoId: doc._id?.toString(),
        connectionId: String(connectionId),
        organizationId: String(organizationId),
        chatJid,
        direction,
        type,
        category
    });

    if (doc.mediaRelativePath) {
        mediaPublicPath = `/api/${config.server.route}/whatsapp/messages/${doc._id.toString()}/media`;
        doc.mediaPublicPath = mediaPublicPath;
        await doc.save();
    }

    await WhatsAppChat.findOneAndUpdate(
        { connection: connectionId, chatJid },
        {
            $set: {
                organization: organizationId,
                lastMessageAt: new Date(),
                lastMessagePreview: preview.slice(0, 240)
            },
            $setOnInsert: { name: chatJid.split('@')[0] }
        },
        { upsert: true }
    );

    emitWhatsApp(connectionId, 'whatsapp:message', {
        messageId: doc._id.toString(),
        connectionId: String(connectionId),
        chatJid,
        direction,
        waMessageId,
        type,
        text,
        mimetype,
        mediaPublicPath: doc.mediaPublicPath || '',
        durationSeconds,
        category: doc.category,
        createdAt: doc.createdAt.toISOString()
    });

    if (config.server.agentWhatsappEnabled) {
        try {
            const { scheduleWhatsappAgentReply } = require('./whatsapp-agent-bridge');
            scheduleWhatsappAgentReply({
                direction,
                type,
                inboundCategory: category,
                connectionId: String(connectionId),
                organizationId: String(organizationId),
                chatJid,
                inboundText: text,
                waMessageId
            });
        } catch (e) {
            logger.error({ err: e }, 'whatsapp agent schedule');
            console.error('[WhatsApp recv] agent schedule threw', e?.message || e);
        }
    } else {
        console.log('[WhatsApp recv] agent: not scheduling (AGENT_WHATSAPP_ENABLED=false)');
    }
};

/**
 * shopify-cod style: poll this instead of relying only on Socket.IO for QR / status.
 * @param {string} connectionId
 */
const getPollSnapshot = async (connectionId) => {
    const row = sessionRows.get(String(connectionId));
    if (row?.sock) {
        if (row.pairStatus === 'qr' && row.lastQr) {
            try {
                const qrDataUrl = await QRCode.toDataURL(row.lastQr, { margin: 1, width: 280 });
                return { status: 'qr_pending', qrDataUrl, profile: null };
            } catch (_) {
                return { status: 'qr_pending', qrDataUrl: null, profile: null };
            }
        }
        const meReady = row.sock.user?.id || row.sock.authState?.creds?.me?.id;
        if (row.pairStatus === 'online' || meReady) {
            return {
                status: 'connected',
                qrDataUrl: null,
                profile: buildSessionProfile(row.sock)
            };
        }
        if (row.pairStatus === 'connecting') {
            return { status: 'connecting', qrDataUrl: null, profile: null };
        }
    }

    const doc = await WhatsAppConnection.findById(connectionId).lean();
    if (!doc) {
        return { status: 'disconnected', qrDataUrl: null, profile: null };
    }
    if (doc.status === 'connected') {
        return {
            status: 'connected',
            qrDataUrl: null,
            profile: {
                jid: doc.waUserId || null,
                phoneDisplay: doc.phoneNumber || null,
                displayName: null,
                notify: null,
                verifiedName: null
            }
        };
    }
    return { status: doc.status, qrDataUrl: null, profile: null };
};

/**
 * @param {string} connectionId
 */
const bootstrap = async (connectionId) => {
    connectionId = String(connectionId);
    manualDisconnect.delete(connectionId);
    const conn = await WhatsAppConnection.findById(connectionId);
    if (!conn) {
        throw new Error('Connection not found');
    }

    const orgId = authStorageOrgIdString(conn);
    if (!orgId) {
        throw new Error('Connection has no auth storage org — assign at least one organization before pairing');
    }
    const row = getSessionRow(connectionId);
    const epochAtStart = getSessionEpoch(connectionId);

    row.pairStatus = 'connecting';
    row.lastQr = null;
    row.sessionStartedAtMs = Date.now();

    await WhatsAppConnection.findByIdAndUpdate(connectionId, {
        status: 'connecting',
        lastError: ''
    });
    emitWhatsApp(connectionId, 'whatsapp:status', {
        connectionId: String(connectionId),
        status: 'connecting'
    });

    if (row.sock) {
        try {
            row.sock.end(undefined);
        } catch (_) {
            /* ignore */
        }
        row.sock = null;
    }

    const { state, saveCreds } = await createMongoAuthState(orgId, connectionId);
    if (epochAtStart !== getSessionEpoch(connectionId)) {
        return null;
    }

    const { version } = await fetchLatestBaileysVersion({}).catch(() => ({
        version: FALLBACK_WA_VERSION
    }));
    if (epochAtStart !== getSessionEpoch(connectionId)) {
        return null;
    }

    const sock = makeWASocket({
        version,
        logger,
        auth: state,
        syncFullHistory: Boolean(config.server.syncAllWhatsAppMessages),
        printQRInTerminal: false,
        getMessage: makeGetMessageForConnection(connectionId)
    });
    if (epochAtStart !== getSessionEpoch(connectionId)) {
        try {
            sock.end(undefined);
        } catch (_) {
            /* ignore */
        }
        return null;
    }

    row.sock = sock;
    row.orgId = orgId;

    sock.ev.on('creds.update', async () => {
        await saveCreds();
        if (!sock.authState?.creds?.registered) {
            return;
        }
        const cur = sessionRows.get(String(connectionId));
        if (!cur || cur.sock !== sock) {
            return;
        }
        try {
            await pushConnectedState(connectionId, sock);
        } catch (e) {
            logger.error({ err: e }, 'whatsapp creds.update push');
        }
    });

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        const isActiveSocket = () => {
            const cur = sessionRows.get(String(connectionId));
            return cur && cur.sock === sock;
        };

        if (qr) {
            if (!isActiveSocket()) {
                return;
            }
            row.lastQr = qr;
            row.pairStatus = 'qr';
            try {
                const qrDataUrl = await QRCode.toDataURL(qr);
                await WhatsAppConnection.findByIdAndUpdate(connectionId, { status: 'qr_pending', lastError: '' });
                emitWhatsApp(connectionId, 'whatsapp:qr', {
                    connectionId: String(connectionId),
                    qrDataUrl
                });
                emitWhatsApp(connectionId, 'whatsapp:status', {
                    connectionId: String(connectionId),
                    status: 'qr_pending'
                });
            } catch (e) {
                logger.error({ err: e }, 'whatsapp qr emit');
            }
        }

        if (connection === 'close') {
            if (!isActiveSocket()) {
                return;
            }

            const wasFullyConnected = Boolean(sock.user);
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const userClosed = manualDisconnect.has(connectionId);
            if (userClosed) {
                manualDisconnect.delete(connectionId);
            }

            /**
             * After QR scan, WhatsApp closes with restartRequired (515) — "Stream Errored (restart required)".
             * Baileys must open a new socket; we used to skip reconnect when sock.user was not set yet → phone stuck "logging in".
             */
            if (statusCode === DisconnectReason.restartRequired && !userClosed) {
                clearReconnectTimer(row);
                row.sock = null;
                row.pairStatus = 'offline';
                row.lastQr = null;
                sessionRows.delete(connectionId);
                await WhatsAppConnection.findByIdAndUpdate(connectionId, {
                    status: 'connecting',
                    lastError: ''
                });
                emitWhatsApp(connectionId, 'whatsapp:status', {
                    connectionId: String(connectionId),
                    status: 'connecting'
                });
                setTimeout(() => {
                    startSession(connectionId).catch(() => {});
                }, 800);
                return;
            }

            const mustWipeAuth = statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.badSession || statusCode === DisconnectReason.multideviceMismatch;

            clearReconnectTimer(row);
            row.sock = null;
            row.pairStatus = 'offline';
            row.lastQr = null;
            sessionRows.delete(connectionId);
            clearLidPnMap(connectionId);

            if (mustWipeAuth) {
                const errMsg =
                    statusCode === DisconnectReason.badSession
                        ? 'Invalid session — scan QR again'
                        : statusCode === DisconnectReason.multideviceMismatch
                          ? 'Multi-device mismatch — scan QR again'
                          : 'Logged out from phone or session revoked';
                await WhatsAppConnection.findByIdAndUpdate(connectionId, {
                    status: 'logged_out',
                    waUserId: '',
                    phoneNumber: '',
                    lastError: errMsg
                });
                emitWhatsApp(connectionId, 'whatsapp:status', {
                    connectionId: String(connectionId),
                    status: 'logged_out',
                    error: errMsg
                });
                try {
                    await clearWhatsAppAuthState(orgId, connectionId);
                } catch (_) {
                    /* ignore */
                }
                clearOutboundProtoCache(connectionId);
                return;
            }

            await WhatsAppConnection.findByIdAndUpdate(connectionId, {
                status: 'disconnected',
                lastError: lastDisconnect?.error?.message || 'Connection closed'
            });
            emitWhatsApp(connectionId, 'whatsapp:status', {
                connectionId: String(connectionId),
                status: 'disconnected',
                error: lastDisconnect?.error?.message || ''
            });

            const mayReconnect =
                wasFullyConnected && !userClosed && statusCode !== DisconnectReason.loggedOut && statusCode !== DisconnectReason.connectionReplaced && statusCode !== DisconnectReason.forbidden;

            if (mayReconnect) {
                setTimeout(() => {
                    startSession(connectionId).catch(() => {});
                }, 4000);
            }
        } else if (connection === 'open') {
            if (!isActiveSocket()) {
                return;
            }
            row.pairStatus = 'online';
            row.lastQr = null;
            clearReconnectTimer(row);
            try {
                await pushConnectedState(connectionId, sock);
                void warmupOutboundProtoCache(connectionId);
                void warmupLidPnMapFromDb(connectionId);
            } catch (e) {
                logger.error({ err: e }, 'whatsapp connection open');
            }
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type: upsertType }) => {
        console.log('[WhatsApp recv] messages.upsert', {
            connectionId: String(connectionId),
            upsertType: upsertType || '(none)',
            count: messages?.length ?? 0
        });
        const connLean = await WhatsAppConnection.findById(connectionId).lean();
        if (!connLean) {
            console.log('[WhatsApp recv] skip batch: connection doc not found', String(connectionId));
            return;
        }
        for (const msg of messages) {
            try {
                if (!config.server.syncAllWhatsAppMessages) {
                    const msgTsMs = toMsFromMessageTimestamp(msg?.messageTimestamp);
                    const rowNow = sessionRows.get(String(connectionId));
                    const startedAt = rowNow?.sessionStartedAtMs || 0;
                    const graceMs = 15000;
                    if (!msg?.key?.fromMe && msgTsMs && startedAt && msgTsMs < startedAt - graceMs) {
                        console.log('[WhatsApp recv] skip historical backlog message (SYNC_ALL_WHATSAPP_MESSAGES=false)', {
                            connectionId: String(connectionId),
                            waMessageId: msg?.key?.id,
                            msgTimestampMs: msgTsMs,
                            sessionStartedAtMs: startedAt
                        });
                        continue;
                    }
                }
                const chatJidEarly = resolvePersistChatJid(connectionId, msg);
                const orgIdForMsg = await resolveIncomingMessageOrgId(connLean, chatJidEarly);
                console.log('[WhatsApp recv] message key', {
                    connectionId: String(connectionId),
                    waMessageId: msg.key?.id,
                    remoteJid: msg.key?.remoteJid,
                    fromMe: Boolean(msg.key?.fromMe),
                    chatJidResolved: chatJidEarly,
                    organizationId: orgIdForMsg || null
                });
                if (!orgIdForMsg) {
                    console.log('[WhatsApp recv] skip message: could not resolve organization for chat', chatJidEarly);
                    continue;
                }
                await persistIncomingMessage({
                    connectionId,
                    organizationId: orgIdForMsg,
                    sock,
                    msg
                });
            } catch (e) {
                logger.error({ err: e }, 'whatsapp persist message failed');
                console.error('[WhatsApp recv] persist error', e?.message || e);
            }
        }
    });

    sock.ev.on('chats.phoneNumberShare', ({ lid, jid }) => {
        try {
            if (!lid || !jid) return;
            const lidNorm = jidNormalizedUser(String(lid));
            const pnNorm = jidNormalizedUser(String(jid));
            if (!isLidUser(lidNorm) || !isJidUser(pnNorm)) return;
            getLidPnMap(connectionId).set(lidNorm, pnNorm);
        } catch (e) {
            logger.error({ err: e }, 'whatsapp chats.phoneNumberShare');
        }
    });

    sock.ev.on('presence.update', (ev) => {
        try {
            const id = ev?.id;
            const presences = ev?.presences;
            if (!id || !presences) {
                return;
            }
            const chatJid = resolvePeerThreadJid(connectionId, id);
            let typing = false;
            for (const data of Object.values(presences)) {
                const lp = data?.lastKnownPresence;
                if (lp === 'composing' || lp === 'recording') {
                    typing = true;
                    break;
                }
            }
            emitWhatsApp(connectionId, 'whatsapp:peer-typing', {
                connectionId: String(connectionId),
                chatJid,
                typing
            });
        } catch (e) {
            logger.error({ err: e }, 'whatsapp presence.update');
        }
    });

    return sock;
};

/**
 * startSession resolves once a Baileys socket exists; login (sock.user) happens asynchronously.
 * Use this before sendMessage/sendTextMessageAndPersist from API handlers that don't wait for the UI.
 * @param {string} connectionId
 * @param {{ timeoutMs?: number, intervalMs?: number }} [opts]
 */
const waitForWhatsAppOnline = async (connectionId, opts = {}) => {
    const timeoutMs = opts.timeoutMs ?? 45000;
    const intervalMs = opts.intervalMs ?? 300;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const sock = getSocket(connectionId);
        const meReady = sock?.user || sock?.authState?.creds?.me;
        if (meReady) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error('WhatsApp session is not connected');
};

/**
 * Mirrors shopify-cod WhatsAppSessionService.start(): one flight; no duplicate socket while connecting/qr/online.
 * @param {string} connectionId
 */
const startSession = async (connectionId) => {
    connectionId = String(connectionId);
    const row = getSessionRow(connectionId);
    clearReconnectTimer(row);

    if (row.sock && ['online', 'qr', 'connecting'].includes(row.pairStatus)) {
        return row.sock;
    }
    if (row.startChain) {
        return row.startChain;
    }
    row.startChain = bootstrap(connectionId).finally(() => {
        row.startChain = null;
    });
    return row.startChain;
};

/**
 * @param {string} connectionId
 * @param {{ logout?: boolean }} opts
 */
const stopSession = async (connectionId, opts = {}) => {
    connectionId = String(connectionId);
    const { logout = false } = opts;
    bumpSessionEpoch(connectionId);
    const row = sessionRows.get(String(connectionId));
    if (row) {
        clearReconnectTimer(row);
    }
    const orgIdSnapshot = row?.orgId || '';
    const sock = row?.sock || null;
    sessionRows.delete(connectionId);
    clearLidPnMap(connectionId);
    clearOutboundProtoCache(connectionId);

    if (!sock) {
        if (logout) {
            const conn = await WhatsAppConnection.findById(connectionId).lean();
            const orgIdStr = conn ? authStorageOrgIdString(conn) : '';
            if (orgIdStr) {
                await clearWhatsAppAuthState(orgIdStr, connectionId);
            }
            await WhatsAppConnection.findByIdAndUpdate(connectionId, {
                status: 'logged_out',
                waUserId: '',
                phoneNumber: ''
            });
            emitWhatsApp(connectionId, 'whatsapp:status', {
                connectionId: String(connectionId),
                status: 'logged_out'
            });
        }
        return;
    }

    try {
        if (!logout) {
            manualDisconnect.add(connectionId);
        }
        if (logout) {
            await sock.logout();
            const conn = await WhatsAppConnection.findById(connectionId).lean();
            const orgIdStr = conn ? authStorageOrgIdString(conn) : orgIdSnapshot;
            if (orgIdStr) {
                await clearWhatsAppAuthState(orgIdStr, connectionId);
            }
            await WhatsAppConnection.findByIdAndUpdate(connectionId, {
                status: 'logged_out',
                waUserId: '',
                phoneNumber: ''
            });
            emitWhatsApp(connectionId, 'whatsapp:status', {
                connectionId: String(connectionId),
                status: 'logged_out'
            });
        } else {
            sock.end(undefined);
        }
    } catch (e) {
        logger.error({ err: e }, 'whatsapp stopSession');
    }
};

const restoreWhatsAppSessions = async () => {
    /** Always reconnect live sockets after server restart. SYNC_ALL_WHATSAPP_MESSAGES only controls historical backlog ingest. */
    const list = await WhatsAppConnection.find({ status: { $in: ['connected', 'connecting'] } })
        .select('_id status')
        .lean();

    if (!list.length) {
        console.log('[WhatsApp] startup: no connected sessions to restore');
        return;
    }

    console.log(
        `[WhatsApp] restoring ${list.length} session(s) on startup (history backlog sync=${config.server.syncAllWhatsAppMessages})`
    );

    for (const c of list) {
        startSession(c._id.toString()).catch((err) => {
            console.error('[WhatsApp] restore failed', c._id.toString(), err.message);
        });
    }
};

const getSocket = (connectionId) => sessionRows.get(String(connectionId))?.sock || null;

const sendTextMessage = async (connectionId, jid, text) => {
    let sock = getSocket(connectionId);
    if (!sock || (!sock.user && !sock.authState?.creds?.me)) {
        await startSession(connectionId);
        await waitForWhatsAppOnline(connectionId, { timeoutMs: 45000 });
        sock = getSocket(connectionId);
    }
    if (!sock || (!sock.user && !sock.authState?.creds?.me)) {
        throw new Error('WhatsApp session is not connected');
    }
    const sendJid = await prepareOutboundSend(sock, connectionId, jid);
    const sent = await sock.sendMessage(sendJid, { text: String(text || '') });
    rememberSentMessageProto(connectionId, sent);
};

/**
 * Send text, persist row (so UI updates immediately), emit socket. Echo from Baileys hits unique index — ignored.
 */
/**
 * @param {string} connectionId
 * @param {string} jid
 * @param {string} text
 * @param {{ category?: 'test'|'sent_by_us'|'business', organizationId?: string }} [options]
 */
const sendTextMessageAndPersist = async (connectionId, jid, text, options = {}) => {
    const { category = 'sent_by_us', organizationId: overrideOrgId } = options;
    const conn = await WhatsAppConnection.findById(connectionId);
    if (!conn) {
        throw new Error('Connection not found');
    }
    const linked = connectionOrgIds(conn);
    const linkedSet = new Set(linked.map((id) => String(id)));
    const storage = authStorageOrgIdString(conn);
    let orgId = storage || linked[0];
    if (overrideOrgId) {
        const want = String(overrideOrgId);
        if (linkedSet.size && !linkedSet.has(want)) {
            throw new Error('organizationId is not linked to this connection');
        }
        orgId = want;
    }
    if (!orgId) {
        throw new Error('No organization context for this connection');
    }
    let sock = getSocket(connectionId);
    if (!sock || (!sock.user && !sock.authState?.creds?.me)) {
        await startSession(connectionId);
        await waitForWhatsAppOnline(connectionId, { timeoutMs: 45000 });
        sock = getSocket(connectionId);
    }
    if (!sock || (!sock.user && !sock.authState?.creds?.me)) {
        throw new Error('WhatsApp session is not connected');
    }
    const sendJid = await prepareOutboundSend(sock, connectionId, jid);
    const persistJid = isJidUser(sendJid) ? jidNormalizedUser(sendJid) : resolveOutboundSendJidSync(connectionId, jid);
    const canonical = jidNormalizedUser(String(persistJid || sendJid));
    const sent = await sock.sendMessage(sendJid, { text: String(text || '') });
    rememberSentMessageProto(connectionId, sent);
    const waMessageId = sent?.key?.id;
    if (!waMessageId) {
        throw new Error('WhatsApp send did not return a message id');
    }
    const body = String(text || '');
    const preview = body.slice(0, 240);
    const baileysMessage = cloneMessageProto(sent?.message);
    const baileysKey = sent?.key ? cloneMessageProto(sent.key) : null;
    let doc;
    try {
        doc = await WhatsAppMessage.create({
            connection: connectionId,
            organization: orgId,
            chatJid: canonical,
            direction: 'out',
            waMessageId,
            type: 'text',
            text: body,
            mimetype: '',
            mediaRelativePath: '',
            mediaPublicPath: '',
            durationSeconds: null,
            category,
            rawPayload:
                baileysMessage || baileysKey
                    ? {
                          baileysMessage: baileysMessage || undefined,
                          baileysKey: baileysKey || undefined
                      }
                    : null
        });
    } catch (e) {
        if (e.code === 11000) {
            return { duplicate: true };
        }
        throw e;
    }
    await WhatsAppChat.findOneAndUpdate(
        { connection: connectionId, chatJid: canonical },
        {
            $set: {
                organization: orgId,
                lastMessageAt: new Date(),
                lastMessagePreview: preview
            },
            $setOnInsert: { name: canonical.split('@')[0] }
        },
        { upsert: true }
    );
    emitWhatsApp(connectionId, 'whatsapp:message', {
        messageId: doc._id.toString(),
        connectionId: String(connectionId),
        chatJid: canonical,
        direction: 'out',
        waMessageId,
        type: 'text',
        text: body,
        mimetype: '',
        mediaPublicPath: '',
        durationSeconds: null,
        category: doc.category,
        createdAt: doc.createdAt.toISOString()
    });
    return { doc };
};

const sendTypingState = async (connectionId, chatJid, composing) => {
    const sock = getSocket(connectionId);
    if (!sock?.user || !chatJid) {
        return;
    }
    try {
        const jid = await resolveOutboundSendJid(connectionId, chatJid);
        await sock.sendPresenceUpdate(composing ? 'composing' : 'paused', jid);
    } catch (e) {
        logger.error({ err: e }, 'whatsapp sendTypingState');
    }
};

/**
 * Gracefully close all in-memory sockets without logging out users.
 * This helps persist freshest ratchet/auth state before process exit.
 */
const stopAllSessions = async () => {
    const ids = Array.from(sessionRows.keys());
    for (const connectionId of ids) {
        try {
            await stopSession(connectionId, { logout: false });
        } catch (e) {
            logger.error({ err: e, connectionId }, 'whatsapp stopAllSessions');
        }
    }
};

module.exports = {
    startSession,
    waitForWhatsAppOnline,
    stopSession,
    stopAllSessions,
    restoreWhatsAppSessions,
    getSocket,
    sendTextMessage,
    sendTextMessageAndPersist,
    sendTypingState,
    phoneDigitsToJid,
    phoneDigitsMatch,
    resolveSenderPhoneDigits,
    isRegisteredOrgWhatsAppCustomer,
    getMediaDir,
    getPollSnapshot
};
