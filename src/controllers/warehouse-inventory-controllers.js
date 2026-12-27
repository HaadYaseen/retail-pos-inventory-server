const Barcode = require('../models/barcode-model');
const WarehouseInventory = require('../models/warehouse-inventory-model');
const WarehouseInventoryServices = require('../services/warehouse-inventory-services');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const { createOrganizationFilter, validateOrganizationOwnership, createUniqueReferenceNumber, convertStringToPaymentMethodEnum } = require('../utils/common');
const Warehouse = require('../models/Warehouse');
const mongoose = require('mongoose');
// const TransferServices = require('../services/transfer-inventory-services');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { createPurchase } = require('../services/purchase-services');
const { createStock } = require('../services/stock-services');
const InventoryPayment = require('../models/inventory-payment-model');
const { createWarehouseInventory, getExistingInventory } = require('../services/warehouse-inventory-services');
const Supplier = require('../models/supplier');
const PurchaseReturn = require('../models/purchase-return-model');
const AppliedCredit = require('../models/applied-credit-model');
const Purchase = require('../models/purchase-model');
const { createInventoryPayment } = require('../services/inventory-payment-services');
const stockModel = require('../models/stock-model');
const { getStockSettingForBarcode, getStockDeductionPlan } = require('../utils/stock-management');
// const CreditApplicationService = require('../services/credit-application-services');

const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

const createSingleWarehouseInventory = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running createSingleWarehouseInventory without transactions.');
    } else {
        console.log('Create single warehouse inventory transaction started successfully');
    }

    try {
        const {
            warehouse, barcode, quantity, supplier, price, pricePaidAtMoment, purchaseDate, dueDate, notes,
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
        const existing = await WarehouseInventory.findOne({
            warehouse,
            barcode,
            organization: user.organization._id
        }).session(useTransactions ? session : null);

    // Create purchase record first
    const purchaseData = {
        type: CONSTANT_ENUM.PURCHASE_TYPE.PURCHASE,
        supplier: supplier,
        referenceNumber: createUniqueReferenceNumber(
            await Supplier.findById(supplier),
            await Warehouse.findById(warehouse),
            new Date(purchaseDate)
        ),
        totalAmount: price,
        paidAmount: normalizedPaidAtMoment,
        remainingAmount: price - normalizedPaidAtMoment,
        warehouse,
        paymentStatus: CONSTANT_ENUM.PAYMENT_STATUS.UNPAID, // Will be updated after credit application
        notes: notes || '',
        addedBy: user._id,
        organization: user.organization._id,
        paymentMethod: convertStringToPaymentMethodEnum(paymentMethod),
        transactionId: transactionId,
        customPaymentMethod: customPaymentMethod || null
    };

    const purchase = await createPurchase(purchaseData, useTransactions ? session : null);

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
    await purchase.save({ session: useTransactions ? session : null });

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
                        
                        await credit.save({ session: useTransactions ? session : null });
                        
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
                await purchase.save({ session: useTransactions ? session : null });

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
        locationType: 'warehouse',
        location: warehouse,
        purchaseDate: new Date(purchaseDate),
        dueDate: dueDate ? new Date(dueDate) : null,
        isParentStock: true,
        parentStock: null,
        addedBy: user._id,
        organization: user.organization._id
    };

    const stock = await createStock(stockData, useTransactions ? session : null);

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

    await createInventoryPayment(paymentData, useTransactions ? session : null);

    if (existing) {
        // Add new stock to existing inventory
        existing.stock.push(stock._id);
        await existing.save({ session: useTransactions ? session : null }); // This will trigger the pre-save middleware to recalculate quantity

        if (useTransactions && session) {
            await session.commitTransaction();
        }

        sendResponse(res, {
            inventory: existing,
            purchase: purchase,
            creditApplication: creditApplicationResult,
            message: 'Stock added to existing warehouse inventory successfully'
        }, 'Stock added to existing warehouse inventory successfully');
        return;
    }

    // Create warehouse inventory
    const inventoryData = {
        warehouse,
        barcode,
        stock: [stock._id],
        addedBy: user._id,
        organization: user.organization._id,
        date: new Date(purchaseDate)
    };

    const inventory = await createWarehouseInventory(inventoryData, useTransactions ? session : null);

    if (useTransactions && session) {
        if (useTransactions && session) {
            await session.commitTransaction();
        }
    }

    sendResponse(res, {
        inventory: inventory,
        purchase: purchase,
        creditApplication: creditApplicationResult,
        message: 'Warehouse inventory entry created successfully'
    }, 'Warehouse inventory entry created successfully');

    } catch (error) {
        if (useTransactions && session) {
            if (useTransactions && session) {
            await session.abortTransaction();
        }
        }
        throw error;
    } finally {
        if (session) {
            if (session) {
            session.endSession();
        }
        }
    }
});


