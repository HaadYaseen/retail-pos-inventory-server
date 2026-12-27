const Barcode = require('../models/barcode-model');
const BranchInventoryServices = require('../services/branch-inventory-services');
// const VariantServices = require('../services/variant-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership, createUniqueReferenceNumber, convertStringToPaymentMethodEnum } = require('../utils/common');
const Branch = require('../models/branch-model');
const BranchInventory = require('../models/BranchInventory');
const { createPurchase } = require('../services/purchase-services');
const { createStock } = require('../services/stock-services');
const { createInventoryPayment } = require('../services/inventory-payment-services');
const InventoryPayment = require('../models/inventory-payment-model');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const Supplier = require('../models/supplier');
const AppliedCredit = require('../models/applied-credit-model');
const { default: mongoose } = require('mongoose');
const { getExistingInventoryForBranch } = require('../services/branch-inventory-services');
const PurchaseReturn = require('../models/purchase-return-model');
const Transfer = require('../models/transfer-model');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const Purchase = require('../models/purchase-model');
const stockModel = require('../models/stock-model');
const { getStockSettingForBarcode, getStockDeductionPlan } = require('../utils/stock-management');

// Reuse your existing response helper
const sendResponse = (res, data, message = 'Operation successful') => {

    res.status(200).json({ data, message });
};

const createSinglebranchInventory = wrapAsync(async (req, res) => {
    const {
        branch, barcode, quantity, supplier, price, pricePaidAtMoment, purchaseDate, dueDate, notes,
        paymentMethod, transactionId, customPaymentMethod, media, cashAmount, digitalAmount, applyCredits = true
    } = res.locals.jsonReq;
    const user = req.user;
    const normalizedCashAmount = Number.isFinite(Number(cashAmount)) ? Number(cashAmount) : undefined;
    const normalizedDigitalAmount = Number.isFinite(Number(digitalAmount)) ? Number(digitalAmount) : undefined;
    const normalizedPaidAtMoment =
        normalizedCashAmount !== undefined || normalizedDigitalAmount !== undefined
            ? (Number(normalizedCashAmount || 0) + Number(normalizedDigitalAmount || 0))
            : Number(pricePaidAtMoment || 0);
    
    // Check for existing inventory
    const existing = await BranchInventory.findOne({
        branch,
        barcode,
        organization: user.organization._id
    });

    // Create purchase record first
    const purchaseData = {
        type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
        supplier: supplier,
        referenceNumber: createUniqueReferenceNumber(
            await Supplier.findById(supplier),
            await Branch.findById(branch),
            new Date(purchaseDate)
        ),
        totalAmount: price,
        paidAmount: normalizedPaidAtMoment,
        remainingAmount: price - normalizedPaidAtMoment,
        branch,
        paymentStatus: CONSTANT_ENUM.PAYMENT_STATUS.UNPAID, // Will be updated after credit application
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id,
        paymentMethod: convertStringToPaymentMethodEnum(paymentMethod),
        transactionId: transactionId,
        customPaymentMethod: customPaymentMethod || null
    };

    const purchase = await createPurchase(purchaseData);

    // Determine initial payment status based on paid amount
    let initialPaymentStatus;
    if (purchase.remainingAmount <= 0) {
        initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
    } else if (purchase.paidAmount > 0) {
        initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
    } else {
        initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
    }

    // Update purchase with correct initial payment status
    purchase.paymentStatus = initialPaymentStatus;
    await purchase.save();

    // Apply credits if requested and available
    let creditApplicationResult = null;
    let finalPaidAmount = normalizedPaidAtMoment;
    let finalRemainingAmount = purchase.remainingAmount;
    let finalPaymentStatus = initialPaymentStatus;
    let finalPaymentMethod = convertStringToPaymentMethodEnum(paymentMethod);
    let finalNotes = notes || '';

    if (applyCredits) {
        try {
            // Get available credits for this supplier in FIFO order (oldest first)
            const availableCredits = await AppliedCredit.find({
                supplier: supplier,
                organization: user.organization._id,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 }); // FIFO order

            let totalAvailableCredits = 0;
            availableCredits.forEach(credit => {
                totalAvailableCredits += credit.remainingCredit;
            });

            console.log(`Total available credits: ${totalAvailableCredits}, Remaining amount: ${finalRemainingAmount}`);

            if (totalAvailableCredits > 0 && finalRemainingAmount > 0) {
                const appliedCredits = [];
                let totalApplied = 0;
                let remainingAmountAfterCredits = finalRemainingAmount;

                // Apply credits in FIFO order
                for (const credit of availableCredits) {
                    if (remainingAmountAfterCredits <= 0) break;
                    
                    const availableAmount = credit.remainingCredit;
                    const amountToApply = Math.min(remainingAmountAfterCredits, availableAmount);
                    
                    if (amountToApply > 0) {
                        // Update the credit document
                        credit.appliedAmount += amountToApply;
                        credit.remainingCredit = credit.creditAmount - credit.appliedAmount;
                        credit.appliedToPurchase = purchase._id;
                        
                        if (credit.remainingCredit === 0) {
                            credit.status = 'applied';
                        } else {
                            credit.status = 'partiallyApplied';
                        }
                        
                        await credit.save();
                        
                        appliedCredits.push({
                            creditId: credit._id,
                            amountApplied: amountToApply,
                            originalCreditAmount: credit.creditAmount,
                            remainingCredit: credit.remainingCredit,
                            status: credit.status,
                            createdAt: credit.createdAt
                        });
                        
                        totalApplied += amountToApply;
                        remainingAmountAfterCredits -= amountToApply;
                    }
                }

                // Update final amounts
                finalPaidAmount += totalApplied;
                finalRemainingAmount = remainingAmountAfterCredits;

                // Update payment status based on final remaining amount
                if (finalRemainingAmount <= 0) {
                    finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                } else if (totalApplied > 0) {
                    finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
                }

                // Update payment method to reflect credit usage
                if (totalApplied > 0) {
                    if (normalizedPaidAtMoment > 0) {
                        // Mixed payment (cash + credit)
                        finalPaymentMethod = CONSTANT_ENUM.PAYMENT_METHODS.OTHER; // or create a new enum for mixed
                    } else {
                        // Fully paid with credits
                        finalPaymentMethod = CONSTANT_ENUM.PAYMENT_METHODS.CREDIT;
                    }
                }

                // Update notes with credit application details
                const creditDetails = appliedCredits.map(credit => 
                    `Credit ID: ${credit.creditId} (Amount: ${credit.amountApplied}, Original: ${credit.originalCreditAmount}, Remaining: ${credit.remainingCredit})`
                ).join('; ');
                
                const creditNote = `PAYMENT VIA CREDITS: ${totalApplied} PKR applied from ${appliedCredits.length} credit(s). Credit Details: ${creditDetails}`;
                
                if (finalNotes) {
                    finalNotes += ` | ${creditNote}`;
                } else {
                    finalNotes = creditNote;
                }

                // Update purchase document
                purchase.paidAmount = finalPaidAmount;
                purchase.remainingAmount = finalRemainingAmount;
                purchase.paymentStatus = finalPaymentStatus;
                purchase.paymentMethod = finalPaymentMethod;
                purchase.notes = finalNotes;
                await purchase.save();

                creditApplicationResult = {
                    success: true,
                    totalApplied,
                    remainingAmount: finalRemainingAmount,
                    appliedCredits,
                    newPaymentStatus: finalPaymentStatus,
                    paymentMethod: finalPaymentMethod,
                    message: `Successfully applied ${totalApplied} in credits. Remaining amount: ${finalRemainingAmount}`
                };

                console.log(`Applied ${totalApplied} in credits to purchase ${purchase._id}`);
            } else {
                creditApplicationResult = {
                    success: true,
                    totalApplied: 0,
                    remainingAmount: finalRemainingAmount,
                    appliedCredits: [],
                    newPaymentStatus: finalPaymentStatus,
                    message: 'No available credits to apply'
                };
            }
        } catch (creditError) {
            console.error('Error applying credits:', creditError);
            creditApplicationResult = {
                success: false,
                error: creditError.message,
                message: 'Failed to apply credits to purchase'
            };
            // Don't fail the entire operation if credit application fails
        }
    } else {
        // When applyCredits is false, ensure we still have the correct final values
        creditApplicationResult = {
            success: true,
            totalApplied: 0,
            remainingAmount: finalRemainingAmount,
            appliedCredits: [],
            newPaymentStatus: finalPaymentStatus,
            message: 'Credits not applied (applyCredits = false)'
        };
    }

    // Ensure purchase document is updated with final values (even when no credits applied)
    if (!applyCredits || (creditApplicationResult && creditApplicationResult.totalApplied === 0)) {
        purchase.paymentStatus = finalPaymentStatus;
        purchase.paymentMethod = finalPaymentMethod;
        purchase.notes = finalNotes;
        await purchase.save();
    }

    // Create stock record
    const stockData = {
        barcode: barcode,
        supplier: supplier,
        purchase: purchase._id,
        quantity: quantity,
        price: price,
        pricePerUnit: price / quantity,
        parentInitialQuantity: quantity,
        locationType: 'branch',
        location: branch,
        purchaseDate: new Date(purchaseDate),
        dueDate: dueDate ? new Date(dueDate) : null,
        isParentStock: true,
        parentStock: null,
        addedBy: user._id,
        organization: user.organization._id
    };

    const stock = await createStock(stockData);

    // Create inventory payment record with updated amounts
    const paymentData = {
        type: 'payment',
        purchase: purchase._id,
        supplier: supplier,
        stock: stock._id,
        quantity: quantity,
        price: price,
        totalAmount: price,
        paidAmount: finalPaidAmount, // Include both cash and credit payments
        paymentMethod: finalPaymentMethod, // Use the updated payment method
        cashAmount: normalizedCashAmount ?? (finalPaymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL ? 0 : finalPaidAmount),
        digitalAmount: normalizedDigitalAmount ?? (finalPaymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL ? finalPaidAmount : 0),
        media: media || '',
        notes: finalNotes, // Use the updated notes with credit details
        addedBy: user._id,
        organization: user.organization._id,
        paymentNumber: 1, // First payment for this purchase
        appliedCredits: creditApplicationResult?.appliedCredits?.map(credit => credit.creditId) || []
    };

    await createInventoryPayment(paymentData);

    if (existing) {
        // Add new stock to existing inventory
        existing.stock.push(stock._id);
        await existing.save(); // This will trigger the pre-save middleware to recalculate quantity

        sendResponse(res, {
            inventory: existing,
            purchase: purchase,
            creditApplication: creditApplicationResult,
            message: 'Stock added to existing branch inventory successfully'
        }, 'Stock added to existing branch inventory successfully');
        return;
    }

    // Create branch inventory
    const inventoryData = {
        branch,
        barcode,
        stock: [stock._id],
        addedBy: user._id,
        organization: user.organization._id,
        date: new Date(purchaseDate)
    };

    const inventory = await BranchInventoryServices.createBranchInventory(inventoryData);

    sendResponse(res, {
        inventory: inventory,
        purchase: purchase,
        creditApplication: creditApplicationResult,
        message: 'Branch inventory entry created successfully'
    }, 'Branch inventory entry created successfully');
});

