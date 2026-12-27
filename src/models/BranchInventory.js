const mongoose = require('mongoose');

const branchInventorySchema = new mongoose.Schema(
    {
        branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
        barcode: { type: mongoose.Schema.Types.ObjectId, ref: 'Barcode', required: true },
        stock: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Stock', required: true }],
        quantity: { type: Number, default: 0 }, // Total quantity across all stocks
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
        isDeleted: { type: Boolean, default: false },
        returned: { type: Boolean, default: false },
        returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        returnedReason: { type: String, maxLength: 500, default: null },
        returnedPrice: { type: Number, default: null },
        returnedDate: { type: Date, default: null },
        returnedNotes: { type: String, default: null },
        deletedAt: { type: Date, default: null },
        deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

branchInventorySchema.index({ branch: 1, barcode: 1, organization: 1 }, { unique: true });

// Pre-save middleware to calculate quantity only when stock array changes
branchInventorySchema.pre('save', async function(next) {
    // Only recalculate quantity if stock array has been modified
    if (this.isModified('stock')) {
        // Calculate total quantity from stock array
        const Stock = mongoose.model('Stock');
        let totalQuantity = 0;
        
        if (this.stock && this.stock.length > 0) {
            for (const stockId of this.stock) {
                // Use the same session context if available (for transactions)
                const session = this.$session();
                const stock = session 
                    ? await Stock.findById(stockId).session(session)
                    : await Stock.findById(stockId);
                    
                if (stock && stock.locationType === 'branch' && stock.location.toString() === this.branch.toString()) {
                    totalQuantity += stock.quantity;
                }
            }
        }
        
        this.quantity = totalQuantity;
    }
    next();
});

const BranchInventory = mongoose.model('BranchInventory', branchInventorySchema);
module.exports = BranchInventory;