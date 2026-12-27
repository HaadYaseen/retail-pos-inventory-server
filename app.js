require('dotenv').config();
const express = require('express');
const cors = require('cors');
const app = express();
const errorHandler = require('./src/utils/error-handler');
const { ErrorHandler } = errorHandler;
const { isJsonStr } = require('./src/utils/utils');
const { createUserApiLog } = require('./src/models/log-model');
const requestIp = require('request-ip');
const { expressLogger, expressErrorLogger } = require('./src/utils/winston-logger');
const endMw = require('express-end');
const { isCelebrateError, errors } = require('celebrate');
const connectDB = require('./src/config/mongoose');

//

// Routes
const userRoutes = require('./src/routes/user-routes');
const config = require('./src/config/config');
const helmet = require('helmet');
const xss = require('xss-clean');
const mongoSanitize = require('express-mongo-sanitize');
const compression = require('express-compression');
const rateLimit = require('express-rate-limit');
const productRouter = require('./src/routes/product-routes');
const categoryRouter = require('./src/routes/category-routes');
const subcategoryRouter = require('./src/routes/subcategory-routes');
const branchRouter = require('./src/routes/branch-routes');
const warehouseRouter = require('./src/routes/warehouse-routes');
const variantRoutes = require('./src/routes/variant-routes');
const preSignedUrlRoutes = require('./src/routes/pre-signed-url-routes');
const BranchInventoryRoutes = require('./src/routes/branch-inventory-routes');
const WarehouseInventoryRoutes = require('./src/routes/warehouse-inventory-routes');
const TransferInventoryRoutes = require('./src/routes/transfer-inventory-routes');
const ExpenseRoutes = require('./src/routes/expense-routes');
const SaleRoutes = require('./src/routes/sale-routes');
// const SaleLineRoutes = require('./src/routes/sale-line-routes');
const SalesmanRoutes = require('./src/routes/saleman-routes');
const TaxRoutes = require('./src/routes/tax-routes');
const customerRouter = require('./src/routes/customer-routes');
const supplierRouter = require('./src/routes/supplier-routes');
const supplierPaymentRouter = require('./src/routes/supplier-payment-routes');
const SaleUpdateLogRoutes = require('./src/routes/sale-update-log-routes');
const ReportRoutes = require('./src/routes/report-routes');
const BackupRoutes = require('./src/routes/backup-routes');
const SeederRoutes = require('./src/routes/seeder-routes.js');
const OrganizationRoutes = require('./src/routes/organization-routes.js');
const SystemRolesRoutes = require('./src/routes/system-roles-routes.js');
const LocationInventoryRoutes = require('./src/routes/location-inventory-routes.js');
const customerPaymentRouter = require('./src/routes/customer-payment-routes.js');
const customerCreditDebtRouter = require('./src/routes/customer-credit-debt-routes.js');
const customerAccountingRouter = require('./src/routes/customer-accounting-routes.js');
const supplierAccountingRouter = require('./src/routes/supplier-accounting-routes.js');
const csvImportRouter = require('./src/routes/csv-import-routes.js');
const agentRouter = require('./src/routes/agent-routes.js');
const aiDomainQueryRouter = require('./src/routes/ai-domain-query-routes.js');
const { isWhatsAppRuntimeEnabled } = require('./src/utils/whatsapp-runtime');
const whatsappRouter = isWhatsAppRuntimeEnabled() ? require('./src/routes/whatsapp-routes.js') : require('./src/routes/whatsapp-routes-disabled.js');
const invoiceTemplateRouter = require('./src/routes/invoice-template-routes.js');

// const PaymentAllocationRoutes = require('./src/routes/payment-allocation-routes.js')
// ----------------------------Middleware for connecting to MongoDB
const initDB = async () => {
    try {
        await connectDB(); // Ensure DB connection before starting server
    } catch (error) {
        console.log('Error connecting to MongoDB:', error);
    }
};
initDB();

// Proxy
app.set('trust proxy', 1);

// Order of this route matters need to place this above store log middleware as it's returning empty result and we don't need to store record of this
app.get('/', (req, res) => {
    res.status(200).send({ message: 'OK' });
});

// Apply the rate limiting middleware to all requests
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Limit each IP to 100 requests per `window` (here, per 15 minutes)
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false // Disable the `X-RateLimit-*` headers
});

