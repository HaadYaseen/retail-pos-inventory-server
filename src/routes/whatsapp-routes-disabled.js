const express = require('express');

const router = express.Router();

const UNAVAILABLE_MESSAGE = 'WhatsApp is not available on this serverless deployment. Use the VPS API for WhatsApp features.';

router.all('*', (_req, res) => {
    res.status(503).json({
        status: false,
        result: 'Service Unavailable',
        code: 503,
        message: UNAVAILABLE_MESSAGE,
        desc: UNAVAILABLE_MESSAGE
    });
});

module.exports = router;
