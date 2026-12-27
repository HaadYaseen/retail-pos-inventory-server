const Customer = require('../models/customer-model');
const Salesman = require('../models/salesman-model');
const Sale = require('../models/new-sales-model');
const CustomerPayment = require('../models/customer-payment-model');
const CustomerCredit = require('../models/customer-credit-model');
const CustomerDebt = require('../models/customer-debt-model');
const User = require('../models/user-model');
const Barcode = require('../models/barcode-model');
const BranchInventory = require('../models/BranchInventory');
const Tax = require('../models/tax-model');
const { default: mongoose } = require('mongoose');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');
const SaleServices = require('../services/new-sale-services');
const Variant = require('../models/variant-model');
// const { getDateRangeForTimeFrame } = require('../utils/getDateRangeForTimeFrame');
const getDateRangeForTimeFrame = require('../utils/getDateRangeForTimeFrame'); // ✅ matches direct export
const CONSTANT_ENUM = require('../helpers/constant-enums');
const generateSaleId = require('../utils/generateSaleId');
const SaleUpdateLog = require('../models/sale-update-log-model');
// const CustomerLedgerService = require('../services/ledger-services');
const { updateInventoryForCreateSale } = require('../utils/inventory-helpers');
const { findCustomerPaymentDocumentForSaleChain } = require('../utils/customer-payment-sale-chain');

const sendResponse = (res, data, message = '') => {
    res.status(200).json({ data, message });
};

function normalizeOtherCharges(raw) {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    return raw
        .map((c) => ({
            name: String(c.name || 'Other charge').trim().slice(0, 120),
            amount: Math.max(0, Math.round(Number(c.amount) || 0))
        }))
        .filter((c) => c.amount > 0 && c.name.length > 0);
}

function otherChargesTotal(charges) {
    return charges.reduce((sum, c) => sum + c.amount, 0);
}

/**
 * Cash + non-cash portions for the amount the customer pays at sale time (excludes credit application).
 */
function resolveInitialPaymentSplit({
    paymentMethod,
    paidAmount,
    cashPaidAmount,
    digitalPaidAmount,
    digitalPaymentMethod,
    transactionId,
    media
}) {
    const total = Math.max(0, Math.round(Number(paidAmount) || 0));
    const method = paymentMethod || 'cash';

    let cash =
        cashPaidAmount !== undefined && cashPaidAmount !== null && !Number.isNaN(Number(cashPaidAmount))
            ? Math.round(Number(cashPaidAmount))
            : null;
    let digital =
        digitalPaidAmount !== undefined && digitalPaidAmount !== null && !Number.isNaN(Number(digitalPaidAmount))
            ? Math.round(Number(digitalPaidAmount))
            : null;

    if (method === 'cash' && cash === null && digital === null) {
        cash = total;
        digital = 0;
    } else if (method === 'digital' && cash === null && digital === null) {
        cash = 0;
        digital = total;
    } else if (method === 'mixed') {
        if (cash === null || digital === null) {
            throw new ErrorHandler(400, 'For mixed payment, cashPaidAmount and digitalPaidAmount are required');
        }
    } else {
        if (cash === null) cash = method === 'digital' ? 0 : total;
        if (digital === null) digital = method === 'digital' ? total : 0;
    }

    if (cash < 0 || digital < 0) {
        throw new ErrorHandler(400, 'Cash and digital amounts cannot be negative');
    }

    if (cash + digital !== total) {
        if (Math.abs(cash + digital - total) <= 1) {
            digital = total - cash;
        } else {
            throw new ErrorHandler(
                400,
                `Cash (${cash}) + digital (${digital}) must equal amount received (${total})`
            );
        }
    }

    if (digital > 0) {
        if (!digitalPaymentMethod || !String(digitalPaymentMethod).trim()) {
            throw new ErrorHandler(400, 'Digital payment method name is required when a digital amount is paid');
        }
        if (!media || !String(media).trim()) {
            throw new ErrorHandler(400, 'Payment proof (image or PDF URL) is required for digital payments');
        }
    }

    let parentMethod = CONSTANT_ENUM.PAYMENT_METHODS.CASH;
    if (cash > 0 && digital > 0) parentMethod = CONSTANT_ENUM.PAYMENT_METHODS.MIXED;
    else if (digital > 0) parentMethod = CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL;

    return {
        cash,
        digital,
        parentMethod,
        digitalPaymentMethod: digital > 0 ? String(digitalPaymentMethod).trim() : '',
        transactionId: digital > 0 ? String(transactionId || '').trim() : '',
        media: digital > 0 ? String(media).trim() : String(media || '').trim()
    };
}

function buildSaleInstallmentRow(split, tenderedTotal, addedBy) {
    if (!tenderedTotal || tenderedTotal <= 0) return null;
    return {
        amount: tenderedTotal,
        cashAmount: split.cash,
        digitalAmount: split.digital,
        paymentMethod: split.parentMethod,
        digitalPaymentMethod: split.digitalPaymentMethod || '',
        transactionId: split.transactionId || '',
        media: split.media || '',
        notes: '',
        addedBy,
        createdAt: new Date()
    };
}

