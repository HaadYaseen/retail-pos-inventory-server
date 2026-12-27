const { jidNormalizedUser, isJidUser, isJidGroup } = require('@whiskeysockets/baileys');

function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Single canonical JID for 1:1 PN chats (strips :device, normalizes host). */
function canonicalizeChatJid(jid) {
    if (!jid) return jid;
    if (isJidGroup(jid)) return jid;
    return jidNormalizedUser(jid);
}

/**
 * Mongo query for messages in a thread: include legacy rows saved as user:device@s.whatsapp.net
 * @param {string} connectionId
 * @param {string} chatJid
 */
function pnUserChatJidRegex(jidOrDigits) {
    const user = String(jidOrDigits).includes('@') ? String(jidOrDigits).split('@')[0] : String(jidOrDigits);
    return new RegExp(`^${escapeRegex(user)}(:\\d+)?@s\\.whatsapp\\.net$`);
}

function chatJidMessageQuery(connectionId, chatJid) {
    const canon = canonicalizeChatJid(String(chatJid));
    const base = { connection: connectionId };
    if (!isJidUser(canon)) {
        return { ...base, chatJid: canon };
    }
    return {
        ...base,
        chatJid: pnUserChatJidRegex(canon)
    };
}

/**
 * Merge chat list rows that differ only by :device suffix.
 * @param {Array<Record<string, unknown>>} chats
 */
function mergeChatsByCanonicalJid(chats) {
    const map = new Map();
    for (const ch of chats) {
        const raw = String(ch.chatJid || '');
        const key = isJidUser(raw) ? jidNormalizedUser(raw) : raw;
        const existing = map.get(key);
        const t = ch.lastMessageAt ? new Date(ch.lastMessageAt).getTime() : 0;
        const et = existing?.lastMessageAt ? new Date(existing.lastMessageAt).getTime() : 0;

        const isLikelyPhoneLabel = (n) => {
            if (n == null || n === '') return false;
            const s = String(n).replace(/\D/g, '');
            return s.length >= 8 && s.length <= 15;
        };
        const pickName = (a, b) => {
            const na = a?.name;
            const nb = b?.name;
            if (na && !isLikelyPhoneLabel(na)) return na;
            if (nb && !isLikelyPhoneLabel(nb)) return nb;
            return na || nb || key.split('@')[0];
        };

        if (!existing || t >= et) {
            map.set(key, {
                ...ch,
                chatJid: key,
                name: pickName(ch, existing)
            });
        } else {
            map.set(key, {
                ...existing,
                name: pickName(existing, ch)
            });
        }
    }
    return Array.from(map.values()).sort((a, b) => {
        const da = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const db = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        return db - da;
    });
}

module.exports = {
    canonicalizeChatJid,
    chatJidMessageQuery,
    mergeChatsByCanonicalJid,
    pnUserChatJidRegex,
    jidNormalizedUser,
    isJidUser
};
