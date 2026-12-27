const Customer = require('../models/customer-model');
const Supplier = require('../models/supplier');
const { isListAllQuery } = require('./ai-domain-list-all-intent');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isLikelyObjectId = (s) => typeof s === 'string' && /^[a-fA-F0-9]{24}$/.test(s);

/**
 * When user passes entityName but API needs Mongo id, resolve within organization.
 */
const resolveEntitiesForDomainQuery = async (domainId, query, user) => {
    if (!user) return { query, error: null, meta: {} };
    const org = user.organization?._id || user.organization;
    if (!org) return { query, error: null, meta: {} };

    const q = { ...query };
    const meta = {};
    const name = q.entityName != null && String(q.entityName).trim() ? String(q.entityName).trim() : '';

    const customerDetailByName = domainId === 'customers' && name && !isListAllQuery(q) && String(q.intent || '').toLowerCase() === 'detail' && !isLikelyObjectId(String(q.entityId || ''));

    const needsCustomerId =
        name &&
        !isLikelyObjectId(String(q.entityId || '')) &&
        !isLikelyObjectId(String(q.customerId || '')) &&
        (['customer_payments', 'credit_debt', 'customer_accounting'].includes(domainId) || customerDetailByName);

    const supplierDetailByName =
        domainId === 'suppliers' && name && String(q.intent || '').toLowerCase() === 'detail' && !isLikelyObjectId(String(q.id || '')) && !isLikelyObjectId(String(q.entityId || ''));

    const needsSupplierId =
        name &&
        !isLikelyObjectId(String(q.entityId || '')) &&
        !isLikelyObjectId(String(q.supplierId || '')) &&
        (['supplier_payments', 'supplier_accounting'].includes(domainId) || supplierDetailByName);

    if (needsCustomerId) {
        const rx = new RegExp(escapeRegex(name), 'i');
        const customers = await Customer.find({
            organization: org,
            isDeleted: { $ne: true },
            name: rx
        })
            .limit(8)
            .select('_id name')
            .lean();

        if (customers.length === 1) {
            q.entityId = String(customers[0]._id);
            q.customerId = String(customers[0]._id);
            q.search = customers[0].name;
            meta.resolvedCustomerName = customers[0].name;
        } else if (customers.length > 1) {
            return {
                query: q,
                error: {
                    code: 'ambiguous_customer',
                    message: `Multiple customers match "${name}". Refine entityName or pass entityId.`,
                    matches: customers.map((c) => ({ id: String(c._id), name: c.name }))
                },
                meta
            };
        } else {
            return {
                query: q,
                error: {
                    code: 'customer_not_found',
                    message: `No customer found matching "${name}".`
                },
                meta
            };
        }
    }

    if (needsSupplierId) {
        const rx = new RegExp(escapeRegex(name), 'i');
        const suppliers = await Supplier.find({
            organization: org,
            isDeleted: { $ne: true },
            $or: [{ name: rx }, { companyName: rx }]
        })
            .limit(8)
            .select('_id name companyName')
            .lean();

        if (suppliers.length === 1) {
            const sid = String(suppliers[0]._id);
            q.entityId = sid;
            if (supplierDetailByName) q.id = sid;
            meta.resolvedSupplierName = suppliers[0].name || suppliers[0].companyName;
        } else if (suppliers.length > 1) {
            return {
                query: q,
                error: {
                    code: 'ambiguous_supplier',
                    message: `Multiple suppliers match "${name}". Refine entityName or pass entityId.`,
                    matches: suppliers.map((s) => ({ id: String(s._id), name: s.name || s.companyName }))
                },
                meta
            };
        } else {
            return {
                query: q,
                error: {
                    code: 'supplier_not_found',
                    message: `No supplier found matching "${name}".`
                },
                meta
            };
        }
    }

    return { query: q, error: null, meta };
};

module.exports = {
    resolveEntitiesForDomainQuery
};
