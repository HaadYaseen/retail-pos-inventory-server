const mongoose = require('mongoose');
const { ErrorHandler } = require('./error-handler');

/**
 * DEPRECATED: Utility function to soft delete an organization and all its child data
 * @param {string} organizationId - The ID of the organization to delete
 * @param {string} deletedBy - The ID of the user performing the deletion
 * @returns {Promise<Object>} - Result of the deletion operation
 * 
 * NOTE: This function is commented out as soft delete functionality is no longer needed.
 * It might come in handy later for recovery purposes.
 */
/*
const softDeleteOrganizationAndChildren = async (organizationId, deletedBy) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        // Validate organization exists
        const Organization = mongoose.model('Organization');
        const organization = await Organization.findById(organizationId).session(session);
        
        if (!organization) {
            throw new ErrorHandler(404, 'Organization not found');
        }

        if (!organization.isActive) {
            throw new ErrorHandler(400, 'Organization is already inactive');
        }

        const deletionResults = {
            organization: null,
            users: 0,
            branches: 0,
            warehouses: 0,
            systemRoles: 0,
            categories: 0,
            subcategories: 0,
            products: 0,
            variants: 0,
            barcodes: 0,
            suppliers: 0,
            customers: 0,
            salesmen: 0,
            sales: 0,
            transfers: 0,
            branchInventory: 0,
            warehouseInventory: 0,
            expenses: 0,
            taxes: 0,
            // notifications: 0,
            // auditLogs: 0,
            backups: 0,
            saleUpdateLogs: 0,
            errors: []
        };

        // 1. Soft delete organization
        organization.isActive = false;
        organization.deletedAt = new Date();
        organization.deletedBy = deletedBy;
        await organization.save({ session });
        deletionResults.organization = organization._id;

        // 2. Soft delete users
        const User = mongoose.model('User');
        const userResult = await User.updateMany(
            { organization: organizationId, isDeleted: { $ne: true } },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.users = userResult.modifiedCount;

        // 3. Soft delete branches
        const Branch = mongoose.model('Branch');
        const branchResult = await Branch.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.branches = branchResult.modifiedCount;

        // 4. Soft delete warehouses
        const Warehouse = mongoose.model('Warehouse');
        const warehouseResult = await Warehouse.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.warehouses = warehouseResult.modifiedCount;

        // 5. Soft delete system roles
        const SystemRoles = mongoose.model('SystemRoles');
        const systemRolesResult = await SystemRoles.updateMany(
            { organization: organizationId, isDeleted: { $ne: true } },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.systemRoles = systemRolesResult.modifiedCount;

        // 6. Soft delete categories
        const Category = mongoose.model('Category');
        const categoryResult = await Category.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.categories = categoryResult.modifiedCount;

        // 7. Soft delete subcategories
        const Subcategory = mongoose.model('Subcategory');
        const subcategoryResult = await Subcategory.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.subcategories = subcategoryResult.modifiedCount;

        // 8. Soft delete products
        const Product = mongoose.model('Product');
        const productResult = await Product.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.products = productResult.modifiedCount;

        // 9. Soft delete variants
        const Variant = mongoose.model('Variant');
        const variantResult = await Variant.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.variants = variantResult.modifiedCount;

        // 10. Soft delete barcodes
        const Barcode = mongoose.model('Barcode');
        const barcodeResult = await Barcode.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.barcodes = barcodeResult.modifiedCount;

        // 11. Soft delete suppliers
        const Supplier = mongoose.model('Supplier');
        const supplierResult = await Supplier.updateMany(
            { organization: organizationId, isActive: { $ne: false } },
            { 
                $set: { 
                    isActive: false, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.suppliers = supplierResult.modifiedCount;

        // 12. Soft delete customers
        const Customer = mongoose.model('Customer');
        const customerResult = await Customer.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.customers = customerResult.modifiedCount;

        // 13. Soft delete salesmen
        const Salesman = mongoose.model('Salesman');
        const salesmanResult = await Salesman.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.salesmen = salesmanResult.modifiedCount;

        // 14. Soft delete sales
        const Sale = mongoose.model('Sale');
        const saleResult = await Sale.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.sales = saleResult.modifiedCount;

        // 15. Soft delete transfers
        const Transfer = mongoose.model('Transfer');
        const transferResult = await Transfer.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.transfers = transferResult.modifiedCount;

        // 16. Soft delete branch inventory
        const BranchInventory = mongoose.model('BranchInventory');
        const branchInventoryResult = await BranchInventory.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.branchInventory = branchInventoryResult.modifiedCount;

        // 17. Soft delete warehouse inventory
        const WarehouseInventory = mongoose.model('WarehouseInventory');
        const warehouseInventoryResult = await WarehouseInventory.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.warehouseInventory = warehouseInventoryResult.modifiedCount;

        // 18. Soft delete expenses
        const Expense = mongoose.model('Expense');
        const expenseResult = await Expense.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.expenses = expenseResult.modifiedCount;

        // 19. Soft delete taxes
        const Tax = mongoose.model('Tax');
        const taxResult = await Tax.updateMany(
            { organization: organizationId, isActive: { $ne: false } },
            { 
                $set: { 
                    isActive: false, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.taxes = taxResult.modifiedCount;

        // 20. Soft delete notifications
        // const Notification = mongoose.model('notifications');
        // const notificationResult = await Notification.updateMany(
        //     { organization: organizationId, status: { $ne: false } },
        //     { 
        //         $set: { 
        //             status: false, 
        //             deletedAt: new Date(),
        //             deletedBy: deletedBy
        //         }
        //     },
        //     { session }
        // );
        // deletionResults.notifications = notificationResult.modifiedCount;

        // 21. Soft delete audit logs
        // const AuditLog = mongoose.model('AuditLog');
        // const auditLogResult = await AuditLog.updateMany(
        //     { organization: organizationId },
        //     { 
        //         $set: { 
        //             isDeleted: true, 
        //             deletedAt: new Date(),
        //             deletedBy: deletedBy
        //         }
        //     },
        //     { session }
        // );
        // deletionResults.auditLogs = auditLogResult.modifiedCount;

        // 22. Soft delete backups
        const Backup = mongoose.model('Backup');
        const backupResult = await Backup.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.backups = backupResult.modifiedCount;

        // 23. Soft delete sale update logs
        const SaleUpdateLog = mongoose.model('SaleUpdateLog');
        const saleUpdateLogResult = await SaleUpdateLog.updateMany(
            { organization: organizationId },
            { 
                $set: { 
                    isDeleted: true, 
                    deletedAt: new Date(),
                    deletedBy: deletedBy
                }
            },
            { session }
        );
        deletionResults.saleUpdateLogs = saleUpdateLogResult.modifiedCount;

        await session.commitTransaction();
        
        return {
            success: true,
            message: 'Organization and all child data soft deleted successfully',
            results: deletionResults
        };

    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};
*/

