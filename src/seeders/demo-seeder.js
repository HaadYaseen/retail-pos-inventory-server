/**
 * Portfolio/demo seed for local exploration.
 * Recreates a realistic Harbor Retail organization with one login per demo role.
 *
 * Usage: npm run seed:demo
 */
require('dotenv').config();
const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { PERMISSION_SCOPES } = require('../utils/common');
const generateSaleId = require('../utils/generateSaleId');

const Organization = require('../models/organization');
const User = require('../models/user-model');
const SystemRoles = require('../models/system-roles');
const Warehouse = require('../models/Warehouse');
const Branch = require('../models/branch-model');
const Category = require('../models/category-model');
const Subcategory = require('../models/subcategory-model');
const Product = require('../models/product-model');
const Variant = require('../models/variant-model');
const Barcode = require('../models/barcode-model');
const Stock = require('../models/stock-model');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const BranchInventory = require('../models/BranchInventory');
const Supplier = require('../models/supplier');
const Customer = require('../models/customer-model');
const Salesman = require('../models/salesman-model');
const Sale = require('../models/new-sales-model');
const CustomerPayment = require('../models/customer-payment-model');
const CustomerDebt = require('../models/customer-debt-model');
const Expense = require('../models/Expense');
const Tax = require('../models/tax-model');
const Purchase = require('../models/purchase-model');

const DEMO_ORG_EMAIL = 'hello@demo.retailpos';
const PASSWORDS = {
    superAdmin: 'SuperAdmin@123',
    admin: 'Admin@123',
    manager: 'Manager@123',
    warehouse: 'Warehouse@123',
    salesman: 'Salesman@123',
    customer: 'Customer@123'
};

const daysAgo = (days) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return date;
};

async function resetDemoDatabase() {
    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
        await collection.deleteMany({});
    }
}

