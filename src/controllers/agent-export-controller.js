const config = require('../config/config');
const { wrapAsync } = require('../utils/wrapAsync');
const {
    findValidExport,
    generatePdfBuffer,
    safeFilename,
    buildExportUrl
} = require('../services/agent-pdf-export-service');
const { resolvePublicApiBaseUrl } = require('../utils/public-api-base-url');
const { renderExpiredExportHtml, renderDownloadExportHtml } = require('../utils/agent-export-html');

/**
 * Public export endpoint (token in URL, no JWT).
 * ?download=1  → PDF attachment
 * otherwise    → HTML page that auto-starts download
 */
const getExportByToken = wrapAsync(async (req, res) => {
    const token = String(req.params.token || '').trim();
    const result = await findValidExport(token);

    if (!result || result.expired) {
        res.status(410);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(
            renderExpiredExportHtml({
                expiredAt: result?.doc?.expiresAt
            })
        );
    }

    const { doc } = result;
    const payload = doc.payload || {};
    const exportBase =
        resolvePublicApiBaseUrl() ||
        (() => {
            const proto = req.get('x-forwarded-proto') || (req.secure ? 'https' : 'http');
            const host = req.get('x-forwarded-host') || req.get('host');
            return host ? `${proto}://${host}` : '';
        })();
    const route = config.server.route || 'api';
    const pageUrl =
        buildExportUrl(token) || (exportBase ? `${exportBase}/${route}/agent/export/${encodeURIComponent(token)}` : '');
    const downloadUrl = pageUrl ? `${pageUrl}?download=1` : '';

    if (req.query.download === '1' || String(req.query.download).toLowerCase() === 'true') {
        const pdf = await generatePdfBuffer({
            title: payload.title || doc.title,
            sections: payload.sections || [],
            userQuery: doc.userQuery,
            expiresAt: doc.expiresAt
        });
        const filename = safeFilename(payload.title || doc.title);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        return res.send(pdf);
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(
        renderDownloadExportHtml({
            title: payload.title || doc.title,
            downloadUrl,
            expiresAt: doc.expiresAt
        })
    );
});

module.exports = {
    getExportByToken
};
