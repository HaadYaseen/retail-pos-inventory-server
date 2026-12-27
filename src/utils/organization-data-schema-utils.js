const mongoose = require('mongoose');
const { ErrorHandler } = require('./error-handler');

require('../models/user-model');
require('../models/salesman-model');
require('../models/customer-model');
require('../models/supplier');
require('../models/branch-model');
require('../models/Warehouse');
require('../models/system-roles');
require('../models/category-model');
require('../models/subcategory-model');
require('../models/product-model');
require('../models/variant-model');
require('../models/barcode-model');
require('../models/new-sales-model');
require('../models/sale-update-log-model');
require('../models/customer-payment-model');
require('../models/customer-credit-model');
require('../models/customer-debt-model');
require('../models/applied-credit-model');
require('../models/opening-balance-settlement-model');
require('../models/transfer-model');
require('../models/BranchInventory');
require('../models/warehouse-inventory-model');
require('../models/stock-model');
require('../models/purchase-model');
require('../models/purchase-return-model');
require('../models/inventory-payment-model');
require('../models/Expense');
require('../models/tax-model');
require('../models/backup-model');
require('../models/notification-model');
require('../models/otp-model');
require('../models/AuditLog');
require('../models/agent-conversation-model');
require('../models/agent-message-model');
require('../models/agent-command-log-model');
require('../models/agent-prompt-trace-model');
require('../models/agent-pdf-export-model');
require('../models/whatsapp-connection-model');
require('../models/whatsapp-chat-model');
require('../models/whatsapp-message-model');

const SCHEMA_DEFINITIONS = [
    { key: 'sales', label: 'Sales / Invoices', group: 'Sales & Billing', model: 'Sale' },
    { key: 'saleUpdateLogs', label: 'Sale Update Logs', group: 'Sales & Billing', model: 'SaleUpdateLog' },
    { key: 'customerPayments', label: 'Customer Payments', group: 'Sales & Billing', model: 'CustomerPayment' },
    { key: 'customerCredits', label: 'Customer Credits', group: 'Sales & Billing', model: 'CustomerCredit' },
    { key: 'customerDebts', label: 'Customer Debts', group: 'Sales & Billing', model: 'CustomerDebt' },
    { key: 'appliedCredits', label: 'Applied Credits', group: 'Sales & Billing', model: 'AppliedCredit' },
    { key: 'openingBalanceSettlements', label: 'Opening Balance Settlements', group: 'Sales & Billing', model: 'OpeningBalanceSettlement' },
    { key: 'customers', label: 'Customers', group: 'People', model: 'Customer' },
    { key: 'suppliers', label: 'Suppliers', group: 'People', model: 'Supplier' },
    { key: 'salesmen', label: 'Salesmen', group: 'People', model: 'Salesman' },
    { key: 'branchInventory', label: 'Branch Inventory', group: 'Inventory', model: 'BranchInventory' },
    { key: 'warehouseInventory', label: 'Warehouse Inventory', group: 'Inventory', model: 'WarehouseInventory' },
    { key: 'transfers', label: 'Inventory Transfers', group: 'Inventory', model: 'Transfer' },
    { key: 'stocks', label: 'Stock Records', group: 'Inventory', model: 'Stock' },
    { key: 'purchases', label: 'Purchases', group: 'Purchases', model: 'Purchase' },
    { key: 'purchaseReturns', label: 'Purchase Returns', group: 'Purchases', model: 'PurchaseReturn' },
    { key: 'inventoryPayments', label: 'Inventory Payments', group: 'Purchases', model: 'InventoryPayment' },
    { key: 'products', label: 'Products', group: 'Catalog', model: 'Product' },
    { key: 'variants', label: 'Product Variants', group: 'Catalog', model: 'Variant' },
    { key: 'barcodes', label: 'Barcodes', group: 'Catalog', model: 'Barcode' },
    { key: 'categories', label: 'Categories', group: 'Catalog', model: 'Category' },
    { key: 'subcategories', label: 'Subcategories', group: 'Catalog', model: 'Subcategory' },
    { key: 'branches', label: 'Branches', group: 'Locations', model: 'Branch' },
    { key: 'warehouses', label: 'Warehouses', group: 'Locations', model: 'Warehouse' },
    { key: 'expenses', label: 'Expenses', group: 'Finance', model: 'Expense' },
    { key: 'taxes', label: 'Tax Settings', group: 'Finance', model: 'Tax' },
    { key: 'users', label: 'Users', group: 'Users & Access', model: 'User', dangerous: true },
    { key: 'systemRoles', label: 'System Roles', group: 'Users & Access', model: 'SystemRoles', dangerous: true },
    { key: 'whatsappConnections', label: 'WhatsApp Connections', group: 'WhatsApp & AI', model: 'WhatsAppConnection', customFilter: true },
    { key: 'whatsappChats', label: 'WhatsApp Chats', group: 'WhatsApp & AI', model: 'WhatsAppChat' },
    { key: 'whatsappMessages', label: 'WhatsApp Messages', group: 'WhatsApp & AI', model: 'WhatsAppMessage' },
    { key: 'agentConversations', label: 'Agent Conversations', group: 'WhatsApp & AI', model: 'AgentConversation' },
    { key: 'agentMessages', label: 'Agent Messages', group: 'WhatsApp & AI', model: 'AgentMessage' },
    { key: 'agentCommandLogs', label: 'Agent Command Logs', group: 'WhatsApp & AI', model: 'AgentCommandLog' },
    { key: 'agentPromptTraces', label: 'Agent Prompt Traces', group: 'WhatsApp & AI', model: 'AgentPromptTrace' },
    { key: 'agentPdfExports', label: 'Agent PDF Exports', group: 'WhatsApp & AI', model: 'AgentPdfExport' },
    { key: 'backups', label: 'Backups', group: 'System', model: 'Backup' },
    { key: 'notifications', label: 'Notifications', group: 'System', model: 'notifications' },
    { key: 'otps', label: 'OTP Records', group: 'System', model: 'OTP' },
    { key: 'auditLogs', label: 'Audit Logs', group: 'System', model: 'AuditLog' }
];