//OLDER
// const createBulkBranchInventory = wrapAsync(async (req, res) => {
//     const { branch, useSameSupplier, sameSupplier, items } = res.locals.jsonReq;
//     const user = req.user;

//     if (items.length > 50) {
//         throw new ErrorHandler(400, "Maximum 50 items allowed per bulk operation");
//     }

//     // Validate branch ownership
//     const branchDoc = await Branch.findById(branch);
//     if (!branchDoc) {
//         throw new ErrorHandler(404, "Branch not found");
//     }
//     validateOrganizationOwnership(user, branchDoc);

//     // Group items by barcode to avoid duplicate inventory doc creation
//     const itemsByBarcode = new Map();
//     for (const item of items) {
//         if (!itemsByBarcode.has(item.barcode)) itemsByBarcode.set(item.barcode, []);
//         itemsByBarcode.get(item.barcode).push(item);
//     }

//     // Calculate totals for purchase
//     const totalAmount = items.reduce((sum, item) => sum + item.price, 0);
//     const paidAmount = items.reduce((sum, item) => sum + (item.pricePaidAtMoment || 0), 0);
//     const remainingAmount = totalAmount - paidAmount;
//     const fetchedSupplier = await Supplier.findById(useSameSupplier ? sameSupplier : items[0].supplier);

//     let status;
//     if (paidAmount >= totalAmount) {
//         status = CONSTANT_ENUM.PURCHASE_STATUS.PAID;
//     } else if (paidAmount > 0 && paidAmount < totalAmount) {
//         status = CONSTANT_ENUM.PURCHASE_STATUS.PARTIALLY_PAID;
//     } else {
//         status = CONSTANT_ENUM.PURCHASE_STATUS.PENDING;
//     }

//     // Create purchase
//     const purchaseData = {
//         type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
//         supplier: useSameSupplier ? sameSupplier : items[0].supplier,
//         referenceNumber: createUniqueReferenceNumber(fetchedSupplier, branchDoc, new Date(items[0].purchaseDate)),
//         totalAmount,
//         paidAmount,
//         remainingAmount,
//         branch,
//         status,
//         notes: items[0].notes || '',
//         addedBy: user._id,
//         organization: user.organization._id
//     };

//     const purchase = await createPurchase(purchaseData);

//     // For each barcode group, either append to existing inventory or create one then append subsequent stocks
//     for (const [barcodeId, groupedItems] of itemsByBarcode.entries()) {
//         let inventoryDoc = await BranchInventory.findOne({
//             branch,
//             barcode: barcodeId,
//             organization: user.organization._id
//         });

//         for (const item of groupedItems) {
//             const stockData = {
//                 barcode: item.barcode,
//                 supplier: useSameSupplier ? sameSupplier : item.supplier,
//                 purchase: purchase._id,
//                 quantity: item.quantity,
//                 price: item.price,
//                 pricePerUnit: item.price / item.quantity,
//                 locationType: 'branch',
//                 location: branch,
//                 purchaseDate: new Date(item.purchaseDate),
//                 dueDate: item.dueDate ? new Date(item.dueDate) : null,
//                 addedBy: user._id,
//                 organization: user.organization._id
//             };

//             const stock = await createStock(stockData);
//             let nextPaymentNumber = await InventoryPayment.countDocuments({ 
//                 purchase: purchase._id,
//                 organization: user.organization._id 
//             });
//             const paymentData = {
//                 type: 'payment',
//                 purchase: purchase._id,
//                 supplier: useSameSupplier ? sameSupplier : item.supplier,
//                 stock: stock._id,
//                 quantity: item.quantity,
//                 price: item.price,
//                 totalAmount: item.price,
//                 paidAmount: item.pricePaidAtMoment || 0,
//                 paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
//                 notes: item.notes || '',
//                 addedBy: user._id,
//                 organization: user.organization._id,
//                 paymentNumber: ++nextPaymentNumber
//             };