app.use(limiter);

// ----------------------------Middleware for accepting encoded & json request params
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ----------------------------------Middleware Ended-------------------------------

// ----------------------------Middleware for capturing request is actually ended even though listener is timed out
app.use(endMw);
// ----------------------------------Middleware Ended-------------------------------

// // ----------------------------Middleware for reading raw Body as text use req.body
app.use(
    express.text({
        type: 'text/plain',
        limit: '50mb'
    })
);
// ----------------------------------Middleware Ended-------------------------------

// ----------------------------Middleware for Getting a user's IP
app.use(requestIp.mw());
// ----------------------------------Middleware Ended-------------------------------

// ----------------------------Middleware for printing logs on console (PM2 captures stdout)
app.use(expressLogger);
// ----------------------------------Middleware Ended-------------------------------------

// ----------------------------Middleware to Fix CORS Errors This Will Update The Incoming Request before sending to routes
// Allow requests from all origins
app.use(
    cors({
        origin: '*'
    })
);

// Configure Helmet
app.use(helmet());

// Add Helmet configurations
app.use(
    helmet.crossOriginResourcePolicy({
        policy: 'cross-origin'
    })
);

app.use(
    helmet.referrerPolicy({
        policy: 'no-referrer'
    })
);

// sanitize request data
// Configure xssClean middleware to whitelist all tags except <script> and allow "style" attribute
const xssOptions = {
    whiteList: {
        '*': ['style'], // Allow all tags with "style" attribute
        script: [] // Disallow <script> tags
    }
};

app.use(xss(xssOptions));

app.use(mongoSanitize());

// gzip compression
app.use(compression());

// --------------------------------------------------------Middleware Ended----------------------------------------------

// -----------------------------Middleware for storing API logs into DB
app.use(function (req, res, next) {
    // Do whatever you want this will execute when response is finished
    res.once('end', function () {
        createUserApiLog(req, res);
    });

    // Save Response body
    const oldSend = res.send;
    res.send = function (data) {
        res.locals.resBody = isJsonStr(data) ? JSON.parse(data) : data;
        oldSend.apply(res, arguments);
    };
    next();
});
// --------------------------------------------------------Middleware Ended----------------------------------------------

// app.use('/uploads', express.static('uploads'));

// Routes which should handle requests
app.use('/' + config.server.route + '/user', userRoutes);
app.use('/' + config.server.route + '/product', productRouter);
app.use('/' + config.server.route + '/main-category', categoryRouter);
app.use('/' + config.server.route + '/sub-category', subcategoryRouter);
app.use('/' + config.server.route + '/branch', branchRouter);
app.use('/' + config.server.route + '/warehouse', warehouseRouter);
app.use('/' + config.server.route + '/product-variant', variantRoutes);
app.use('/' + config.server.route + '/pre-signed-url', preSignedUrlRoutes);
app.use('/' + config.server.route + '/branch-inventory', BranchInventoryRoutes);
app.use('/' + config.server.route + '/warehouse-inventory', WarehouseInventoryRoutes);
app.use('/' + config.server.route + '/transfer-inventory', TransferInventoryRoutes);
app.use('/' + config.server.route + '/expense', ExpenseRoutes);
app.use('/' + config.server.route + '/sale', SaleRoutes);
// app.use('/' + config.server.route + '/sale-line', SaleLineRoutes);
app.use('/' + config.server.route + '/salesman', SalesmanRoutes);
app.use('/' + config.server.route + '/customer', customerRouter);
app.use('/' + config.server.route + '/supplier', supplierRouter);
app.use('/' + config.server.route + '/supplier-payment', supplierPaymentRouter);
app.use('/' + config.server.route + '/tax', TaxRoutes);
app.use('/' + config.server.route + '/sale-update-log', SaleUpdateLogRoutes);
app.use('/' + config.server.route + '/report', ReportRoutes);
app.use('/' + config.server.route + '/backup', BackupRoutes);
// app.use('/' + config.server.route + '/seeder', SeederRoutes);
app.use('/' + config.server.route + '/organization', OrganizationRoutes);
app.use('/' + config.server.route + '/system-roles', SystemRolesRoutes);
app.use('/' + config.server.route + '/location-inventory', LocationInventoryRoutes);
app.use('/' + config.server.route + '/customer-payment', customerPaymentRouter);
app.use('/' + config.server.route + '/customer-credit-debt', customerCreditDebtRouter);
app.use('/' + config.server.route + '/customer-accounting', customerAccountingRouter);
app.use('/' + config.server.route + '/supplier-accounting', supplierAccountingRouter);
app.use('/' + config.server.route + '/csv-import', csvImportRouter);
app.use('/' + config.server.route + '/ai', aiDomainQueryRouter);
app.use('/' + config.server.route + '/agent', agentRouter);
app.use('/' + config.server.route + '/whatsapp', whatsappRouter);
app.use('/' + config.server.route + '/invoice-template', invoiceTemplateRouter);
// app.use('/' + config.server.route + 'paymentAllocation',PaymentAllocationRoutes)

