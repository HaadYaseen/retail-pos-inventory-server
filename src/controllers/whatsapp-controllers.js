const path = require('path');
const fs = require('fs');
const fsp = require('fs').promises;
const mongoose = require('mongoose');
const config = require('../config/config');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { USER_ROLE } = require('../helpers/constant-enums');
const Organization = require('../models/organization');
const WhatsAppConnection = require('../models/whatsapp-connection-model');
const WhatsAppChat = require('../models/whatsapp-chat-model');
const WhatsAppMessage = require('../models/whatsapp-message-model');
const WhatsAppSession = require('../services/whatsapp-session-manager');
const { clearWhatsAppAuthState } = require('../services/whatsapp-session-store');
const { jidNormalizedUser, isJidUser } = require('@whiskeysockets/baileys');
const { mergeChatsByCanonicalJid, chatJidMessageQuery, pnUserChatJidRegex } = require('../utils/whatsapp-jid-utils');
const { connectionOrgIds, authStorageOrgIdString, connectionLinkedToOrgFilter, connectionSharesOrg } = require('../utils/whatsapp-connection-utils');

const assertConnectionAccess = (user, conn) => {
    if (!conn) throw new ErrorHandler(404, 'Connection not found');
    if (user.role === USER_ROLE.SUPER_ADMIN) return;
    const uid = orgIdFromUser(user);
    if (!connectionSharesOrg(conn, uid)) {
        throw new ErrorHandler(403, 'Unauthorized access');
    }
};

const orgIdFromUser = (user) => {
    if (!user.organization) throw new ErrorHandler(403, 'User must be associated with an organization');
    return (user.organization._id || user.organization).toString();
};

/** Settings / test-send / conversation log: organization admins only (not super_admin). */
const requireOrganizationAdminBody = (user) => {
    if (user.role === USER_ROLE.SUPER_ADMIN) {
        throw new ErrorHandler(403, 'Sign in as an organization admin to manage WhatsApp settings.');
    }
    return orgIdFromUser(user);
};

const assertMessageOrgAccess = (user, msg) => {
    if (!msg) throw new ErrorHandler(404, 'Message not found');
    if (user.role === USER_ROLE.SUPER_ADMIN) return;
    const mid = (msg.organization._id || msg.organization).toString();
    const uid = orgIdFromUser(user);
    if (mid !== uid) throw new ErrorHandler(403, 'Unauthorized access');
};

const sendResponse = (res, data, message = 'OK') => {
    res.status(200).json({ data, message });
};

const createConnection = wrapAsync(async (req, res) => {
    const user = req.user;
    const { label = '', organizationId: bodyOrgId, organizationIds: rawIds } = req.body || {};
    if (user.role !== USER_ROLE.SUPER_ADMIN) {
        throw new ErrorHandler(403, 'Only super admin can create WhatsApp connections');
    }
    let orgIds = [];
    if (Array.isArray(rawIds) && rawIds.length) {
        orgIds = [...new Set(rawIds.map(String).filter((id) => mongoose.isValidObjectId(id)))];
    } else if (bodyOrgId && mongoose.isValidObjectId(String(bodyOrgId))) {
        orgIds = [String(bodyOrgId)];
    }
    if (!orgIds.length) {
        throw new ErrorHandler(400, 'organizationId or organizationIds is required');
    }
    const doc = await WhatsAppConnection.create({
        organizations: orgIds,
        authStorageOrgId: orgIds[0],
        label: String(label || '').slice(0, 120),
        createdBy: user._id,
        status: 'disconnected'
    });
    sendResponse(res, doc, 'WhatsApp connection created');
});

const listConnections = wrapAsync(async (req, res) => {
    const user = req.user;
    if (user.role !== USER_ROLE.SUPER_ADMIN) {
        throw new ErrorHandler(403, 'Only super admin can list connections');
    }
    const q = req.query.organizationId;
    let filter = {};
    if (q && mongoose.isValidObjectId(String(q))) {
        filter = connectionLinkedToOrgFilter(String(q));
    }
    const rows = await WhatsAppConnection.find(filter).sort({ createdAt: -1 }).populate('organizations', 'organizationName').lean();
    sendResponse(res, rows, '');
});