// Helper function to build search criteria
const buildSearchCriteria = async (searchParams) => {
    const {
        search,
        searchBy,
        customSaleId,
        customerName,
        customerPhone,
        salesmanName,
        salesmanPhone
    } = searchParams;

    const searchCriteria = {};

    // Handle specific field searches
    if (customSaleId) {
        searchCriteria.customSaleId = { $regex: customSaleId, $options: 'i' };
    }

    if (customerName || customerPhone) {
        const customerFilter = {};
        if (customerName) {
            customerFilter.name = { $regex: customerName, $options: 'i' };
        }
        if (customerPhone) {
            customerFilter.phone = { $regex: customerPhone, $options: 'i' };
        }
        
        // Find customers matching the criteria
        const customers = await Customer.find(customerFilter).select('_id');
        const customerIds = customers.map(c => c._id);
        
        if (customerIds.length > 0) {
            searchCriteria.customer = { $in: customerIds };
        } else {
            // If no customers found, return empty result
            searchCriteria._id = { $in: [] };
        }
    }

    if (salesmanName || salesmanPhone) {
        const salesmanFilter = {};
        if (salesmanName) {
            salesmanFilter.name = { $regex: salesmanName, $options: 'i' };
        }
        if (salesmanPhone) {
            salesmanFilter.phone = { $regex: salesmanPhone, $options: 'i' };
        }
        
        // Find salesmen matching the criteria
        const salesmen = await Salesman.find(salesmanFilter).select('_id');
        const salesmanIds = salesmen.map(s => s._id);
        
        if (salesmanIds.length > 0) {
            searchCriteria.salesman = { $in: salesmanIds };
        } else {
            // If no salesmen found, return empty result
            searchCriteria._id = { $in: [] };
        }
    }

    // Handle general search
    if (search && searchBy) {
        switch (searchBy) {
            case 'customSaleId':
                searchCriteria.customSaleId = { $regex: search, $options: 'i' };
                break;
            case 'customer':
                const customers = await Customer.find({
                    $or: [
                        { name: { $regex: search, $options: 'i' } },
                        { phone: { $regex: search, $options: 'i' } }
                    ]
                }).select('_id');
                const customerIds = customers.map(c => c._id);
                if (customerIds.length > 0) {
                    searchCriteria.customer = { $in: customerIds };
                } else {
                    searchCriteria._id = { $in: [] };
                }
                break;
            case 'salesman':
                const salesmen = await Salesman.find({
                    $or: [
                        { name: { $regex: search, $options: 'i' } },
                        { phone: { $regex: search, $options: 'i' } }
                    ]
                }).select('_id');
                const salesmanIds = salesmen.map(s => s._id);
                if (salesmanIds.length > 0) {
                    searchCriteria.salesman = { $in: salesmanIds };
                } else {
                    searchCriteria._id = { $in: [] };
                }
                break;
            case 'saleDate':
                // Parse date and search by createdAt
                const saleSearchDate = new Date(search);
                if (!isNaN(saleSearchDate.getTime())) {
                    const startOfDay = new Date(saleSearchDate);
                    startOfDay.setHours(0, 0, 0, 0);
                    const endOfDay = new Date(saleSearchDate);
                    endOfDay.setHours(23, 59, 59, 999);
                    searchCriteria.createdAt = {
                        $gte: startOfDay,
                        $lte: endOfDay
                    };
                }
                break;
            case 'all':
                // Search across multiple fields
                const allSearchCriteria = { $or: [] };
                
                // Search by customSaleId
                allSearchCriteria.$or.push({
                    customSaleId: { $regex: search, $options: 'i' }
                });
                
                // Search by customer
                const allCustomers = await Customer.find({
                    $or: [
                        { name: { $regex: search, $options: 'i' } },
                        { phone: { $regex: search, $options: 'i' } }
                    ]
                }).select('_id');
                if (allCustomers.length > 0) {
                    allSearchCriteria.$or.push({
                        customer: { $in: allCustomers.map(c => c._id) }
                    });
                }
                
                // Search by salesman
                const allSalesmen = await Salesman.find({
                    $or: [
                        { name: { $regex: search, $options: 'i' } },
                        { phone: { $regex: search, $options: 'i' } }
                    ]
                }).select('_id');
                if (allSalesmen.length > 0) {
                    allSearchCriteria.$or.push({
                        salesman: { $in: allSalesmen.map(s => s._id) }
                    });
                }
                
                // Search by date
                const allSearchDate = new Date(search);
                if (!isNaN(allSearchDate.getTime())) {
                    const startOfDay = new Date(allSearchDate);
                    startOfDay.setHours(0, 0, 0, 0);
                    const endOfDay = new Date(allSearchDate);
                    endOfDay.setHours(23, 59, 59, 999);
                    allSearchCriteria.$or.push({
                        createdAt: {
                            $gte: startOfDay,
                            $lte: endOfDay
                        }
                    });
                }
                
                if (allSearchCriteria.$or.length > 0) {
                    Object.assign(searchCriteria, allSearchCriteria);
                } else {
                    // If no matches found, return empty result
                    searchCriteria._id = { $in: [] };
                }
                break;
        }
    }

    return searchCriteria;
};

// Helper function to build sort criteria
const buildSortCriteria = (sortBy, sortOrder) => {
    const sort = {};
    
    if (sortBy) {
        const order = sortOrder === 'desc' ? -1 : 1;
        
        switch (sortBy) {
            case 'createdAt':
                sort.createdAt = order;
                break;
            case 'customSaleId':
                sort.customSaleId = order;
                break;
            case 'grandTotal':
                sort.grandTotal = order;
                break;
            case 'subTotal':
                sort.subTotal = order;
                break;
            case 'totalPaidAmount':
                sort.totalPaidAmount = order;
                break;
            case 'paymentStatus':
                sort.paymentStatus = order;
                break;
            case 'customer.name':
                // Note: This will sort by populated customer name
                sort['customer.name'] = order;
                break;
            case 'salesman.name':
                // Note: This will sort by populated salesman name
                sort['salesman.name'] = order;
                break;
            case 'branch.name':
                sort['branch.name'] = order;
                break;
            case 'warehouse.name':
                sort['warehouse.name'] = order;
                break;
            default:
                sort.createdAt = -1; // Default sort by newest first
        }
    } else {
        sort.createdAt = -1; // Default sort by newest first
    }
    
    return sort;
};