//             await createInventoryPayment(paymentData);

//             if (inventoryDoc) {
//                 inventoryDoc.stock.push(stock._id);
//                 await inventoryDoc.save();
//             } else {
//                 const inventoryData = {
//                     branch,
//                     barcode: item.barcode,
//                     stock: [stock._id],
//                     addedBy: user._id,
//                     organization: user.organization._id,
//                     date: new Date(item.purchaseDate)
//                 };
//                 inventoryDoc = await BranchInventory.create(inventoryData);
//             }
//         }
//     }

//     const response = {
//         totalItems: items.length
//     };

//     sendResponse(res, response, 'Branch inventory items processed successfully');
// });


const createBulkBranchInventory = wrapAsync(async (req, res) => {
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        const { branch, useSameSupplier, sameSupplier, items, applyCredits = true } = res.locals.jsonReq;
        const user = req.user;

        if (items.length > 50) {
            throw new ErrorHandler(400, "Maximum 50 items allowed per bulk operation");
        }

        // Validate branch ownership
        const branchDoc = await Branch.findById(branch).session(session);
        if (!branchDoc) {
            throw new ErrorHandler(404, "Branch not found");
        }
        validateOrganizationOwnership(user, branchDoc);

        // Group items by barcode to avoid creating duplicate inventory docs
        const itemsByBarcode = new Map();
        for (const item of items) {
            if (!itemsByBarcode.has(item.barcode)) itemsByBarcode.set(item.barcode, []);
            itemsByBarcode.get(item.barcode).push(item);
        }

        // Calculate totals for purchase
        const totalAmount = items.reduce((sum, item) => sum + item.price, 0);
        const paidAmount = items.reduce((sum, item) => {
            const splitAmount = Number(item.cashAmount || 0) + Number(item.digitalAmount || 0);
            return sum + (splitAmount > 0 ? splitAmount : Number(item.pricePaidAtMoment || 0));
        }, 0);
        const remainingAmount = totalAmount - paidAmount;
        const fetchedSupplier = await Supplier.findById(useSameSupplier ? sameSupplier : items[0].supplier);

        // Determine initial payment status based on paid amount
        let initialPaymentStatus;
        if (remainingAmount <= 0) {
            initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
        } else if (paidAmount > 0) {
            initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
        } else {
            initialPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
        }

        // Create purchase
        const purchaseData = {
            type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
            supplier: useSameSupplier ? sameSupplier : items[0].supplier,
            referenceNumber: createUniqueReferenceNumber(fetchedSupplier, branchDoc, new Date(items[0].purchaseDate)),
            totalAmount,
            paidAmount,
            remainingAmount,
            branch,
            paymentStatus: initialPaymentStatus,
            notes: items[0].notes || '',
            addedBy: user._id,
            organization: user.organization._id
        };

        const purchase = await createPurchase(purchaseData, session);

        // Apply credits if requested and available
        let creditApplicationResult = null;
        let finalPaidAmount = paidAmount;
        let finalRemainingAmount = remainingAmount;
        let finalPaymentStatus = initialPaymentStatus;
        let finalNotes = items[0].notes || '';

        if (applyCredits) {
            try {
                // Get available credits for this supplier in FIFO order (oldest first)
                const availableCredits = await AppliedCredit.find({
                    supplier: useSameSupplier ? sameSupplier : items[0].supplier,
                    organization: user.organization._id,
                    status: { $in: ['available', 'partiallyApplied'] },
                    isDeleted: false
                }).sort({ createdAt: 1 }); // FIFO order

                let totalAvailableCredits = 0;
                availableCredits.forEach(credit => {
                    totalAvailableCredits += credit.remainingCredit;
                });

                console.log(`Total available credits: ${totalAvailableCredits}, Remaining amount: ${finalRemainingAmount}`);

                if (totalAvailableCredits > 0 && finalRemainingAmount > 0) {
                    const appliedCredits = [];
                    let totalApplied = 0;
                    let remainingAmountAfterCredits = finalRemainingAmount;

                    // Apply credits in FIFO order
                    for (const credit of availableCredits) {
                        if (remainingAmountAfterCredits <= 0) break;
                        
                        const availableAmount = credit.remainingCredit;
                        const amountToApply = Math.min(remainingAmountAfterCredits, availableAmount);
                        
                        if (amountToApply > 0) {
                            // Update the credit document
                            credit.appliedAmount += amountToApply;
                            credit.remainingCredit = credit.creditAmount - credit.appliedAmount;
                            credit.appliedToPurchase = purchase._id;
                            
                            if (credit.remainingCredit === 0) {
                                credit.status = 'applied';
                            } else {
                                credit.status = 'partiallyApplied';
                            }
                            
                            await credit.save({ session });
                            
                            appliedCredits.push({
                                creditId: credit._id,
                                amountApplied: amountToApply,
                                originalCreditAmount: credit.creditAmount,
                                remainingCredit: credit.remainingCredit,
                                status: credit.status,
                                createdAt: credit.createdAt
                            });
                            
                            totalApplied += amountToApply;
                            remainingAmountAfterCredits -= amountToApply;
                        }
                    }

                    // Update final amounts
                    finalPaidAmount += totalApplied;
                    finalRemainingAmount = remainingAmountAfterCredits;

                    // Update payment status based on final remaining amount
                    if (finalRemainingAmount <= 0) {
                        finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                    } else if (totalApplied > 0) {
                        finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
                    }

                    // Update notes with credit application details
                    const creditDetails = appliedCredits.map(credit => 
                        `Credit ID: ${credit.creditId} (Amount: ${credit.amountApplied}, Original: ${credit.originalCreditAmount}, Remaining: ${credit.remainingCredit})`
                    ).join('; ');
                    
                    const creditNote = `PAYMENT VIA CREDITS: ${totalApplied} PKR applied from ${appliedCredits.length} credit(s). Credit Details: ${creditDetails}`;
                    
                    if (finalNotes) {
                        finalNotes += ` | ${creditNote}`;
                    } else {
                        finalNotes = creditNote;
                    }

                    // Update purchase document
                    purchase.paidAmount = finalPaidAmount;
                    purchase.remainingAmount = finalRemainingAmount;
                    purchase.paymentStatus = finalPaymentStatus;
                    purchase.notes = finalNotes;
                    await purchase.save({ session });

                    creditApplicationResult = {
                        success: true,
                        totalApplied,
                        remainingAmount: finalRemainingAmount,
                        appliedCredits,
                        newPaymentStatus: finalPaymentStatus,
                        message: `Successfully applied ${totalApplied} in credits. Remaining amount: ${finalRemainingAmount}`
                    };

                    console.log(`Applied ${totalApplied} in credits to purchase ${purchase._id}`);
                } else {
                    creditApplicationResult = {
                        success: true,
                        totalApplied: 0,
                        remainingAmount: finalRemainingAmount,
                        appliedCredits: [],
                        newPaymentStatus: finalPaymentStatus,
                        message: 'No available credits to apply'
                    };
                }
            } catch (creditError) {
                console.error('Error applying credits:', creditError);
                creditApplicationResult = {
                    success: false,
                    error: creditError.message,
                    message: 'Failed to apply credits to purchase'
                };
                // Don't fail the entire operation if credit application fails
            }
        } else {
            // When applyCredits is false, ensure we still have the correct final values
            creditApplicationResult = {
                success: true,
                totalApplied: 0,
                remainingAmount: finalRemainingAmount,
                appliedCredits: [],
                newPaymentStatus: finalPaymentStatus,
                message: 'Credits not applied (applyCredits = false)'
            };
        }

        // Ensure purchase document is updated with final values (even when no credits applied)
        if (!applyCredits || (creditApplicationResult && creditApplicationResult.totalApplied === 0)) {
            purchase.paymentStatus = finalPaymentStatus;
            purchase.notes = finalNotes;
            await purchase.save({ session });
        }

        // For each barcode group, either append to existing inventory or create one and append subsequent stocks
        for (const [barcodeId, groupedItems] of itemsByBarcode.entries()) {
            let inventoryDoc = await getExistingInventoryForBranch(
                branch,
                barcodeId,
                user.organization._id,
                session
            );

            for (const item of groupedItems) {
                // Create stock
                const stockData = {
                    barcode: item.barcode,
                    supplier: useSameSupplier ? sameSupplier : item.supplier,
                    purchase: purchase._id,
                    parentInitialQuantity: item.quantity,
                    quantity: item.quantity,
                    price: item.price,
                    pricePerUnit: item.price / item.quantity,
                    locationType: 'branch',
                    location: branch,
                    purchaseDate: new Date(item.purchaseDate),
                    dueDate: item.dueDate ? new Date(item.dueDate) : null,
                    isParentStock: true,
                    parentStock: null,
                    notes: item.notes || '',
                    addedBy: user._id,
                    organization: user.organization._id
                };

                const stock = await createStock(stockData, session);

                // Calculate the actual paid amount for this specific item
                // If the purchase is fully paid (including credits), each item is fully paid
                const itemPaidAmount = finalPaymentStatus === CONSTANT_ENUM.PAYMENT_STATUS.PAID ? item.price : (item.pricePaidAtMoment || 0);
                const itemCashAmount = Number(item.cashAmount || 0);
                const itemDigitalAmount = Number(item.digitalAmount || 0);
                const hasSplit = itemCashAmount > 0 || itemDigitalAmount > 0;

                // Calculate the next payment number for this specific stock item
                const nextPaymentNumberForStock = await InventoryPayment.countDocuments({
                    purchase: purchase._id,
                    stock: stock._id,
                    organization: user.organization._id,
                    isDeleted: false
                }).session(session) + 1;

                // Create inventory payment for this stock item with correct paymentNumber
                const paymentData = {
                    type: 'payment',
                    purchase: purchase._id,
                    supplier: useSameSupplier ? sameSupplier : item.supplier,
                    stock: stock._id,
                    quantity: item.quantity,
                    price: item.price,
                    totalAmount: item.price,
                    paidAmount: hasSplit ? (itemCashAmount + itemDigitalAmount) : itemPaidAmount,
                    paymentMethod: hasSplit
                        ? (itemCashAmount > 0 && itemDigitalAmount > 0
                            ? CONSTANT_ENUM.PAYMENT_METHODS.MIXED
                            : (itemDigitalAmount > 0 ? CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL : CONSTANT_ENUM.PAYMENT_METHODS.CASH))
                        : (itemPaidAmount >= item.price ? CONSTANT_ENUM.PAYMENT_METHODS.CREDIT : CONSTANT_ENUM.PAYMENT_METHODS.CASH),
                    cashAmount: hasSplit ? itemCashAmount : itemPaidAmount,
                    digitalAmount: hasSplit ? itemDigitalAmount : 0,
                    media: item.media || '',
                    notes: finalNotes, // Use the updated notes with credit details
                    addedBy: user._id,
                    organization: user.organization._id,
                    paymentNumber: nextPaymentNumberForStock,
                    appliedCredits: creditApplicationResult?.appliedCredits?.map(credit => credit.creditId) || []
                };
                await createInventoryPayment(paymentData, session);

                if (inventoryDoc) {
                    // Add stock to existing inventory
                    inventoryDoc.stock.push(stock._id);
                    await inventoryDoc.save({ session }); // This will trigger the pre-save middleware to recalculate quantity
                } else {
                    // Create inventory for this barcode and keep reference for subsequent items in the group
                    const inventoryData = {
                        branch,
                        barcode: item.barcode,
                        stock: [stock._id],
                        addedBy: user._id,
                        organization: user.organization._id
                    };
                    inventoryDoc = await BranchInventoryServices.createBranchInventory(inventoryData, session);
                }
            }
        }

        await session.commitTransaction();

        const summary = {
            totalItems: items.length,
            creditApplication: creditApplicationResult
        };

        res.status(201).json({
            success: true,
            message: "Bulk inventory processed successfully",
            data: {
                purchaseId: purchase._id,
                summary
            }
        });

    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
});


const increaseBranchInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { branch, barcode, quantity, supplier, price, pricePaidAtMoment, purchaseDate, dueDate, notes } = res.locals.jsonReq;
    const user = req.user;

    const existingInventory = await BranchInventoryServices.getBranchInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Branch inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    // Create purchase record
    const purchaseData = {
        type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
        supplier: supplier,
        referenceNumber: createUniqueReferenceNumber(
            await Supplier.findById(supplier), 
            await Branch.findById(branch), 
            new Date(purchaseDate)
        ),
        totalAmount: price,
        paidAmount: pricePaidAtMoment || 0,
        remainingAmount: price - (pricePaidAtMoment || 0),
        branch,
        status: pricePaidAtMoment >= price ? CONSTANT_ENUM.PURCHASE_STATUS.PAID : CONSTANT_ENUM.PURCHASE_STATUS.PENDING,
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id
    };

    const purchase = await createPurchase(purchaseData);

    // Create stock record
    const stockData = {
        barcode: barcode,
        supplier: supplier,
        purchase: purchase._id,
        quantity: quantity,
        price: price,
        pricePerUnit: price / quantity,
        locationType: 'branch',
        location: branch,
        purchaseDate: new Date(purchaseDate),
        dueDate: dueDate ? new Date(dueDate) : null,
        addedBy: user._id,
        organization: user.organization._id
    };

    const stock = await createStock(stockData);

    // Create inventory payment record
    const paymentData = {
        type: 'payment',
        purchase: purchase._id,
        supplier: supplier,
        stock: stock._id,
        quantity: quantity,
        price: price,
        totalAmount: price,
        paidAmount: pricePaidAtMoment || 0,
        paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id,
        paymentNumber: 1
    };

    await createInventoryPayment(paymentData);

    // Add stock to existing inventory
    const updatedInventory = await BranchInventoryServices.increaseBranchInventoryById(id, {
        $push: { stock: stock._id }
    });
    
    // Manually trigger quantity recalculation by saving the updated inventory
    await updatedInventory.save();

    sendResponse(res, updatedInventory, 'Branch inventory increased successfully');
});

const updateBranchInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const {
        branch,
        barcode,
        quantity,
        supplier,
        price,
        pricePaidAtMoment,
        purchaseDate,
        dueDate,
        notes,
        stockId
    } = res.locals.jsonReq;
    const user = req.user;

    const existingInventory = await BranchInventoryServices.getBranchInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Branch inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    // Edit an existing stock line (same pattern as warehouse inventory)
    if (stockId) {
        const stock = await stockModel.findById(stockId);
        if (!stock) throw new ErrorHandler(404, 'Stock batch not found');

        if (!existingInventory.stock || !existingInventory.stock.some((s) => {
            const stockItemId = s?._id || s;
            return stockItemId.toString() === stockId.toString();
        })) {
            throw new ErrorHandler(400, 'Stock does not belong to this inventory');
        }

        const userOrgId = user.organization?._id || user.organization;
        const stockOrgId = stock.organization?._id || stock.organization;
        if (!userOrgId || !stockOrgId || stockOrgId.toString() !== userOrgId.toString()) {
            throw new ErrorHandler(403, 'Access denied');
        }

        const inventoryBranchId = existingInventory.branch?._id || existingInventory.branch;
        const stockLocationId = stock.location?._id || stock.location;

        if (stock.locationType !== 'branch' || !stockLocationId || stockLocationId.toString() !== inventoryBranchId.toString()) {
            throw new ErrorHandler(400, 'Stock location does not match inventory branch');
        }

        const stockHasMovement =
            Number(stock.transferedQuantity || 0) > 0 ||
            Boolean(stock.purchaseReturn) ||
            Number(stock.quantity || 0) < Number(stock.parentInitialQuantity || 0);
        if (stockHasMovement) {
            throw new ErrorHandler(400, 'This stock entry is already used and cannot be edited');
        }

        stock.quantity = quantity;
        stock.parentInitialQuantity = quantity;
        if (price !== undefined && price !== null) {
            stock.price = price;
            stock.pricePerUnit = quantity > 0 ? price / quantity : 0;
        }
        await stock.save();

        const invDoc = await BranchInventory.findById(id).populate('stock');
        let totalQuantity = 0;
        if (invDoc.stock && invDoc.stock.length > 0) {
            for (const stockItem of invDoc.stock) {
                if (stockItem.locationType === 'branch' &&
                    stockItem.location.toString() === invDoc.branch.toString()) {
                    totalQuantity += stockItem.quantity;
                }
            }
        }
        invDoc.quantity = totalQuantity;
        await invDoc.save();

        const updatedInventory = await BranchInventoryServices.getBranchInventoryById(id);
        sendResponse(res, updatedInventory, 'Branch inventory quantity and price updated successfully');
        return;
    }

    // Create purchase record
    const purchaseData = {
        type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
        supplier: supplier,
        referenceNumber: createUniqueReferenceNumber(
            await Supplier.findById(supplier), 
            await Branch.findById(branch), 
            new Date(purchaseDate)
        ),
        totalAmount: price,
        paidAmount: pricePaidAtMoment || 0,
        remainingAmount: price - (pricePaidAtMoment || 0),
        branch,
        status: pricePaidAtMoment >= price ? CONSTANT_ENUM.PURCHASE_STATUS.PAID : CONSTANT_ENUM.PURCHASE_STATUS.PENDING,
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id
    };

    const purchase = await createPurchase(purchaseData);

    // Create stock record
    const stockData = {
        barcode: barcode,
        supplier: supplier,
        purchase: purchase._id,
        quantity: quantity,
        price: price,
        pricePerUnit: price / quantity,
        locationType: 'branch',
        location: branch,
        purchaseDate: new Date(purchaseDate),
        dueDate: dueDate ? new Date(dueDate) : null,
        addedBy: user._id,
        organization: user.organization._id
    };

    const stock = await createStock(stockData);

    // Create inventory payment record
    const paymentData = {
        type: 'payment',
        purchase: purchase._id,
        supplier: supplier,
        stock: stock._id,
        quantity: quantity,
        price: price,
        totalAmount: price,
        paidAmount: pricePaidAtMoment || 0,
        paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CASH,
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id,
        paymentNumber: 1
    };

    await createInventoryPayment(paymentData);

    // Add stock to existing inventory
    const updatedInventory = await BranchInventoryServices.replaceBranchInventoryStockById(id, {
        $push: { stock: stock._id }
    });
    
    // Manually trigger quantity recalculation by saving the updated inventory
    await updatedInventory.save();

    sendResponse(res, updatedInventory, 'Branch inventory updated successfully');
});

// Delete inventory entry
const deleteBranchInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    // First check if inventory exists and belongs to user's organization
    const existingInventory = await BranchInventoryServices.getBranchInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    await BranchInventoryServices.deleteBranchInventoryById(id);
    sendResponse(res, null, 'Inventory entry deleted successfully');
});

// Get all inventory entries
const getAllBranchInventories = wrapAsync(async (req, res) => {
    const user = req.user;
    const organizationFilter = createOrganizationFilter(user);
    const inventories = await BranchInventoryServices.getAllBranchInventories(organizationFilter);
    console.log("inventories: ", inventories);
    sendResponse(res, inventories);
});

const getBranchInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    console.log("id: ", id);
    const inventory = await BranchInventoryServices.getBranchInventoryById(id);
    console.log("inventory: ", inventory);
    if (!inventory) {
        throw new ErrorHandler(404, 'Inventory entry not found');
    }

    validateOrganizationOwnership(user, inventory);

    sendResponse(res, inventory);
});

// Get inventory for specific branch
const getBranchInventoriesByBranchId = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    // Validate that the branch belongs to user's organization
    const branch = await require('../models/branch-model').findById(id);
    if (!branch) throw new ErrorHandler(404, 'Branch not found');
    validateOrganizationOwnership(user, branch);

    const inventories = await BranchInventoryServices.getInventoriesByBranchId(id);
    sendResponse(res, inventories, `Inventory for branch ${id} retrieved successfully`);
});

const getBranchInventoriesByProductVariantBarcode = wrapAsync(async (req, res) => {
    const { barcode } = req.params;
    const user = req.user;

    const barcodeId = await Barcode.findOne({
        barcodeNumber: barcode
    }).select('_id');

    if (!barcodeId) {
        throw new ErrorHandler(404, 'Barcode not found');
    }

    // Validate that the barcode belongs to user's organization
    const barcodeDoc = await Barcode.findById(barcodeId).populate('organization');
    if (barcodeDoc) {
        validateOrganizationOwnership(user, barcodeDoc);
    }

    const inventories = await BranchInventoryServices.getInventoriesByBarcode(barcodeId);
    if (!inventories) {
        throw new ErrorHandler(404, 'Inventory not found');
    }
    sendResponse(res, inventories, '');
});

