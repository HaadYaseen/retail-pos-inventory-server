const bwipjs = require('bwip-js');
const BarcodeGenerator = require('../models/barcode-model');
const app = require('../../app');

app.get('/barcode/:barcode', async (req, res) => {
    try {
        const { barcodeNumber } = req.params;

        // Fetch barcode from database
        const barcodeEntry = await BarcodeGenerator.findOne({ barcodeNumber });

        if (!barcodeEntry) {
            return res.status(404).json({ error: 'Barcode not found for this variant' });
        }

        // Generate barcode image
        bwipjs.toBuffer(
            {
                bcid: 'code128',
                text: barcodeEntry.barcodeNumber,
                scale: 3,
                height: 10,
                includetext: true,
                textxalign: 'center'
            },
            (err, png) => {
                if (err) {
                    res.status(500).json({ error: 'Failed to generate barcode' });
                } else {
                    res.set('Content-Type', 'image/png');
                    res.send(png);
                }
            }
        );
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});