const createBulkWarehouseInventory = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running createBulkWarehouseInventory without transactions.');
    } else {
        console.log('Create bulk warehouse inventory transaction started successfully');
    }

    try {
        const { warehouse, useSameSupplier, sameSupplier, items, applyCredits = true } = res.locals.jsonReq;
        const user = req.user;

        if (items.length > 50) {
            throw new ErrorHandler(400, "Maximum 50 items allowed per bulk operation");
        }

        // Validate warehouse ownership
        const warehouseDoc = await Warehouse.findById(warehouse).session(useTransactions ? session : null);
        if (!warehouseDoc) {
            throw new ErrorHandler(404, "Warehouse not found");
        }
        validateOrganizationOwnership(user, warehouseDoc);

        // Group items by barcode to avoid creating duplicate inventory docs
        const itemsByBarcode = new Map();
        for (const item of items) {
            if (!itemsByBarcode.has(item.barcode)) itemsByBarcode.set(item.barcode, []);
            itemsByBarcode.get(item.barcode).push(item);
        }

        // Calculate totals for purchase
        const totalAmount = items.reduce((sum, item) => sum + item.price, 0);
        const paidAmount = items.reduce((sum, item) => {
            const splitAmount =
                (Number(item.cashAmount || 0) + Number(item.digitalAmount || 0));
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
            referenceNumber: createUniqueReferenceNumber(fetchedSupplier, warehouseDoc, new Date(items[0].purchaseDate)),
            totalAmount,
            paidAmount,
            remainingAmount,
            warehouse,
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
            let inventoryDoc = await getExistingInventory(
                warehouse,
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
                    locationType: 'warehouse',
                    location: warehouse,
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
                }).session(useTransactions ? session : null) + 1;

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
                    appliedCredits: creditApplicationResult.appliedCredits.map(credit => credit.creditId) || []
                };
                await createInventoryPayment(paymentData, session);

                if (inventoryDoc) {
                    // Add stock to existing inventory
                    inventoryDoc.stock.push(stock._id);
                    await inventoryDoc.save({ session }); // This will trigger the pre-save middleware to recalculate quantity
                } else {
                    // Create inventory for this barcode and keep reference for subsequent items in the group
                    const inventoryData = {
                        warehouse,
                        barcode: item.barcode,
                        stock: [stock._id],
                        addedBy: user._id,
                        organization: user.organization._id
                    };
                    inventoryDoc = await createWarehouseInventory(inventoryData, session);
                }
            }
        }

        if (useTransactions && session) {
            await session.commitTransaction();
        }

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
        if (useTransactions && session) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        if (session) {
            session.endSession();
        }
    }
});

