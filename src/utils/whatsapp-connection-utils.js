/**
 * @param {Record<string, unknown>|null|undefined} conn
 * @returns {string[]}
 */
function connectionOrgIds(conn) {
    if (!conn) return [];
    const fromArr = conn.organizations;
    if (Array.isArray(fromArr) && fromArr.length) {
        return fromArr.map((o) => (o && (o._id || o) ? (o._id || o).toString() : '')).filter(Boolean);
    }
    if (conn.organization) {
        const o = conn.organization._id || conn.organization;
        return o ? [o.toString()] : [];
    }
    return [];
}

/**
 * @param {Record<string, unknown>|null|undefined} conn
 * @returns {string|null}
 */
function authStorageOrgIdString(conn) {
    if (!conn) return null;
    const a = conn.authStorageOrgId;
    if (a) return (a._id || a).toString();
    const ids = connectionOrgIds(conn);
    return ids[0] || null;
}

const mongoose = require('mongoose');

/**
 * Mongo filter: connections usable by an organization (multi-org + legacy single `organization`).
 * @param {string} orgId
 */
function connectionLinkedToOrgFilter(orgId) {
    const s = String(orgId);
    if (!mongoose.isValidObjectId(s)) {
        return { _id: null };
    }
    const oid = new mongoose.Types.ObjectId(s);
    return {
        $or: [{ organizations: oid }, { organization: oid }]
    };
}

/**
 * @param {import('mongoose').Document|Record<string, unknown>} conn
 * @param {string} orgId
 */
function connectionSharesOrg(conn, orgId) {
    return connectionOrgIds(conn).includes(String(orgId));
}

module.exports = {
    connectionOrgIds,
    authStorageOrgIdString,
    connectionLinkedToOrgFilter,
    connectionSharesOrg
};
