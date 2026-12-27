const mongoose = require('mongoose');
const purchaseReturnSchema = new mongoose.Schema({
    purchase: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Purchase',
        required: true
    },
    stock: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Stock',
        required: true
    },
    returnQuantity: {
        type: Number,
        default: 0,
        min: 0
    },
    returnPrice: {
        type: Number,
        default: 0,
        min: 0
    },
    notes: {
        type: String,
        maxLength: 500,
        default: ''
    },
    returnedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    inventoryPayment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InventoryPayment',
        required: false
    },
    appliedCredits: {
        type: [mongoose.Schema.Types.ObjectId],
        ref: 'AppliedCredit',
        required: false
    },
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true
    },
    returnDate: {
        type: Date,
        default: Date.now
    },
});
const PurchaseReturn = mongoose.model('PurchaseReturn', purchaseReturnSchema);
module.exports = PurchaseReturn;