const patchConnectionOrganizations = wrapAsync(async (req, res) => {
    const user = req.user;
    if (user.role !== USER_ROLE.SUPER_ADMIN) {
        throw new ErrorHandler(403, 'Only super admin can update shared organizations');
    }
    const { id } = req.params;
    const { add = [], remove = [] } = req.body || {};
    const conn = await WhatsAppConnection.findById(id);
    if (!conn) throw new ErrorHandler(404, 'Connection not found');

    const idSet = new Set(connectionOrgIds(conn));
    for (const r of remove) {
        if (mongoose.isValidObjectId(String(r))) {
            idSet.delete(String(r));
        }
    }
    for (const a of add) {
        if (mongoose.isValidObjectId(String(a))) {
            idSet.add(String(a));
        }
    }
    const next = Array.from(idSet).map((oid) => new mongoose.Types.ObjectId(oid));
    conn.organizations = next;
    if (next.length) {
        conn.organization = next[0];
    } else {
        conn.organization = undefined;
    }
    if (!conn.authStorageOrgId && next.length) {
        conn.authStorageOrgId = next[0];
    }
    await conn.save();
    const fresh = await WhatsAppConnection.findById(id).populate('organizations', 'organizationName').lean();
    sendResponse(res, fresh, 'Organizations updated');
});

const updateConnectionLabel = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { label = '' } = req.body || {};
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    conn.label = String(label || '').slice(0, 120);
    await conn.save();
    sendResponse(res, conn, 'Updated');
});

const startConnection = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    await WhatsAppSession.startSession(id);
    const fresh = await WhatsAppConnection.findById(id).lean();
    sendResponse(res, fresh, 'Session starting — scan QR if prompted');
});

/** shopify-cod style: poll status + qrDataUrl (Socket.IO can miss events). */
const getConnectionSession = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    const snap = await WhatsAppSession.getPollSnapshot(id);
    sendResponse(res, snap, '');
});

const disconnectConnection = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    await WhatsAppSession.stopSession(id, { logout: false });
    await WhatsAppConnection.findByIdAndUpdate(id, { status: 'disconnected' });
    sendResponse(res, { ok: true }, 'Disconnected');
});

const logoutConnection = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    await WhatsAppSession.stopSession(id, { logout: true });
    sendResponse(res, { ok: true }, 'Logged out — scan QR to connect again');
});

/** Stop socket, wipe Mongo auth, remove chats/messages/media, delete connection row. */
const deleteConnection = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    const storageOrg = authStorageOrgIdString(conn);

    await WhatsAppSession.stopSession(id, { logout: false });
    if (storageOrg) {
        try {
            await clearWhatsAppAuthState(storageOrg, id);
        } catch (e) {
            /* still remove app data */
        }
    }

    const mediaDir = path.join(process.cwd(), config.server.whatsappMediaDir, storageOrg || 'unscoped', String(id));
    try {
        await fsp.rm(mediaDir, { recursive: true, force: true });
    } catch (e) {
        /* ignore */
    }

    await WhatsAppMessage.deleteMany({ connection: id });
    await WhatsAppChat.deleteMany({ connection: id });
    await WhatsAppConnection.deleteOne({ _id: id });

    sendResponse(res, { ok: true }, 'WhatsApp connection removed');
});

const listChats = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { organizationId: listOrgQ } = req.query;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    const filter = { connection: id };
    if (listOrgQ && mongoose.isValidObjectId(String(listOrgQ))) {
        filter.organization = listOrgQ;
    }
    const chats = await WhatsAppChat.find(filter).sort({ lastMessageAt: -1 }).limit(500).lean();
    sendResponse(res, mergeChatsByCanonicalJid(chats), '');
});

