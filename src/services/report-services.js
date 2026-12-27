const mongoose = require('mongoose');
const Sale = require('../models/new-sales-model');
const Variant = require('../models/variant-model');
const Product = require('../models/product-model');
const Branch = require('../models/branch-model');
const Warehouse = require('../models/Warehouse');
const CustomerPayment = require('../models/customer-payment-model');
const InventoryPayment = require('../models/inventory-payment-model');
const Purchase = require('../models/purchase-model');
const PurchaseReturn = require('../models/purchase-return-model');
const Expense = require('../models/Expense');
const Stock = require('../models/stock-model');
const Supplier = require('../models/supplier');

/**
 * Calculate profit/loss for a single sale by analyzing saleLines
 * Profit = (Sale Price - Purchase Price) * Quantity - Discounts
 */
const calculateSaleProfit = async (sale) => {
    if (!sale.saleLines || sale.saleLines.length === 0) {
        return {
            totalProfit: 0,
            totalRevenue: sale.grandTotal || 0,
            totalCost: 0,
            lineDetails: []
        };
    }

    // Get all variant/product IDs from saleLines
    const variantIds = sale.saleLines.map((line) => line.variant).filter(Boolean);

    // Fetch all variants and products in parallel using Promise.all
    const [variants, products] = await Promise.all([Variant.find({ _id: { $in: variantIds } }).lean(), Product.find({ _id: { $in: variantIds }, isStandalone: true }).lean()]);

    // Create lookup maps for O(1) access
    const variantMap = new Map(variants.map((v) => [v._id.toString(), v]));
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    let totalProfit = 0;
    let totalRevenue = 0;
    let totalCost = 0;
    const lineDetails = [];

    // Process each saleLine
    for (const line of sale.saleLines) {
        const variantId = line.variant?.toString();
        if (!variantId) continue;

        // Get variant or standalone product
        const variant = variantMap.get(variantId);
        const standaloneProduct = productMap.get(variantId);

        // Determine purchase price and sale price
        let purchasePrice = 0;
        let salePrice = line.price || 0; // Actual sale price from line
        const quantity = line.quantity || 0;
        const lineDiscountPercent = line.discount || 0;

        if (variant) {
            purchasePrice = variant.purchasePrice || 0;
        } else if (standaloneProduct) {
            purchasePrice = standaloneProduct.purchasePrice || 0;
        }

        // Calculate line totals
        const lineRevenue = salePrice * quantity;
        const lineDiscountAmount = (lineRevenue * lineDiscountPercent) / 100;
        const lineNetRevenue = lineRevenue - lineDiscountAmount;
        const lineCost = purchasePrice * quantity;
        const lineProfit = lineNetRevenue - lineCost;

        totalRevenue += lineNetRevenue;
        totalCost += lineCost;
        totalProfit += lineProfit;

        lineDetails.push({
            variantId,
            variantName: variant?.product ? `Variant - ${variant.size || 'N/A'}` : standaloneProduct?.name || 'Unknown',
            quantity,
            purchasePrice,
            salePrice,
            lineRevenue,
            lineDiscount: lineDiscountAmount,
            lineNetRevenue,
            lineCost,
            lineProfit
        });
    }

    // Subtract sale-level discounts
    const saleDiscount = sale.discount || 0;
    const saleFavExtraDiscount = sale.favExtraDiscount || 0;
    const totalSaleDiscount = ((saleDiscount + saleFavExtraDiscount) / 100) * totalRevenue;
    totalProfit -= totalSaleDiscount;

    return {
        totalProfit,
        totalRevenue: sale.grandTotal || totalRevenue,
        totalCost,
        totalDiscount: totalSaleDiscount,
        lineDetails
    };
};

/**
 * Generate Profit & Loss Report with pagination and filters
 */