async function createUser(data) {
    const profileImage = data.profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name || 'User')}&background=1d4ed8&color=fff`;
    return User.create({ ...data, profileImage });
}

async function seed() {
    const mongoUrl = process.env.MONGO_DB_URL;
    if (!mongoUrl) {
        throw new Error('MONGO_DB_URL is not set');
    }

    await mongoose.connect(mongoUrl);
    console.log('Connected to MongoDB');
    try {
        await User.collection.dropIndex('organization_1_username_1');
    } catch (error) {
        if (error?.codeName !== 'IndexNotFound' && error?.code !== 27) {
            throw error;
        }
    }
    await resetDemoDatabase();
    console.log('Cleared existing local demo data');

    const superAdmin = await createUser({
        name: 'Ahsan Malik',
        email: 'superadmin@demo.retailpos',
        username: 'platform-admin',
        phoneNumber: '03001110001',
        password: PASSWORDS.superAdmin,
        role: CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN,
        isVerified: true,
        isActive: true,
        profileImage: process.env.DEFAULT_PROFILE_IMAGE || ''
    });

    const organization = await Organization.create({
        organizationName: 'Harbor Retail',
        organizationAddress: 'Shop 14, Liberty Market, Gulberg III, Lahore',
        organizationPhoneNumber: '04235761234',
        organizationEmail: DEMO_ORG_EMAIL,
        organizationLogo: '/logo/retail-pos-logo.svg',
        subscriptionType: CONSTANT_ENUM.SUBSCRIPTION_TYPE.YEARLY,
        subscriptionPrice: 85000,
        currency: 'PKR',
        invoiceTemplateSettings: {
            titleText: 'Sales Invoice',
            businessDisplayName: 'Harbor Retail',
            receiptNoLabel: 'Invoice #',
            dateLabel: 'Date',
            customerLabel: 'Customer',
            phoneLabel: 'Phone',
            deliveryChallanFootnote: 'Goods once sold can be exchanged within 7 days with the original receipt.',
            invoiceClosingLine1: 'Thank you for shopping with Harbor Retail.',
            invoiceClosingLine2: 'For wholesale inquiries call 042-35761234.',
            invoiceTermsHeading: 'Terms',
            invoiceTermsText: 'Payment is due on delivery unless a credit period has been approved in writing.'
        }
    });

    const admin = await createUser({
        name: 'Amina Sheikh',
        email: 'admin@demo.retailpos',
        username: 'demo',
        phoneNumber: '03001110002',
        password: PASSWORDS.admin,
        role: CONSTANT_ENUM.USER_ROLE.ADMIN,
        organization: organization._id,
        addedBy: superAdmin._id,
        isVerified: true,
        isActive: true,
        isSeedUser: true
    });

    const managerRole = await SystemRoles.create({
        name: 'Store Manager',
        organization: organization._id,
        createdBy: admin._id,
        permissions: [
            PERMISSION_SCOPES.dashboard,
            PERMISSION_SCOPES.branches,
            PERMISSION_SCOPES.categories,
            PERMISSION_SCOPES.sub_categories,
            PERMISSION_SCOPES.products,
            PERMISSION_SCOPES.labels,
            PERMISSION_SCOPES.sales,
            PERMISSION_SCOPES.invoices,
            PERMISSION_SCOPES.templates,
            PERMISSION_SCOPES.expenses,
            PERMISSION_SCOPES.users,
            PERMISSION_SCOPES.customers,
            PERMISSION_SCOPES.suppliers,
            PERMISSION_SCOPES.supplier_payments,
            PERMISSION_SCOPES.customer_payments,
            PERMISSION_SCOPES.inventory_transfers,
            PERMISSION_SCOPES.sale_update_logs,
            PERMISSION_SCOPES.stocks
        ]
    });

    const warehouseRole = await SystemRoles.create({
        name: 'Warehouse Manager',
        organization: organization._id,
        createdBy: admin._id,
        permissions: [
            PERMISSION_SCOPES.dashboard,
            PERMISSION_SCOPES.warehouses,
            PERMISSION_SCOPES.products,
            PERMISSION_SCOPES.labels,
            PERMISSION_SCOPES.suppliers,
            PERMISSION_SCOPES.inventory_transfers,
            PERMISSION_SCOPES.stocks
        ]
    });

    const manager = await createUser({
        name: 'Sana Qureshi',
        email: 'manager@demo.retailpos',
        username: 'demo',
        phoneNumber: '03001110003',
        password: PASSWORDS.manager,
        role: CONSTANT_ENUM.USER_ROLE.USER,
        systemRole: managerRole._id,
        organization: organization._id,
        addedBy: admin._id,
        isVerified: true,
        isActive: true
    });

    const warehouseManager = await createUser({
        name: 'Imran Shah',
        email: 'warehouse@demo.retailpos',
        username: 'demo',
        phoneNumber: '03001110004',
        password: PASSWORDS.warehouse,
        role: CONSTANT_ENUM.USER_ROLE.USER,
        systemRole: warehouseRole._id,
        organization: organization._id,
        addedBy: admin._id,
        isVerified: true,
        isActive: true
    });

    const salesmanRole = await SystemRoles.create({
        name: 'Salesman',
        organization: organization._id,
        createdBy: admin._id,
        permissions: [
            PERMISSION_SCOPES.dashboard,
            PERMISSION_SCOPES.sales,
            PERMISSION_SCOPES.invoices,
            PERMISSION_SCOPES.customers,
            PERMISSION_SCOPES.products,
            PERMISSION_SCOPES.labels,
            PERMISSION_SCOPES.customer_payments,
            PERMISSION_SCOPES.templates
        ]
    });

    const salesmanUser = await createUser({
        name: 'Bilal Ahmed',
        email: 'salesman@demo.retailpos',
        username: 'demo',
        phoneNumber: '03001110005',
        password: PASSWORDS.salesman,
        role: CONSTANT_ENUM.USER_ROLE.SALESMAN,
        systemRole: salesmanRole._id,
        organization: organization._id,
        addedBy: admin._id,
        isVerified: true,
        isActive: true
    });

    const customerUser = await createUser({
        name: 'Nadia Rahman',
        email: 'customer@demo.retailpos',
        username: 'demo',
        phoneNumber: '03001110006',
        password: PASSWORDS.customer,
        role: CONSTANT_ENUM.USER_ROLE.CUSTOMER,
        organization: organization._id,
        addedBy: admin._id,
        isVerified: true,
        isActive: true
    });

    const warehouse = await Warehouse.create({
        name: 'Kot Lakhpat Warehouse',
        location: 'Plot 22, Sundar Industrial Estate, Lahore',
        contact: '04235111222',
        addedBy: admin._id,
        organization: organization._id
    });

    const branchLiberty = await Branch.create({
        name: 'Liberty Market',
        location: 'Shop 14, Liberty Market, Gulberg III, Lahore',
        contact: '04235761234',
        addedBy: admin._id,
        organization: organization._id
    });

    const branchDha = await Branch.create({
        name: 'DHA Phase 6',
        location: 'CCA 12, DHA Phase 6, Lahore',
        contact: '04237111999',
        addedBy: admin._id,
        organization: organization._id
    });

    await Tax.create({
        taxPercentage: 18,
        isActive: true,
        addedBy: admin._id,
        organization: organization._id
    });

    const categoryData = [
        { name: 'Cookware', subs: ['Pressure Cookers', 'Non-stick Sets'] },
        { name: 'Cutlery', subs: ['Dinner Sets', 'Kitchen Knives'] },
        { name: 'Storage', subs: ['Steel Canisters', 'Lunch Boxes'] },
        { name: 'Tableware', subs: ['Serving Bowls', 'Tea Sets'] }
    ];

    const categories = {};
    const subcategories = {};
    for (const item of categoryData) {
        const category = await Category.create({
            name: item.name,
            addedBy: admin._id,
            organization: organization._id
        });
        categories[item.name] = category;
        for (const subName of item.subs) {
            subcategories[subName] = await Subcategory.create({
                name: subName,
                category: category._id,
                addedBy: admin._id,
                organization: organization._id
            });
        }
    }

    const catalog = [
        { name: 'Majestic Pressure Cooker', category: 'Cookware', sub: 'Pressure Cookers', variants: [
            { size: '5L', colour: 'Silver', material: 'Aluminium', purchasePrice: 4200, salePrice: 5850 },
            { size: '7L', colour: 'Silver', material: 'Aluminium', purchasePrice: 5100, salePrice: 7200 }
        ] },
        { name: 'Granite Non-stick Set', category: 'Cookware', sub: 'Non-stick Sets', variants: [
            { size: '7-Piece', colour: 'Charcoal', material: 'Aluminium', purchasePrice: 6800, salePrice: 9450 }
        ] },
        { name: 'Rose Gold Dinner Set', category: 'Cutlery', sub: 'Dinner Sets', variants: [
            { size: '24-Piece', colour: 'Rose Gold', material: 'Stainless Steel', purchasePrice: 3900, salePrice: 5600 }
        ] },
        { name: 'Chef Knife Pair', category: 'Cutlery', sub: 'Kitchen Knives', variants: [
            { size: '8 inch', colour: 'Black', material: 'Stainless Steel', purchasePrice: 1450, salePrice: 2200 }
        ] },
        { name: 'Airtight Steel Canister', category: 'Storage', sub: 'Steel Canisters', variants: [
            { size: '1.5L', colour: 'Steel', material: 'Stainless Steel', purchasePrice: 780, salePrice: 1250 },
            { size: '2.5L', colour: 'Steel', material: 'Stainless Steel', purchasePrice: 980, salePrice: 1550 }
        ] },
        { name: 'School Lunch Box', category: 'Storage', sub: 'Lunch Boxes', variants: [
            { size: '3-Compartment', colour: 'Navy', material: 'Plastic', purchasePrice: 420, salePrice: 750 }
        ] },
        { name: 'Handi Serving Bowl', category: 'Tableware', sub: 'Serving Bowls', variants: [
            { size: 'Large', colour: 'Copper', material: 'Brass', purchasePrice: 1650, salePrice: 2490 }
        ] },
        { name: 'Kashmiri Tea Set', category: 'Tableware', sub: 'Tea Sets', variants: [
            { size: '6-Cup', colour: 'White', material: 'Ceramic', purchasePrice: 2100, salePrice: 3200 }
        ] }
    ];

    const suppliers = await Supplier.insertMany([
        {
            name: 'Karachi Metal Works',
            companyName: 'Karachi Metal Works Pvt Ltd',
            phone: '02134567890',
            email: 'orders@karachimetalworks.pk',
            address: { street: 'SITE Area', city: 'Karachi', state: 'Sindh', country: 'Pakistan' },
            businessType: CONSTANT_ENUM.SUPPLIER_BUSINESS_TYPE.MANUFACTURER,
            paymentTerms: CONSTANT_ENUM.SUPPLIER_PAYMENT_TERMS.THIRTY_DAYS,
            addedBy: admin._id,
            organization: organization._id
        },
        {
            name: 'Gujranwala Steel House',
            companyName: 'Gujranwala Steel House',
            phone: '05538441122',
            email: 'sales@gtsteelhouse.pk',
            address: { street: 'GT Road', city: 'Gujranwala', state: 'Punjab', country: 'Pakistan' },
            businessType: CONSTANT_ENUM.SUPPLIER_BUSINESS_TYPE.WHOLESALER,
            paymentTerms: CONSTANT_ENUM.SUPPLIER_PAYMENT_TERMS.FIFTEEN_DAYS,
            addedBy: admin._id,
            organization: organization._id
        }
    ]);

    const variants = [];
    let barcodeSeed = 410001;
    for (const item of catalog) {
        const product = await Product.create({
            name: item.name,
            description: `${item.name} stocked for retail and wholesale customers.`,
            categories: [categories[item.category]._id],
            subcategories: [subcategories[item.sub]._id],
            addedBy: admin._id,
            organization: organization._id
        });

        for (const variantData of item.variants) {
            const variant = await Variant.create({
                ...variantData,
                product: product._id,
                addedBy: admin._id,
                organization: organization._id
            });
            const barcode = await Barcode.create({
                barcodeNumber: barcodeSeed++,
                variant: variant._id,
                addedBy: admin._id,
                organization: organization._id
            });
            variants.push({ product, variant, barcode, ...variantData });
        }
    }

    const purchase = await Purchase.create({
        referenceNumber: 'PO-000184',
        supplier: suppliers[0]._id,
        totalAmount: 186400,
        paidAmount: 120000,
        remainingAmount: 66400,
        paymentStatus: CONSTANT_ENUM.PAYMENT_STATUS.PARTIAL,
        paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.BANK_TRANSFER,
        warehouse: warehouse._id,
        notes: 'Ramadan restock for cookware and tableware.',
        status: CONSTANT_ENUM.PURCHASE_STATUS.COMPLETED,
        addedBy: admin._id,
        organization: organization._id
    });

    for (const item of variants) {
        const warehouseQty = 28;
        const branchQty = 10;
        const warehouseStock = await Stock.create({
            barcode: item.barcode._id,
            supplier: suppliers[0]._id,
            purchase: purchase._id,
            parentInitialQuantity: warehouseQty + branchQty,
            quantity: warehouseQty,
            price: item.purchasePrice * (warehouseQty + branchQty),
            pricePerUnit: item.purchasePrice,
            locationType: 'warehouse',
            location: warehouse._id,
            isParentStock: true,
            addedBy: admin._id,
            organization: organization._id
        });

        const branchStock = await Stock.create({
            barcode: item.barcode._id,
            supplier: suppliers[0]._id,
            purchase: purchase._id,
            parentInitialQuantity: branchQty,
            quantity: branchQty,
            price: item.purchasePrice * branchQty,
            pricePerUnit: item.purchasePrice,
            locationType: 'branch',
            location: branchLiberty._id,
            isParentStock: false,
            parentStock: warehouseStock._id,
            addedBy: admin._id,
            organization: organization._id
        });

        await WarehouseInventory.create({
            warehouse: warehouse._id,
            barcode: item.barcode._id,
            stock: [warehouseStock._id],
            quantity: warehouseQty,
            addedBy: admin._id,
            organization: organization._id
        });

        await BranchInventory.create({
            branch: branchLiberty._id,
            barcode: item.barcode._id,
            stock: [branchStock._id],
            quantity: branchQty,
            addedBy: admin._id,
            organization: organization._id
        });
    }

    const salesman = await Salesman.create({
        name: 'Bilal Ahmed',
        phone: '03001110005',
        branch: branchLiberty._id,
        addedBy: admin._id,
        organization: organization._id
    });

    const walkInUser = await createUser({
        name: 'Walk-in Customer',
        email: 'walkin@demo.retailpos',
        phoneNumber: '03001110007',
        password: PASSWORDS.customer,
        role: CONSTANT_ENUM.USER_ROLE.CUSTOMER,
        organization: organization._id,
        addedBy: admin._id,
        isVerified: true,
        isActive: true
    });

    const customers = [];
    const customerSeeds = [
        { user: customerUser, name: 'Nadia Rahman', phone: '03001110006', fav: true, opening: 0 },
        { user: walkInUser, name: 'Al-Fatah Cash & Carry', phone: '04236661212', fav: false, opening: 18500 }
    ];

    const extraCustomerUsers = [
        { name: 'Usman Tariq', email: 'usman.tariq@example.pk', phone: '03214567890' },
        { name: 'Hina Shahid', email: 'hina.shahid@example.pk', phone: '03337654321' }
    ];

    for (const extra of extraCustomerUsers) {
        const user = await createUser({
            name: extra.name,
            email: extra.email,
            phoneNumber: extra.phone,
            password: PASSWORDS.customer,
            role: CONSTANT_ENUM.USER_ROLE.CUSTOMER,
            organization: organization._id,
            addedBy: admin._id,
            isVerified: true,
            isActive: true
        });
        customerSeeds.push({ user, name: extra.name, phone: extra.phone, fav: false, opening: 0 });
    }

    for (const seedCustomer of customerSeeds) {
        customers.push(await Customer.create({
            user: seedCustomer.user._id,
            name: seedCustomer.name,
            phone: seedCustomer.phone,
            isFavCustomer: seedCustomer.fav,
            openingBalance: seedCustomer.opening,
            openingBalanceDate: daysAgo(40),
            addedBy: admin._id,
            organization: organization._id
        }));
    }

    const salePlans = [
        { customer: customers[0], item: variants[0], qty: 1, days: 0, paidRatio: 1 },
        { customer: customers[1], item: variants[2], qty: 2, days: 0, paidRatio: 0.5 },
        { customer: customers[2], item: variants[4], qty: 3, days: 3, paidRatio: 1 },
        { customer: customers[3], item: variants[8], qty: 1, days: 6, paidRatio: 0 },
        { customer: customers[0], item: variants[6], qty: 2, days: 9, paidRatio: 1 }
    ];

    for (const plan of salePlans) {
        const lineTotal = plan.item.salePrice * plan.qty;
        const gstAmount = Math.round(lineTotal * 0.18);
        const grandTotal = lineTotal + gstAmount;
        const paidAmount = Math.round(grandTotal * plan.paidRatio);
        const remaining = grandTotal - paidAmount;
        const paymentStatus = remaining <= 0
            ? CONSTANT_ENUM.PAYMENT_STATUS.PAID
            : paidAmount > 0
                ? CONSTANT_ENUM.PAYMENT_STATUS.PARTIAL
                : CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;

        const inventory = await BranchInventory.findOne({
            branch: branchLiberty._id,
            barcode: plan.item.barcode._id
        });
        const stockId = inventory.stock[0];

        const sale = await Sale.create({
            customSaleId: await generateSaleId(),
            branch: branchLiberty._id,
            salesman: salesman._id,
            customer: plan.customer._id,
            isParentSale: true,
            paymentStatus,
            saleLines: [{
                variant: plan.item.variant._id,
                quantity: plan.qty,
                price: plan.item.salePrice,
                discount: 0,
                total: lineTotal,
                stock: [{ stockId, quantity: plan.qty }]
            }],
            subTotal: lineTotal,
            discount: 0,
            gstEnabled: true,
            gstPercentage: 18,
            gstAmount,
            grandTotal,
            totalPaidAmount: paidAmount,
            addedBy: salesmanUser._id,
            organization: organization._id,
            createdAt: daysAgo(plan.days),
            updatedAt: daysAgo(plan.days)
        });

        const payment = await CustomerPayment.create({
            paymentStatus,
            customer: plan.customer._id,
            sale: sale._id,
            totalAmount: grandTotal,
            paidAmount,
            amountLeft: remaining,
            paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
            addedBy: salesmanUser._id,
            organization: organization._id,
            paymentCount: paidAmount > 0 ? 1 : 0,
            installments: paidAmount > 0 ? [{
                amount: paidAmount,
                cashAmount: paidAmount,
                paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
                addedBy: salesmanUser._id
            }] : []
        });

        sale.customerPayment = [payment._id];
        await sale.save();

        if (remaining > 0) {
            await CustomerDebt.create({
                debtAmount: remaining,
                remainingDebt: remaining,
                paidAmount: 0,
                sourceSale: sale._id,
                sourcePayment: payment._id,
                customer: plan.customer._id,
                dueDate: daysAgo(plan.days - 14),
                addedBy: salesmanUser._id,
                organization: organization._id
            });
            plan.customer.totalDebt += remaining;
            plan.customer.totalOutstandingDebt += remaining;
            await plan.customer.save();
        }

        const stockDoc = await Stock.findById(stockId);
        stockDoc.quantity = Math.max(0, stockDoc.quantity - plan.qty);
        await stockDoc.save();
        inventory.quantity = Math.max(0, inventory.quantity - plan.qty);
        await inventory.save();
    }

    await Expense.insertMany([
        {
            entityType: 'Branch',
            entity: branchLiberty._id,
            amount: 42000,
            paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.BANK_TRANSFER,
            category: 'Rent',
            expenseDate: daysAgo(8),
            addedBy: admin._id,
            organization: organization._id
        },
        {
            entityType: 'Warehouse',
            entity: warehouse._id,
            amount: 18500,
            paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
            cashAmount: 18500,
            category: 'Utilities',
            expenseDate: daysAgo(5),
            addedBy: warehouseManager._id,
            organization: organization._id
        },
        {
            entityType: 'General',
            amount: 7600,
            paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
            cashAmount: 7600,
            category: 'Staff Meals',
            expenseDate: daysAgo(2),
            addedBy: manager._id,
            organization: organization._id
        }
    ]);

    console.log('\nDemo data ready for Harbor Retail');
    console.log('Admin       : demo / admin@demo.retailpos');
    console.log('Manager     : demo / manager@demo.retailpos');
    console.log('Warehouse   : demo / warehouse@demo.retailpos');
    console.log('Salesman    : demo / salesman@demo.retailpos');
    console.log('Customer    : demo / customer@demo.retailpos');
    console.log(`Branches    : ${branchLiberty.name}, ${branchDha.name}`);
}

seed()
    .then(async () => {
        await mongoose.disconnect();
        process.exit(0);
    })
    .catch(async (error) => {
        console.error('Demo seed failed:', error);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    });
