const mongoose = require('mongoose');
const Sale = require('../models/new-sales-model');
const CustomerPayment = require('../models/customer-payment-model');

/**
 * All sale rows for one invoice: root parent + every child revision (parentSale = root).
 */
async function getSaleChainSaleIds(rootSaleId, organizationId, session) {
    const rootId = mongoose.Types.ObjectId.isValid(rootSaleId)
        ? new mongoose.Types.ObjectId(String(rootSaleId))
        : rootSaleId;
    let q = Sale.find({
        $or: [{ _id: rootId }, { parentSale: rootId }],
        organization: organizationId,
        isDeleted: false
    }).select('_id');
    if (session) q = q.session(session);
    const rows = await q.lean();
    return rows.map((r) => r._id);
}

async function resolveRootSaleId(saleId, organizationId, session) {
    let q = Sale.findOne({
        _id: saleId,
        organization: organizationId,
        isDeleted: false
    }).select('isParentSale parentSale');
    if (session) q = q.session(session);
    const doc = await q.lean();
    if (!doc) return null;
    if (doc.isParentSale) return doc._id;
    const pid = doc.parentSale;
    if (pid) return pid;
    return doc._id;
}

/**
 * CustomerPayment.sale is updated to the latest child on each sale revision.
 * Resolve payment by any sale id in the same invoice family (root + children).
 */
async function findCustomerPaymentDocumentForSaleChain(saleId, organizationId, session, extraQuery = {}) {
    const rootId = await resolveRootSaleId(saleId, organizationId, session);
    if (!rootId) return null;
    const chainIds = await getSaleChainSaleIds(rootId, organizationId, session);
    if (!chainIds.length) return null;
    let q = CustomerPayment.findOne({
        sale: { $in: chainIds },
        organization: organizationId,
        isDeleted: false,
        ...extraQuery
    });
    if (session) q = q.session(session);
    return q;
}

async function findCustomerPaymentLeanForSaleChain(saleId, organizationId, session, extraQuery = {}) {
    const rootId = await resolveRootSaleId(saleId, organizationId, session);
    if (!rootId) return null;
    const chainIds = await getSaleChainSaleIds(rootId, organizationId, session);
    if (!chainIds.length) return null;
    let q = CustomerPayment.findOne({
        sale: { $in: chainIds },
        organization: organizationId,
        isDeleted: false,
        ...extraQuery
    });
    if (session) q = q.session(session);
    return q.lean();
}

async function findCustomerPaymentPopulatedLeanForSaleChain(saleId, organizationId) {
    const rootId = await resolveRootSaleId(saleId, organizationId, null);
    if (!rootId) return null;
    const chainIds = await getSaleChainSaleIds(rootId, organizationId, null);
    if (!chainIds.length) return null;
    return CustomerPayment.findOne({
        sale: { $in: chainIds },
        organization: organizationId,
        isDeleted: false
    })
        .populate('customer')
        .populate('sale')
        .populate('addedBy')
        .populate('organization')
        .lean();
}

module.exports = {
    getSaleChainSaleIds,
    resolveRootSaleId,
    findCustomerPaymentDocumentForSaleChain,
    findCustomerPaymentLeanForSaleChain,
    findCustomerPaymentPopulatedLeanForSaleChain
};
