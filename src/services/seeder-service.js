const CONSTANT_ENUM = require('../helpers/constant-enums');
const Organization = require('../models/organization');
const User = require('../models/user-model');
const Warehouse = require('../models/Warehouse');
const Branch = require('../models/branch-model');
const Category = require('../models/category-model');
const Subcategory = require('../models/subcategory-model');
const Product = require('../models/product-model');
const Variant = require('../models/variant-model');
const { ErrorHandler } = require('../utils/error-handler');
const bcrypt = require('bcrypt');
const { PERMISSION_SCOPES } = require('../utils/common');
const SystemRoles = require('../models/system-roles');
const mongoose = require('mongoose');
const Barcode = require('../models/barcode-model');

const PASSWORD = 'password123';
const addedBy = '68362f7089e82f23cdd1f3fd';

// Helper function for logging
const logProgress = (message, data = null) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] 🔄 SEEDER: ${message}`);
    if (data) {
        console.log(`[${timestamp}] 📊 SEEDER DATA:`, JSON.stringify(data, null, 2));
    }
};

const logError = (message, error = null) => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] ❌ SEEDER ERROR: ${message}`);
    if (error) {
        console.error(`[${timestamp}] 🔍 ERROR DETAILS:`, error);
    }
};

const logSuccess = (message, data = null) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ✅ SEEDER SUCCESS: ${message}`);
    if (data) {
        console.log(`[${timestamp}] 📋 SUCCESS DATA:`, JSON.stringify(data, null, 2));
    }
};

const seedByOrganization = async (organizationId) => {
    const session = await mongoose.startSession();

    try {
        logProgress(`Starting seeding process for organization: ${organizationId}`);

        const runSeed = async () => {
            // Step 1: Find organization
            logProgress('Step 1: Finding organization...');
            const organization = await Organization.findById(organizationId).session(session);
            if (!organization) {
                throw new ErrorHandler(404, 'Organization not found');
            }
            logSuccess(`Organization found: ${organization.organizationName}`);

            // Step 2: Create admin user
            logProgress('Step 2: Creating admin user...');
            let adminUser = await User.findOne({
                role: CONSTANT_ENUM.USER_ROLE.ADMIN,
                organization: organizationId,
                isSeedUser: true
            }).session(session);

            if (!adminUser) {
                const adminEmail = organization?.organizationEmail || `${organization.organizationName.toLowerCase().replace(/ /g, '')}@admin.com`;
                // Generate unique phone number based on organization ID and user type
                const adminPhoneNumber = 1000000000 + parseInt(organizationId.toString().slice(-8), 16);

                adminUser = await User.create([{
                    name: organization.organizationName + ' Admin',
                    email: adminEmail,
                    phoneNumber: adminPhoneNumber.toString(),
                    password: PASSWORD,
                    role: CONSTANT_ENUM.USER_ROLE.ADMIN,
                    organization: organizationId,
                    isSeedUser: true,
                    isActive: true,
                    addedBy: addedBy,
                    profileImage: process.env.DEFAULT_PROFILE_IMAGE
                }], { session });
                adminUser = adminUser[0];
                logSuccess(`Admin user created: ${adminUser.email}`);
            } else {
                logProgress(`Admin user already exists: ${adminUser.email}`);
            }

            // Step 3: Create system role for sub admin and customer
            logProgress('Step 3: Creating system role for sub admin...');
            let subAdminSystemRole = await SystemRoles.findOne({
                name: 'Sub-Admin',
                organization: organizationId
            }).session(session);

            if (!subAdminSystemRole) {
                subAdminSystemRole = await SystemRoles.create([{
                    name: 'Sub-Admin',
                    organization: organizationId,
                    createdBy: adminUser._id,
                    permissions: [
                        PERMISSION_SCOPES.dashboard,
                        PERMISSION_SCOPES.warehouses,
                        PERMISSION_SCOPES.branches,
                        PERMISSION_SCOPES.categories,
                        PERMISSION_SCOPES.sub_categories,
                        PERMISSION_SCOPES.products,
                        PERMISSION_SCOPES.labels,
                        PERMISSION_SCOPES.sales,
                        PERMISSION_SCOPES.invoices,
                        PERMISSION_SCOPES.templates,
                        PERMISSION_SCOPES.expenses,
                        PERMISSION_SCOPES.User,
                        PERMISSION_SCOPES.customers,
                        PERMISSION_SCOPES.suppliers,
                        PERMISSION_SCOPES.inventory_transfers,
                        PERMISSION_SCOPES.sale_update_logs,
                        PERMISSION_SCOPES.whatsapp
                    ],
                    profileImage: process.env.DEFAULT_PROFILE_IMAGE
                }], { session });
                subAdminSystemRole = subAdminSystemRole[0];
                logSuccess(`Sub-Admin system role created: ${subAdminSystemRole.name}`);
            } else {
                logProgress(`Sub-Admin system role already exists: ${subAdminSystemRole.name}`);
            }

            // Step 4: Create system role for customer
            logProgress('Step 4: Creating system role for customer...');
            let customerSystemRole = await SystemRoles.findOne({
                name: 'Customer',
                organization: organizationId
            }).session(session);

            if (!customerSystemRole) {
                customerSystemRole = await SystemRoles.create([{
                    name: 'Customer',
                    organization: organizationId,
                    createdBy: adminUser._id,
                    permissions: [],
                    profileImage: process.env.DEFAULT_PROFILE_IMAGE
                }], { session });
                customerSystemRole = customerSystemRole[0];
                logSuccess(`Customer system role created: ${customerSystemRole.name}`);
            } else {
                logProgress(`Customer system role already exists: ${customerSystemRole.name}`);
            }

            // Step 4: Create sub admin user
            logProgress('Step 4: Creating sub admin user...');
            let subAdminUser = await User.findOne({
                role: CONSTANT_ENUM.USER_ROLE.USER,
                organization: organizationId,
                isSeedUser: true
            }).session(session);

            if (!subAdminUser) {
                const subAdminEmail = `${organization.organizationName.toLowerCase().replace(/ /g, '')}@subadmin.com`;
                // Generate unique phone number based on organization ID and user type
                const subAdminPhoneNumber = 2000000000 + parseInt(organizationId.toString().slice(-8), 16);

                subAdminUser = await User.create([{
                    name: organization.organizationName + ' Sub Admin',
                    email: subAdminEmail,
                    phoneNumber: subAdminPhoneNumber.toString(),
                    password: PASSWORD,
                    role: CONSTANT_ENUM.USER_ROLE.USER,
                    organization: organizationId,
                    isSeedUser: true,
                    systemRole: subAdminSystemRole._id,
                    addedBy: adminUser._id
                }], { session });
                subAdminUser = subAdminUser[0];
                logSuccess(`Sub admin user created: ${subAdminUser.email}`);
            } else {
                logProgress(`Sub admin user already exists: ${subAdminUser.email}`);
            }

            // create sales man 
            // logProgress('Step 5: Creating sales manager user...');
            // let salesManagerUser = await User.findOne({
            //     role: CONSTANT_ENUM.USER_ROLE.SALESMAN,
            //     organization: organizationId
            // }).session(session);

            // if (!salesManagerUser) {
            //     salesManagerUser = await User.create([{
            //         name: 'Sales Manager',
            //         email: 'salesmanager@example.com',
            //         phoneNumber: '1234567890',
            //         password: PASSWORD,
            //         role: CONSTANT_ENUM.USER_ROLE.SALESMAN,
            //         organization: organizationId,
            //         isSeedUser: true,
            //         isActive: true,
            //         addedBy: addedBy,
            //         profileImage: process.env.DEFAULT_PROFILE_IMAGE
            //     }], { session });
            // } else {
            //     logProgress(`Sales manager user already exists: ${salesManagerUser.email}`);
            // }

            // Step 5: Create warehouse
            logProgress('Step 5: Creating warehouse...');
            let warehouse = await Warehouse.findOne({
                organization: organizationId
            }).session(session);

            if (!warehouse) {
                warehouse = await Warehouse.create([{
                    name: 'Main Warehouse',
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                warehouse = warehouse[0];
                logSuccess(`Warehouse created: ${warehouse.name}`);
            } else {
                logProgress(`Warehouse already exists: ${warehouse.name}`);
            }

            // Step 6: Create branch
            logProgress('Step 6: Creating branch...');
            let branch = await Branch.findOne({
                organization: organizationId
            }).session(session);

            if (!branch) {
                branch = await Branch.create([{
                    name: 'Main Branch',
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                branch = branch[0];
                logSuccess(`Branch created: ${branch.name}`);
            } else {
                logProgress(`Branch already exists: ${branch.name}`);
            }

            // Step 7: Create main category
            logProgress('Step 7: Creating main category...');
            let category = await Category.findOne({
                organization: organizationId
            }).session(session);

            if (!category) {
                category = await Category.create([{
                    name: 'Main Category',
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                category = category[0];
                logSuccess(`Category created: ${category.name}`);
            } else {
                logProgress(`Category already exists: ${category.name}`);
            }

            // Step 8: Create main subcategory
            logProgress('Step 8: Creating main subcategory...');
            let subcategory = await Subcategory.findOne({
                organization: organizationId
            }).session(session);

            if (!subcategory) {
                subcategory = await Subcategory.create([{
                    name: 'Main Subcategory',
                    category: category._id, // Add the required category reference
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                subcategory = subcategory[0];
                logSuccess(`Subcategory created: ${subcategory.name}`);
            } else {
                logProgress(`Subcategory already exists: ${subcategory.name}`);
            }

            // Step 9: Create main product
            logProgress('Step 9: Creating main product...');
            let product = await Product.findOne({
                organization: organizationId
            }).session(session);

            if (!product) {
                product = await Product.create([{
                    name: 'Main Product',
                    categories: [category._id],
                    subcategories: [subcategory._id],
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                product = product[0];
                logSuccess(`Product created: ${product.name}`);
            } else {
                logProgress(`Product already exists: ${product.name}`);
            }

            // Step 10: Create main variant
            logProgress('Step 10: Creating main variant...');
            let variant = await Variant.findOne({
                organization: organizationId
            }).session(session);

            if (!variant) {
                variant = await Variant.create([{
                    purchasePrice: 100,
                    salePrice: 150,
                    product: product._id,
                    addedBy: adminUser._id,
                    organization: organizationId
                }], { session });
                variant = variant[0];
                logSuccess(`Variant created with purchase price: ${variant.purchasePrice}, sale price: ${variant.salePrice}`);
            } else {
                logProgress(`Variant already exists with purchase price: ${variant.purchasePrice}, sale price: ${variant.salePrice}`);
            }

            //step 11: create a new 6 digit barcode
            logProgress('Step 11: Creating a new barcode...');
            let barcode = await Barcode.findOne({
                organization: organizationId,
                variant: variant._id,
                isDeleted: false
            }).session(session);

            if (!barcode) {
                const barcodeNumber = Math.floor(100000 + Math.random() * 900000);
                barcode = await Barcode.create([{
                    barcodeNumber,
                    organization: organizationId,
                    variant: variant._id,
                    addedBy: adminUser._id
                }], { session });
                barcode = barcode[0];
                logSuccess(`Barcode created: ${barcode.barcodeNumber}`);
            } else {
                logProgress(`Barcode already exists: ${barcode.barcodeNumber}`);
            }

            logSuccess('Seeding process completed successfully!', {
                organization: organization.organizationName,
                adminUser: adminUser.email,
                password: PASSWORD,
                subAdminUser: subAdminUser.email,
                subAdminPassword: PASSWORD,
                subAdminSystemRole: subAdminSystemRole.name,
                warehouse: warehouse.name,
                branch: branch.name,
                category: category.name,
                subcategory: subcategory.name,
                product: product.name,
                variant: {
                    purchasePrice: variant.purchasePrice,
                    salePrice: variant.salePrice
                }
            });
        };

        // Standalone MongoDB cannot run multi-document transactions.
        await runSeed();

        logSuccess(`Seeding completed for organization: ${organizationId}`);
        return { success: true, message: 'Seeding completed successfully' };

    } catch (error) {
        logError('Seeding process failed', error);
        throw error;
    } finally {
        await session.endSession();
        logProgress('Database session ended');
    }
};

module.exports = { seedByOrganization };