const returnBulkToSupplier = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running returnBulkToSupplier without transactions.');
    } else {
        console.log('Return bulk to supplier transaction started successfully');
    }

    const { returns } = res.locals.jsonReq;
    const user = req.user;

    if (!Array.isArray(returns) || returns.length === 0) {
        throw new ErrorHandler(400, 'Returns array is required and cannot be empty');
    }

    if (returns.length > 50) {
        throw new ErrorHandler(400, 'Maximum 50 returns allowed per bulk operation');
    }

    try {
        const results = [];
        const errors = [];
        let totalCreditAmount = 0;
        let totalReturnValue = 0;

        for (const returnItem of returns) {
            try {
                const { warehouse, barcode, reason, returnDate, returnPrice, stock, inventoryId, quantity } = returnItem;
                const returnQuantity = quantity;

                // Validate all required documents exist
                const warehouseDoc = await Warehouse.findById(warehouse).session(useTransactions ? session : null);
                if (!warehouseDoc) {
                    errors.push({ stock, error: 'Warehouse not found' });
                    continue;
                }

                const barcodeDoc = await Barcode.findById(barcode).session(useTransactions ? session : null);
                if (!barcodeDoc) {
                    errors.push({ stock, error: 'Barcode not found' });
                    continue;
                }

                const stockDoc = await stockModel.findById(stock).session(useTransactions ? session : null);
                if (!stockDoc) {
                    errors.push({ stock, error: 'Stock not found' });
                    continue;
                }

                const inventory = await WarehouseInventoryServices.getWarehouseInventoryById(inventoryId);
                if (!inventory) {
                    errors.push({ stock, error: 'Inventory not found' });
                    continue;
                }

                // Validate return quantity
                if (!returnQuantity || returnQuantity <= 0) {
                    errors.push({ stock, error: 'Return quantity must be greater than 0' });
                    continue;
                }

                if (returnQuantity > stockDoc.quantity) {
                    errors.push({ stock, error: `Return quantity (${returnQuantity}) cannot exceed available stock quantity (${stockDoc.quantity})` });
                    continue;
                }

                // Get the original purchase to calculate credit
                const purchaseDoc = await Purchase.findById(stockDoc.purchase).session(useTransactions ? session : null);
                if (!purchaseDoc) {
                    errors.push({ stock, error: 'Original purchase not found' });
                    continue;
                }

                // 1. Create Purchase Return Record
                const returnData = {
                    purchase: purchaseDoc._id,
                    stock: stockDoc._id,
                    returnQuantity: returnQuantity, // Use specified return quantity instead of full stock quantity
                    returnPrice: returnPrice,
                    notes: reason || '',
                    returnDate: new Date(returnDate),
                    addedBy: user._id,
                    organization: user.organization._id
                };

                const purchaseReturn = new PurchaseReturn(returnData);
                await purchaseReturn.save({ session: useTransactions ? session : null });

                // 2. Update Stock Document - reduce quantity instead of setting to 0
                const updatedStockQuantity = stockDoc.quantity - returnQuantity;
                const isFullyReturned = updatedStockQuantity === 0;

                await stockModel.findByIdAndUpdate(stockDoc._id, {
                    returnDate: new Date(returnDate),
                    returnNotes: reason,
                    returnedBy: user._id,
                    returnedReason: reason,
                    purchaseReturn: purchaseReturn._id,
                    quantity: updatedStockQuantity, // Set to remaining quantity
                    originalQuantity: stockDoc.quantity, // Keep original quantity for reference
                }, { session: useTransactions ? session : null });

                // 3. Update Warehouse Inventory / Stock
                await WarehouseInventory.findByIdAndUpdate(inventory._id, {
                    $inc: { quantity: -returnQuantity }
                }, { session: useTransactions ? session : null });

                // 4. Calculate Credit and Update Purchase Balance
                const returnValue = returnPrice;
                totalReturnValue += returnValue;
                let appliedCredit = null;
                let remainingAmountAfterReturn = purchaseDoc.remainingAmount;

                if (returnValue >= purchaseDoc.remainingAmount) {
                    // Supplier owes us money - create credit
                    const creditAmount = returnValue; // Full return amount becomes credit
                    totalCreditAmount += creditAmount;

                    appliedCredit = new AppliedCredit({
                        creditAmount: creditAmount,
                        purchase: purchaseDoc._id,
                        return: purchaseReturn._id,
                        supplier: purchaseDoc.supplier,
                        status: 'available',
                        notes: `Credit from partial return of stock ${stockDoc._id} (${returnQuantity} units)`,
                        addedBy: user._id,
                        organization: user.organization._id
                    });

                    await appliedCredit.save({ session: useTransactions ? session : null });

                    // Apply the credit to clear the debt
                    const amountToApply = Math.min(creditAmount, purchaseDoc.remainingAmount);
                    
                    // Update credit fields manually
                    appliedCredit.appliedAmount += amountToApply;
                    appliedCredit.remainingCredit = appliedCredit.creditAmount - appliedCredit.appliedAmount;
                    appliedCredit.appliedToPurchase = purchaseDoc._id;
                    
                    if (appliedCredit.remainingCredit === 0) {
                        appliedCredit.status = 'applied';
                    } else {
                        appliedCredit.status = 'partiallyApplied';
                    }
                    
                    await appliedCredit.save({ session: useTransactions ? session : null });

                    // Update purchase - we now owe nothing, supplier owes us
                    purchaseDoc.remainingAmount = 0;
                    purchaseDoc.paidAmount = purchaseDoc.totalAmount;
                    purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;

                } else {
                    // We still owe supplier money - reduce remaining amount
                    remainingAmountAfterReturn = purchaseDoc.remainingAmount - returnValue;
                    purchaseDoc.remainingAmount = remainingAmountAfterReturn;

                    // Update payment status based on remaining amount
                    if (remainingAmountAfterReturn <= 0) {
                        purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                        purchaseDoc.paidAmount = purchaseDoc.totalAmount;
                    } else if (purchaseDoc.paidAmount > 0) {
                        purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
                    } else {
                        purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
                    }
                }

                await purchaseDoc.save({ session: useTransactions ? session : null });

                // 5. Create Inventory Payment Record for Return
                const nextPaymentNumberForReturn = await InventoryPayment.countDocuments({
                    purchase: purchaseDoc._id,
                    stock: stockDoc._id,
                    organization: user.organization._id,
                    isDeleted: false
                }).session(useTransactions ? session : null) + 1;

                const returnPaymentData = {
                    type: 'receipt', // Return is a receipt from supplier
                    purchase: purchaseDoc._id,
                    supplier: purchaseDoc.supplier,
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

                await createInventoryPayment(returnPaymentData, useTransactions ? session : null);
                if (appliedCredit) {
                    purchaseReturn.appliedCredits = [appliedCredit._id];
                    await purchaseReturn.save({ session: useTransactions ? session : null });
                }

                results.push({
                    stock: stockDoc._id,
                    purchaseReturn: purchaseReturn._id,
                    appliedCredit: appliedCredit ? appliedCredit._id : null,
                    remainingAmount: remainingAmountAfterReturn,
                    creditAmount: appliedCredit ? appliedCredit.creditAmount : 0,
                    returnedQuantity: returnQuantity,
                    remainingStockQuantity: updatedStockQuantity,
                    isFullyReturned: isFullyReturned,
                    success: true
                });

            } catch (itemError) {
                errors.push({ 
                    stock: returnItem.stock, 
                    error: itemError.message 
                });
            }
        }

        // Commit transaction
        if (useTransactions && session) {
            await session.commitTransaction();
        }

        // Prepare response data
        const responseData = {
            results,
            errors,
            summary: {
                totalReturns: returns.length,
                successfulReturns: results.length,
                failedReturns: errors.length,
                totalReturnValue,
                totalCreditAmount
            },
            message: `Bulk partial return processed. ${results.length} successful, ${errors.length} failed. Total credit amount: ${totalCreditAmount} PKR`
        };

        sendResponse(res, responseData, 'Bulk inventory return processed');

    } catch (error) {
        // Rollback transaction on error
        if (useTransactions && session) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        // End session
        if (session) {
            session.endSession();
        }
    }
});

const increaseWarehouseInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { quantity, supplier, purchasePrice, stockId, inventoryId } = res.locals.jsonReq;
    const user = req.user;

    // First check if inventory exists and belongs to user's organization
    const existingInventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Warehouse inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    // If stockId is provided, this is a free quantity increase (update latest batch)
    if (stockId) {
        const Stock = require('../models/stock-model');
        
        // Find the stock document
        const stock = await Stock.findById(stockId);
        if (!stock) throw new ErrorHandler(404, 'Stock batch not found');
        
        // Validate that the stock belongs to this inventory (handle both populated and unpopulated stock)
        if (!existingInventory.stock || !existingInventory.stock.some(s => {
            const stockItemId = s?._id || s;
            return stockItemId.toString() === stockId.toString();
        })) {
            throw new ErrorHandler(400, 'Stock does not belong to this inventory');
        }

        // Validate organization ownership (handle both populated and unpopulated organization)
        const userOrgId = user.organization?._id || user.organization;
        const stockOrgId = stock.organization?._id || stock.organization;
        
        if (!userOrgId || !stockOrgId || stockOrgId.toString() !== userOrgId.toString()) {
            throw new ErrorHandler(403, 'Access denied');
        }

        // Validate location matches (handle both populated and unpopulated warehouse)
        const inventoryWarehouseId = existingInventory.warehouse?._id || existingInventory.warehouse;
        const stockLocationId = stock.location?._id || stock.location;
        
        if (stock.locationType !== 'warehouse' || !stockLocationId || stockLocationId.toString() !== inventoryWarehouseId.toString()) {
            throw new ErrorHandler(400, 'Stock location does not match inventory warehouse');
        }

        // Update the stock quantity (free increase - no payment)
        // Note: price and pricePerUnit remain unchanged as this is a free addition
        stock.quantity += quantity;
        stock.parentInitialQuantity += quantity; // Also update parent initial quantity
        await stock.save();

        // Manually recalculate the total quantity for the warehouse inventory
        // since the pre-save hook only runs when the stock array itself changes
        const WarehouseInventory = require('../models/warehouse-inventory-model');
        const updatedInventoryDoc = await WarehouseInventory.findById(id).populate('stock');
        
        // Recalculate total quantity from all stocks
        let totalQuantity = 0;
        if (updatedInventoryDoc.stock && updatedInventoryDoc.stock.length > 0) {
            for (const stockItem of updatedInventoryDoc.stock) {
                if (stockItem.locationType === 'warehouse' && 
                    stockItem.location.toString() === updatedInventoryDoc.warehouse.toString()) {
                    totalQuantity += stockItem.quantity;
                }
            }
        }
        updatedInventoryDoc.quantity = totalQuantity;
        await updatedInventoryDoc.save();

        // Get updated inventory with populated data
        const updatedInventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
        
        sendResponse(res, updatedInventory, 'Warehouse inventory quantity increased successfully');
        return;
    }

    // Original behavior: Create new batch with supplier and purchase price
    if (!supplier || purchasePrice === undefined) {
        throw new ErrorHandler(400, 'Supplier and purchase price are required for paid inventory additions');
    }

    // Create the new batch to be added
    const newBatch = {
        quantity: quantity || 0,
        supplier: supplier,
        purchasePrice: purchasePrice || 0,
        sourceTransfer: null,
        addedAt: new Date()
    };

    // increase by pushing the new batch to the batches array
    const updatedInventory = await WarehouseInventoryServices.increaseWarehouseInventoryById(id, {
        $push: { batches: newBatch }
    });

    sendResponse(res, updatedInventory, 'Warehouse inventory updated successfully');
});

const updateWarehouseInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { quantity, price, supplier, purchasePrice, stockId } = res.locals.jsonReq;
    const user = req.user;

    // First check if inventory exists and belongs to user's organization
    const existingInventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Warehouse inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    // If stockId is provided, this is an update to the latest batch only
    if (stockId) {
        const Stock = require('../models/stock-model');
        
        // Find the stock document
        const stock = await Stock.findById(stockId);
        if (!stock) throw new ErrorHandler(404, 'Stock batch not found');
        
        // Validate that the stock belongs to this inventory (handle both populated and unpopulated stock)
        if (!existingInventory.stock || !existingInventory.stock.some(s => {
            const stockItemId = s?._id || s;
            return stockItemId.toString() === stockId.toString();
        })) {
            throw new ErrorHandler(400, 'Stock does not belong to this inventory');
        }

        // Validate organization ownership (handle both populated and unpopulated organization)
        const userOrgId = user.organization?._id || user.organization;
        const stockOrgId = stock.organization?._id || stock.organization;
        
        if (!userOrgId || !stockOrgId || stockOrgId.toString() !== userOrgId.toString()) {
            throw new ErrorHandler(403, 'Access denied');
        }

        // Validate location matches (handle both populated and unpopulated warehouse)
        const inventoryWarehouseId = existingInventory.warehouse?._id || existingInventory.warehouse;
        const stockLocationId = stock.location?._id || stock.location;
        
        if (stock.locationType !== 'warehouse' || !stockLocationId || stockLocationId.toString() !== inventoryWarehouseId.toString()) {
            throw new ErrorHandler(400, 'Stock location does not match inventory warehouse');
        }

        // Editing is allowed only for untouched stock entries.
        // If stock has been consumed/transferred/returned, lock it from edit.
        const stockHasMovement =
            Number(stock.transferedQuantity || 0) > 0 ||
            Boolean(stock.purchaseReturn) ||
            Number(stock.quantity || 0) < Number(stock.parentInitialQuantity || 0);
        if (stockHasMovement) {
            throw new ErrorHandler(400, 'This stock entry is already used and cannot be edited');
        }

        // Update the stock quantity and price
        stock.quantity = quantity;
        stock.parentInitialQuantity = quantity; // Update parent initial quantity to match
        if (price !== undefined && price !== null) {
            stock.price = price;
            stock.pricePerUnit = quantity > 0 ? price / quantity : 0; // Recalculate price per unit
        }
        await stock.save();

        // Manually recalculate the total quantity for the warehouse inventory
        const WarehouseInventory = require('../models/warehouse-inventory-model');
        const updatedInventoryDoc = await WarehouseInventory.findById(id).populate('stock');
        
        // Recalculate total quantity from all stocks
        let totalQuantity = 0;
        if (updatedInventoryDoc.stock && updatedInventoryDoc.stock.length > 0) {
            for (const stockItem of updatedInventoryDoc.stock) {
                if (stockItem.locationType === 'warehouse' && 
                    stockItem.location.toString() === updatedInventoryDoc.warehouse.toString()) {
                    totalQuantity += stockItem.quantity;
                }
            }
        }
        updatedInventoryDoc.quantity = totalQuantity;
        await updatedInventoryDoc.save();

        // Get updated inventory with populated data
        const updatedInventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
        
        sendResponse(res, updatedInventory, 'Warehouse inventory quantity and price updated successfully');
        return;
    }

    // Original behavior: Full update with supplier and purchase price (backward compatibility)
    if (!supplier || purchasePrice === undefined) {
        throw new ErrorHandler(400, 'Supplier and purchase price are required for full inventory updates');
    }

    // Create a new batch replacing all existing ones
    const newBatch = {
        quantity: quantity || 0,
        supplier: supplier,
        purchasePrice: purchasePrice || 0,
        sourceTransfer: null,
        addedAt: new Date()
    };

    // Replace all existing batches with this one
    const updatedInventory = await WarehouseInventoryServices.replaceWarehouseInventoryBatchesById(id, {
        batches: [newBatch]
    });

    sendResponse(res, updatedInventory, 'Warehouse inventory replaced successfully');
});