const returnFromBranch = wrapAsync(async (req, res) => {
    const { branch, barcode, reason, returnDate, returnPrice, stock, inventoryId, quantity } = res.locals.jsonReq;
    const returnQuantity = quantity;
    const user = req.user;

    // Validate all required documents exist
    const branchDoc = await Branch.findById(branch);
    if (!branchDoc) throw new ErrorHandler(404, 'Branch not found');

    const barcodeDoc = await Barcode.findById(barcode);
    if (!barcodeDoc) throw new ErrorHandler(404, 'Barcode not found');

    const stockDoc = await stockModel.findById(stock);
    if (!stockDoc) throw new ErrorHandler(404, 'Stock not found');

    const inventory = await BranchInventoryServices.getBranchInventoryById(inventoryId);
    if (!inventory) throw new ErrorHandler(404, 'Inventory not found');

    // Validate return quantity
    if (!returnQuantity || returnQuantity <= 0) {
        throw new ErrorHandler(400, 'Return quantity must be greater than 0');
    }

    if (returnQuantity > stockDoc.quantity) {
        throw new ErrorHandler(400, `Return quantity (${returnQuantity}) cannot exceed available stock quantity (${stockDoc.quantity})`);
    }

    // Get stock management setting for this barcode
    const stockSetting = await getStockSettingForBarcode(barcode);

    // Determine stock source (supplier or warehouse)
    let stockSource = 'supplier';
    let parentStock = null;
    let originalPurchase = null;
    let sourceWarehouse = null;

    if (stockDoc.parentStock) {
        // Stock came from warehouse transfer
        parentStock = await stockModel.findById(stockDoc.parentStock);
        if (!parentStock) throw new ErrorHandler(404, 'Parent stock not found');
        
        stockSource = 'warehouse';
        sourceWarehouse = parentStock.location;
        
        // Get the original purchase from parent stock
        originalPurchase = await Purchase.findById(parentStock.purchase);
        if (!originalPurchase) throw new ErrorHandler(404, 'Original purchase not found');
    } else {
        // Stock came directly from supplier
        originalPurchase = await Purchase.findById(stockDoc.purchase);
        if (!originalPurchase) throw new ErrorHandler(404, 'Original purchase not found');
    }

    // Validate return price for supplier returns
    if (stockSource === 'supplier' && (!returnPrice || returnPrice < 0)) {
        throw new ErrorHandler(400, 'Return price is required for supplier returns');
    }

    // Start MongoDB transaction
    const session = await mongoose.startSession();
    await session.startTransaction();

    try {
        let purchaseReturn = null;
        let appliedCredit = null;
        let remainingAmountAfterReturn = 0;
        let updatedStockQuantity = stockDoc.quantity - returnQuantity;
        let isFullyReturned = updatedStockQuantity === 0;

        if (stockSource === 'supplier') {
            // Return to supplier - similar to warehouse return logic
            // 1. Create Purchase Return Record
            const returnData = {
                purchase: originalPurchase._id,
                stock: stockDoc._id,
                returnQuantity: returnQuantity,
                returnPrice: returnPrice,
                notes: reason || '',
                returnDate: new Date(returnDate),
                addedBy: user._id,
                organization: user.organization._id
            };

            purchaseReturn = new PurchaseReturn(returnData);
            await purchaseReturn.save({ session });

            // 2. Update Stock Document
            await stockModel.findByIdAndUpdate(stockDoc._id, {
                returnDate: new Date(returnDate),
                returnNotes: reason,
                returnedBy: user._id,
                returnedReason: reason,
                purchaseReturn: purchaseReturn._id,
                quantity: updatedStockQuantity,
                originalQuantity: stockDoc.quantity,
            }, { session });

            // 3. Update Branch Inventory / Stock
            await BranchInventory.findByIdAndUpdate(inventory._id, {
                $inc: { quantity: -returnQuantity }
            }, { session });

            // 4. Calculate Credit and Update Purchase Balance
            const returnValue = returnPrice;
            let appliedCredit = null;
            let remainingAmountAfterReturn = originalPurchase.remainingAmount;

            if (returnValue >= originalPurchase.remainingAmount) {
                // Supplier owes us money - create credit
                const creditAmount = returnValue; // Full return amount becomes credit

                appliedCredit = new AppliedCredit({
                    creditAmount: creditAmount,
                    purchase: originalPurchase._id,
                    return: purchaseReturn._id,
                    supplier: originalPurchase.supplier,
                    status: 'available',
                    notes: `Credit from partial return of stock ${stockDoc._id} (${returnQuantity} units)`,
                    addedBy: user._id,
                    organization: user.organization._id
                });

                await appliedCredit.save({ session });

                // Apply the credit to clear the debt
                const amountToApply = Math.min(creditAmount, originalPurchase.remainingAmount);
                
                // Update credit fields manually
                appliedCredit.appliedAmount += amountToApply;
                appliedCredit.remainingCredit = appliedCredit.creditAmount - appliedCredit.appliedAmount;
                appliedCredit.appliedToPurchase = originalPurchase._id;
                
                if (appliedCredit.remainingCredit === 0) {
                    appliedCredit.status = 'applied';
                } else {
                    appliedCredit.status = 'partiallyApplied';
                }
                
                await appliedCredit.save({ session });

                // Update purchase - we now owe nothing, supplier owes us
                originalPurchase.remainingAmount = 0;
                originalPurchase.paidAmount = originalPurchase.totalAmount;
                originalPurchase.paymentStatus = 'paid';

            } else {
                // We still owe supplier money - reduce remaining amount
                remainingAmountAfterReturn = originalPurchase.remainingAmount - returnValue;
                originalPurchase.remainingAmount = remainingAmountAfterReturn;

                // Update payment status based on remaining amount
                if (remainingAmountAfterReturn <= 0) {
                    originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                    originalPurchase.paidAmount = originalPurchase.totalAmount;
                } else if (originalPurchase.paidAmount > 0) {
                    originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
                } else {
                    originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
                }
            }

            await originalPurchase.save({ session });

            // 5. Create Inventory Payment Record for Return
            const nextPaymentNumberForReturn = await InventoryPayment.countDocuments({
                purchase: originalPurchase._id,
                stock: stockDoc._id,
                organization: user.organization._id,
                isDeleted: false
            }).session(session) + 1;

            const returnPaymentData = {
                type: 'receipt', // Return is a receipt from supplier
                purchase: originalPurchase._id,
                supplier: originalPurchase.supplier,
                stock: stockDoc._id,
                quantity: returnQuantity,
                price: returnPrice,
                totalAmount: returnValue,
                paidAmount: returnValue, // Full return amount is "paid" back to us
                paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CREDIT, // Returns are typically credit-based
                notes: `Return receipt for ${returnQuantity} units of stock ${stockDoc._id}. ${reason || 'No reason provided'}`,
                addedBy: user._id,
                organization: user.organization._id,
                paymentNumber: nextPaymentNumberForReturn,
                appliedCredits: appliedCredit ? [appliedCredit._id] : []
            };

            await createInventoryPayment(returnPaymentData, session);
            if (appliedCredit) {
                purchaseReturn.appliedCredits = [appliedCredit._id];
                await purchaseReturn.save({ session });
            }

        } else {
            // Return to warehouse - similar to branch to warehouse transfer logic
            // 1. Create transfer record
            const transfer = await Transfer.create([{
                direction: 'BranchToWarehouse',
                warehouse: sourceWarehouse,
                branch: branch,
                parentStock: parentStock._id,
                childStock: stockDoc._id,
                quantity: returnQuantity,
                transferDate: returnDate || new Date(),
                reason: reason || '',
                addedBy: user._id,
                organization: user.organization._id
            }], { session });

            // 2. Update child stock - reduce quantity
            await stockModel.findByIdAndUpdate(
                stockDoc._id,
                {
                    $inc: { quantity: -returnQuantity },
                    returnDate: new Date(returnDate),
                    returnedBy: user._id,
                    returnedReason: reason || ''
                },
                { session }
            );

            // 3. Update parent stock - increase quantity back
            await stockModel.findByIdAndUpdate(
                parentStock._id,
                {
                    $inc: { 
                        quantity: returnQuantity,
                        transferedQuantity: -returnQuantity 
                    }
                },
                { session }
            );

            // 4. Update branch inventory quantity
            await BranchInventory.updateOne(
                { _id: inventory._id },
                { $inc: { quantity: -returnQuantity } },
                { session }
            );

            // 5. Add stock back to warehouse inventory
            await WarehouseInventory.findOneAndUpdate(
                { warehouse: sourceWarehouse, barcode: barcode, organization: user.organization._id },
                {
                    $inc: { quantity: returnQuantity },
                    $setOnInsert: {
                        warehouse: sourceWarehouse,
                        barcode: barcode,
                        addedBy: user._id,
                        organization: user.organization._id
                    }
                },
                { upsert: true, session }
            );

            // 6. Remove stock from branch inventory if quantity becomes 0
            if (updatedStockQuantity <= 0) {
                await BranchInventory.updateOne(
                    { _id: inventory._id },
                    { $pull: { stock: stockDoc._id } },
                    { session }
                );
            }
        }

        // Commit transaction
        await session.commitTransaction();

        // Prepare response data
        const responseData = {
            stockSource: stockSource,
            returnedQuantity: returnQuantity,
            remainingStockQuantity: updatedStockQuantity,
            isFullyReturned: isFullyReturned,
            message: stockSource === 'supplier' 
                ? (appliedCredit
                    ? `Partial return to supplier processed. ${returnQuantity} units returned. Supplier now owes you ${appliedCredit.creditAmount} PKR`
                    : `Partial return to supplier processed. ${returnQuantity} units returned. You still owe supplier ${remainingAmountAfterReturn} PKR`)
                : `Return to warehouse processed. ${returnQuantity} units returned to warehouse.`
        };

        if (stockSource === 'supplier') {
            responseData.purchaseReturn = purchaseReturn;
            responseData.appliedCredit = appliedCredit;
            responseData.remainingAmount = remainingAmountAfterReturn;
            responseData.creditAmount = appliedCredit ? appliedCredit.creditAmount : 0;
        }

        sendResponse(res, responseData, `Branch inventory return to ${stockSource} successful`);

    } catch (error) {
        // Rollback transaction on error
        await session.abortTransaction();
        throw error;
    } finally {
        // End session
        session.endSession();
    }
});

