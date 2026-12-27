const Customer = require('../models/customer-model');
const Supplier = require('../models/supplier');
const { OpeningBalanceSettlement, OPENING_SETTLEMENT_FLOW } = require('../models/opening-balance-settlement-model');
const { ErrorHandler } = require('../utils/error-handler');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;

const digitalPaymentMethods = [
    CONSTANT_ENUM.PAYMENT_METHODS.BANK_TRANSFER,
    CONSTANT_ENUM.PAYMENT_METHODS.ONLINE_PAYMENT,
    CONSTANT_ENUM.PAYMENT_METHODS.DIGITAL
];

function normalizeSplit({ paymentMethod, paymentAmount, bodyCashAmount, bodyDigitalAmount }) {
    const payAmt = roundMoney(Number(paymentAmount));
    let cashPortion =
        bodyCashAmount !== undefined && bodyCashAmount !== null && !Number.isNaN(Number(bodyCashAmount))
            ? roundMoney(Number(bodyCashAmount))
            : null;
    let digitalPortion =
        bodyDigitalAmount !== undefined && bodyDigitalAmount !== null && !Number.isNaN(Number(bodyDigitalAmount))
            ? roundMoney(Number(bodyDigitalAmount))
            : null;

    if (cashPortion === null && digitalPortion === null) {
        if (paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.CASH || paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.CHEQUE) {
            cashPortion = payAmt;
            digitalPortion = 0;
        } else if (digitalPaymentMethods.includes(paymentMethod)) {
            cashPortion = 0;
            digitalPortion = payAmt;
        } else if (paymentMethod === CONSTANT_ENUM.PAYMENT_METHODS.MIXED) {
            throw new ErrorHandler(400, 'For mixed payment, cashAmount and digitalAmount are required');
        } else {
            cashPortion = payAmt;
            digitalPortion = 0;
        }
    } else {
        if (cashPortion === null) cashPortion = roundMoney(payAmt - (digitalPortion || 0));
        if (digitalPortion === null) digitalPortion = roundMoney(payAmt - (cashPortion || 0));
    }

    if (cashPortion < 0 || digitalPortion < 0) {
        throw new ErrorHandler(400, 'Cash and digital amounts cannot be negative');
    }
    if (Math.abs(roundMoney(cashPortion + digitalPortion - payAmt)) > 0.01) {
        throw new ErrorHandler(400, 'Cash + digital must equal payment amount');
    }
    return { payAmt, cashPortion, digitalPortion };
}

/**
 * Customer +OB: customer pays shop (receive). Customer -OB: shop pays customer (payout).
 */
async function payCustomerOpeningBalance(user, body) {
    const organizationId = user?.organization?._id || user?.organization;
    const {
        customerId,
        paymentAmount,
        paymentMethod,
        digitalTransactionId,
        paymentMethodDetails,
        media,
        notes,
        cashAmount: bodyCashAmount,
        digitalAmount: bodyDigitalAmount
    } = body;

    if (!customerId || !paymentAmount) {
        throw new ErrorHandler(400, 'Customer ID and payment amount are required');
    }

    const { payAmt, cashPortion, digitalPortion } = normalizeSplit({
        paymentMethod,
        paymentAmount,
        bodyCashAmount,
        bodyDigitalAmount
    });

    if (digitalPortion > 0 && digitalPaymentMethods.includes(paymentMethod) && !digitalTransactionId) {
        throw new ErrorHandler(400, 'Digital transaction ID is required for digital payment methods');
    }

    const customer = await Customer.findOne({
        _id: customerId,
        organization: organizationId,
        isDeleted: { $ne: true }
    });
    if (!customer) throw new ErrorHandler(404, 'Customer not found');

    const ob = roundMoney(Number(customer.openingBalance || 0));
    if (Math.abs(ob) < 1e-9) {
        throw new ErrorHandler(400, 'Opening balance is zero; nothing to settle');
    }

    if (ob > 0) {
        const cap = roundMoney(ob - Number(customer.openingBalancePaidDown || 0));
        if (cap <= 0) throw new ErrorHandler(400, 'Opening balance debt is already fully settled');
        if (payAmt > cap) throw new ErrorHandler(400, `Amount cannot exceed remaining opening balance (${cap})`);

        customer.openingBalancePaidDown = roundMoney(Number(customer.openingBalancePaidDown || 0) + payAmt);
        await new OpeningBalanceSettlement({
            customer: customerId,
            organization: organizationId,
            amount: payAmt,
            flow: OPENING_SETTLEMENT_FLOW.CUSTOMER_RECEIVE_OPENING_DEBT,
            paymentMethod,
            cashAmount: cashPortion,
            digitalAmount: digitalPortion,
            digitalTransactionId: digitalTransactionId || '',
            paymentMethodDetails: paymentMethodDetails || '',
            media: media || '',
            notes: notes || '',
            addedBy: user._id
        }).save();
        await customer.save();
        return { amount: payAmt, flow: OPENING_SETTLEMENT_FLOW.CUSTOMER_RECEIVE_OPENING_DEBT };
    }

    const cap = roundMoney(Math.abs(ob) - Number(customer.openingBalanceCreditSettled || 0));
    if (cap <= 0) throw new ErrorHandler(400, 'Opening balance credit is already fully settled');
    if (payAmt > cap) throw new ErrorHandler(400, `Amount cannot exceed remaining opening credit (${cap})`);

    customer.openingBalanceCreditSettled = roundMoney(Number(customer.openingBalanceCreditSettled || 0) + payAmt);
    await new OpeningBalanceSettlement({
        customer: customerId,
        organization: organizationId,
        amount: payAmt,
        flow: OPENING_SETTLEMENT_FLOW.CUSTOMER_PAYOUT_OPENING_CREDIT,
        paymentMethod,
        cashAmount: cashPortion,
        digitalAmount: digitalPortion,
        digitalTransactionId: digitalTransactionId || '',
        paymentMethodDetails: paymentMethodDetails || '',
        media: media || '',
        notes: notes || '',
        addedBy: user._id
    }).save();
    await customer.save();
    return { amount: payAmt, flow: OPENING_SETTLEMENT_FLOW.CUSTOMER_PAYOUT_OPENING_CREDIT };
}