// Delete warehouse inventory entry
const deleteWarehouseInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    // First check if inventory exists and belongs to user's organization
    const existingInventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
    if (!existingInventory) throw new ErrorHandler(404, 'Warehouse inventory entry not found');

    validateOrganizationOwnership(user, existingInventory);

    await WarehouseInventoryServices.deleteWarehouseInventoryById(id);
    sendResponse(res, null, 'Warehouse inventory entry deleted successfully');
});

// Get all warehouse inventory entries
const getAllWarehouseInventories = wrapAsync(async (req, res) => {
    const user = req.user;

    const organizationFilter = createOrganizationFilter(user);
    const inventories = await WarehouseInventoryServices.getAllWarehouseInventories(organizationFilter);
    sendResponse(res, inventories);
});

// Get single warehouse inventory entry
const getWarehouseInventory = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const inventory = await WarehouseInventoryServices.getWarehouseInventoryById(id);
    if (!inventory) {
        throw new ErrorHandler(404, 'Warehouse inventory entry not found');
    }

    validateOrganizationOwnership(user, inventory);

    sendResponse(res, inventory);
});

// Get inventory for specific warehouse
const getWarehouseInventoriesByWarehouseId = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    console.log("id.............>>>>>>: ", id);
    // Validate that the warehouse belongs to user's organization
    const warehouse = await Warehouse.findById(id);
    if (!warehouse) throw new ErrorHandler(404, 'Warehouse not found');
    validateOrganizationOwnership(user, warehouse);

    const inventories = await WarehouseInventoryServices.getInventoriesByWarehouseId(id);
    sendResponse(res, inventories, `Inventory for warehouse ${id} retrieved successfully`);
});

const getWarehouseInventoriesByProductVariantBarcode = wrapAsync(async (req, res) => {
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

    // const barcodeDoc = await Barcode.findOne({
    //     barcodeNumber: { $regex: `^${barcode}$`, $options: 'i' }
    // });
    // const history = await Transfer.getStockLineage(barcodeId);
    // console.log('history: ', history);
    const inventories = await WarehouseInventoryServices.getInventoriesByBarcode(barcodeId);
    if (!inventories) {
        throw new ErrorHandler(404, 'Inventory not found');
    }
    sendResponse(res, inventories, '');
});

