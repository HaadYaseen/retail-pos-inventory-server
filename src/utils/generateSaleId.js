const Sale = require('../models/new-sales-model');

const generateSaleId = async () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    
    let saleId;
    let isUnique = false;
    
    while (!isUnique) {
        // Generate 2 random letters + 6 random numbers = 8 characters total
        const letter1 = letters.charAt(Math.floor(Math.random() * letters.length));
        const letter2 = letters.charAt(Math.floor(Math.random() * letters.length));
        const numberPart = Array.from({length: 6}, () => numbers.charAt(Math.floor(Math.random() * numbers.length))).join('');
        
        saleId = letter1 + letter2 + numberPart;
        
        // Check if this ID already exists
        const existingSale = await Sale.findOne({ customSaleId: saleId });
        if (!existingSale) {
            isUnique = true;
        }
    }
    
    return saleId;
};

module.exports = generateSaleId; 