const definitionByKey = new Map(SCHEMA_DEFINITIONS.map((d) => [d.key, d]));

function toObjectId(organizationId) {
    return new mongoose.Types.ObjectId(String(organizationId));
}

function buildFilter(definition, organizationId, options = {}) {
    const orgId = toObjectId(organizationId);

    if (definition.key === 'whatsappConnections') {
        return {
            $or: [{ organization: orgId }, { organizations: orgId }]
        };
    }

    if (definition.key === 'users' && options.excludeUserId) {
        return {
            organization: orgId,
            _id: { $ne: new mongoose.Types.ObjectId(String(options.excludeUserId)) }
        };
    }

    return { organization: orgId };
}

async function countSchemaDocuments(definition, organizationId, options = {}) {
    const Model = mongoose.model(definition.model);
    const filter = buildFilter(definition, organizationId, options);
    return Model.countDocuments(filter);
}

async function deleteSchemaDocuments(definition, organizationId, options = {}) {
    const Model = mongoose.model(definition.model);
    const filter = buildFilter(definition, organizationId, options);
    const result = await Model.deleteMany(filter);
    return result.deletedCount || 0;
}

async function getOrganizationDataSchemas(organizationId, options = {}) {
    const Organization = mongoose.model('Organization');
    const organization = await Organization.findById(organizationId).select('_id organizationName');
    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    const schemas = [];
    for (const definition of SCHEMA_DEFINITIONS) {
        const count = await countSchemaDocuments(definition, organizationId, options);
        schemas.push({
            key: definition.key,
            label: definition.label,
            group: definition.group,
            count,
            dangerous: !!definition.dangerous
        });
    }

    const totalRecords = schemas.reduce((sum, s) => sum + s.count, 0);

    return {
        organizationId: organization._id,
        organizationName: organization.organizationName,
        totalRecords,
        schemas
    };
}

async function clearOrganizationDataSchema(organizationId, schemaKey, options = {}) {
    const definition = definitionByKey.get(schemaKey);
    if (!definition) {
        throw new ErrorHandler(400, `Unknown data schema: ${schemaKey}`);
    }

    const Organization = mongoose.model('Organization');
    const organization = await Organization.findById(organizationId).select('_id organizationName');
    if (!organization) {
        throw new ErrorHandler(404, 'Organization not found');
    }

    const deletedCount = await deleteSchemaDocuments(definition, organizationId, options);

    return {
        schemaKey: definition.key,
        label: definition.label,
        deletedCount,
        organizationId: organization._id,
        organizationName: organization.organizationName
    };
}

module.exports = {
    SCHEMA_DEFINITIONS,
    getOrganizationDataSchemas,
    clearOrganizationDataSchema
};
