const multer = require('multer');
const path = require('path');
const CSVImportServices = require('../services/csv-import-service');
const { ErrorHandler } = require('../utils/error-handler');
const { wrapAsync } = require('../utils/wrapAsync');

// Helper function to send response
const sendResponse = (res, data, message = 'Operation successful') => {
    res.status(200).json({ data, message });
};

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = path.join(__dirname, '../../uploads');
        // Create uploads directory if it doesn't exist
        if (!require('fs').existsSync(uploadDir)) {
            require('fs').mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        // Generate unique filename
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'csv-import-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    fileFilter: function (req, file, cb) {
        // Only allow CSV files
        if (file.mimetype === 'text/csv' || path.extname(file.originalname).toLowerCase() === '.csv') {
            cb(null, true);
        } else {
            cb(new Error('Only CSV files are allowed'), false);
        }
    },
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// Import CSV file
const importCSV = wrapAsync(async (req, res) => {
    // Check if file was uploaded
    if (!req.file) {
        throw new ErrorHandler(400, 'No CSV file uploaded');
    }

    const filePath = req.file.path;
    console.log('Starting CSV import with hardcoded values');

    try {
        // Process the CSV file
        const result = await CSVImportServices.importCSV(filePath);
        sendResponse(res, result.stats, result.message);
    } catch (error) {
        // Clean up uploaded file if it exists
        if (req.file && req.file.path) {
            try {
                require('fs').unlinkSync(req.file.path);
            } catch (cleanupError) {
                console.error('Error cleaning up file:', cleanupError);
            }
        }
        throw error;
    }
});

// Get CSV import template
const getImportTemplate = wrapAsync(async (req, res) => {
    const template = CSVImportServices.generateTemplate();
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="import-template.csv"');
    res.send(template);
});

module.exports = {
    importCSV,
    getImportTemplate,
    upload
};