const openChat = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { phone, organizationId: bodyOrgId } = req.body || {};
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    const rawJid = WhatsAppSession.phoneDigitsToJid(phone);
    if (!rawJid) throw new ErrorHandler(400, 'Invalid phone number');
    const canonical = jidNormalizedUser(rawJid);
    const linked = connectionOrgIds(conn);
    let orgId;
    if (bodyOrgId && mongoose.isValidObjectId(String(bodyOrgId))) {
        const s = String(bodyOrgId);
        if (!linked.includes(s)) {
            throw new ErrorHandler(400, 'Organization is not linked to this connection');
        }
        orgId = new mongoose.Types.ObjectId(s);
    } else {
        if (!linked.length) {
            throw new ErrorHandler(400, 'Link at least one organization to this connection first');
        }
        orgId = new mongoose.Types.ObjectId(linked[0]);
    }
    const re = pnUserChatJidRegex(canonical);
    let chat = await WhatsAppChat.findOne({ connection: id, chatJid: re });
    if (!chat) {
        chat = await WhatsAppChat.create({
            connection: id,
            organization: orgId,
            chatJid: canonical,
            name: String(phone || '').trim(),
            lastMessageAt: new Date(0),
            lastMessagePreview: ''
        });
    } else {
        const priorJid = chat.chatJid;
        if (priorJid !== canonical) {
            await WhatsAppMessage.updateMany({ connection: id, chatJid: priorJid }, { $set: { chatJid: canonical } });
            chat.chatJid = canonical;
        }
        const label = String(phone || '').trim();
        if (label && (!chat.name || chat.name === priorJid.split('@')[0])) {
            chat.name = label;
        }
        await chat.save();
    }
    sendResponse(res, chat, '');
});

const listMessages = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { chatJid, limit = 80, before } = req.query;
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    const q = chatJidMessageQuery(id, String(chatJid));
    if (before && mongoose.isValidObjectId(before)) {
        q._id = { $lt: new mongoose.Types.ObjectId(before) };
    }
    const messages = await WhatsAppMessage.find(q)
        .sort({ createdAt: -1 })
        .limit(Number(limit) || 80)
        .lean();
    sendResponse(res, messages.reverse(), '');
});

const sendMessage = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { chatJid, phone, text, organizationId: sendOrgId } = req.body || {};
    const conn = await WhatsAppConnection.findById(id);
    assertConnectionAccess(user, conn);
    if (conn.status !== 'connected') {
        throw new ErrorHandler(400, 'WhatsApp is not connected for this session');
    }
    let jid = chatJid ? String(chatJid) : null;
    if (!jid && phone) {
        jid = WhatsAppSession.phoneDigitsToJid(phone);
    }
    if (!jid) throw new ErrorHandler(400, 'chatJid or phone required');
    if (isJidUser(jid)) {
        jid = jidNormalizedUser(jid);
    }
    const opts = { category: 'business' };
    if (sendOrgId && mongoose.isValidObjectId(String(sendOrgId))) {
        opts.organizationId = String(sendOrgId);
    }
    await WhatsAppSession.sendTextMessageAndPersist(id, jid, text, opts);
    sendResponse(res, { ok: true, chatJid: jid }, 'Sent');
});

const getWhatsAppSettings = wrapAsync(async (req, res) => {
    const orgId = requireOrganizationAdminBody(req.user);
    const org = await Organization.findById(orgId).select('organizationName whatsappCustomerPhone').lean();
    if (!org) throw new ErrorHandler(404, 'Organization not found');
    const connections = await WhatsAppConnection.find(connectionLinkedToOrgFilter(orgId)).sort({ createdAt: 1 }).select('label status phoneNumber organizations').lean();
    sendResponse(
        res,
        {
            organizationName: org.organizationName,
            whatsappCustomerPhone: org.whatsappCustomerPhone || '',
            connections
        },
        ''
    );
});

