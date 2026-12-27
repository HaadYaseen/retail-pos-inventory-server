const csv = require('csv-parser');
const fs = require('fs');
const Product = require('../models/product-model');
const Variant = require('../models/variant-model');
const Barcode = require('../models/barcode-model');
const CSV_IMPORT_CONFIG = require('../config/csv-import-config');

// Performance configuration
const PERFORMANCE_CONFIG = {
    CHUNK_SIZE: 10,              // Number of products to process in each chunk
    MAX_CONCURRENT_CHUNKS: 3,    // Maximum number of chunks to process concurrently
    CHUNK_DELAY_MS: 100,         // Delay between chunk batches (ms)
    BULK_INSERT_LIMIT: 1000      // Maximum documents per bulk insert
};

// Helper function to group CSV data by product name
const groupByProductName = (csvData) => {
    const groups = new Map();

    csvData.forEach(row => {
        const productName = row.Name?.trim();
        if (!productName) return;

        if (!groups.has(productName)) {
            groups.set(productName, []);
        }
        groups.get(productName).push(row);
    });

    return groups;
};

// Helper function to generate unique barcode
const generateUniqueBarcode = (existingBarcodes) => {
    let barcodeNumber;
    do {
        // Generate random 6-digit number
        barcodeNumber = Math.floor(100000 + Math.random() * 900000);
    } while (existingBarcodes.has(barcodeNumber));

    existingBarcodes.add(barcodeNumber);
    return barcodeNumber;
};

// Helper function to create product
const createProduct = async (productName, firstVariant, processedProducts) => {
    // Check if we already processed this product in this import session
    if (processedProducts.has(productName)) {
        return processedProducts.get(productName);
    }

    // Check if product already exists
    let product = await Product.findOne({
        name: productName,
        organization: CSV_IMPORT_CONFIG.organizationId,
        isDeleted: false
    });

    if (!product) {
        product = new Product({
            name: productName,
            description: firstVariant.Description || 'Imported from CSV',
            categories: [CSV_IMPORT_CONFIG.categoryId],
            subcategories: CSV_IMPORT_CONFIG.subcategoryId ? [CSV_IMPORT_CONFIG.subcategoryId] : [],
            isStandalone: false,
            addedBy: CSV_IMPORT_CONFIG.addedByUserId,
            organization: CSV_IMPORT_CONFIG.organizationId
        });
        await product.save();
    }

    processedProducts.set(productName, product);
    return product;
};

// Helper function to create variants in bulk
const createVariantsBulk = async (productId, variantsData) => {
    const variantsToInsert = variantsData.map(variantData => ({
        product: productId,
        size: variantData.Sizes || '',
        purchasePrice: parseFloat(variantData.Price) || 0,
        salePrice: parseFloat(variantData.Price) || 0,
        addedBy: CSV_IMPORT_CONFIG.addedByUserId,
        organization: CSV_IMPORT_CONFIG.organizationId,
        createdAt: new Date(),
        updatedAt: new Date()
    }));

    const variants = await Variant.insertMany(variantsToInsert);
    return variants;
};

// Helper function to create barcodes in bulk
const createBarcodesBulk = async (variants, generatedBarcodes) => {
    const barcodesToInsert = variants.map(variant => ({
        variant: variant._id,
        barcodeNumber: generateUniqueBarcode(generatedBarcodes),
        addedBy: CSV_IMPORT_CONFIG.addedByUserId,
        organization: CSV_IMPORT_CONFIG.organizationId,
        createdAt: new Date(),
        updatedAt: new Date()
    }));

    const barcodes = await Barcode.insertMany(barcodesToInsert);
    return barcodes;
};

// Helper function to process a chunk of products in parallel
const processProductChunk = async (productChunk, processedProducts, generatedBarcodes) => {
    const chunkPromises = productChunk.map(async ([productName, variants]) => {
        try {
            // Create product using hardcoded values
            const product = await createProduct(productName, variants[0], processedProducts);

            // Create all variants for this product in bulk
            const createdVariants = await createVariantsBulk(product._id, variants);
            
            // Create all barcodes for these variants in bulk
            const createdBarcodes = await createBarcodesBulk(createdVariants, generatedBarcodes);

            return {
                product,
                variants: createdVariants,
                barcodes: createdBarcodes,
                success: true
            };
        } catch (error) {
            console.error(`Error processing product "${productName}":`, error.message);
            return {
                productName,
                error: error.message,
                success: false
            };
        }
    });

    return Promise.all(chunkPromises);
};