const returnToSupplier = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running returnToSupplier without transactions.');
    } else {
        console.log('Return to supplier transaction started successfully');
    }

    try {
        const { warehouse, barcode, reason, returnDate, returnPrice, stock, inventoryId, quantity } = res.locals.jsonReq;
        const returnQuantity = quantity;
        const user = req.user;

        // Validate all required documents exist
        const warehouseDoc = await Warehouse.findById(warehouse).session(useTransactions ? session : null);
        if (!warehouseDoc) throw new ErrorHandler(404, 'Warehouse not found');

        const barcodeDoc = await Barcode.findById(barcode).session(useTransactions ? session : null);
        if (!barcodeDoc) throw new ErrorHandler(404, 'Barcode not found');

        const stockDoc = await stockModel.findById(stock).session(useTransactions ? session : null);
        if (!stockDoc) throw new ErrorHandler(404, 'Stock not found');

        const inventory = await WarehouseInventoryServices.getWarehouseInventoryById(inventoryId);
        if (!inventory) throw new ErrorHandler(404, 'Inventory not found');

        // Validate return quantity
        if (!returnQuantity || returnQuantity <= 0) {
            throw new ErrorHandler(400, 'Return quantity must be greater than 0');
        }

        if (returnQuantity > stockDoc.quantity) {
            throw new ErrorHandler(400, `Return quantity (${returnQuantity}) cannot exceed available stock quantity (${stockDoc.quantity})`);
        }

        // Get the original purchase to calculate credit
        const purchaseDoc = await Purchase.findById(stockDoc.purchase).session(useTransactions ? session : null);
        if (!purchaseDoc) throw new ErrorHandler(404, 'Original purchase not found');

        // 1. Create Purchase Return Record
        const returnData = {
            purchase: purchaseDoc._id,
            stock: stockDoc._id,
            returnQuantity: returnQuantity, // Use specified return quantity instead of full stock quantity
            returnPrice: returnPrice,
            notes: reason || '',
            returnDate: new Date(returnDate),
            addedBy: user._id,
            organization: user.organization._id
        };

        const purchaseReturn = new PurchaseReturn(returnData);
        await purchaseReturn.save({ session: useTransactions ? session : null });

        // 2. Update Stock Document - reduce quantity instead of setting to 0
        const updatedStockQuantity = stockDoc.quantity - returnQuantity;
        const isFullyReturned = updatedStockQuantity === 0;

        await stockModel.findByIdAndUpdate(stockDoc._id, {
            returnDate: new Date(returnDate),
            returnNotes: reason,
            returnedBy: user._id,
            returnedReason: reason,
            purchaseReturn: purchaseReturn._id,
            quantity: updatedStockQuantity, // Set to remaining quantity
            originalQuantity: stockDoc.quantity, // Keep original quantity for reference
        }, { session: useTransactions ? session : null });

        // 3. Update Warehouse Inventory / Stock
        await WarehouseInventory.findByIdAndUpdate(inventory._id, {
            $inc: { quantity: -returnQuantity }
        }, { session: useTransactions ? session : null });

        // 4. Calculate Credit and Update Purchase Balance
        const returnValue = returnPrice;
        let appliedCredit = null;
        let remainingAmountAfterReturn = purchaseDoc.remainingAmount;

        if (returnValue >= purchaseDoc.remainingAmount) {
            // Supplier owes us money - create credit
            const creditAmount = returnValue; // Full return amount becomes credit

            appliedCredit = new AppliedCredit({
                creditAmount: creditAmount,
                purchase: purchaseDoc._id,
                return: purchaseReturn._id,
                supplier: purchaseDoc.supplier,
                status: 'available',
                notes: `Credit from partial return of stock ${stockDoc._id} (${returnQuantity} units)`,
                addedBy: user._id,
                organization: user.organization._id
            });

            await appliedCredit.save({ session: useTransactions ? session : null });

            // Apply the credit to clear the debt
            const amountToApply = Math.min(creditAmount, purchaseDoc.remainingAmount);
            
            // Update credit fields manually
            appliedCredit.appliedAmount += amountToApply;
            appliedCredit.remainingCredit = appliedCredit.creditAmount - appliedCredit.appliedAmount;
            appliedCredit.appliedToPurchase = purchaseDoc._id;
            
            if (appliedCredit.remainingCredit === 0) {
                appliedCredit.status = 'applied';
            } else {
                appliedCredit.status = 'partiallyApplied';
            }
            
            await appliedCredit.save({ session: useTransactions ? session : null });

            // Update purchase - we now owe nothing, supplier owes us
            purchaseDoc.remainingAmount = 0;
            purchaseDoc.paidAmount = purchaseDoc.totalAmount;
            purchaseDoc.paymentStatus = 'paid';

        } else {
            // We still owe supplier money - reduce remaining amount
            remainingAmountAfterReturn = purchaseDoc.remainingAmount - returnValue;
            purchaseDoc.remainingAmount = remainingAmountAfterReturn;

            // Update payment status based on remaining amount
            if (remainingAmountAfterReturn <= 0) {
                purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
                purchaseDoc.paidAmount = purchaseDoc.totalAmount;
            } else if (purchaseDoc.paidAmount > 0) {
                purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
            } else {
                purchaseDoc.paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
            }
        }

        await purchaseDoc.save({ session: useTransactions ? session : null });

        // 5. Create Inventory Payment Record for Return
        const nextPaymentNumberForReturn = await InventoryPayment.countDocuments({
            purchase: purchaseDoc._id,
            stock: stockDoc._id,
            organization: user.organization._id,
            isDeleted: false
        }).session(useTransactions ? session : null) + 1;

        const returnPaymentData = {
            type: 'receipt', // Return is a receipt from supplier
            purchase: purchaseDoc._id,
            supplier: purchaseDoc.supplier,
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

        await createInventoryPayment(returnPaymentData, useTransactions ? session : null);
        if (appliedCredit) {
            purchaseReturn.appliedCredits = [appliedCredit._id];
            await purchaseReturn.save({ session: useTransactions ? session : null });
        }

        // 7. Commit transaction
        if (useTransactions && session) {
            await session.commitTransaction();
        }

        // 8. Prepare response data
        const responseData = {
            purchaseReturn: purchaseReturn,
            appliedCredit: appliedCredit,
            remainingAmount: remainingAmountAfterReturn,
            creditAmount: appliedCredit ? appliedCredit.creditAmount : 0,
            returnedQuantity: returnQuantity,
            remainingStockQuantity: updatedStockQuantity,
            isFullyReturned: isFullyReturned,
            message: appliedCredit
                ? `Partial return processed. ${returnQuantity} units returned. Supplier now owes you ${appliedCredit.creditAmount} PKR`
                : `Partial return processed. ${returnQuantity} units returned. You still owe supplier ${remainingAmountAfterReturn} PKR`
        };

        sendResponse(res, responseData, 'Partial inventory return to supplier successful');

    } catch (error) {
        // Rollback transaction on error
        if (useTransactions && session) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        // End session
        if (session) {
            session.endSession();
        }
    }
});

