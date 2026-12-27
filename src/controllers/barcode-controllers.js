// const BarcodeGenerator = require('../models/barcode-model');
// const { v4: uuidv4 } = require('uuid');

// // Function to generate a random barcode number
// const generateBarcodeNumber = () => uuidv4().replace(/-/g, '').substring(0, 12);

// const createBarcode = async (req, res) => {
//     try {
//         const { mainCategory, subCategory, product, productVariant } = req.body;

//         if (!productVariant) {
//             return res.status(400).json({ error: 'Product variant is required for barcode generation' });
//         }

//         // Check if a barcode already exists for the variant
//         const existingBarcode = await BarcodeGenerator.findOne({ productVariant });

//         if (existingBarcode) {
//             return res.json({ barcodeNumber: existingBarcode.barcodeNumber });
//         }

//         // Generate a new barcode for the variant
//         const newBarcode = new BarcodeGenerator({
//             mainCategory,
//             subCategory,
//             product,
//             productVariant,
//             barcodeNumber: generateBarcodeNumber()
//         });

//         await newBarcode.save();
//         res.json({ barcodeNumber: newBarcode.barcodeNumber });
//     } catch (error) {
//         res.status(500).json({ error: 'Failed to generate barcode' });
//     }
// };

// module.exports = { createBarcode };