const bulkReturnFromBranch = wrapAsync(async (req, res) => {
    const { returns } = res.locals.jsonReq;
    const user = req.user;

    // Start MongoDB transaction
    const session = await mongoose.startSession();
    await session.startTransaction();

    const results = [];
    const errors = [];

    try {
        for (const returnItem of returns) {
            try {
                const { branch, barcode, reason, returnDate, returnPrice, stock, inventoryId, quantity } = returnItem;
                const returnQuantity = quantity;

                // Validate all required documents exist
                const branchDoc = await Branch.findById(branch);
                if (!branchDoc) {
                    errors.push({ returnItem, error: 'Branch not found' });
                    continue;
                }

                const barcodeDoc = await Barcode.findById(barcode);
                if (!barcodeDoc) {
                    errors.push({ returnItem, error: 'Barcode not found' });
                    continue;
                }

                const stockDoc = await stockModel.findById(stock);
                if (!stockDoc) {
                    errors.push({ returnItem, error: 'Stock not found' });
                    continue;
                }

                const inventory = await BranchInventoryServices.getBranchInventoryById(inventoryId);
                if (!inventory) {
                    errors.push({ returnItem, error: 'Inventory not found' });
                    continue;
                }

                // Validate return quantity
                if (!returnQuantity || returnQuantity <= 0) {
                    errors.push({ returnItem, error: 'Return quantity must be greater than 0' });
                    continue;
                }

                if (returnQuantity > stockDoc.quantity) {
                    errors.push({ returnItem, error: `Return quantity (${returnQuantity}) cannot exceed available stock quantity (${stockDoc.quantity})` });
                    continue;
                }

                // Get stock management setting for this barcode
                const stockSetting = await getStockSettingForBarcode(barcode);

                // Determine stock source (supplier or warehouse)
                let stockSource = 'supplier';
                let parentStock = null;
                let originalPurchase = null;
                let sourceWarehouse = null;

                if (stockDoc.parentStock) {
                    // Stock came from warehouse transfer
                    parentStock = await stockModel.findById(stockDoc.parentStock);
                    if (!parentStock) {
                        errors.push({ returnItem, error: 'Parent stock not found' });
                        continue;
                    }
                    
                    stockSource = 'warehouse';
                    sourceWarehouse = parentStock.location;
                    
                    // Get the original purchase from parent stock
                    originalPurchase = await Purchase.findById(parentStock.purchase);
                    if (!originalPurchase) {
                        errors.push({ returnItem, error: 'Original purchase not found' });
                        continue;
                    }
                } else {
                    // Stock came directly from supplier
                    originalPurchase = await Purchase.findById(stockDoc.purchase);
                    if (!originalPurchase) {
                        errors.push({ returnItem, error: 'Original purchase not found' });
                        continue;
                    }
                }

                // Validate return price for supplier returns
                if (stockSource === 'supplier' && (!returnPrice || returnPrice < 0)) {
                    errors.push({ returnItem, error: 'Return price is required for supplier returns' });
                    continue;
                }

                let purchaseReturn = null;
                let appliedCredit = null;
                let remainingAmountAfterReturn = 0;
                let updatedStockQuantity = stockDoc.quantity - returnQuantity;
                let isFullyReturned = updatedStockQuantity === 0;

                if (stockSource === 'supplier') {
                    // Return to supplier - similar to warehouse return logic
                    // 1. Create Purchase Return Record
                    const returnData = {
                        purchase: originalPurchase._id,
                        stock: stockDoc._id,
                        returnQuantity: returnQuantity,
                        returnPrice: returnPrice,
                        notes: reason || '',
                        returnDate: new Date(returnDate),
                        addedBy: user._id,
                        organization: user.organization._id
                    };

                    purchaseReturn = new PurchaseReturn(returnData);
                    await purchaseReturn.save({ session });

                    // 2. Update Stock Document
                    await stockModel.findByIdAndUpdate(stockDoc._id, {
                        returnDate: new Date(returnDate),
                        returnNotes: reason,
                        returnedBy: user._id,
                        returnedReason: reason,
                        purchaseReturn: purchaseReturn._id,
                        quantity: updatedStockQuantity,
                        originalQuantity: stockDoc.quantity,
                    }, { session });

                    // 3. Update Branch Inventory / Stock
                    await BranchInventory.findByIdAndUpdate(inventory._id, {
                        $inc: { quantity: -returnQuantity }
                    }, { session });

                    // 4. Calculate Credit and Update Purchase Balance
                    const returnValue = returnPrice;
                    remainingAmountAfterReturn = originalPurchase.remainingAmount;

                    if (returnValue >= originalPurchase.remainingAmount) {
                        // Supplier owes us money - create credit
                        const creditAmount = returnValue; // Full return amount becomes credit

                        appliedCredit = new AppliedCredit({
                            creditAmount: creditAmount,
                            purchase: originalPurchase._id,
                            return: purchaseReturn._id,
                            supplier: originalPurchase.supplier,
                            status: 'available',
                            notes: `Credit from partial return of stock ${stockDoc._id} (${returnQuantity} units)`,
                            addedBy: user._id,
                            organization: user.organization._id
                        });

                        await appliedCredit.save({ session });

                        // Apply the credit to clear the debt
                        const amountToApply = Math.min(creditAmount, originalPurchase.remainingAmount);
                        
                        // Update credit fields manually
                        appliedCredit.appliedAmount += amountToApply;
                        appliedCredit.remainingCredit = appliedCredit.creditAmount - appliedCredit.appliedAmount;
                        appliedCredit.appliedToPurchase = originalPurchase._id;
                        
                        if (appliedCredit.remainingCredit === 0) {
                            appliedCredit.status = 'applied';
                        } else {
                            appliedCredit.status = 'partiallyApplied';
                        }
                        
                        await appliedCredit.save({ session });

                        // Update purchase - we now owe nothing, supplier owes us
                        originalPurchase.remainingAmount = 0;
                        originalPurchase.paidAmount = originalPurchase.totalAmount;
                        originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;

                    } else {
                        // We still owe supplier money - reduce remaining amount
                        remainingAmountAfterReturn = originalPurchase.remainingAmount - returnValue;
                        originalPurchase.remainingAmount = remainingAmountAfterReturn;

                        // Update payment status based on remaining amount
                        if (remainingAmountAfterReturn <= 0) {
                            originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                            originalPurchase.paidAmount = originalPurchase.totalAmount;
                        } else if (originalPurchase.paidAmount > 0) {
                            originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
                        } else {
                            originalPurchase.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
                        }
                    }

                    await originalPurchase.save({ session });

                    // 5. Create Inventory Payment Record for Return
                    const nextPaymentNumberForReturn = await InventoryPayment.countDocuments({
                        purchase: originalPurchase._id,
                        stock: stockDoc._id,
                        organization: user.organization._id,
                        isDeleted: false
                    }).session(session) + 1;

                    const returnPaymentData = {
                        type: 'receipt', // Return is a receipt from supplier
                        purchase: originalPurchase._id,
                        supplier: originalPurchase.supplier,
                        stock: stockDoc._id,
                        quantity: returnQuantity,
                        price: returnPrice,
                        totalAmount: returnValue,
                        paidAmount: returnValue, // Full return amount is "paid" back to us
                        paymentMethod: CONSTANT_ENUM.PAYMENT_METHODS.CREDIT, // Returns are typically credit-based
                        notes: `Return receipt for ${returnQuantity} units of stock ${stockDoc._id}. ${reason || 'No reason provided'}`,
                        addedBy: user._id,
                        organization: user.organization._id,
                        paymentNumber: nextPaymentNumberForReturn,
                        appliedCredits: appliedCredit ? [appliedCredit._id] : []
                    };

                    await createInventoryPayment(returnPaymentData, session);
                    if (appliedCredit) {
                        purchaseReturn.appliedCredits = [appliedCredit._id];
                        await purchaseReturn.save({ session });
                    }

                } else {
                    // Return to warehouse - similar to branch to warehouse transfer logic
                    // 1. Create transfer record
                    const transfer = await Transfer.create([{
                        direction: 'BranchToWarehouse',
                        warehouse: sourceWarehouse,
                        branch: branch,
                        parentStock: parentStock._id,
                        childStock: stockDoc._id,
                        quantity: returnQuantity,
                        transferDate: returnDate || new Date(),
                        reason: reason || '',
                        addedBy: user._id,
                        organization: user.organization._id
                    }], { session });

                    // 2. Update child stock - reduce quantity
                    await stockModel.findByIdAndUpdate(
                        stockDoc._id,
                        {
                            $inc: { quantity: -returnQuantity },
                            returnDate: new Date(returnDate),
                            returnedBy: user._id,
                            returnedReason: reason || ''
                        },
                        { session }
                    );

                    // 3. Update parent stock - increase quantity back
                    await stockModel.findByIdAndUpdate(
                        parentStock._id,
                        {
                            $inc: { 
                                quantity: returnQuantity,
                                transferedQuantity: -returnQuantity 
                            }
                        },
                        { session }
                    );

                    // 4. Update branch inventory quantity
                    await BranchInventory.updateOne(
                        { _id: inventory._id },
                        { $inc: { quantity: -returnQuantity } },
                        { session }
                    );

                    // 5. Add stock back to warehouse inventory
                    await WarehouseInventory.findOneAndUpdate(
                        { warehouse: sourceWarehouse, barcode: barcode, organization: user.organization._id },
                        {
                            $inc: { quantity: returnQuantity },
                            $setOnInsert: {
                                warehouse: sourceWarehouse,
                                barcode: barcode,
                                addedBy: user._id,
                                organization: user.organization._id
                            }
                        },
                        { upsert: true, session }
                    );

                    // 6. Remove stock from branch inventory if quantity becomes 0
                    if (updatedStockQuantity <= 0) {
                        await BranchInventory.updateOne(
                            { _id: inventory._id },
                            { $pull: { stock: stockDoc._id } },
                            { session }
                        );
                    }
                }

                // Add successful result
                results.push({
                    returnItem,
                    stockSource,
                    returnedQuantity: returnQuantity,
                    remainingStockQuantity: updatedStockQuantity,
                    isFullyReturned: isFullyReturned,
                    purchaseReturn: stockSource === 'supplier' ? purchaseReturn : null,
                    appliedCredit: stockSource === 'supplier' ? appliedCredit : null,
                    remainingAmount: stockSource === 'supplier' ? remainingAmountAfterReturn : null,
                    creditAmount: stockSource === 'supplier' ? (appliedCredit ? appliedCredit.creditAmount : 0) : null
                });

            } catch (error) {
                errors.push({ returnItem, error: error.message });
            }
        }

        // Commit transaction if all items processed successfully
        if (errors.length === 0) {
            await session.commitTransaction();
            sendResponse(res, { results, totalReturns: results.length }, 'All returns processed successfully');
        } else {
            // Partial success - commit what we can
            await session.commitTransaction();
            sendResponse(res, { 
                results, 
                errors, 
                totalReturns: results.length,
                totalErrors: errors.length,
                message: `Processed ${results.length} returns successfully, ${errors.length} failed`
            }, 'Bulk returns completed with some errors');
        }

    } catch (error) {
        // Rollback transaction on error
        await session.abortTransaction();
        throw error;
    } finally {
        // End session
        session.endSession();
    }
});