/**
 * Supplier +OB: we owe supplier — pay them. Supplier -OB: supplier owes us — receive from them.
 */
async function paySupplierOpeningBalance(user, body) {
    const organizationId = user?.organization?._id || user?.organization;
    const {
        supplierId,
        paymentAmount,
        paymentMethod,
        digitalTransactionId,
        paymentMethodDetails,
        media,
        notes,
        cashAmount: bodyCashAmount,
        digitalAmount: bodyDigitalAmount
    } = body;

    if (!supplierId || !paymentAmount) {
        throw new ErrorHandler(400, 'Supplier ID and payment amount are required');
    }

    const { payAmt, cashPortion, digitalPortion } = normalizeSplit({
        paymentMethod,
        paymentAmount,
        bodyCashAmount,
        bodyDigitalAmount
    });

    if (digitalPortion > 0 && digitalPaymentMethods.includes(paymentMethod) && !digitalTransactionId) {
        throw new ErrorHandler(400, 'Digital transaction ID is required for digital payment methods');
    }

    const supplier = await Supplier.findOne({
        _id: supplierId,
        organization: organizationId,
        isDeleted: { $ne: true }
    });
    if (!supplier) throw new ErrorHandler(404, 'Supplier not found');

    const ob = roundMoney(Number(supplier.openingBalance || 0));
    if (Math.abs(ob) < 1e-9) {
        throw new ErrorHandler(400, 'Opening balance is zero; nothing to settle');
    }

    if (ob > 0) {
        const cap = roundMoney(ob - Number(supplier.openingBalancePaidDown || 0));
        if (cap <= 0) throw new ErrorHandler(400, 'Opening balance payable is already fully settled');
        if (payAmt > cap) throw new ErrorHandler(400, `Amount cannot exceed remaining opening payable (${cap})`);

        supplier.openingBalancePaidDown = roundMoney(Number(supplier.openingBalancePaidDown || 0) + payAmt);
        await new OpeningBalanceSettlement({
            supplier: supplierId,
            organization: organizationId,
            amount: payAmt,
            flow: OPENING_SETTLEMENT_FLOW.SUPPLIER_PAY_OPENING_DEBT,
            paymentMethod,
            cashAmount: cashPortion,
            digitalAmount: digitalPortion,
            digitalTransactionId: digitalTransactionId || '',
            paymentMethodDetails: paymentMethodDetails || '',
            media: media || '',
            notes: notes || '',
            addedBy: user._id
        }).save();
        await supplier.save();
        return { amount: payAmt, flow: OPENING_SETTLEMENT_FLOW.SUPPLIER_PAY_OPENING_DEBT };
    }

    const cap = roundMoney(Math.abs(ob) - Number(supplier.openingBalanceCreditSettled || 0));
    if (cap <= 0) throw new ErrorHandler(400, 'Supplier opening receivable is already fully settled');
    if (payAmt > cap) throw new ErrorHandler(400, `Amount cannot exceed remaining receivable from supplier (${cap})`);

    supplier.openingBalanceCreditSettled = roundMoney(Number(supplier.openingBalanceCreditSettled || 0) + payAmt);
    await new OpeningBalanceSettlement({
        supplier: supplierId,
        organization: organizationId,
        amount: payAmt,
        flow: OPENING_SETTLEMENT_FLOW.SUPPLIER_RECEIVE_OPENING_CREDIT,
        paymentMethod,
        cashAmount: cashPortion,
        digitalAmount: digitalPortion,
        digitalTransactionId: digitalTransactionId || '',
        paymentMethodDetails: paymentMethodDetails || '',
        media: media || '',
        notes: notes || '',
        addedBy: user._id
    }).save();
    await supplier.save();
    return { amount: payAmt, flow: OPENING_SETTLEMENT_FLOW.SUPPLIER_RECEIVE_OPENING_CREDIT };
}

module.exports = {
    payCustomerOpeningBalance,
    paySupplierOpeningBalance,
    roundMoney
};
