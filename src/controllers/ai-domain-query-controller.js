const { wrapAsync } = require('../utils/wrapAsync');
const { AI_DOMAINS_BY_ID, AI_DOMAIN_REGISTRY } = require('../config/ai-domain-query-registry');
const { runAiDomainQuery } = require('../services/ai-domain-query-service');

/**
 * GET /api/ai/:domain/query?...
 * Unified AI read surface; proxies to existing GET routes with mapped params.
 */
const queryDomain = wrapAsync(async (req, res) => {
    const domainId = String(req.params.domain || '').trim().toLowerCase();
    if (!AI_DOMAINS_BY_ID[domainId]) {
        return res.status(400).json({
            result: 'error',
            message: `Unknown domain "${domainId}". Valid: ${AI_DOMAIN_REGISTRY.map((d) => d.id).join(', ')}`
        });
    }

    const query = { ...req.query };
    const result = await runAiDomainQuery({
        domainId,
        query,
        authorization: req.headers.authorization || '',
        user: req.user
    });

    const status = result.status && result.status > 0 ? result.status : result.ok ? 200 : 502;
    return res.status(status).json(result.data);
});

const listDomains = wrapAsync(async (req, res) => {
    return res.status(200).json({
        data: AI_DOMAIN_REGISTRY.map((d) => ({
            id: d.id,
            description: d.description,
            keywords: d.keywords
        })),
        message: 'AI domain query endpoints'
    });
});

module.exports = {
    queryDomain,
    listDomains
};