// Get paginated branch inventories
const getPaginatedBranchInventories = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { page, limit, search, sortBy, sortOrder } = req.query;
    const user = req.user;

    // Validate branch access for non-admin users
    if (user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        if (user.branch && user.branch._id.toString() !== id) {
            throw new ErrorHandler(403, 'Unauthorized access to this branch inventory');
        }
    }

    // Verify branch exists and user has access
    const branch = await Branch.findById(id);
    if (!branch) {
        throw new ErrorHandler(404, 'Branch not found');
    }

    // Check organization access
    if (branch.organization.toString() !== user.organization._id.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to this branch');
    }

    const options = {
        page: parseInt(page, 10) || 1,
        limit: parseInt(limit, 10) || 10,
        search: search || '',
        sortBy: sortBy || 'createdAt',
        sortOrder: sortOrder || 'desc'
    };

    const result = await BranchInventoryServices.getPaginatedBranchInventories(id, options);
    
    sendResponse(res, result, 'Branch inventories retrieved successfully');
});

module.exports = {
    getBranchInventory,
    deleteBranchInventory,
    getAllBranchInventories,
    getBranchInventoriesByBranchId,
    getBranchInventoriesByProductVariantBarcode,
    // createBranchInventory,
    createSinglebranchInventory,
    createBulkBranchInventory,
    increaseBranchInventory,
    updateBranchInventory,
    returnFromBranch,
    bulkReturnFromBranch,
    getPaginatedBranchInventories
};
