const crypto = require('crypto');
const config = require('../config/config');
const AgentPdfExport = require('../models/agent-pdf-export-model');
const {
    buildExportSectionsFromPayload,
    humanizeActionTitle,
    unwrapPayload
} = require('./whatsapp-agent-data-format');
const { resolvePublicApiBaseUrl } = require('../utils/public-api-base-url');

const EXPORT_TTL_MS = Number(process.env.AGENT_PDF_EXPORT_TTL_MS || 60 * 60 * 1000);

const getPublicApiBaseUrl = () => {
    const base = resolvePublicApiBaseUrl();
    if (!base) {
        console.error(
            '[Agent PDF] No public API URL configured. Set PUBLIC_API_BASE_URL or BACKEND_LINK to an HTTPS URL reachable from phones (not localhost). Skipping PDF link.'
        );
        return null;
    }
    return base;
};

const buildExportUrl = (token) => {
    const base = getPublicApiBaseUrl();
    if (!base) return null;
    const route = config.server.route || 'api';
    return `${base}/${route}/agent/export/${encodeURIComponent(token)}`;
};

/**
 * @param {{ agentApiResult: object, organizationId: string, userQuery?: string, title?: string }} input
 * @returns {Promise<{ token: string, url: string, expiresAt: Date } | null>}
 */
const createAgentPdfExport = async ({ agentApiResult, organizationId, userQuery = '', title }) => {
    if (!agentApiResult?.ok || !organizationId) return null;

    const body = unwrapPayload(agentApiResult);
    if (body == null) return null;

    const reportTitle = title || humanizeActionTitle(agentApiResult.actionId) || 'Report';
    const { sections } = buildExportSectionsFromPayload(body);
    if (!sections.length) return null;

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + EXPORT_TTL_MS);

    await AgentPdfExport.create({
        token,
        organization: organizationId,
        title: reportTitle,
        userQuery: String(userQuery || '').slice(0, 2000),
        payload: {
            title: reportTitle,
            sections,
            actionId: agentApiResult.actionId || '',
            resolvedPath: agentApiResult.resolvedPath || ''
        },
        actionId: String(agentApiResult.actionId || ''),
        expiresAt
    });

    const url = buildExportUrl(token);
    if (!url) {
        return null;
    }

    return {
        token,
        url,
        expiresAt
    };
};

const findValidExport = async (token) => {
    if (!token || typeof token !== 'string') return null;
    const doc = await AgentPdfExport.findOne({ token: token.trim() }).lean();
    if (!doc) return null;
    if (new Date(doc.expiresAt).getTime() <= Date.now()) {
        return { expired: true, doc };
    }
    return { expired: false, doc };
};

const safeFilename = (title) => {
    const stem = String(title || 'report')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, 60);
    return `${stem || 'report'}.pdf`;
};

const drawTable = (doc, section, startY) => {
    const left = doc.page.margins.left;
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const colCount = Math.max(section.headers.length, 1);
    const colW = pageWidth / colCount;
    const rowH = 16;
    let y = startY;

    const ensureSpace = (need) => {
        if (y + need <= doc.page.height - doc.page.margins.bottom) return;
        doc.addPage();
        y = doc.page.margins.top;
    };

    doc.font('Helvetica-Bold').fontSize(9).fillColor('#111827');
    ensureSpace(rowH + 4);
    section.headers.forEach((h, i) => {
        doc.text(String(h), left + i * colW + 2, y, { width: colW - 4, lineBreak: false, ellipsis: true });
    });
    y += rowH;
    doc
        .strokeColor('#d1d5db')
        .moveTo(left, y)
        .lineTo(left + pageWidth, y)
        .stroke();
    y += 4;

    doc.font('Helvetica').fontSize(8).fillColor('#1f2937');
    for (const row of section.rows) {
        ensureSpace(rowH);
        row.forEach((cell, i) => {
            doc.text(String(cell ?? '—'), left + i * colW + 2, y, { width: colW - 4, lineBreak: false, ellipsis: true });
        });
        y += rowH;
    }

    if (section.truncated) {
        ensureSpace(rowH);
        doc.fontSize(8).fillColor('#6b7280').text(`… ${section.totalCount - section.rows.length} more rows not shown`, left, y);
        y += rowH;
    }

    return y + 8;
};

/**
 * @param {{ title: string, sections: object[], userQuery?: string, expiresAt: Date }} data
 * @returns {Promise<Buffer>}
 */
const generatePdfBuffer = (data) => {
    return new Promise((resolve, reject) => {
        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ size: 'A4', margin: 48 });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const generatedAt = new Date();
        const expiresAt = data.expiresAt ? new Date(data.expiresAt) : new Date(Date.now() + EXPORT_TTL_MS);

        doc.font('Helvetica-Bold').fontSize(20).fillColor('#0f766e').text(data.title || 'Report', { align: 'center' });
        doc.moveDown(0.4);
        doc.font('Helvetica').fontSize(10).fillColor('#4b5563').text('Retail POS & Inventory — AI Assistant Report', { align: 'center' });
        doc.moveDown(0.6);
        doc.fontSize(9).text(`Generated: ${generatedAt.toLocaleString()}`, { align: 'center' });
        doc.text(`Link expires: ${expiresAt.toLocaleString()}`, { align: 'center' });

        if (data.userQuery) {
            doc.moveDown(1);
            doc.font('Helvetica-Bold').fontSize(11).fillColor('#111827').text('Your question');
            doc.font('Helvetica').fontSize(10).fillColor('#374151').text(data.userQuery, { align: 'left' });
        }

        doc.moveDown(1.2);
        let y = doc.y;

        for (const section of data.sections || []) {
            if (y > doc.page.height - 120) {
                doc.addPage();
                y = doc.page.margins.top;
            }
            doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f766e').text(section.title, doc.page.margins.left, y);
            y = doc.y + 6;
            y = drawTable(doc, section, y);
            doc.y = y;
        }

        doc.moveDown(2);
        doc.fontSize(8).fillColor('#9ca3af').text('Confidential — for internal business use only.', { align: 'center' });

        doc.end();
    });
};

const buildWhatsAppPdfLinkBlock = (exportInfo) => {
    if (!exportInfo?.url) return '';
    const exp = exportInfo.expiresAt instanceof Date ? exportInfo.expiresAt : new Date(exportInfo.expiresAt);
    const expStr = exp.toLocaleString();
    return (
        `\n\n📄 *Full report (PDF)*\n` +
        `Download: ${exportInfo.url}\n` +
        `_Link expires in 1 hour (${expStr})_\n\n` +
        `📄 *مکمل رپورٹ (PDF)*\n` +
        `ڈاؤن لوڈ: ${exportInfo.url}\n` +
        `_لنک 1 گھنٹے میں ختم ہو جائے گا_`
    );
};

module.exports = {
    EXPORT_TTL_MS,
    getPublicApiBaseUrl,
    buildExportUrl,
    createAgentPdfExport,
    findValidExport,
    generatePdfBuffer,
    safeFilename,
    buildWhatsAppPdfLinkBlock
};