// Get paginated warehouse inventories
const getPaginatedWarehouseInventories = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const { page, limit, search, sortBy, sortOrder } = req.query;
    const user = req.user;

    // Validate warehouse access for non-admin users
    if (user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        if (user.warehouse && user.warehouse._id.toString() !== id) {
            throw new ErrorHandler(403, 'Unauthorized access to this warehouse inventory');
        }
    }

    // Verify warehouse exists and user has access
    const warehouse = await Warehouse.findById(id);
    if (!warehouse) {
        throw new ErrorHandler(404, 'Warehouse not found');
    }

    // Check organization access
    if (warehouse.organization.toString() !== user.organization._id.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access to this warehouse');
    }

    const options = {
        page: parseInt(page, 10) || 1,
        limit: parseInt(limit, 10) || 10,
        search: search || '',
        sortBy: sortBy || 'createdAt',
        sortOrder: sortOrder || 'desc'
    };

    const result = await WarehouseInventoryServices.getPaginatedWarehouseInventories(id, options);
    
    sendResponse(res, result, 'Warehouse inventories retrieved successfully');
});

module.exports = {
    createSingleWarehouseInventory,
    createBulkWarehouseInventory,
    increaseWarehouseInventory,
    updateWarehouseInventory,
    deleteWarehouseInventory,
    getAllWarehouseInventories,
    getWarehouseInventory,
    getWarehouseInventoriesByWarehouseId,
    getWarehouseInventoriesByProductVariantBarcode,
    returnToSupplier,
    returnBulkToSupplier,
    getPaginatedWarehouseInventories
};

