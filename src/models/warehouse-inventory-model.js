const mongoose = require('mongoose');

const warehouseInventorySchema = new mongoose.Schema(
    {
        warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
        barcode: { type: mongoose.Schema.Types.ObjectId, ref: 'Barcode', required: true },
        stock: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Stock', required: true }],
        quantity: { type: Number, default: 0 }, // Total quantity across all stocks
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
        isDeleted: { type: Boolean, default: false },
        returned: { type: Boolean, default: false },
        returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        returnedReason: { type: String, default: null },
        returnedPrice: { type: Number, default: null },
        returnedDate: { type: Date, default: null },
        returnedNotes: { type: String, default: null },
        deletedAt: { type: Date, default: null },
        deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    },
    { timestamps: true }
);

warehouseInventorySchema.index({ organization: 1, warehouse: 1, barcode: 1 }, { unique: true });

// Pre-save middleware to calculate quantity only when stock array changes
warehouseInventorySchema.pre('save', async function(next) {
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
                    
                if (stock && stock.locationType === 'warehouse' && stock.location.toString() === this.warehouse.toString()) {
                    totalQuantity += stock.quantity;
                }
            }
        }
        
        this.quantity = totalQuantity;
    }
    next();
});

const WarehouseInventory = mongoose.model('WarehouseInventory', warehouseInventorySchema);
module.exports = WarehouseInventory;