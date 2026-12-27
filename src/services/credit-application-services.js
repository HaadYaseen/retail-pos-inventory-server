const AppliedCredit = require('../models/applied-credit-model');
const Purchase = require('../models/purchase-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');

class CreditApplicationService {
    /**
     * Apply available credits to a purchase using FIFO order
     * @param {string} purchaseId - The purchase to apply credits to
     * @param {string} supplierId - The supplier ID
     * @param {string} organizationId - The organization ID
     * @returns {Object} - Result of credit application
     */
    static async applyCreditsToPurchase(purchaseId, supplierId, organizationId) {
        try {
            const purchase = await Purchase.findById(purchaseId);
            if (!purchase) {
                throw new Error('Purchase not found');
            }
            
            if (purchase.type !== CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE) {
                throw new Error('Credits can only be applied to purchases');
            }
            
            // Get all available credits for this supplier in FIFO order (oldest first)
            const availableCredits = await AppliedCredit.find({
                supplier: supplierId,
                organization: organizationId,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 }); // FIFO order
            
            let remainingAmount = purchase.remainingAmount;
            const appliedCredits = [];
            let totalApplied = 0;
            
            // Apply credits in FIFO order
            for (const credit of availableCredits) {
                if (remainingAmount <= 0) break;
                
                const availableAmount = credit.getAvailableAmount();
                const amountToApply = Math.min(remainingAmount, availableAmount);
                
                if (amountToApply > 0) {
                    await credit.applyToPurchase(purchaseId, amountToApply);
                    appliedCredits.push({
                        creditId: credit._id,
                        amountApplied: amountToApply,
                        originalCreditAmount: credit.creditAmount,
                        remainingCredit: credit.remainingCredit,
                        status: credit.status
                    });
                    
                    totalApplied += amountToApply;
                    remainingAmount -= amountToApply;
                }
            }
            
            // Update purchase remaining amount and payment status
            purchase.remainingAmount = remainingAmount;
            if (remainingAmount <= 0) {
                purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
            } else if (totalApplied > 0) {
                purchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
            }
            
            await purchase.save();
            
            return {
                success: true,
                totalApplied,
                remainingAmount,
                appliedCredits,
                newPaymentStatus: purchase.paymentStatus,
                message: `Successfully applied ${totalApplied} in credits. Remaining amount: ${remainingAmount}`
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message,
                message: 'Failed to apply credits to purchase'
            };
        }
    }
    
    /**
     * Create credit from a purchase return
     * @param {Object} returnData - Return data
     * @returns {Object} - Created credit result
     */
    static async createCreditFromReturn(returnData) {
        try {
            const credit = new AppliedCredit({
                creditAmount: returnData.returnPrice,
                purchase: returnData.purchase,
                return: returnData._id,
                supplier: returnData.supplier,
                status: 'available',
                remainingCredit: returnData.returnPrice,
                addedBy: returnData.addedBy,
                organization: returnData.organization
            });
            
            const savedCredit = await credit.save();
            
            return {
                success: true,
                credit: savedCredit,
                message: `Credit of ${returnData.returnPrice} created successfully`
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message,
                message: 'Failed to create credit from return'
            };
        }
    }
    
    /**
     * Get supplier credit balance
     * @param {string} supplierId - The supplier ID
     * @param {string} organizationId - The organization ID
     * @returns {Object} - Credit balance information
     */
    static async getSupplierCreditBalance(supplierId, organizationId) {
        try {
            const credits = await AppliedCredit.find({
                supplier: supplierId,
                organization: organizationId,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 });
            
            const totalAvailable = credits.reduce((sum, credit) => sum + credit.remainingCredit, 0);
            const totalCredits = credits.reduce((sum, credit) => sum + credit.creditAmount, 0);
            const totalApplied = totalCredits - totalAvailable;
            
            return {
                success: true,
                totalAvailable,
                totalCredits,
                totalApplied,
                credits: credits.map(credit => ({
                    id: credit._id,
                    amount: credit.creditAmount,
                    available: credit.remainingCredit,
                    applied: credit.appliedAmount,
                    status: credit.status,
                    createdAt: credit.createdAt
                }))
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message,
                message: 'Failed to get supplier credit balance'
            };
        }
    }
}

module.exports = CreditApplicationService;