/**
 * NEW: Utility function to permanently delete an organization and all its child data
 * @param {string} organizationId - The ID of the organization to delete
 * @param {string} deletedBy - The ID of the user performing the deletion
 * @returns {Promise<Object>} - Result of the deletion operation
 */
const hardDeleteOrganizationAndChildren = async (organizationId, deletedBy) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        // Validate organization exists
        const Organization = mongoose.model('Organization');
        const organization = await Organization.findById(organizationId).session(session);
        
        if (!organization) {
            throw new ErrorHandler(404, 'Organization not found');
        }

        const deletionResults = {
            organization: null,
            users: 0,
            branches: 0,
            warehouses: 0,
            systemRoles: 0,
            categories: 0,
            subcategories: 0,
            products: 0,
            variants: 0,
            barcodes: 0,
            suppliers: 0,
            customers: 0,
            salesmen: 0,
            sales: 0,
            transfers: 0,
            branchInventory: 0,
            warehouseInventory: 0,
            expenses: 0,
            taxes: 0,
            backups: 0,
            saleUpdateLogs: 0,
            errors: []
        };

        // 1. Delete users
        const User = mongoose.model('User');
        const userResult = await User.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.users = userResult.deletedCount;

        // 2. Delete branches
        const Branch = mongoose.model('Branch');
        const branchResult = await Branch.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.branches = branchResult.deletedCount;

        // 3. Delete warehouses
        const Warehouse = mongoose.model('Warehouse');
        const warehouseResult = await Warehouse.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.warehouses = warehouseResult.deletedCount;

        // 4. Delete system roles
        const SystemRoles = mongoose.model('SystemRoles');
        const systemRolesResult = await SystemRoles.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.systemRoles = systemRolesResult.deletedCount;

        // 5. Delete categories
        const Category = mongoose.model('Category');
        const categoryResult = await Category.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.categories = categoryResult.deletedCount;

        // 6. Delete subcategories
        const Subcategory = mongoose.model('Subcategory');
        const subcategoryResult = await Subcategory.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.subcategories = subcategoryResult.deletedCount;

        // 7. Delete products
        const Product = mongoose.model('Product');
        const productResult = await Product.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.products = productResult.deletedCount;

        // 8. Delete variants
        const Variant = mongoose.model('Variant');
        const variantResult = await Variant.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.variants = variantResult.deletedCount;

        // 9. Delete barcodes
        const Barcode = mongoose.model('Barcode');
        const barcodeResult = await Barcode.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.barcodes = barcodeResult.deletedCount;

        // 10. Delete suppliers
        const Supplier = mongoose.model('Supplier');
        const supplierResult = await Supplier.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.suppliers = supplierResult.deletedCount;

        // 11. Delete customers
        const Customer = mongoose.model('Customer');
        const customerResult = await Customer.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.customers = customerResult.deletedCount;

        // 12. Delete salesmen
        const Salesman = mongoose.model('Salesman');
        const salesmanResult = await Salesman.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.salesmen = salesmanResult.deletedCount;

        // 13. Delete sales
        const Sale = mongoose.model('Sale');
        const saleResult = await Sale.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.sales = saleResult.deletedCount;

        // 14. Delete transfers
        const Transfer = mongoose.model('Transfer');
        const transferResult = await Transfer.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.transfers = transferResult.deletedCount;

        // 15. Delete branch inventory
        const BranchInventory = mongoose.model('BranchInventory');
        const branchInventoryResult = await BranchInventory.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.branchInventory = branchInventoryResult.deletedCount;

        // 16. Delete warehouse inventory
        const WarehouseInventory = mongoose.model('WarehouseInventory');
        const warehouseInventoryResult = await WarehouseInventory.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.warehouseInventory = warehouseInventoryResult.deletedCount;

        // 17. Delete expenses
        const Expense = mongoose.model('Expense');
        const expenseResult = await Expense.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.expenses = expenseResult.deletedCount;

        // 18. Delete taxes
        const Tax = mongoose.model('Tax');
        const taxResult = await Tax.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.taxes = taxResult.deletedCount;

        // 19. Delete backups
        const Backup = mongoose.model('Backup');
        const backupResult = await Backup.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.backups = backupResult.deletedCount;

        // 20. Delete sale update logs
        const SaleUpdateLog = mongoose.model('SaleUpdateLog');
        const saleUpdateLogResult = await SaleUpdateLog.deleteMany(
            { organization: organizationId },
            { session }
        );
        deletionResults.saleUpdateLogs = saleUpdateLogResult.deletedCount;

        // 21. Finally, delete the organization itself
        await Organization.findByIdAndDelete(organizationId, { session });
        deletionResults.organization = organizationId;

        await session.commitTransaction();
        
        return {
            success: true,
            message: 'Organization and all child data permanently deleted successfully',
            results: deletionResults
        };

    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};