const generateProfitLossReport = async ({ dateRange, branchId, warehouseId, organizationId, page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' }) => {
    const { startDate, endDate } = dateRange;

    // Build query filter
    const saleFilter = {
        organization: organizationId,
        isDeleted: false,
        isParentSale: true, // Only parent sales to avoid duplicates
        createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
        }
    };

    // Add branch filter if specified
    if (branchId) {
        saleFilter.branch = branchId;
    }

    // Add warehouse filter if specified
    if (warehouseId) {
        saleFilter.warehouse = warehouseId;
    }

    // Get total count for pagination
    const totalCount = await Sale.countDocuments(saleFilter);

    // For accurate summary, we need profit calculations for ALL matching sales
    // For pagination, we only need the current page's sales
    // Execute both queries in parallel using Promise.all
    const [allSalesForSummary, paginatedSalesQuery] = await Promise.all([
        // Fetch all sales for summary calculation
        Sale.find(saleFilter)
            .populate('branch', 'name location')
            .populate('warehouse', 'name location')
            .populate('customer', 'name phone')
            .populate('salesman', 'name phone')
            .populate('addedBy', 'name')
            .lean(),
        // Fetch paginated sales
        (async () => {
            const sortCriteria = {};
            if (sortBy !== 'profit') {
                sortCriteria[sortBy] = sortOrder === 'asc' ? 1 : -1;
            }
            const skip = (page - 1) * limit;

            return await Sale.find(saleFilter)
                .populate('branch', 'name location')
                .populate('warehouse', 'name location')
                .populate('customer', 'name phone')
                .populate('salesman', 'name phone')
                .populate('addedBy', 'name')
                .sort(sortCriteria)
                .skip(skip)
                .limit(limit)
                .lean();
        })()
    ]);

    // Calculate profit for all sales (for summary) and paginated sales in parallel
    const [allSalesWithProfit, paginatedSalesWithProfit] = await Promise.all([
        Promise.all(
            allSalesForSummary.map(async (sale) => {
                const profitData = await calculateSaleProfit(sale);
                return {
                    ...sale,
                    profit: profitData.totalProfit,
                    cost: profitData.totalCost,
                    revenue: profitData.totalRevenue,
                    profitDetails: profitData
                };
            })
        ),
        Promise.all(
            paginatedSalesQuery.map(async (sale) => {
                const profitData = await calculateSaleProfit(sale);
                return {
                    ...sale,
                    profit: profitData.totalProfit,
                    cost: profitData.totalCost,
                    revenue: profitData.totalRevenue,
                    profitDetails: profitData
                };
            })
        )
    ]);

    // Sort by profit if requested, then apply pagination
    let paginatedSales = paginatedSalesWithProfit;
    if (sortBy === 'profit') {
        // Re-fetch all sales, calculate, sort, then paginate
        const allSorted = [...allSalesWithProfit].sort((a, b) => {
            return sortOrder === 'asc' ? a.profit - b.profit : b.profit - a.profit;
        });
        // Apply pagination after sorting
        const skip = (page - 1) * limit;
        paginatedSales = allSorted.slice(skip, skip + limit);
    }

    // Calculate summary statistics from all matching sales
    const summary = allSalesWithProfit.reduce(
        (acc, sale) => {
            acc.totalRevenue += sale.revenue || 0;
            acc.totalCost += sale.cost || 0;
            acc.totalProfit += sale.profit || 0;
            acc.salesCount += 1;
            return acc;
        },
        { totalRevenue: 0, totalCost: 0, totalProfit: 0, salesCount: 0 }
    );

    // Get filter information for response
    let filterInfo = {};
    if (branchId) {
        const branch = await Branch.findById(branchId).lean();
        filterInfo.branch = branch ? { id: branch._id, name: branch.name } : null;
    }
    if (warehouseId) {
        const warehouse = await Warehouse.findById(warehouseId).lean();
        filterInfo.warehouse = warehouse ? { id: warehouse._id, name: warehouse.name } : null;
    }

    return {
        dateRange: {
            startDate,
            endDate
        },
        filters: filterInfo,
        summary: {
            ...summary,
            profitMargin: summary.totalRevenue > 0 ? ((summary.totalProfit / summary.totalRevenue) * 100).toFixed(2) : '0.00'
        },
        sales: paginatedSales,
        pagination: {
            total: totalCount,
            page,
            limit,
            totalPages: Math.ceil(totalCount / limit),
            hasNext: page < Math.ceil(totalCount / limit),
            hasPrev: page > 1
        },
        generatedAt: new Date()
    };
};

const startOfDay = (dateInput) => {
    const d = new Date(dateInput);
    d.setHours(0, 0, 0, 0);
    return d;
};

const endOfDay = (dateInput) => {
    const d = new Date(dateInput);
    d.setHours(23, 59, 59, 999);
    return d;
};