const patchWhatsAppSettings = wrapAsync(async (req, res) => {
    const orgId = requireOrganizationAdminBody(req.user);
    const { whatsappCustomerPhone = '' } = req.body || {};
    const digits = String(whatsappCustomerPhone || '').replace(/\D/g, '');
    await Organization.findByIdAndUpdate(orgId, { whatsappCustomerPhone: digits });
    sendResponse(res, { whatsappCustomerPhone: digits }, 'Saved');
});

const testSendWhatsApp = wrapAsync(async (req, res) => {
    const orgId = requireOrganizationAdminBody(req.user);
    const org = await Organization.findById(orgId).select('organizationName whatsappCustomerPhone').lean();
    if (!org) throw new ErrorHandler(404, 'Organization not found');
    const digits = String(org.whatsappCustomerPhone || '').replace(/\D/g, '');
    if (digits.length < 8) {
        throw new ErrorHandler(400, 'Configure your WhatsApp customer number first');
    }
    const jid = WhatsAppSession.phoneDigitsToJid(digits);
    if (!jid) throw new ErrorHandler(400, 'Invalid WhatsApp number');
    const { text } = req.body || {};
    const body = String(text || '').trim() || `WhatsApp test message from ${org.organizationName || 'your organization'}`;

    const connections = await WhatsAppConnection.find(connectionLinkedToOrgFilter(orgId)).sort({ createdAt: 1 }).lean();
    if (!connections.length) {
        throw new ErrorHandler(400, 'No WhatsApp lines are provisioned for your organization yet');
    }

    for (const c of connections) {
        const cid = c._id.toString();
        try {
            await WhatsAppSession.startSession(cid);
            await WhatsAppSession.waitForWhatsAppOnline(cid, { timeoutMs: 45000, intervalMs: 300 });
            await WhatsAppSession.sendTextMessageAndPersist(cid, jid, body, { category: 'test', organizationId: orgId });
            sendResponse(res, { ok: true, connectionId: cid, label: c.label || '', chatJid: jid }, 'Sent');
            return;
        } catch (_) {
            /* try next connection */
        }
    }

    throw new ErrorHandler(503, 'Unable to connect this time — all WhatsApp lines failed. Please try again later or contact support.');
});

const listWhatsAppConversationLog = wrapAsync(async (req, res) => {
    const orgId = requireOrganizationAdminBody(req.user);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const skip = (page - 1) * limit;
    const { category } = req.query;
    const q = { organization: orgId };
    if (category && ['test', 'sent_by_us', 'business'].includes(String(category))) {
        q.category = category;
    }
    const [rows, total] = await Promise.all([
        WhatsAppMessage.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('connection', 'label phoneNumber status').lean(),
        WhatsAppMessage.countDocuments(q)
    ]);
    sendResponse(res, { items: rows, page, limit, total }, '');
});

const downloadMessageMedia = wrapAsync(async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const msg = await WhatsAppMessage.findById(id);
    assertMessageOrgAccess(user, msg);
    if (!msg.mediaRelativePath) throw new ErrorHandler(404, 'No media on this message');
    const segments = String(msg.mediaRelativePath)
        .split('/')
        .filter((s) => s && s !== '.' && s !== '..');
    const fullPath = path.join(process.cwd(), config.server.whatsappMediaDir, ...segments);
    if (!fs.existsSync(fullPath)) throw new ErrorHandler(404, 'File missing');
    res.setHeader('Content-Type', msg.mimetype || 'application/octet-stream');
    res.sendFile(fullPath);
});

module.exports = {
    createConnection,
    listConnections,
    patchConnectionOrganizations,
    updateConnectionLabel,
    startConnection,
    getConnectionSession,
    disconnectConnection,
    logoutConnection,
    deleteConnection,
    listChats,
    openChat,
    listMessages,
    sendMessage,
    getWhatsAppSettings,
    patchWhatsAppSettings,
    testSendWhatsApp,
    listWhatsAppConversationLog,
    downloadMessageMedia
};