/**
 * Utility function to check if an organization has any active child data
 * @param {string} organizationId - The ID of the organization to check
 * @returns {Promise<Object>} - Summary of active child data
 */
const checkOrganizationChildData = async (organizationId) => {
    try {
        const summary = {
            organization: null,
            users: 0,
            branches: 0,
            warehouses: 0,
            systemRoles: 0,
            categories: 0,
            subcategories: 0,
            products: 0,
            variants: 0,
            barcodes: 0,
            suppliers: 0,
            customers: 0,
            salesmen: 0,
            sales: 0,
            transfers: 0,
            branchInventory: 0,
            warehouseInventory: 0,
            expenses: 0,
            taxes: 0,
            backups: 0,
            saleUpdateLogs: 0
        };

        // Check organization
        const Organization = mongoose.model('Organization');
        const organization = await Organization.findById(organizationId);
        summary.organization = organization ? organization._id : null;

        if (!organization) {
            return summary;
        }

        // Count active child data
        const User = mongoose.model('User');
        summary.users = await User.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Branch = mongoose.model('Branch');
        summary.branches = await Branch.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Warehouse = mongoose.model('Warehouse');
        summary.warehouses = await Warehouse.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const SystemRoles = mongoose.model('SystemRoles');
        summary.systemRoles = await SystemRoles.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Category = mongoose.model('Category');
        summary.categories = await Category.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Subcategory = mongoose.model('Subcategory');
        summary.subcategories = await Subcategory.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Product = mongoose.model('Product');
        summary.products = await Product.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Variant = mongoose.model('Variant');
        summary.variants = await Variant.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Barcode = mongoose.model('Barcode');
        summary.barcodes = await Barcode.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Supplier = mongoose.model('Supplier');
        summary.suppliers = await Supplier.countDocuments({ organization: organizationId, isActive: true });

        const Customer = mongoose.model('Customer');
        summary.customers = await Customer.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Salesman = mongoose.model('Salesman');
        summary.salesmen = await Salesman.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Sale = mongoose.model('Sale');
        summary.sales = await Sale.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Transfer = mongoose.model('Transfer');
        summary.transfers = await Transfer.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const BranchInventory = mongoose.model('BranchInventory');
        summary.branchInventory = await BranchInventory.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const WarehouseInventory = mongoose.model('WarehouseInventory');
        summary.warehouseInventory = await WarehouseInventory.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Expense = mongoose.model('Expense');
        summary.expenses = await Expense.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const Tax = mongoose.model('Tax');
        summary.taxes = await Tax.countDocuments({ organization: organizationId, isActive: true });

        const Backup = mongoose.model('Backup');
        summary.backups = await Backup.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        const SaleUpdateLog = mongoose.model('SaleUpdateLog');
        summary.saleUpdateLogs = await SaleUpdateLog.countDocuments({ organization: organizationId, isDeleted: { $ne: true } });

        return summary;

    } catch (error) {
        throw new ErrorHandler(500, `Error checking organization child data: ${error.message}`);
    }
};

module.exports = {
    // softDeleteOrganizationAndChildren, // DEPRECATED: Commented out as soft delete is no longer needed
    hardDeleteOrganizationAndChildren,
    checkOrganizationChildData
}; 