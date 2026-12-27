const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const User = require('../models/user-model');
const WhatsAppConnection = require('../models/whatsapp-connection-model');
const { USER_ROLE } = require('../helpers/constant-enums');
const { connectionSharesOrg } = require('../utils/whatsapp-connection-utils');
const { isWhatsAppRuntimeEnabled } = require('../utils/whatsapp-runtime');

let io;

/**
 * WhatsApp realtime: always target `wa:<connectionId>` so clients receive events even when
 * `orgId` is empty (e.g. some admin accounts) or org room was never joined.
 * Clients must emit `whatsapp:subscribe` with the connection id after connect.
 */
const emitWhatsApp = (connectionId, event, payload) => {
    if (!io || !connectionId) return;
    io.to(`wa:${connectionId}`).emit(event, payload);
};

/**
 * @param {import('http').Server} httpServer
 */
const attachSocketServer = (httpServer) => {
    io = new Server(httpServer, {
        cors: { origin: '*' },
        transports: ['websocket', 'polling']
    });

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            if (!token) {
                return next(new Error('auth_required'));
            }
            const decoded = jwt.verify(token, config.server.jwtSecretKey);
            const user = await User.findById(decoded.id).populate('organization').populate('systemRole');
            if (!user) {
                return next(new Error('unauthorized'));
            }
            if (user.role !== USER_ROLE.SUPER_ADMIN && !user.organization) {
                return next(new Error('unauthorized'));
            }
            socket.userId = user._id.toString();
            socket.userRole = user.role;
            socket.orgId = user.organization ? (user.organization._id || user.organization).toString() : '';
            next();
        } catch (e) {
            next(new Error('unauthorized'));
        }
    });

    io.on('connection', (socket) => {
        if (socket.orgId) {
            socket.join(`org:${socket.orgId}`);
        }

        socket.on('whatsapp:subscribe', async (raw) => {
            const connectionId = typeof raw === 'string' ? raw : raw?.connectionId;
            if (!connectionId) return;
            try {
                const conn = await WhatsAppConnection.findById(connectionId).lean();
                if (!conn) return;
                const allowed = socket.userRole === USER_ROLE.SUPER_ADMIN || socket.userRole === USER_ROLE.ADMIN || (socket.orgId && connectionSharesOrg(conn, socket.orgId));
                if (!allowed) return;
                socket.join(`wa:${connectionId}`);
            } catch (e) {
                /* ignore */
            }
        });

        socket.on('whatsapp:client-typing', async (raw) => {
            const connectionId = raw?.connectionId;
            const chatJid = raw?.chatJid;
            const composing = Boolean(raw?.composing);
            if (!connectionId || !chatJid) return;
            try {
                const conn = await WhatsAppConnection.findById(connectionId).lean();
                if (!conn) return;
                const allowed = socket.userRole === USER_ROLE.SUPER_ADMIN || socket.userRole === USER_ROLE.ADMIN || (socket.orgId && connectionSharesOrg(conn, socket.orgId));
                if (!allowed) return;
                if (!isWhatsAppRuntimeEnabled()) return;
                const WhatsAppSession = require('../services/whatsapp-session-manager');
                await WhatsAppSession.sendTypingState(connectionId, chatJid, composing);
            } catch (e) {
                /* ignore */
            }
        });
    });

    return io;
};

const getIO = () => io;

const emitToOrg = (organizationId, event, payload) => {
    if (!io || !organizationId) return;
    io.to(`org:${organizationId}`).emit(event, payload);
};

module.exports = {
    attachSocketServer,
    getIO,
    emitToOrg,
    emitWhatsApp
};