// Helper function to split array into chunks
const chunkArray = (array, chunkSize) => {
    const chunks = [];
    for (let i = 0; i < array.length; i += chunkSize) {
        chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
};

// Enhanced CSV import function with streaming and memory optimization
const importCSV = async (filePath) => {
    try {
        const results = [];
        let processedCount = 0;
        const startTime = Date.now();

        // Parse CSV file with streaming
        await new Promise((resolve, reject) => {
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (data) => {
                    results.push(data);
                    processedCount++;
                    
                    // Log progress for large files
                    if (processedCount % 1000 === 0) {
                        console.log(`Parsed ${processedCount} records...`);
                    }
                })
                .on('end', () => {
                    console.log(`CSV parsing completed. Total records: ${processedCount}`);
                    resolve();
                })
                .on('error', reject);
        });

        console.log(`Processing ${results.length} CSV records...`);

        // Group records by product name
        const productGroups = groupByProductName(results);
        const productEntries = Array.from(productGroups.entries());

        // Use performance configuration
        const { CHUNK_SIZE, MAX_CONCURRENT_CHUNKS, CHUNK_DELAY_MS } = PERFORMANCE_CONFIG;

        let totalProducts = 0;
        let totalVariants = 0;
        let totalBarcodes = 0;
        let totalErrors = 0;
        const processedProducts = new Map();
        const generatedBarcodes = new Set();

        // Split products into chunks
        const productChunks = chunkArray(productEntries, CHUNK_SIZE);
        console.log(`Split into ${productChunks.length} chunks of ${CHUNK_SIZE} products each`);

        // Process chunks with controlled concurrency
        for (let i = 0; i < productChunks.length; i += MAX_CONCURRENT_CHUNKS) {
            const currentChunks = productChunks.slice(i, i + MAX_CONCURRENT_CHUNKS);
            const chunkStartTime = Date.now();
            
            console.log(`Processing chunks ${i + 1}-${Math.min(i + MAX_CONCURRENT_CHUNKS, productChunks.length)} of ${productChunks.length}`);

            // Process multiple chunks in parallel
            const chunkPromises = currentChunks.map(chunk => 
                processProductChunk(chunk, processedProducts, generatedBarcodes)
            );

            const chunkResults = await Promise.all(chunkPromises);

            // Aggregate results from all chunks
            chunkResults.forEach(chunkResult => {
                chunkResult.forEach(result => {
                    if (result.success) {
                        totalProducts++;
                        totalVariants += result.variants.length;
                        totalBarcodes += result.barcodes.length;
                    } else {
                        totalErrors++;
                    }
                });
            });

            const chunkEndTime = Date.now();
            console.log(`Chunk batch completed in ${chunkEndTime - chunkStartTime}ms`);

            // Add a small delay between chunk batches to prevent overwhelming the database
            if (i + MAX_CONCURRENT_CHUNKS < productChunks.length) {
                await new Promise(resolve => setTimeout(resolve, CHUNK_DELAY_MS));
            }
        }

        // Clean up uploaded file
        fs.unlinkSync(filePath);

        const endTime = Date.now();
        const totalTime = endTime - startTime;
        const processingRate = Math.round(results.length / (totalTime / 1000));

        const message = totalErrors > 0 
            ? `CSV import completed with ${totalErrors} errors in ${Math.round(totalTime / 1000)}s (${processingRate} records/sec)`
            : `CSV import completed successfully in ${Math.round(totalTime / 1000)}s (${processingRate} records/sec)`;

        console.log(`Import completed: ${totalProducts} products, ${totalVariants} variants, ${totalBarcodes} barcodes`);

        return {
            success: true,
            message,
            stats: {
                totalProducts,
                totalVariants,
                totalBarcodes,
                totalRecords: results.length,
                totalErrors,
                processingTimeMs: totalTime,
                processingRatePerSecond: processingRate
            }
        };

    } catch (error) {
        console.error('CSV import error:', error);

        // Clean up file if it exists
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        throw error;
    }
};

// Generate CSV template
const generateTemplate = () => {
    const template = [
        'Name,Sizes,AddedBy,Description,InStock,Price,CategoryName',
        'Sample Product 1,Small,User,New product description,10,100.00,Category A',
        'Sample Product 1,Medium,User,New product description,5,150.00,Category A',
        'Sample Product 2,Large,User,Another product,20,200.00,Category B'
    ].join('\n');

    return template;
};

const CSVImportServices = {
    importCSV,
    generateTemplate
};

module.exports = CSVImportServices;