const resolveCashBookDateRange = ({ timeFrame, startDate, endDate }) => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = endOfDay(now);

    if (!timeFrame || timeFrame === 'today') {
        return { startDate: todayStart, endDate: todayEnd };
    }

    if (timeFrame === 'yesterday') {
        const y = new Date(todayStart);
        y.setDate(y.getDate() - 1);
        return { startDate: startOfDay(y), endDate: endOfDay(y) };
    }

    if (timeFrame === 'last_month') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        return { startDate: start, endDate: end };
    }

    if (timeFrame === 'last_year') {
        const start = new Date(now.getFullYear() - 1, 0, 1);
        const end = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
        return { startDate: start, endDate: end };
    }

    return {
        startDate: startOfDay(startDate),
        endDate: endOfDay(endDate)
    };
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const paymentLooksDigital = (method = '') => {
    const m = String(method || '').toLowerCase();
    return m === 'digital' || m === 'bank_transfer' || m === 'online_payment';
};

const generateCashBookReport = async ({ organizationId, timeFrame = 'today', startDate, endDate, branchId, warehouseId }) => {
    const range = resolveCashBookDateRange({ timeFrame, startDate, endDate });
    const customerPayments = await CustomerPayment.find({
        organization: organizationId,
        isDeleted: false
    })
        .populate({
            path: 'sale',
            select: 'customSaleId customer branch warehouse isDeleted',
            populate: { path: 'customer', select: 'name phone' }
        })
        .lean();

    const invoiceRows = [];
    for (const cp of customerPayments) {
        const sale = cp.sale;
        if (!sale || sale.isDeleted) continue;
        if (branchId && String(sale.branch || '') !== String(branchId)) continue;
        if (warehouseId && String(sale.warehouse || '') !== String(warehouseId)) continue;

        const installments = Array.isArray(cp.installments) ? cp.installments : [];
        if (installments.length > 0) {
            for (const inst of installments) {
                const d = new Date(inst.createdAt || cp.createdAt);
                if (d < range.startDate || d > range.endDate) continue;
                const cashAmount = round2(inst.cashAmount || 0);
                const digitalAmount = round2(inst.digitalAmount || 0);
                const totalAmount = round2(inst.amount || cashAmount + digitalAmount);
                invoiceRows.push({
                    id: `${cp._id}-${d.getTime()}-${totalAmount}`,
                    saleId: sale._id,
                    invoiceId: sale.customSaleId || String(sale._id),
                    customerName: sale.customer?.name || 'Walk-in Customer',
                    date: d,
                    cashAmount,
                    digitalAmount,
                    totalReceived: totalAmount
                });
            }
            continue;
        }

        const fallbackDate = new Date(cp.updatedAt || cp.createdAt);
        if (fallbackDate < range.startDate || fallbackDate > range.endDate) continue;
        const paidAmount = round2(cp.paidAmount || 0);
        const digitalAmount = paymentLooksDigital(cp.paymentMethod) ? paidAmount : 0;
        const cashAmount = digitalAmount > 0 ? 0 : paidAmount;
        invoiceRows.push({
            id: `${cp._id}-fallback`,
            saleId: sale._id,
            invoiceId: sale.customSaleId || String(sale._id),
            customerName: sale.customer?.name || 'Walk-in Customer',
            date: fallbackDate,
            cashAmount,
            digitalAmount,
            totalReceived: paidAmount
        });
    }

    const purchaseQuery = {
        organization: organizationId
    };
    if (branchId) purchaseQuery.branch = branchId;
    if (warehouseId) purchaseQuery.warehouse = warehouseId;

    const purchases = await Purchase.find(purchaseQuery).select('_id referenceNumber totalAmount supplier createdAt branch warehouse').lean();
    const purchaseById = new Map(purchases.map((p) => [String(p._id), p]));
    const purchaseIds = purchases.map((p) => p._id);
    const supplierIds = [...new Set(purchases.map((p) => String(p.supplier || '')).filter(Boolean))];
    const suppliers = await Supplier.find({ _id: { $in: supplierIds } })
        .select('_id name companyName')
        .lean();
    const supplierById = new Map(suppliers.map((s) => [String(s._id), s]));

    const stockCounts = await Stock.aggregate([
        { $match: { organization: organizationId, purchase: { $in: purchaseIds } } },
        {
            $group: {
                _id: '$purchase',
                totalProducts: { $sum: { $ifNull: ['$parentInitialQuantity', '$quantity'] } }
            }
        }
    ]);
    const stockCountByPurchase = new Map(stockCounts.map((s) => [String(s._id), Number(s.totalProducts || 0)]));
    const stocks = await Stock.find({
        organization: organizationId,
        purchase: { $in: purchaseIds }
    })
        .select('purchase quantity parentInitialQuantity pricePerUnit price barcode')
        .populate('barcode', 'barcodeNumber')
        .lean();
    const purchaseItemsByPurchaseId = new Map();
    for (const st of stocks) {
        const pid = String(st.purchase || '');
        if (!purchaseItemsByPurchaseId.has(pid)) purchaseItemsByPurchaseId.set(pid, []);
        purchaseItemsByPurchaseId.get(pid).push({
            barcodeNumber: st.barcode?.barcodeNumber || null,
            quantity: Number(st.parentInitialQuantity ?? st.quantity ?? 0),
            unitPrice: round2(st.pricePerUnit || 0),
            lineTotal: round2(st.price || 0)
        });
    }

    const paymentItemFallback = await InventoryPayment.aggregate([
        {
            $match: {
                organization: new mongoose.Types.ObjectId(String(organizationId)),
                isDeleted: false,
                type: 'payment',
                purchase: { $in: purchaseIds },
                stock: { $ne: null }
            }
        },
        {
            $group: {
                _id: { purchase: '$purchase', stock: '$stock' },
                quantity: { $max: '$quantity' },
                price: { $max: '$price' }
            }
        },
        {
            $group: {
                _id: '$_id.purchase',
                totalProducts: { $sum: '$quantity' },
                items: {
                    $push: {
                        stockId: '$_id.stock',
                        quantity: '$quantity',
                        lineTotal: '$price'
                    }
                }
            }
        }
    ]);
    const paymentFallbackByPurchase = new Map(paymentItemFallback.map((x) => [String(x._id), x]));

    const supplierPayments = await InventoryPayment.find({
        organization: organizationId,
        isDeleted: false,
        type: 'payment',
        createdAt: { $gte: range.startDate, $lte: range.endDate }
    })
        .populate('supplier', 'name companyName')
        .populate('purchase', 'referenceNumber totalAmount supplier branch warehouse createdAt')
        .lean();

    const supplierPaymentsFiltered = supplierPayments.filter((sp) => {
        if (!sp.purchase) return false;
        if (branchId) return String(sp.purchase.branch || '') === String(branchId);
        if (warehouseId) return String(sp.purchase.warehouse || '') === String(warehouseId);
        return true;
    });

    const supplierPaymentGrouped = new Map();
    for (const sp of supplierPaymentsFiltered) {
        const purchaseId = String(sp.purchase._id);
        if (!supplierPaymentGrouped.has(purchaseId)) {
            const purchase = sp.purchase ? purchaseById.get(String(sp.purchase._id)) : null;
            const supplier = purchase ? supplierById.get(String(purchase.supplier || '')) : null;
            const fallbackItems = paymentFallbackByPurchase.get(purchaseId);
            const stockBackedItems = purchase ? purchaseItemsByPurchaseId.get(String(purchase._id)) || [] : [];
            const mergedItems =
                stockBackedItems.length > 0
                    ? stockBackedItems
                    : (fallbackItems?.items || []).map((it) => ({
                          barcodeNumber: null,
                          quantity: Number(it.quantity || 0),
                          unitPrice: 0,
                          lineTotal: round2(it.lineTotal || 0)
                      }));
            supplierPaymentGrouped.set(purchaseId, {
                id: purchaseId,
                supplierName: supplier?.name || supplier?.companyName || sp.supplier?.name || sp.supplier?.companyName || 'Supplier',
                purchaseId: sp.purchase?._id || null,
                purchaseReference: purchase?.referenceNumber || sp.purchase?.referenceNumber || 'N/A',
                totalProducts: purchase ? stockCountByPurchase.get(String(purchase._id)) || Number(fallbackItems?.totalProducts || 0) : Number(fallbackItems?.totalProducts || 0),
                purchaseTotalBill: round2(purchase?.totalAmount || sp.purchase?.totalAmount || 0),
                cashPaid: 0,
                totalPaid: 0,
                date: purchase?.createdAt || sp.createdAt,
                paymentMethod: 'mixed',
                paymentRows: [],
                details: {
                    purchaseDate: purchase?.createdAt || sp.purchase?.createdAt || null,
                    purchaseItems: mergedItems
                }
            });
        }
        const row = supplierPaymentGrouped.get(purchaseId);
        const paidAmount = round2(sp.paidAmount || 0);
        const cashAmount = round2(sp.cashAmount !== undefined ? sp.cashAmount : paymentLooksDigital(sp.paymentMethod) ? 0 : paidAmount);
        row.cashPaid = round2(row.cashPaid + cashAmount);
        row.totalPaid = round2(row.totalPaid + paidAmount);
        row.paymentRows.push({
            paymentId: String(sp._id),
            paymentMethod: sp.paymentMethod || 'cash',
            cashAmount,
            digitalAmount: round2(sp.digitalAmount || Math.max(0, paidAmount - cashAmount)),
            paidAmount,
            date: sp.createdAt,
            transactionId: sp.digitalTransactionId || ''
        });
    }

    const supplierPaymentRows = Array.from(supplierPaymentGrouped.values());

    const returns = await PurchaseReturn.find({
        organization: organizationId,
        returnDate: { $gte: range.startDate, $lte: range.endDate },
        purchase: { $in: purchaseIds }
    })
        .populate({
            path: 'purchase',
            select: 'referenceNumber supplier',
            populate: { path: 'supplier', select: 'name companyName' }
        })
        .lean();

    const returnRows = returns.map((r) => ({
        id: String(r._id),
        supplierName: r.purchase?.supplier?.name || r.purchase?.supplier?.companyName || 'Supplier',
        purchaseReference: r.purchase?.referenceNumber || 'N/A',
        cashAmount: round2(r.returnPrice || 0),
        date: r.returnDate || r.createdAt,
        details: r
    }));

    const expenses = await Expense.find({
        organization: organizationId,
        isDeleted: false,
        expenseDate: { $gte: range.startDate, $lte: range.endDate }
    })
        .populate('entity', 'name')
        .lean();

    const expenseRows = expenses
        .filter((exp) => {
            if (branchId) return exp.entityType === 'Branch' && String(exp.entity?._id || exp.entity) === String(branchId);
            if (warehouseId) return exp.entityType === 'Warehouse' && String(exp.entity?._id || exp.entity) === String(warehouseId);
            return true;
        })
        .map((exp) => {
            const amount = round2(exp.amount || 0);
            const cashAmount = round2(exp.cashAmount !== undefined ? exp.cashAmount : exp.paymentMethod === 'digital' ? 0 : amount);
            const digitalAmount = round2(exp.digitalAmount !== undefined ? exp.digitalAmount : amount - cashAmount);
            return {
                id: String(exp._id),
                entityType: exp.entityType,
                entityName: exp.entityType === 'General' ? 'General' : exp.entity?.name || 'N/A',
                amount,
                cashAmount,
                digitalAmount,
                paymentMethod: exp.paymentMethod || 'cash',
                date: exp.expenseDate,
                category: exp.category,
                details: exp
            };
        });

    const totals = {
        invoiceCash: round2(invoiceRows.reduce((s, r) => s + r.cashAmount, 0)),
        invoiceOverall: round2(invoiceRows.reduce((s, r) => s + r.totalReceived, 0)),
        supplierCash: round2(supplierPaymentRows.reduce((s, r) => s + r.cashPaid, 0)),
        returnsCash: round2(returnRows.reduce((s, r) => s + r.cashAmount, 0)),
        expenseCash: round2(expenseRows.reduce((s, r) => s + r.cashAmount, 0))
    };
    const totalCashOut = round2(totals.supplierCash + totals.returnsCash + totals.expenseCash);
    const cashInHand = round2(totals.invoiceCash - totalCashOut);

    return {
        filters: {
            timeFrame,
            startDate: range.startDate,
            endDate: range.endDate,
            branch: branchId || null,
            warehouse: warehouseId || null
        },
        invoices: {
            rows: invoiceRows.sort((a, b) => new Date(b.date) - new Date(a.date)),
            totals: {
                cash: totals.invoiceCash,
                overallReceived: totals.invoiceOverall
            }
        },
        supplierPayments: {
            rows: supplierPaymentRows.sort((a, b) => new Date(b.date) - new Date(a.date)),
            totalCash: totals.supplierCash
        },
        returns: {
            rows: returnRows.sort((a, b) => new Date(b.date) - new Date(a.date)),
            totalCash: totals.returnsCash
        },
        expenses: {
            rows: expenseRows.sort((a, b) => new Date(b.date) - new Date(a.date)),
            totalCash: totals.expenseCash
        },
        summary: {
            totalCashIn: totals.invoiceCash,
            totalCashOut,
            cashInHand
        }
    };
};

const ReportServices = {
    generateProfitLossReport,
    generateCashBookReport
};

module.exports = ReportServices;