// ----------------------------Middleware for catching 404 and forward to error handler
app.use((req, res, next) => {
    next(new ErrorHandler(404, 'Not Found'));
});

// process.on('unhandledRejection', (error) => {
//     console.log('error unhandledRejection: ', error);
//     logger.log({
//         level: 'error',
//         message: `Unhandled Rejection:, ${JSON.stringify({ error: error.message, stack: error.stack })}`
//     });
//     // Additional logic (like sending email notifications)
//     // eslint-disable-next-line no-process-exit
//     process.exit(1);
// });

// process.on('uncaughtException', (error) => {
//     console.log('error uncaughtException: ', error);
//     logger.log({
//         level: 'error',
//         message: `Unhandled Exception:, ${JSON.stringify({ error: error.message, stack: error.stack })}`
//     }); // Additional logic (like shutting down the server gracefully)
//     // eslint-disable-next-line no-process-exit
//     process.exit(1);
// });

app.use(errors());

// Error handler
app.use((error, req, res, next) => {
    const statusCode = error.statusCode || 500;
    if (statusCode >= 500) {
        console.error('Error handler:', error);
    }
    if (res.headersSent) {
        return next(error);
    }
    const sendErrorResponse = (status, message, desc, stack, extra = {}) => {
        res.status(status).json({
            result: message,
            code: status,
            desc,
            stack: process.env.NODE_ENV === 'prod' ? null : stack,
            ...extra
        });
    };
    // Celebrate validation errors
    if (isCelebrateError(error)) {
        console.log('error isCelebrateError: ', error);

        const errorBody = error.details.get('body') || error.details.get('params') || error.details.get('headers');
        const {
            details: [errorDetails]
        } = errorBody;
        sendErrorResponse(422, 'Validation error', errorDetails.message, error.stack);
    }
    // MongoDB errors
    else if (error.name === 'MongoError' || error.name === 'MongoServerError') {
        const { isDuplicateKeyError, formatDuplicateKeyError } = require('./src/utils/duplicate-key-error');
        if (isDuplicateKeyError(error)) {
            const duplicate = formatDuplicateKeyError(error);
            sendErrorResponse(409, 'Conflict', duplicate.message, error.stack, {
                field: duplicate.field,
                fieldErrors: duplicate.fieldErrors
            });
        } else {
            sendErrorResponse(500, 'error', error.message || 'Internal Server Error', error.stack);
        }
    }
    // ObjectID errors
    else if (error.name === 'CastError' && error.kind === '[ObjectId]') {
        sendErrorResponse(400, 'Bad Request', 'Invalid ID', error.stack);
    } else if (error.name === 'CastError' && error.kind === 'ObjectId') {
        sendErrorResponse(400, 'Bad Request', 'Invalid ID', error.stack);
    }
    // Validation errors
    else if (error.name === 'ValidationError') {
        const messages = Object.values(error.errors).map((e) => e.message);
        sendErrorResponse(422, 'error', 'Validation failed', error.stack, messages);
    }
    // Other errors
    else {
        const extra = {};
        if (error.field) {
            extra.field = error.field;
        }
        if (error.fieldErrors) {
            extra.fieldErrors = error.fieldErrors;
        } else if (error.field && error.message) {
            extra.fieldErrors = { [error.field]: error.message };
        }
        const resultLabel = statusCode === 409 ? 'Conflict' : 'error';
        sendErrorResponse(statusCode, resultLabel, error.message || 'Internal Server Error', error.stack, extra);
    }
});

// Best Tested place that store only uncaught errors
// app.use(expressErrorLogger);

module.exports = app;