const createSale = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running createSale without transactions.');
    } else {
        console.log('Create sale transaction started successfully');
    }

    try {
        const {
            saleSource,
            sourceId,
            customer,
            isNewCustomer,
            customerData,
            isFavCustomer,
            salesman,
            isNewSalesman,
            salesmanData,
            // branch,
            // warehouse,
            isParentSale = true,
            saleLines,
            discount,
            favExtraDiscount,
            gstEnabled,
            createCredit,
            useCreditsForRemaining,
            paymentMethod,
            paidAmount,
            transactionId,
            media,
            notes,
            otherCharges: rawOtherCharges,
            cashPaidAmount,
            digitalPaidAmount,
            digitalPaymentMethod
        } = res.locals.jsonReq;

        const organization = req?.user?.organization?._id || req?.user?.organization;
        const addedBy = req?.user?._id || req?.user?.systemRole?.user;

        let customSaleId = null;
        // Generate custom sale ID
        customSaleId = await generateSaleId();
        // check if customSaleId is unique
        const existingSale = await Sale.findOne({ customSaleId: customSaleId }).session(session);
        if (existingSale) {
            customSaleId = await generateSaleId();
        }

        // Handle customer creation/retrieval
        let customerId = customer;
        if (isNewCustomer && customerData) {
            // Create new user for customer
            const customerUser = new User({
                name: customerData.name,
                phoneNumber: customerData.phone,
                organization: organization,
                addedBy: addedBy,
                role: CONSTANT_ENUM.USER_ROLE.CUSTOMER,
                password: customerData.password || 'password123'
            });
            await customerUser.save({ session });

            // Create new customer
            const newCustomer = new Customer({
                user: customerUser._id,
                name: customerData.name,
                phone: customerData.phone,
                isFavCustomer: isFavCustomer || false,
                openingBalance: Number(customerData.openingBalance || 0),
                openingBalanceDate: new Date(),
                addedBy: addedBy,
                organization: organization
            });
            await newCustomer.save({ session });
            customerId = newCustomer._id;
        }

        // Handle salesman creation/retrieval
        let salesmanId = salesman;
        if (isNewSalesman && salesmanData) {
            // Create new user for salesman
            const salesmanUser = new User({
                name: salesmanData.name,
                phoneNumber: salesmanData.phone,
                organization: organization,
                addedBy: addedBy,
                role: CONSTANT_ENUM.USER_ROLE.SALESMAN,
                password: salesmanData.password || 'password123'
            });
            await salesmanUser.save({ session });

            // Create new salesman
            const newSalesman = new Salesman({
                name: salesmanData.name,
                phone: salesmanData.phone,
                branch: saleSource === 'branch' ? sourceId : null,
                warehouse: saleSource === 'warehouse' ? sourceId : null,
                addedBy: addedBy,
                organization: organization
            });
            await newSalesman.save({ session });
            salesmanId = newSalesman._id;
        }

        // Calculate sale totals SERVER-SIDE (don't trust frontend calculations)
        let subTotal = 0;
        const processedSaleLines = [];

        for (const line of saleLines) {
            const { variant, quantity, price, discount: lineDiscountPercent = 0 } = line;

            // Get variant or standalone product for reference (validation handled in middleware)
            let variantDoc = await Variant.findById(variant).session(session);
            let productDoc = null;
            
            if (!variantDoc) {
                // Try to find as standalone product
                const Product = require('../models/product-model');
                productDoc = await Product.findById(variant).session(session);
                if (!productDoc || !productDoc.isStandalone) {
                    throw new ErrorHandler(404, `Product/Variant ${variant} not found`);
                }
            }

            // Calculate line total with percentage discount
            const lineSubtotal = quantity * price;
            const lineDiscountAmount = Math.round(lineSubtotal * (lineDiscountPercent / 100));
            const lineTotal = lineSubtotal - lineDiscountAmount;
            subTotal += lineTotal;

            processedSaleLines.push({
                variant: variant,
                quantity: quantity,
                price: price,
                discount: lineDiscountPercent,
                total: lineTotal,
                stock: [] // Will be populated with actual stock deductions after inventory update
            });
        }

        // Apply overall discount - validate values are numbers
        console.log('discount', discount);
        console.log('favExtraDiscount', favExtraDiscount);
        const safeDiscount = Number(discount);
        const safeFavExtraDiscount = Number(favExtraDiscount);
        
        // Validate that discount values are valid numbers
        if (isNaN(safeDiscount) || isNaN(safeFavExtraDiscount)) {
            throw new Error('Invalid discount values provided');
        }
        
        // Calculate discount amounts as percentages of subtotal
        const discountAmount = (subTotal * safeDiscount) / 100;
        const favExtraDiscountAmount = (subTotal * safeFavExtraDiscount) / 100;
        const totalDiscount = discountAmount + favExtraDiscountAmount;
        const discountedSubTotal = subTotal - totalDiscount;

        const normalizedOtherCharges = normalizeOtherCharges(rawOtherCharges);
        const otherChargesSum = otherChargesTotal(normalizedOtherCharges);
        const taxableBase = discountedSubTotal + otherChargesSum;

        // Calculate GST (on merchandise after discounts + other charges)
        let gstAmount = 0;
        let gstPercentage = 0;
        if (gstEnabled) {
            const taxSettings = await Tax.findOne().session(session);
            if (taxSettings) {
                gstPercentage = taxSettings.gstPercentage || 0;
                gstAmount = (taxableBase * gstPercentage) / 100;
            }
        }

        const grandTotal = taxableBase + gstAmount;

        // Validate paidAmount is a valid number
        const safePaidAmount = Number(paidAmount);
        
        // Validate that paidAmount is a valid number
        if (isNaN(safePaidAmount)) {
            throw new Error('Invalid paidAmount value provided');
        }

        const paymentSplit = resolveInitialPaymentSplit({
            paymentMethod,
            paidAmount: safePaidAmount,
            cashPaidAmount,
            digitalPaidAmount,
            digitalPaymentMethod,
            transactionId,
            media
        });

        // Determine payment status
        let paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
        if (safePaidAmount >= grandTotal) {
            paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
        } else if (safePaidAmount > 0) {
            paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
        }

        // Update inventory (warehouse and/or branch) with FIFO/LIFO/AVG FIRST
        // This prevents creating a sale if inventory update fails
        const inventoryUpdateResult = await updateInventoryForCreateSale(
            processedSaleLines,
            saleSource === 'branch' ? sourceId : null,
            saleSource === 'warehouse' ? sourceId : null,
            organization,
            session
        );

        // Check for inventory update errors BEFORE creating the sale
        if (inventoryUpdateResult.errors.length > 0) {
            throw new ErrorHandler(400, `Inventory update failed: ${inventoryUpdateResult.errors.join(', ')}`);
        }

        // Update processedSaleLines with actual stock deduction information
        for (let i = 0; i < processedSaleLines.length; i++) {
            const saleLine = processedSaleLines[i];
            const stockDeduction = inventoryUpdateResult.stockDeductions.find(
                deduction => deduction.variant.toString() === saleLine.variant.toString()
            );
            
            if (stockDeduction && stockDeduction.stockDeductions) {
                // Replace the simple quantity with actual stock deduction details
                saleLine.stock = stockDeduction.stockDeductions.map(deduction => ({
                    stockId: deduction.stockId,
                    quantity: deduction.quantity
                }));
            }
        }

        // Create sale document AFTER successful inventory update
        const sale = new Sale({
            customSaleId: customSaleId,
            branch: saleSource === 'branch' ? sourceId : null,
            warehouse: saleSource === 'warehouse' ? sourceId : null,
            salesman: salesmanId,
            customer: customerId,
            isParentSale: isParentSale,
            paymentStatus: paymentStatus,
            saleLines: processedSaleLines,
            subTotal: subTotal,
            createCredit: createCredit,
            discount: discountAmount,
            favExtraDiscount: favExtraDiscountAmount,
            gstEnabled: gstEnabled,
            gstPercentage: gstPercentage,
            gstAmount: gstAmount,
            otherCharges: normalizedOtherCharges,
            grandTotal: grandTotal,
            totalPaidAmount: safePaidAmount,
            lastPaymentDate: safePaidAmount > 0 ? new Date() : null,
            addedBy: addedBy,
            organization: organization
        });

        await sale.save({ session });

        // Calculate credit amount if createCredit is true
        // Credit can ONLY be created when customer overpays (paidAmount > grandTotal)
        let creditAmount = 0;
        if (createCredit && safePaidAmount > grandTotal) {
            // Customer overpaid - create credit for the overpayment amount
            creditAmount = safePaidAmount - grandTotal;
        }

        // Apply customer credits if useCreditsForRemaining is true
        let appliedCredits = 0;
        let finalPaidAmount = safePaidAmount;
        let finalPaymentStatus = paymentStatus;
        
        if (useCreditsForRemaining && safePaidAmount < grandTotal) {
            // Get customer's available credits from detailed credit records
            const availableCredits = await CustomerCredit.find({
                customer: customerId,
                organization: organization,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 }).session(session); // FIFO - oldest credits first
            
            const remainingAmount = grandTotal - safePaidAmount;
            let totalAppliedCredits = 0;
            
            for (const credit of availableCredits) {
                if (remainingAmount - totalAppliedCredits <= 0) break;
                
                const amountToApply = Math.min(
                    remainingAmount - totalAppliedCredits, 
                    credit.remainingCredit
                );
                
                // Apply credit to sale
                await credit.applyToSale(sale._id, amountToApply);
                totalAppliedCredits += amountToApply;
            }
            
            appliedCredits = totalAppliedCredits;
            finalPaidAmount = safePaidAmount + appliedCredits;
            
            // Update payment status based on final paid amount
            if (finalPaidAmount >= grandTotal) {
                finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
            } else if (finalPaidAmount > 0) {
                finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
            }
            
            console.log(`Applied credits: ${appliedCredits}, Final paid amount: ${finalPaidAmount}`);
        }
        
        console.log(`Credit calculation: createCredit=${createCredit}, grandTotal=${grandTotal}, paidAmount=${safePaidAmount}, creditAmount=${creditAmount}, appliedCredits=${appliedCredits}`);

        const firstInstallment = buildSaleInstallmentRow(paymentSplit, safePaidAmount, addedBy);

        // Create customer payment document
        const customerPayment = new CustomerPayment({
            paymentStatus: finalPaymentStatus,
            customer: customerId,
            sale: sale._id,
            totalAmount: grandTotal,
            paidAmount: finalPaidAmount,
            amountLeft: Math.max(0, grandTotal - finalPaidAmount), // Never negative - surplus is returned to customer
            credit: creditAmount, // Add credit amount to customer payment
            paymentMethod: paymentSplit.parentMethod,
            transactionId: paymentSplit.digital > 0 ? paymentSplit.transactionId : '',
            media: paymentSplit.media || '',
            notes: notes || (createCredit && creditAmount > 0 ? 
                (safePaidAmount > grandTotal ? 
                    `Credit created for overpayment amount: ${creditAmount}` : 
                    `Credit created for balance amount: ${creditAmount}`) : '') + 
                (appliedCredits > 0 ? ` Applied credits: ${appliedCredits}` : ''),
            addedBy: addedBy,
            organization: organization,
            paymentCount: finalPaidAmount > 0 ? 1 : 0,
            installments: firstInstallment ? [firstInstallment] : []
        });

        await customerPayment.save({ session });

        // Update sale with customer payment reference and credit info
        sale.customerPayment = [sale.customerPayment ? [...sale.customerPayment, customerPayment._id] : [customerPayment._id]];
        sale.paymentStatus = finalPaymentStatus;
        sale.totalPaidAmount = finalPaidAmount;
        sale.lastPaymentDate = finalPaidAmount > 0 ? new Date() : null;
        if (createCredit && creditAmount > 0) {
            // Update sale with credit information
            sale.createCredit = true;
            console.log(`Sale ${sale.customSaleId} updated with credit amount: ${creditAmount}`);
        }
        await sale.save({ session });

        // Update customer financial totals using detailed credit and debt tracking
        const customerDoc = await Customer.findById(customerId).session(session);
        if (customerDoc) {
            // Create detailed credit record if credit is being created
            if (createCredit && creditAmount > 0) {
                const customerCredit = new CustomerCredit({
                    creditAmount: creditAmount,
                    sourceSale: sale._id,
                    sourcePayment: customerPayment._id,
                    customer: customerId,
                    notes: `Credit created from overpayment of Sale ${sale.customSaleId}`,
                    addedBy: addedBy,
                    organization: organization
                });
                
                await customerCredit.save({ session });
                console.log(`Detailed credit record created for customer ${customerDoc.name}: ${creditAmount}`);
            }
            
            // Create detailed debt record if customer owes money
            const remainingOutstandingAmount = Math.max(0, grandTotal - finalPaidAmount);
            if (remainingOutstandingAmount > 0) {
                const customerDebt = new CustomerDebt({
                    debtAmount: remainingOutstandingAmount,
                    sourceSale: sale._id,
                    sourcePayment: customerPayment._id,
                    customer: customerId,
                    status: 'outstanding',
                    notes: `Debt from Sale ${sale.customSaleId}`,
                    addedBy: addedBy,
                    organization: organization
                });
                
                await customerDebt.save({ session });
                console.log(`Detailed debt record created for customer ${customerDoc.name}: ${remainingOutstandingAmount}`);
            }
            
            // Update customer financial summary using the new method
            await customerDoc.updateFinancialSummary(session);
        }

        if (useTransactions && session) {
            await session.commitTransaction();
        }

        // Populate the response data
        const populatedSale = await Sale.findById(sale._id)
            .populate('customer', 'name phone')
            .populate('salesman', 'name phone')
            .populate('branch', 'name')
            .populate('warehouse', 'name')
            .populate('customerPayment')
            .session(useTransactions ? session : null);

        // Add inventory update summary to response
        const responseData = {
            sale: populatedSale,
            inventoryUpdate: inventoryUpdateResult,
            creditInfo: createCredit && creditAmount > 0 ? {
                creditCreated: true,
                creditAmount: creditAmount,
                customerId: customerId,
                message: `Credit of ${creditAmount} created for customer`
            } : {
                creditCreated: false,
                creditAmount: 0,
                message: 'No credit created'
            },
            appliedCreditsInfo: appliedCredits > 0 ? {
                creditsApplied: true,
                appliedAmount: appliedCredits,
                customerId: customerId,
                message: `Applied ${appliedCredits} credits to sale`
            } : {
                creditsApplied: false,
                appliedAmount: 0,
                message: 'No credits applied'
            }
        };

        sendResponse(res, responseData, 'Sale created successfully');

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

const updateSale = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running without transactions.');
    } else {
        console.log('Transaction started successfully');
    }

    try {
        const { id } = req.params;
        const {
            saleLines,
            discount = 0,
            favExtraDiscount = 0,
            gstEnabled = true,
            updateReason = 'Sale correction/update',
            // Payment parameters
            paidAmount = 0,
            paymentMethod = 'cash',
            transactionId = '',
            media = '',
            notes = '',
            createCredit = false,
            useCreditsForRemaining = false,
            otherCharges: rawOtherChargesUpdate,
            cashPaidAmount: cashPaidAmountUpdate,
            digitalPaidAmount: digitalPaidAmountUpdate,
            digitalPaymentMethod: digitalPaymentMethodUpdate,
            customerRefund: customerRefundRaw
        } = res.locals.jsonReq;

        const organization = req?.user?.organization?._id || req?.user?.organization;
        const addedBy = req?.user?._id || req?.user?.systemRole?.user;

        // ─── 0. Validate sale lines ───────────────────────────────────────────────
        // Allow empty sales for complete returns
        const validSaleLines = saleLines ? saleLines.filter(line => line.quantity > 0) : [];

        // ─── 1. Load original sale and validate ─────────────────────────────────────
        const originalSale = await Sale.findById(id)
            .populate('customer', 'name phone')
            .populate('salesman', 'name phone')
            .populate('branch', 'name')
            .populate('warehouse', 'name')
            .session(useTransactions ? session : null);
            
        if (!originalSale) {
            throw new ErrorHandler(404, 'Sale not found');
        }

        // Determine the root parent sale for updates
        let rootParentSale = originalSale;
        if (!originalSale.isParentSale) {
            // If this is a child sale, find the root parent
            rootParentSale = await Sale.findById(originalSale.parentSale).session(useTransactions ? session : null);
            if (!rootParentSale) {
                throw new ErrorHandler(404, 'Parent sale not found');
            }
        }

        // ─── 2. Two-step inventory update process ────────────────────────────────────
        const { updateInventoryForUpdateSale } = require('../utils/inventory-helpers');
        
        let inventoryUpdateResult = { branchUpdates: [], warehouseUpdates: [], branchRestores: [], warehouseRestores: [], errors: [] };
        
        // Extract branch/warehouse IDs (could be populated objects or ObjectIds)
        const branchId = originalSale.branch ? (originalSale.branch._id || originalSale.branch) : null;
        const warehouseId = originalSale.warehouse ? (originalSale.warehouse._id || originalSale.warehouse) : null;
        
        // Log for debugging
        console.log('=== UPDATE SALE INVENTORY ===');
        console.log('Original sale lines:', originalSale.saleLines.map(line => ({
            variant: line.variant?._id || line.variant,
            quantity: line.quantity,
            stockCount: line.stock?.length || 0,
            stock: line.stock
        })));
        console.log('New sale lines:', validSaleLines);
        console.log('Branch ID:', branchId);
        console.log('Warehouse ID:', warehouseId);
        
        // Update inventory using the new helper function
        inventoryUpdateResult = await updateInventoryForUpdateSale(
            originalSale.saleLines,
            validSaleLines,
            branchId,
            warehouseId,
            organization,
            useTransactions ? session : null
        );

        // ─── 3. Create before update snapshot for logging ─────────────────────────────
        const beforeUpdateSnapshot = {
            saleLines: originalSale.saleLines.map(line => ({
                variant: line.variant,
                quantity: line.quantity,
                price: line.price,
                discount: line.discount || 0,
                total: line.total,
                _id: line._id
            })),
            subTotal: originalSale.subTotal,
            grandTotal: originalSale.grandTotal,
            discount: originalSale.discount,
            favExtraDiscount: originalSale.favExtraDiscount,
            gstEnabled: originalSale.gstEnabled,
            gstPercentage: originalSale.gstPercentage,
            gstAmount: originalSale.gstAmount,
            totalPaidAmount: originalSale.totalPaidAmount,
            paymentStatus: originalSale.paymentStatus
        };

        // ─── 4. Calculate new sale totals ────────────────────────────────────────────
        let subTotal = 0;
        const processedSaleLines = [];

        for (const line of validSaleLines) {
            const { variant, quantity, price, discount: lineDiscount = 0 } = line;

            // Get variant or standalone product for reference (validation handled in middleware)
            let variantDoc = await Variant.findById(variant).session(session);
            let productDoc = null;
            
            if (!variantDoc) {
                // Try to find as standalone product
                const Product = require('../models/product-model');
                productDoc = await Product.findById(variant).session(session);
                if (!productDoc || !productDoc.isStandalone) {
                    throw new ErrorHandler(404, `Product/Variant ${variant} not found`);
                }
            }

            // Calculate line total with percentage discount
            const lineSubtotal = quantity * price;
            const lineDiscountAmount = Math.round(lineSubtotal * (lineDiscount / 100));
            const lineTotal = lineSubtotal - lineDiscountAmount;
            subTotal += lineTotal;

            processedSaleLines.push({
                variant: variant,
                quantity: quantity,
                price: price,
                discount: lineDiscount,
                total: lineTotal,
                stock: [] // Will be populated with actual stock deductions after inventory update
            });
        }

        // Update processedSaleLines with actual stock deduction information
        for (let i = 0; i < processedSaleLines.length; i++) {
            const saleLine = processedSaleLines[i];
            const stockDeduction = inventoryUpdateResult.stockDeductions.find(
                deduction => deduction.variant.toString() === saleLine.variant.toString()
            );
            
            if (stockDeduction && stockDeduction.stockDeductions) {
                // Replace the simple quantity with actual stock deduction details
                saleLine.stock = stockDeduction.stockDeductions.map(deduction => ({
                    stockId: deduction.stockId,
                    quantity: deduction.quantity
                }));
            }
        }

        // Apply overall discount - validate values are numbers
        const safeDiscount = Number(discount);
        const safeFavExtraDiscount = Number(favExtraDiscount);
        
        // Validate that discount values are valid numbers
        if (isNaN(safeDiscount) || isNaN(safeFavExtraDiscount)) {
            throw new Error('Invalid discount values provided');
        }
        
        // Calculate discount amounts as percentages of subtotal
        const discountAmount = (subTotal * safeDiscount) / 100;
        const favExtraDiscountAmount = (subTotal * safeFavExtraDiscount) / 100;
        const totalDiscount = discountAmount + favExtraDiscountAmount;
        const discountedSubTotal = subTotal - totalDiscount;

        const normalizedOtherChargesUpdate = normalizeOtherCharges(
            rawOtherChargesUpdate !== undefined && rawOtherChargesUpdate !== null
                ? rawOtherChargesUpdate
                : originalSale.otherCharges || []
        );
        const otherChargesSumUpdate = otherChargesTotal(normalizedOtherChargesUpdate);
        const taxableBaseUpdate = discountedSubTotal + otherChargesSumUpdate;

        // Calculate GST
        let gstAmount = 0;
        let gstPercentage = 0;
        if (gstEnabled) {
            const taxSettings = await Tax.findOne().session(session);
            if (taxSettings) {
                gstPercentage = taxSettings.gstPercentage || 0;
                gstAmount = (taxableBaseUpdate * gstPercentage) / 100;
            }
        }

        const grandTotal = taxableBaseUpdate + gstAmount;

        // ─── 5. Calculate payment status and validate payment parameters ──────────────
        const safePaidAmount = Number(paidAmount);
        
        // Validate that paidAmount is a valid number
        if (isNaN(safePaidAmount)) {
            throw new Error('Invalid paidAmount value provided');
        }

        // If sale is fully returned (grandTotal = 0), then totalPaidAmount should also be 0
        let adjustedPaidAmount = safePaidAmount;
        let creditAmount = 0;
        if (grandTotal === 0) {
            adjustedPaidAmount = 0;
            if (createCredit && safePaidAmount > 0) {
                creditAmount = Math.round(safePaidAmount);
            }
        } else if (safePaidAmount > grandTotal) {
            if (createCredit) {
                // Amount applied to the invoice is capped; excess becomes customer credit (ledger)
                creditAmount = Math.round(safePaidAmount - grandTotal);
                adjustedPaidAmount = grandTotal;
            } else {
                adjustedPaidAmount = grandTotal;
            }
        }

        const refundsToCustomerRows = [];
        if (
            customerRefundRaw &&
            createCredit &&
            creditAmount > 0 &&
            Number(customerRefundRaw.amount) > 0
        ) {
            const ra = Math.round(Number(customerRefundRaw.amount) || 0);
            const refundAmt = Math.min(Math.max(0, ra), creditAmount);
            const rm =
                customerRefundRaw.paymentMethod === 'digital' ||
                customerRefundRaw.paymentMethod === 'mixed' ||
                customerRefundRaw.paymentMethod === 'cash'
                    ? customerRefundRaw.paymentMethod
                    : 'cash';
            const refundSplit = resolveInitialPaymentSplit({
                paymentMethod: rm,
                paidAmount: refundAmt,
                cashPaidAmount: rm === 'mixed' ? customerRefundRaw.cashPaidAmount : undefined,
                digitalPaidAmount: rm === 'mixed' ? customerRefundRaw.digitalPaidAmount : undefined,
                digitalPaymentMethod: customerRefundRaw.digitalPaymentMethod,
                transactionId: customerRefundRaw.transactionId,
                media: customerRefundRaw.media
            });
            refundsToCustomerRows.push({
                amount: refundAmt,
                cashAmount: refundSplit.cash,
                digitalAmount: refundSplit.digital,
                paymentMethod: refundSplit.parentMethod,
                digitalPaymentMethod: refundSplit.digitalPaymentMethod,
                transactionId: refundSplit.transactionId,
                media: refundSplit.media,
                notes: 'Refund to customer after sales return',
                addedBy,
                createdAt: new Date()
            });
            creditAmount = Math.max(0, creditAmount - refundAmt);
        }

        // Determine payment status based on new grand total
        let paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.UNPAID;
        if (adjustedPaidAmount >= grandTotal) {
            paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
        } else if (adjustedPaidAmount > 0) {
            paymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
        }

        // Stable id for the child sale row so credit application (below) can reference it before save.
        const childSaleId = new mongoose.Types.ObjectId();

        // Apply customer credits if useCreditsForRemaining is true
        let appliedCredits = 0;
        let finalPaidAmount = adjustedPaidAmount;
        let finalPaymentStatus = paymentStatus;
        
        if (useCreditsForRemaining && adjustedPaidAmount < grandTotal) {
            // Get customer's available credits from detailed credit records
            const availableCredits = await CustomerCredit.find({
                customer: originalSale.customer,
                organization: organization,
                status: { $in: ['available', 'partiallyApplied'] },
                isDeleted: false
            }).sort({ createdAt: 1 }).session(session); // FIFO - oldest credits first
            
            const remainingAmount = grandTotal - adjustedPaidAmount;
            let totalAppliedCredits = 0;
            
            for (const credit of availableCredits) {
                if (remainingAmount - totalAppliedCredits <= 0) break;
                
                const amountToApply = Math.min(
                    remainingAmount - totalAppliedCredits, 
                    credit.remainingCredit
                );
                
                // Apply credit to sale
                await credit.applyToSale(childSaleId, amountToApply);
                totalAppliedCredits += amountToApply;
            }
            
            appliedCredits = totalAppliedCredits;
            finalPaidAmount = adjustedPaidAmount + appliedCredits;
            
            // Update payment status based on final paid amount
            if (finalPaidAmount >= grandTotal) {
                finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PAID;
            } else if (finalPaidAmount > 0) {
                finalPaymentStatus = CONSTANT_ENUM.PAYMENT_STATUS.PARTIALLY_PAID;
            }
            
            console.log(`Applied credits: ${appliedCredits}, Final paid amount: ${finalPaidAmount}`);
        }

        // ─── 6. Generate new custom sale ID for child document ──────────────────────
        let customSaleId = null;
        customSaleId = await generateSaleId();
        // Check if customSaleId is unique
        const existingSale = await Sale.findOne({ customSaleId: customSaleId }).session(session);
        if (existingSale) {
            customSaleId = await generateSaleId();
        }

        // ─── 7. Create child sale document ───────────────────────────────────────────
        const childSale = new Sale({
            _id: childSaleId,
            customSaleId: customSaleId,
            branch: originalSale.branch,
            warehouse: originalSale.warehouse,
            salesman: originalSale.salesman, // Cannot change salesman
            customer: originalSale.customer, // Cannot change customer
            isParentSale: false, // This is a child sale
            parentSale: rootParentSale._id, // Reference to root parent sale
            paymentStatus: finalPaymentStatus, // Final payment status after credit application
            saleLines: processedSaleLines,
            subTotal: subTotal,
            discount: discountAmount,
            favExtraDiscount: favExtraDiscountAmount,
            gstEnabled: gstEnabled,
            gstPercentage: gstPercentage,
            gstAmount: gstAmount,
            otherCharges: normalizedOtherChargesUpdate,
            grandTotal: grandTotal,
            totalPaidAmount: finalPaidAmount, // Final payment amount after credit application
            lastPaymentDate: finalPaidAmount > 0 ? new Date() : originalSale.lastPaymentDate,
            createCredit: createCredit,
            addedBy: addedBy,
            organization: organization
        });

        await childSale.save({ session });

        // ─── 7. Find and update existing customer payment document ──────────────────────
        // Payment.sale is moved to each new child revision; URL may still be parent or an older child.
        const existingCustomerPayment = await findCustomerPaymentDocumentForSaleChain(
            originalSale._id,
            organization,
            session
        );

        if (!existingCustomerPayment) {
            throw new ErrorHandler(404, 'Customer payment record not found for this sale');
        }

        // Update existing customer payment with new totals
        existingCustomerPayment.paymentStatus = finalPaymentStatus;
        existingCustomerPayment.sale = childSale._id; // Point to latest child sale
        existingCustomerPayment.totalAmount = grandTotal;
        existingCustomerPayment.paidAmount = finalPaidAmount;
        existingCustomerPayment.amountLeft = Math.max(0, grandTotal - finalPaidAmount);
        existingCustomerPayment.credit = creditAmount;
        if (refundsToCustomerRows.length > 0) {
            existingCustomerPayment.refundsToCustomer = [
                ...(existingCustomerPayment.refundsToCustomer || []),
                ...refundsToCustomerRows
            ];
        }

        const prevPaidOnSale = originalSale.totalPaidAmount || 0;
        const deltaTendered = Math.round(adjustedPaidAmount - prevPaidOnSale);
        if (deltaTendered > 0) {
            // Client sends cash/digital for the whole sale; this branch records only the *increment*.
            // For cash/digital, derive the split from paymentMethod so we don't compare full tender to delta.
            const splitUpd = resolveInitialPaymentSplit({
                paymentMethod,
                paidAmount: deltaTendered,
                cashPaidAmount: paymentMethod === 'mixed' ? cashPaidAmountUpdate : undefined,
                digitalPaidAmount: paymentMethod === 'mixed' ? digitalPaidAmountUpdate : undefined,
                digitalPaymentMethod: digitalPaymentMethodUpdate,
                transactionId,
                media
            });
            const rowUpd = buildSaleInstallmentRow(splitUpd, deltaTendered, addedBy);
            if (rowUpd) {
                existingCustomerPayment.installments = [...(existingCustomerPayment.installments || []), rowUpd];
            }
            existingCustomerPayment.paymentMethod = splitUpd.parentMethod;
            if (splitUpd.digital > 0) {
                existingCustomerPayment.transactionId = splitUpd.transactionId;
                existingCustomerPayment.media = splitUpd.media;
            }
        } else if (
            adjustedPaidAmount > 0 &&
            (!existingCustomerPayment.installments || existingCustomerPayment.installments.length === 0)
        ) {
            const splitUpd = resolveInitialPaymentSplit({
                paymentMethod,
                paidAmount: adjustedPaidAmount,
                cashPaidAmount: cashPaidAmountUpdate,
                digitalPaidAmount: digitalPaidAmountUpdate,
                digitalPaymentMethod: digitalPaymentMethodUpdate,
                transactionId,
                media
            });
            const rowUpd = buildSaleInstallmentRow(splitUpd, adjustedPaidAmount, addedBy);
            if (rowUpd) existingCustomerPayment.installments = [rowUpd];
            existingCustomerPayment.paymentMethod = splitUpd.parentMethod;
            if (splitUpd.digital > 0) {
                existingCustomerPayment.transactionId = splitUpd.transactionId;
                existingCustomerPayment.media = splitUpd.media;
            }
        } else {
            existingCustomerPayment.paymentMethod =
                paymentMethod || existingCustomerPayment.paymentMethod;
            existingCustomerPayment.transactionId = transactionId || existingCustomerPayment.transactionId;
            existingCustomerPayment.media = media || existingCustomerPayment.media;
        }

        existingCustomerPayment.notes = notes || (createCredit && creditAmount > 0 ? 
            (safePaidAmount > grandTotal ? 
                `Credit created for overpayment amount: ${creditAmount}` : 
                `Credit created for balance amount: ${creditAmount}`) : existingCustomerPayment.notes) + 
            (appliedCredits > 0 ? ` Applied credits: ${appliedCredits}` : '');

        await existingCustomerPayment.save({ session });

        // Update child sale with existing customer payment reference
        childSale.customerPayment = [existingCustomerPayment._id];
        await childSale.save({ session });

        // ─── 8. Update customer financial totals using detailed credit and debt tracking ──────────────────────────────────────
        const customerDoc = await Customer.findById(originalSale.customer).session(session);
        if (customerDoc) {
            // IMPORTANT: Invalidate old debt records for this sale before creating new ones
            // This prevents duplicate debt records when sale is updated
            await CustomerDebt.updateMany(
                { 
                    sourceSale: originalSale._id,
                    customer: originalSale.customer,
                    organization: organization,
                    isDeleted: false 
                },
                { 
                    isDeleted: true,
                    deletedAt: new Date(),
                    deletedBy: addedBy
                },
                { session }
            );
            
            // Also invalidate old credit records for this sale
            await CustomerCredit.updateMany(
                { 
                    sourceSale: originalSale._id,
                    customer: originalSale.customer,
                    organization: organization,
                    isDeleted: false 
                },
                { 
                    isDeleted: true,
                    deletedAt: new Date(),
                    deletedBy: addedBy
                },
                { session }
            );
            
            console.log(`Invalidated old debt/credit records for sale ${originalSale.customSaleId}`);
            
            // Create detailed credit record if credit is being created
            if (createCredit && creditAmount > 0) {
                const customerCredit = new CustomerCredit({
                    creditAmount: creditAmount,
                    sourceSale: childSale._id,
                    sourcePayment: existingCustomerPayment._id,
                    customer: originalSale.customer,
                    notes: `Credit created from overpayment of Sale ${childSale.customSaleId}`,
                    addedBy: addedBy,
                    organization: organization
                });
                
                await customerCredit.save({ session });
                console.log(`Detailed credit record created for customer ${customerDoc.name}: ${creditAmount}`);
            }
            
            // Create detailed debt record if customer owes money
            const remainingOutstandingAmount = Math.max(0, grandTotal - finalPaidAmount);
            if (remainingOutstandingAmount > 0) {
                const customerDebt = new CustomerDebt({
                    debtAmount: remainingOutstandingAmount,
                    sourceSale: childSale._id,
                    sourcePayment: existingCustomerPayment._id,
                    customer: originalSale.customer,
                    status: 'outstanding',
                    notes: `Debt from Sale ${childSale.customSaleId}`,
                    addedBy: addedBy,
                    organization: organization
                });
                
                await customerDebt.save({ session });
                console.log(`Detailed debt record created for customer ${customerDoc.name}: ${remainingOutstandingAmount}`);
            }
            
            // Update customer financial summary using the new method
            await customerDoc.updateFinancialSummary(session);
        }

        // ─── 9. Inventory already updated in step 2 ─────────────────────────────────

        // ─── 10. Create after update snapshot for logging ─────────────────────────────
        const afterUpdateSnapshot = {
            saleLines: processedSaleLines.map(line => ({
                variant: line.variant,
                quantity: line.quantity,
                price: line.price,
                discount: line.discount || 0,
                total: line.total,
                _id: line._id || new mongoose.Types.ObjectId().toString()
            })),
            subTotal: subTotal,
            grandTotal: grandTotal,
            discount: discountAmount,
            favExtraDiscount: favExtraDiscountAmount,
            gstEnabled: gstEnabled,
            gstPercentage: gstPercentage,
            gstAmount: gstAmount,
            totalPaidAmount: safePaidAmount, // Updated payment amount
            paymentStatus: paymentStatus // Updated payment status
        };

        // ─── 11. Calculate changes for logging ────────────────────────────────────────
        const SaleUpdateLogServices = require('../services/sale-update-log-services');
        const changes = SaleUpdateLogServices.calculateChanges(beforeUpdateSnapshot, afterUpdateSnapshot);

        // ─── 12. Create sale update log ───────────────────────────────────────────────
        const SaleUpdateLog = require('../models/sale-update-log-model');
        
        // Get update count for this sale (count all children of root parent)
        const updateCount = await SaleUpdateLog.countDocuments({ 
            parentSale: rootParentSale._id,
            organization: organization 
        }).session(session) + 1;

        const saleUpdateLog = new SaleUpdateLog({
            sale: originalSale._id, // Reference to the sale being updated
            parentSale: rootParentSale._id, // Root parent sale reference
            childSale: childSale._id, // Child sale reference
            branch: originalSale.branch,
            updatedBy: addedBy,
            updateReason: updateReason,
            beforeUpdate: beforeUpdateSnapshot,
            afterUpdate: afterUpdateSnapshot,
            changes: changes,
            updateCount: updateCount,
            ipAddress: req.ip || req.connection.remoteAddress,
            userAgent: req.get('User-Agent'),
            addedBy: addedBy,
            organization: organization
        });

        await saleUpdateLog.save({ session: useTransactions ? session : null });

        if (useTransactions) {
            await session.commitTransaction();
        }

        // ─── 11. Populate and return response ───────────────────────────────────────
        const populatedChildSale = await Sale.findById(childSale._id)
            .populate('customer', 'name phone')
            .populate('salesman', 'name phone')
            .populate('branch', 'name')
            .populate('warehouse', 'name')
            .populate('parentSale', 'customSaleId')
            .populate('customerPayment')
            .session(useTransactions ? session : null);

        const responseData = {
            sale: populatedChildSale,
            parentSale: {
                id: rootParentSale._id,
                customSaleId: rootParentSale.customSaleId
            },
            updatedSale: {
                id: originalSale._id,
                customSaleId: originalSale.customSaleId
            },
            inventoryUpdate: {
                branchUpdates: inventoryUpdateResult.branchUpdates,
                warehouseUpdates: inventoryUpdateResult.warehouseUpdates,
                errors: inventoryUpdateResult.errors
            },
            inventoryRestore: {
                branchRestores: inventoryUpdateResult.branchRestores,
                warehouseRestores: inventoryUpdateResult.warehouseRestores,
                errors: inventoryUpdateResult.errors
            },
            creditInfo: createCredit && creditAmount > 0 ? {
                creditCreated: true,
                creditAmount: creditAmount,
                customerId: originalSale.customer,
                message: `Credit of ${creditAmount} created for customer`
            } : {
                creditCreated: false,
                creditAmount: 0,
                message: 'No credit created'
            },
            appliedCreditsInfo: appliedCredits > 0 ? {
                creditsApplied: true,
                appliedAmount: appliedCredits,
                customerId: originalSale.customer,
                message: `Applied ${appliedCredits} credits to sale`
            } : {
                creditsApplied: false,
                appliedAmount: 0,
                message: 'No credits applied'
            }
        };

        sendResponse(res, responseData, 'Sale updated successfully - Child document created');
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

const deleteSale = wrapAsync(async (req, res) => {
    // Detect transaction support (works with Atlas and regular replica sets)
    const { startTransactionSession } = require('../utils/transaction-detection');
    const { session, useTransactions } = await startTransactionSession();
    
    if (!useTransactions) {
        console.warn('Transactions not available. Running delete without transactions.');
    } else {
        console.log('Delete transaction started successfully');
    }

    try {
        const { id } = req.params;
        const sale = await Sale.findById(id).session(useTransactions ? session : null);

        if (!sale) throw new ErrorHandler(404, 'Sale not found');

        // Validate permissions
        const userBranchId = req.user?.branch?._id?.toString();
        const saleBranchId = sale.branch?.toString();
        
        if (userBranchId && saleBranchId && userBranchId !== saleBranchId && req.user.role !== 'admin') {
            throw new ErrorHandler(403, 'Unauthorized branch access');
        }

        // Restore inventory back to warehouse/branch
        const { restoreInventoryForSale } = require('../utils/inventory-update');
        const organization = req?.user?.organization?._id || req?.user?.organization;
        
        if (sale.saleLines && sale.saleLines.length > 0) {
            const inventoryRestoreResult = await restoreInventoryForSale(
                sale.saleLines,
                sale.branch ? sale.branch : null,
                sale.warehouse ? sale.warehouse : null,
                organization,
                useTransactions ? session : null
            );
            
            // Check for restore errors
            if (inventoryRestoreResult.errors.length > 0) {
                throw new ErrorHandler(400, `Inventory restore failed: ${inventoryRestoreResult.errors.join(', ')}`);
            }
        }

        await Sale.deleteOne({ _id: id }).session(useTransactions ? session : null);
        await SaleUpdateLog.deleteMany({ sale: id }).session(useTransactions ? session : null);
        
        if (useTransactions) {
            await session.commitTransaction();
        }

        sendResponse(res, null, 'Sale deleted successfully');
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

const getAllSales = wrapAsync(async (req, res) => {
    const user = req.user;
    const { 
        branch, 
        warehouse,
        timeFrame, 
        startDate, 
        endDate,
        search,
        searchBy,
        customSaleId,
        customerName,
        customerPhone,
        salesmanName,
        salesmanPhone,
        sortBy,
        sortOrder,
        paymentStatus,
        page = 1,
        limit = 10
    } = req.query;

    const organization = req?.user?.organization?._id || req?.user?.organization;
    const filter = { organization };

    // Role-based filtering
    if (user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        // Non-admin users can only see sales from their assigned branch/warehouse
        if (user.branch) {
            filter.branch = user.branch._id;
        } else if (user.warehouse) {
            filter.warehouse = user.warehouse._id;
        }
    } else {
        // Admin users can filter by specific branch/warehouse
        if (branch) {
            filter.branch = branch;
        }
        if (warehouse) {
            filter.warehouse = warehouse;
        }
    }

    // Add time frame filtering
    if (timeFrame && timeFrame !== 'custom') {
        // Predefined time frames
        const dateRange = getDateRangeForTimeFrame(timeFrame);
        filter.createdAt = {
            $gte: dateRange.start,
            $lte: dateRange.end
        };
    } else if (startDate || endDate) {
        // Custom date range - handle partial ranges
        const dateFilter = {};

        if (startDate) {
            const startDateObj = new Date(startDate);
            if (isNaN(startDateObj.getTime())) {
                throw new ErrorHandler(400, `Invalid start date format: ${startDate}`);
            }
            dateFilter.$gte = startDateObj;
        }

        if (endDate) {
            const endDateObj = new Date(endDate);
            if (isNaN(endDateObj.getTime())) {
                throw new ErrorHandler(400, `Invalid end date format: ${endDate}`);
            }
            // Set to end of the day
            endDateObj.setHours(23, 59, 59, 999);
            dateFilter.$lte = endDateObj;
        }

        filter.createdAt = dateFilter;
    }

    // Build search criteria
    const searchCriteria = await buildSearchCriteria({
        search,
        searchBy,
        customSaleId,
        customerName,
        customerPhone,
        salesmanName,
        salesmanPhone
    });

    // Merge search criteria with filter
    Object.assign(filter, searchCriteria);

    if (paymentStatus && String(paymentStatus).trim() !== '' && String(paymentStatus).toLowerCase() !== 'all') {
        filter.paymentStatus = paymentStatus;
    }

    // Build sort criteria
    const sortCriteria = buildSortCriteria(sortBy, sortOrder);

    // Build pagination options
    const paginationOptions = {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        sort: sortCriteria
    };

    const result = await SaleServices.getAllSalesWithFilters(filter, paginationOptions);

    sendResponse(res, result);
});

// const getAllSales = wrapAsync(async (req, res) => {
//     const filter = req.user.role !== 'admin'
//         ? { branch: req.user.branch._id }
//         : {};

//     const sales = await SaleServices.getAllSales(filter);
//     sendResponse(res, sales);
// });

const getSale = wrapAsync(async (req, res) => {
    const sale = await SaleServices.getSaleById(req.params.id);

    if (!sale) throw new ErrorHandler(404, 'Sale not found');

    if (req.user.role !== 'admin' && req.user.branch?._id && sale.branch && req.user.branch._id.toString() !== sale.branch._id.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access');
    }

    sendResponse(res, sale);
});

const getSaleByCustomId = wrapAsync(async (req, res) => {
    const { customSaleId } = req.params;

    const sale = await Sale.findOne({ customSaleId })
        .populate('branch')
        .populate('addedBy')
        .populate('warehouse')
        .populate('parentSale')
        .populate('customerPayment')
        .populate('salesman')
        .populate('customer')
        .lean();

    if (!sale) throw new ErrorHandler(404, 'Sale not found');

    if (req.user.role !== 'admin' && req.user.branch?._id && sale.branch && req.user.branch._id.toString() !== sale.branch._id.toString()) {
        throw new ErrorHandler(403, 'Unauthorized access');
    }

    // Manually populate variants/products and barcodes for each sale line
    if (sale && sale.saleLines) {
        const Barcode = require('../models/barcode-model');
        const Variant = require('../models/variant-model');
        const Product = require('../models/product-model');

        for (const saleLine of sale.saleLines) {
            if (saleLine.variant) {
                // First try to populate as a Variant
                let variantDoc = await Variant.findById(saleLine.variant).lean();
                
                if (variantDoc) {
                    // It's a variant - populate the product
                    const productDoc = await Product.findById(variantDoc.product).lean();
                    if (productDoc) {
                        variantDoc.product = productDoc;
                    }
                    saleLine.variant = variantDoc;
                } else {
                    // Try to populate as a standalone Product
                    let productDoc = await Product.findById(saleLine.variant).lean();
                    if (productDoc && productDoc.isStandalone) {
                        saleLine.variant = productDoc;
                    }
                }
                
                // Find and attach barcode for this variant/product
                const barcode = await Barcode.findOne({
                    $or: [
                        { variant: saleLine.variant._id },
                        { product: saleLine.variant._id }
                    ]
                }).lean();

                if (barcode) {
                    saleLine.variant.barcode = barcode;
                }
            }
        }
    }

    sendResponse(res, sale);
});

const getSalesByFilter = wrapAsync(async (req, res) => {
    const { 
        startDate, 
        endDate,
        branch,
        warehouse,
        search,
        searchBy,
        customSaleId,
        customerName,
        customerPhone,
        salesmanName,
        salesmanPhone,
        sortBy,
        sortOrder,
        page = 1,
        limit = 10
    } = res.locals.jsonReq;

    const organization = req?.user?.organization?._id || req?.user?.organization;
    const query = { organization };

    // Role-based filtering
    if (req.user.role !== CONSTANT_ENUM.USER_ROLE.ADMIN) {
        if (req.user.branch) {
            query.branch = req.user.branch._id;
        } else if (req.user.warehouse) {
            query.warehouse = req.user.warehouse._id;
        }
    } else {
        if (branch) {
            query.branch = branch;
        }
        if (warehouse) {
            query.warehouse = warehouse;
        }
    }

    if (startDate && endDate) {
        query.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
        };
    }

    // Build search criteria
    const searchCriteria = await buildSearchCriteria({
        search,
        searchBy,
        customSaleId,
        customerName,
        customerPhone,
        salesmanName,
        salesmanPhone
    });

    // Merge search criteria with query
    Object.assign(query, searchCriteria);

    // Build sort criteria
    const sortCriteria = buildSortCriteria(sortBy, sortOrder);

    // Build pagination options
    const paginationOptions = {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        sort: sortCriteria
    };

    const sales = await SaleServices.getAllSalesWithFilters(query, paginationOptions);
    sendResponse(res, sales);
});

module.exports = {
    createSale,
    updateSale,
    deleteSale,
    getAllSales,
    getSale,
    getSaleByCustomId,
    getSalesByFilter,
    // updateInventory
};
