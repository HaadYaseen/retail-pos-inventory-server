const axios = require('axios');
const config = require('../config/config');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const { GET_ACTION_CATALOG, GET_ACTIONS_BY_ID } = require('../config/agent-get-action-catalog');
const { AI_DOMAIN_REGISTRY, AI_DOMAINS_BY_ID } = require('../config/ai-domain-query-registry');
const { mergeAgentQueryDefaults } = require('./agent-query-defaults');
const { buildCompactGroundingJson } = require('./agent-llm-grounding-summary');

const ROUTE_HINTS = {
    dashboard: '/',
    home: '/',
    invoice: '/invoices',
    invoices: '/invoices',
    sales: '/sales',
    stock: '/stocks',
    stocks: '/stocks',
    inventory: '/stocks',
    report: '/cash-book',
    reports: '/cash-book',
    suppliers: '/suppliers',
    customers: '/customers',
    payments: '/payments'
};

const buildCommand = (kind, intent, payload, requiresConfirmation, confidence) => ({
    kind,
    intent,
    payload,
    requiresConfirmation,
    confidence
});

const buildConversationText = (history = []) => {
    const limit = Math.max(1, config.server.agentHistoryMessageLimit || 8);
    return (history || [])
        .slice(-limit)
        .map((row) => {
            const content = String(row.content || '').trim();
            if (!content) return '';
            return `${row.role}: ${content}`;
        })
        .filter(Boolean)
        .join('\n')
        .slice(-7000);
};

const safeJsonParse = (value) => {
    try {
        return JSON.parse(value);
    } catch (error) {
        return null;
    }
};

const stripModelReasoning = (raw = '') => {
    let s = String(raw);
    const LT = String.fromCharCode(60);
    const GT = String.fromCharCode(62);
    const TNK = ['th', 'in', 'k'].join('');
    const thinkBlk = new RegExp(`${LT}${TNK}[\\s\\S]*?${LT}/${TNK}${GT}`, 'gi');
    const redactedBlk = new RegExp(`${LT}redacted_thinking[\\s\\S]*?${LT}/redacted_thinking${GT}`, 'gi');
    s = s.replace(thinkBlk, '');
    s = s.replace(redactedBlk, '');
    s = s.replace(new RegExp(`${LT}${TNK}[\\s\\S]*$`, 'gi'), '');
    return s.trim();
};

const extractJsonObject = (raw) => {
    if (!raw) return null;
    const trimmed = stripModelReasoning(String(raw).trim());
    const exact = safeJsonParse(trimmed);
    if (exact) return exact;
    const first = trimmed.indexOf('{');
    const last = trimmed.lastIndexOf('}');
    if (first >= 0 && last > first) {
        return safeJsonParse(trimmed.slice(first, last + 1));
    }
    return null;
};

/** Skip generic tokens so scores reflect real domain intent (not "to", "a", …). */
const KEYWORD_SCORING_STOPWORDS = new Set([
    'a',
    'an',
    'the',
    'to',
    'of',
    'in',
    'on',
    'at',
    'by',
    'for',
    'with',
    'from',
    'and',
    'or',
    'is',
    'it',
    'be',
    'as',
    'if',
    'my',
    'me',
    'we',
    'you',
    'do',
    'no',
    'so',
    'ok',
    'hi',
    'hey'
]);

const isOllamaAvailable = () => Boolean(config.server.ollamaBaseUrl && config.server.ollamaModel);
const resolveModelForProvider = (provider, preferredModel) => {
    if (provider === 'ollama') {
        return config.server.ollamaModel;
    }
    return preferredModel;
};

const formatShortlistHints = (actions) => {
    const size = config.server.agentActionShortlistSize || 12;
    const list = actions?.length ? actions : GET_ACTION_CATALOG.slice(0, size);
    return list
        .map((action) => {
            const kws = (action.aiKeywords || action.keywords || []).slice(0, 10).join(', ');
            return `- ${action.id}: ${action.description} (${action.path}) | keywords: ${kws}`;
        })
        .join('\n');
};

const DOMAIN_ARG_KEYS = [
    'intent',
    'sub',
    'id',
    'entityId',
    'entityName',
    'conversationId',
    'saleId',
    'purchaseId',
    'paymentId',
    'barcode',
    'productId',
    'customerId',
    'supplierId',
    'locationId',
    'branchId',
    'warehouseId',
    'dateFrom',
    'dateTo',
    'startDate',
    'endDate',
    'timeFrame',
    'preset',
    'range',
    'lastAmount',
    'lastUnit',
    'search',
    'paymentStatus',
    'page',
    'limit',
    'scope',
    'locationType',
    'sortBy',
    'sortOrder',
    'status',
    'direction',
    'category',
    'asOfDate',
    'branch',
    'warehouse',
    'userId'
];

const DOMAIN_KEYWORD_BOOST = ['show', 'list', 'search', 'history', 'summary', 'details', 'report'];

const deriveKeywordsFromText = (value = '') =>
    normalizeText(value)
        .split(' ')
        .filter((w) => w && w.length > 2)
        .slice(0, 16);

const buildDomainDemoData = (domainId) => {
    const now = '2026-01-01T10:00:00.000Z';
    switch (domainId) {
        case 'sales':
            return {
                requestExample: { intent: 'list', search: 'Ahmad', dateFrom: '2026-01-01', dateTo: '2026-01-31', page: 1, limit: 50 },
                responseShape: { data: [{ saleId: 'S-1001', customerName: 'Ahmad', totalAmount: 12500, paymentStatus: 'paid', createdAt: now }], total: 1 }
            };
        case 'inventory':
            return {
                requestExample: { intent: 'list', scope: 'warehouse', search: 'SKU-123', page: 1, limit: 50 },
                responseShape: { data: [{ variantName: 'Demo Item', barcode: '1234567890123', quantity: 30, location: 'Main Warehouse' }], total: 1 }
            };
        case 'customer_payments':
        case 'supplier_payments':
            return {
                requestExample: { intent: 'list', sub: 'ledger', entityName: 'Ahmad', dateFrom: '2026-01-01', dateTo: '2026-01-31' },
                responseShape: { data: [{ refNo: 'PAY-9001', amount: 5000, type: 'payment', createdAt: now }], totals: { balance: 12000 } }
            };
        default:
            return {
                requestExample: { intent: 'list', search: 'demo', page: 1, limit: 50 },
                responseShape: { data: [{ id: `${domainId}_id_demo_001`, name: `${domainId} demo record`, createdAt: now }], total: 1 }
            };
    }
};

const buildDomainPromptCatalog = (domains) => {
    const list = domains?.length ? domains : AI_DOMAIN_REGISTRY;
    return list.map((d) => ({
        domainId: d.id,
        description: d.description,
        keywords: Array.from(new Set([...(d.keywords || []), ...deriveKeywordsFromText(d.id.replace(/_/g, ' ')), ...deriveKeywordsFromText(d.description), ...DOMAIN_KEYWORD_BOOST])).slice(0, 24),
        queryPath: `/api/ai/${d.id}/query`,
        supportedSub: Object.keys(d.alternatePaths || {}),
        demoData: buildDomainDemoData(d.id)
    }));
};

const scoreDomainAgainstMessage = (domain, message = '') => {
    const text = normalizeText(message);
    let score = 0;
    (domain.keywords || []).forEach((keyword) => {
        const normalizedKeyword = normalizeText(keyword);
        if (!normalizedKeyword || normalizedKeyword.length < 2) return;
        if (text.includes(normalizedKeyword)) {
            score += normalizedKeyword.length > 10 ? 4 : 3;
        }
    });
    if (text.includes(normalizeText(domain.id.replace(/_/g, ' ')))) score += 2;
    return score;
};

const getDomainShortlist = (message) => {
    const size = config.server.agentActionShortlistSize || 12;
    const scored = AI_DOMAIN_REGISTRY.map((domain) => ({
        domain,
        score: scoreDomainAgainstMessage(domain, message)
    })).sort((a, b) => b.score - a.score);
    const top = scored.slice(0, size);
    return {
        topDomains: top.map((r) => r.domain),
        topScore: top[0]?.score || 0,
        scored: top
    };
};

const buildPromptParts = ({ message, currentPath, userName, history, domainShortlist, rerankHint }) => {
    const historyText = buildConversationText(history);
    const finalPrompt = `You are a command classifier for a professional inventory management app.
Your only job is to read the user's message and return a single JSON command object.
Never reply with plain text. Never add explanation. Output JSON only.

User name: ${userName || 'User'}
Current path: ${currentPath || '/'}

## DOMAIN CATALOG
These are the only valid domainId values. Pick exactly one per response.
| domainId | What it covers |
|---|---|
| sales | Sales invoices — list/filter; detail adds payments, line items, audit log |
| customers | Customer list, balances; detail (entityName) loads purchases, products, totals, payments, credits/debts |
| suppliers | Supplier list/detail — payments, history, purchase items when by name or id |
| inventory | Stock levels — branch or warehouse, barcode lookup |
| transfers | Inventory transfers between locations |
| expenses | Expense records — list and detail |
| products | Products, variants, barcodes |
| locations | Branches and warehouses |
| users | Staff, roles, permissions, profiles |
| customer_payments | Customer payment history, ledger, outstanding, credits |
| supplier_payments | Supplier payment history, ledger, outstanding |
| credit_debt | Customer credits and debts overview |
| customer_accounting | Customer accounting — ledgers, aging, journals |
| supplier_accounting | Supplier accounting — ledgers, aging, journals |
| tax | Tax and VAT settings |
| organization | Organization/company info |
| audit | Sale change logs and update history |
| backup | Backup files and metadata |
| salesman | Salesmen list and performance stats |
| agent | AI chat conversation history |

## SUPPORTED SUBS PER DOMAIN
Only use a "sub" value if it appears in this list for the chosen domain.
Never invent a sub value.
customers: purchase_history | all_balances
inventory: warehouse_all | branch_barcode | warehouse_barcode | branch_by_location | branch_paginated | warehouse_by_location | warehouse_paginated
transfers: by_branch | by_warehouse
products: variant_barcode | variants_by_product | product_barcode
locations: branch_list | branch_detail | warehouse_detail
users: profile | non_customers | permissions | roles | role_detail
customer_payments: history | ledger | outstanding | credits | pending | by_sale | customer_sales | sale_items | payment_details
supplier_payments: history | ledger | outstanding | credits | pending | purchase_items
credit_debt: credits_row | debts_row | customers_credits | customers_debts
customer_accounting: ledgers_all | inventory | aging | journal
supplier_accounting: ledgers_all | inventory | aging | journal
organization: check | csv_template
audit: by_sale | summary
salesman: performance
agent: messages
All other domains: no sub needed.

## OUTPUT FORMAT
Return exactly this JSON structure, no more, no less:
{"message":"Natural, helpful reply to the user (1-2 sentences)","command":{"kind":"frontend | backend | clarify","intent":"navigate_page | backend_action | clarify","payload":{"mode":"domain_query","domainId":"<one domainId from catalog above>","args":{"intent":"list | detail","sub":"<optional - only from supported subs>","page":1,"limit":50}},"requiresConfirmation":false,"confidence":0.95}}

Field rules:
- message: always present, friendly and natural, in the same language the user used.
- kind: frontend for page navigation, backend for data fetch, clarify when intent is ambiguous.
- intent: navigate_page when kind=frontend, backend_action when kind=backend, clarify when kind=clarify.
- payload: always include for frontend and backend; omit only for clarify.
- domainId: must be exactly one value from the Domain Catalog table, spelled exactly.
- args: always a flat JSON object, never a string, never null.
- requiresConfirmation: true only for destructive or irreversible actions.
- confidence: your certainty; 0.95+ clear match, 0.75-0.94 probable, below 0.75 => use clarify.

## DECISION RULES
Rule 1 - Page navigation:
If user asks to go/open/show a page (stock, inventory, sales, invoices, reports, customers, suppliers, expenses):
-> kind=frontend, intent=navigate_page, payload.domainId = closest matching domain.
Note: stock/inventory pages both use path "/stocks".

Rule 2 - Data fetch/search/list/filter:
If user asks to see/find/search/list/filter/show data:
-> kind=backend, intent=backend_action, choose domainId from catalog and add args.

Rule 3 - Ambiguous or unclear:
If you cannot determine domain or intent with confidence >= 0.75:
-> kind=clarify, intent=clarify, ask one useful clarifying question, no payload.

Rule 4 - No domain match:
If request is unrelated to inventory:
-> kind=clarify with message:
"I can only help with inventory, sales, customers, and related data. What would you like to look up?"

## ARGS GUIDE
Use these args inside payload.args. All are optional except intent.
- intent: list for collections, detail for a single record.
- LIST ALL (Urdu/English): "sab/sary/sb/saare/tamam/all" customers/suppliers/sales = intent list with NO search and NO entityName. Never put "sb" or "sab" in search (that filters to wrong names).
- sub: when a specific sub-view is needed (see supported subs above).
- search: free-text filter using user terms.
- entityName: customer/supplier/salesman name text; never invent IDs.
- entityId/productId/customerId/supplierId/locationId/branchId/warehouseId: only if user explicitly provides an ID.
- barcode: when user gives barcode value.
- page: default 1.
- limit: default 50.
- sortBy: field to sort by.
- sortOrder: asc or desc.
- status: record status filter.
- paymentStatus: unpaid | partially_paid | paid | all (sales/customer_accounting/supplier_accounting only).
- dateFrom/dateTo: YYYY-MM-DD.
- preset: today | yesterday | this_week | last_week | this_month | last_month | this_year | last_7_days | last_30_days | last_90_days.
- timeFrame: sales only: today | weekly | monthly | annual | custom.
- scope: branch or warehouse (inventory domain).

Date rules:
- Use YYYY-MM-DD format always.
- Use either dateFrom/dateTo OR preset, never both.
- For sales with explicit dates, also set timeFrame="custom".
- If user says "this month", use preset="this_month" (not manual dates).
- If date input is garbled or contradictory, use kind=clarify.

Entity name rule:
Always use entityName with the name text user gave. Never guess IDs.
Backend resolver converts names to IDs.

## CONVERSATION HISTORY
${historyText || 'No prior messages'}

## FEW-SHOT EXAMPLES
User: show me sales
{"message":"Here are your sales invoices.","command":{"kind":"backend","intent":"backend_action","payload":{"mode":"domain_query","domainId":"sales","args":{"intent":"list","page":1,"limit":50}},"requiresConfirmation":false,"confidence":0.97}}
User: mujhe sab customers dikhao
{"message":"Yahan aapke saare customers hain.","command":{"kind":"backend","intent":"backend_action","payload":{"mode":"domain_query","domainId":"customers","args":{"intent":"list","page":1,"limit":50}},"requiresConfirmation":false,"confidence":0.97}}
User: show me sales of Ahmad this month
{"message":"Fetching this month's sales for Ahmad.","command":{"kind":"backend","intent":"backend_action","payload":{"mode":"domain_query","domainId":"sales","args":{"intent":"list","entityName":"Ahmad","search":"Ahmad","preset":"this_month","timeFrame":"monthly","page":1,"limit":50}},"requiresConfirmation":false,"confidence":0.96}}
User: show customer ledger of Ahmad
{"message":"Opening Ahmad's customer ledger.","command":{"kind":"backend","intent":"backend_action","payload":{"mode":"domain_query","domainId":"customer_payments","args":{"intent":"list","sub":"ledger","entityName":"Ahmad"}},"requiresConfirmation":false,"confidence":0.97}}
User: go to inventory
{"message":"Taking you to the inventory page.","command":{"kind":"frontend","intent":"navigate_page","payload":{"mode":"domain_query","domainId":"inventory","args":{"intent":"list"}},"requiresConfirmation":false,"confidence":0.99}}
User: show unpaid invoices from January 2026
{"message":"Fetching unpaid invoices from January 2026.","command":{"kind":"backend","intent":"backend_action","payload":{"mode":"domain_query","domainId":"sales","args":{"intent":"list","paymentStatus":"unpaid","dateFrom":"2026-01-01","dateTo":"2026-01-31","timeFrame":"custom","page":1,"limit":50}},"requiresConfirmation":false,"confidence":0.97}}
User: what is the weather today
{"message":"I can only help with inventory, sales, customers, and related data. What would you like to look up?","command":{"kind":"clarify","intent":"clarify","requiresConfirmation":false,"confidence":0.99}}
User: show me transfers
{"message":"Would you like to see transfers by branch or by warehouse?","command":{"kind":"clarify","intent":"clarify","requiresConfirmation":false,"confidence":0.65}}

User message: ${message}`;
    return {
        additionalPrompt: `User name: ${userName || 'User'}\nCurrent path: ${currentPath || '/'}\nConversation history:\n${historyText || 'No prior messages'}`,
        finalPrompt
    };
};

const buildStreamingPromptParts = ({ message, currentPath, userName, history, groundedContext = {} }) => {
    const historyText = buildConversationText(history);
    const additional = [`User name: ${userName || 'User'}`, `Current path: ${currentPath || '/'}`, `Conversation history:\n${historyText || 'No prior messages'}`].join('\n');

    let groundingBlock;
    if (groundedContext.hasData && groundedContext.jsonSnippet) {
        groundingBlock = `
CONTEXT DATA — domain/endpoint metadata for this turn (may include demo shapes for legacy catalog actions; not a substitute for live API results):
${groundedContext.jsonSnippet}

Reply in plain natural text only. If live API data was loaded for the user, summarize it faithfully; otherwise explain what was queried and avoid inventing business figures.`;
    } else if (groundedContext.expectedDataButMissing) {
        const detail = groundedContext.detail ? ` (${groundedContext.detail})` : '';
        groundingBlock = `
No live records were returned for this request (${String(groundedContext.reason || 'unknown')}${detail}). Say briefly that you could not load that data and suggest opening the relevant app page or trying again. Do NOT invent any business names or figures.`;
    } else {
        groundingBlock = `
CRITICAL: Do NOT invent suppliers, customers, products, stock quantities, invoices, payments, or any business records. Help with navigation or general questions only. If the user asks for "my" lists or account data and there is no LIVE API DATA block above, say you do not have live records in this reply.`;
    }

    const finalPrompt = `
You are a professional assistant for an inventory app.
${additional}
${groundingBlock}

Reply in plain natural text only. No JSON, no markdown, no code fences.
Use chat history for tone only — never use it to fabricate data.

User message: ${message}
`;
    return {
        additionalPrompt: additional,
        finalPrompt
    };
};

const mapRouteFromMessage = (message = '') => {
    const normalized = String(message).toLowerCase();
    if (/(supplier|suppliers|suppler|supplers|suplier|supliers|vendor|vendors)\b/.test(normalized.replace(/[^a-z0-9\s]/g, ' '))) {
        return ROUTE_HINTS.suppliers;
    }
    if (/(customer|customers|client|clients|buyer|buyers)\b/.test(normalized.replace(/[^a-z0-9\s]/g, ' '))) {
        return ROUTE_HINTS.customers;
    }
    const key = Object.keys(ROUTE_HINTS).find((k) => normalized.includes(k));
    return key ? ROUTE_HINTS[key] : null;
};

const normalizeText = (value = '') =>
    String(value)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const isLikelyReadIntent = (message = '') => {
    const text = normalizeText(message);
    const readWords = ['show', 'list', 'get', 'fetch', 'find', 'search', 'view', 'see', 'open', 'display', 'check', 'details', 'history', 'summary', 'ledger', 'report'];
    return readWords.some((word) => text.includes(word));
};

const scoreActionAgainstMessage = (action, message) => {
    const text = normalizeText(message);
    let score = 0;
    const keywordPool = Array.isArray(action.aiKeywords) && action.aiKeywords.length > 0 ? action.aiKeywords : action.keywords || [];
    if (Array.isArray(keywordPool)) {
        keywordPool.forEach((keyword) => {
            const normalizedKeyword = normalizeText(keyword);
            if (!normalizedKeyword || normalizedKeyword.length < 3) return;
            if (KEYWORD_SCORING_STOPWORDS.has(normalizedKeyword)) return;
            if (text === normalizedKeyword) {
                score += 6;
                return;
            }
            if (text.includes(normalizedKeyword)) {
                score += normalizedKeyword.length > 10 ? 4 : 3;
            }
        });
    }
    if (text.includes(normalizeText(action.domain))) score += 1;
    if (text.includes(normalizeText(action.id.split('.').join(' ')))) score += 3;
    if (text.includes(normalizeText(action.description))) score += 2;
    return score;
};

const guessGetActionFromMessage = (message = '') => {
    let best = null;
    let bestScore = 0;
    GET_ACTION_CATALOG.forEach((action) => {
        const score = scoreActionAgainstMessage(action, message);
        if (score > bestScore) {
            best = action;
            bestScore = score;
        }
    });
    if (!best || bestScore < 2) return null;
    return best;
};

const getActionShortlist = (message) => {
    const size = config.server.agentActionShortlistSize || 12;
    const scored = GET_ACTION_CATALOG.map((action) => ({
        action,
        score: scoreActionAgainstMessage(action, message)
    })).sort((a, b) => b.score - a.score);
    const top = scored.slice(0, size);
    return {
        topActions: top.map((r) => r.action),
        topScore: top[0]?.score || 0,
        scored: top
    };
};

const isValidGetActionId = (actionId) => typeof actionId === 'string' && Boolean(GET_ACTIONS_BY_ID[actionId]);

const buildGetActionPayload = (action, rawMessage) => ({
    actionId: action.id,
    method: action.method,
    path: action.path,
    description: action.description,
    args: {},
    rawMessage
});

const normalizeAiResult = (aiResponse, fallbackMessage, shortlistActions = []) => {
    const aiCommand = aiResponse?.command || {};
    const routeHint = mapRouteFromMessage(fallbackMessage);
    let normalized = {
        message: aiResponse?.message || 'How may I help you?',
        command: buildCommand(
            aiCommand.kind || (routeHint ? 'frontend' : 'clarify'),
            aiCommand.intent || (routeHint ? 'navigate_page' : 'clarify'),
            aiCommand.payload || (routeHint ? { path: routeHint } : {}),
            Boolean(aiCommand.requiresConfirmation),
            Number.isFinite(Number(aiCommand.confidence)) ? Number(aiCommand.confidence) : 0.7
        ),
        candidates: []
    };

    if (normalized.command.kind === 'frontend' && normalized.command.intent === 'navigate_page') {
        normalized.command.payload = {
            ...normalized.command.payload,
            path: normalized.command.payload?.path || routeHint || '/stocks'
        };
    }

    if (normalized.command.kind === 'backend' && normalized.command.intent === 'backend_action') {
        const pl0 = normalized.command.payload || {};
        if (pl0.mode === 'domain_query' && pl0.domainId && AI_DOMAINS_BY_ID[String(pl0.domainId).trim().toLowerCase()]) {
            const domainId = String(pl0.domainId).trim().toLowerCase();
            normalized.command.payload = {
                mode: 'domain_query',
                domainId,
                args: typeof pl0.args === 'object' && pl0.args ? pl0.args : {},
                rawMessage: fallbackMessage
            };
            return normalized;
        }

        let actionId = normalized.command.payload?.actionId;
        if (!isValidGetActionId(actionId)) {
            const { topDomains: td, topScore: tds } = getDomainShortlist(fallbackMessage);
            const domainMinKw = config.server.agentKeywordMinScore || 2;
            if (td[0] && tds >= domainMinKw) {
                normalized.command.payload = {
                    mode: 'domain_query',
                    domainId: td[0].id,
                    args: typeof normalized.command.payload?.args === 'object' ? normalized.command.payload.args : {},
                    rawMessage: fallbackMessage
                };
                normalized.command.confidence = Math.max(Number(normalized.command.confidence || 0), 0.72);
            } else {
                const guessedAction = guessGetActionFromMessage(fallbackMessage);
                if (guessedAction) {
                    normalized.command.payload = buildGetActionPayload(guessedAction, fallbackMessage);
                    normalized.command.confidence = Math.max(Number(normalized.command.confidence || 0), 0.72);
                }
            }
        } else {
            const action = GET_ACTIONS_BY_ID[actionId];
            normalized.command.payload = {
                ...buildGetActionPayload(action, fallbackMessage),
                ...normalized.command.payload,
                actionId
            };
        }
    }

    return normalized;
};

const callGoogle = async (prompt) => {
    const model = config.server.agentModelPrimary;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.server.googleApiKey}`;
    const response = await axios.post(
        url,
        {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: config.server.agentMaxTokens
            }
        },
        {
            timeout: config.server.agentTimeoutMs
        }
    );
    const text = response?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return extractJsonObject(text);
};

const callOpenAI = async (prompt, model) => {
    const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
            model: model || config.server.agentModelFallback,
            temperature: 0.3,
            max_tokens: config.server.agentMaxTokens,
            messages: [
                { role: 'system', content: 'Return only JSON.' },
                { role: 'user', content: prompt }
            ]
        },
        {
            timeout: config.server.agentTimeoutMs,
            headers: {
                Authorization: `Bearer ${config.server.openaiApiKey}`
            }
        }
    );
    const text = response?.data?.choices?.[0]?.message?.content || '';
    return extractJsonObject(text);
};

const callOllama = async (prompt, model) => {
    const response = await axios.post(
        `${config.server.ollamaBaseUrl}/api/chat`,
        {
            model: model || config.server.ollamaModel,
            stream: false,
            format: 'json',
            options: {
                temperature: 0.3,
                num_predict: config.server.agentMaxTokens
            },
            messages: [{ role: 'user', content: prompt }]
        },
        {
            timeout: config.server.agentTimeoutMs
        }
    );
    const text = response?.data?.message?.content || '';
    return extractJsonObject(text);
};

const rerankShortlistWithLlm = async ({ message, shortlist }) => {
    if (!shortlist?.length) return null;
    const idSet = new Set(shortlist.map((a) => a.id));
    const listText = shortlist.map((a) => `- ${a.id}: ${String(a.description || '').slice(0, 140)}`).join('\n');
    const prompt = `Match the user message to at most one action id from the list. Return JSON only.
User message: ${message}

Actions:
${listText}

Return shape: {"actionId":"user.list","confidence":0.85}
Rules: actionId must be exactly one id from the list, or "" if none fit. confidence is 0-1.`;

    const tryParse = (obj) => {
        if (!obj || typeof obj !== 'object') return null;
        const id = obj.actionId;
        if (!id || !idSet.has(String(id))) return null;
        return { actionId: String(id), confidence: Number(obj.confidence) || 0.75 };
    };

    const tryPrimary = async () => {
        const primary = config.server.llmProvider;
        if (primary === 'ollama' && isOllamaAvailable()) {
            const r = await callOllama(prompt, resolveModelForProvider(primary, config.server.ollamaModel));
            return tryParse(r);
        }
        if (primary === 'openai' && config.server.openaiApiKey) {
            const r = await callOpenAI(prompt, resolveModelForProvider(primary, config.server.agentModelFallback));
            return tryParse(r);
        }
        if (primary === 'google' && config.server.googleApiKey) {
            const r = await callGoogle(prompt);
            return tryParse(r);
        }
        return null;
    };

    try {
        const first = await tryPrimary();
        if (first) return first;
        if (!config.server.agentEnableFallback) return null;
        const fb = config.server.llmFallbackProvider;
        if (fb === 'ollama' && isOllamaAvailable()) {
            const r = await callOllama(prompt, resolveModelForProvider(fb, config.server.ollamaModel));
            return tryParse(r);
        }
        if (fb === 'openai' && config.server.openaiApiKey) {
            const r = await callOpenAI(prompt, resolveModelForProvider(fb, config.server.agentModelFallback));
            return tryParse(r);
        }
        if (fb === 'google' && config.server.googleApiKey) {
            const r = await callGoogle(prompt);
            return tryParse(r);
        }
    } catch (error) {
        return null;
    }
    return null;
};

const streamFromGoogle = async ({ prompt, onToken }) => {
    const model = config.server.agentModelPrimary;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${config.server.googleApiKey}`;
    const response = await axios.post(
        url,
        {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.4,
                maxOutputTokens: config.server.agentMaxTokens
            }
        },
        {
            timeout: config.server.agentTimeoutMs,
            responseType: 'stream'
        }
    );

    return new Promise((resolve, reject) => {
        let fullText = '';
        let buffer = '';
        response.data.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
            const events = buffer.split('\n\n');
            buffer = events.pop() || '';
            for (const entry of events) {
                const line = entry.split('\n').find((l) => l.startsWith('data:'));
                if (!line) continue;
                const payload = line.replace(/^data:\s*/, '').trim();
                if (!payload || payload === '[DONE]') continue;
                const parsed = safeJsonParse(payload);
                const token = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                if (token) {
                    fullText += token;
                    onToken(token);
                }
            }
        });
        response.data.on('end', () => resolve(fullText));
        response.data.on('error', reject);
    });
};

const streamFromOpenAI = async ({ prompt, model, onToken }) => {
    const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
            model,
            temperature: 0.4,
            stream: true,
            max_tokens: config.server.agentMaxTokens,
            messages: [
                { role: 'system', content: 'Reply in plain natural text only.' },
                { role: 'user', content: prompt }
            ]
        },
        {
            timeout: config.server.agentTimeoutMs,
            responseType: 'stream',
            headers: {
                Authorization: `Bearer ${config.server.openaiApiKey}`
            }
        }
    );

    return new Promise((resolve, reject) => {
        let fullText = '';
        let buffer = '';
        response.data.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith('data:')) continue;
                const payload = line.replace(/^data:\s*/, '');
                if (payload === '[DONE]') continue;
                const parsed = safeJsonParse(payload);
                const token = parsed?.choices?.[0]?.delta?.content || '';
                if (token) {
                    fullText += token;
                    onToken(token);
                }
            }
        });
        response.data.on('end', () => resolve(fullText));
        response.data.on('error', reject);
    });
};

const streamFromOllama = async ({ prompt, model, onToken }) => {
    const response = await axios.post(
        `${config.server.ollamaBaseUrl}/api/chat`,
        {
            model: model || config.server.ollamaModel,
            stream: true,
            options: {
                temperature: 0.4,
                num_predict: config.server.agentMaxTokens
            },
            messages: [{ role: 'user', content: prompt }]
        },
        {
            timeout: config.server.agentTimeoutMs,
            responseType: 'stream'
        }
    );

    return new Promise((resolve, reject) => {
        let fullText = '';
        let buffer = '';
        response.data.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                const parsed = safeJsonParse(trimmed);
                const token = parsed?.message?.content || '';
                if (token) {
                    fullText += token;
                    onToken(token);
                }
            }
        });
        response.data.on('end', () => resolve(fullText));
        response.data.on('error', reject);
    });
};

const callProvider = async (payload) => {
    const { additionalPrompt, finalPrompt } = buildPromptParts({
        message: payload.message,
        currentPath: payload.currentPath,
        userName: payload.userName,
        history: payload.history,
        domainShortlist: payload.domainShortlist,
        rerankHint: payload.rerankHint
    });
    const primary = config.server.llmProvider;
    const fallback = config.server.llmFallbackProvider;
    const primaryModel = resolveModelForProvider(primary, config.server.agentModelPrimary);
    const fallbackModel = resolveModelForProvider(fallback, config.server.agentModelFallback);

    try {
        if (primary === 'google' && config.server.googleApiKey) {
            const result = await callGoogle(finalPrompt);
            if (result) {
                return {
                    ai: result,
                    providerUsed: primary,
                    modelUsed: primaryModel,
                    additionalPrompt,
                    finalPrompt
                };
            }
        } else if (primary === 'openai' && config.server.openaiApiKey) {
            const result = await callOpenAI(finalPrompt, primaryModel);
            if (result) {
                return {
                    ai: result,
                    providerUsed: primary,
                    modelUsed: primaryModel,
                    additionalPrompt,
                    finalPrompt
                };
            }
        } else if (primary === 'ollama' && isOllamaAvailable()) {
            const result = await callOllama(finalPrompt, primaryModel);
            if (result) {
                return {
                    ai: result,
                    providerUsed: primary,
                    modelUsed: primaryModel,
                    additionalPrompt,
                    finalPrompt
                };
            }
        }
    } catch (error) {
        // fallback below
    }

    if (config.server.agentEnableFallback) {
        try {
            if (fallback === 'openai' && config.server.openaiApiKey) {
                const result = await callOpenAI(finalPrompt, fallbackModel);
                if (result) {
                    return {
                        ai: result,
                        providerUsed: fallback,
                        modelUsed: fallbackModel,
                        additionalPrompt,
                        finalPrompt
                    };
                }
            } else if (fallback === 'google' && config.server.googleApiKey) {
                const result = await callGoogle(finalPrompt);
                if (result) {
                    return {
                        ai: result,
                        providerUsed: fallback,
                        modelUsed: fallbackModel,
                        additionalPrompt,
                        finalPrompt
                    };
                }
            } else if (fallback === 'ollama' && isOllamaAvailable()) {
                const result = await callOllama(finalPrompt, fallbackModel);
                if (result) {
                    return {
                        ai: result,
                        providerUsed: fallback,
                        modelUsed: fallbackModel,
                        additionalPrompt,
                        finalPrompt
                    };
                }
            }
        } catch (error) {
            // ignore and fallback to deterministic
        }
    }
    return {
        ai: null,
        providerUsed: 'deterministic',
        modelUsed: 'deterministic',
        additionalPrompt,
        finalPrompt
    };
};

const buildGroundedStreamContext = ({ finalCommand, agentApiResult, originalCommand }) => {
    if (finalCommand?.intent === 'backend_action' && finalCommand?.payload?.mode === 'domain_query') {
        if (agentApiResult?.ok) {
            return {
                hasData: true,
                jsonSnippet: buildCompactGroundingJson(agentApiResult),
                groundingType: 'domain_query_live'
            };
        }
        if (agentApiResult && !agentApiResult.ok) {
            const errMsg = agentApiResult?.data?.payload?.message || (typeof agentApiResult?.data?.payload === 'string' ? agentApiResult.data.payload : null);
            return {
                expectedDataButMissing: true,
                reason: 'api_error',
                detail: errMsg || `HTTP ${agentApiResult.status || 0}`
            };
        }
        const domainId = String(finalCommand?.payload?.domainId || '')
            .trim()
            .toLowerCase();
        const def = domainId ? AI_DOMAINS_BY_ID[domainId] : null;
        if (def) {
            return {
                hasData: true,
                jsonSnippet: JSON.stringify({
                    domain: { id: def.id, description: def.description, keywords: def.keywords },
                    resolvedQueryPath: finalCommand.payload?.resolvedPath || null,
                    groundingType: 'domain_query'
                }).slice(0, 8000)
            };
        }
    }
    if (finalCommand?.intent === 'backend_action') {
        const actionId = String(finalCommand?.payload?.actionId || '').replace(/^domain:/, '');
        const action = actionId && !actionId.includes(':') ? GET_ACTIONS_BY_ID[actionId] : null;
        if (action) {
            return {
                hasData: true,
                jsonSnippet: JSON.stringify({
                    endpoint: {
                        actionId: action.id,
                        method: action.method,
                        path: action.path,
                        description: action.description
                    },
                    demoData: action.demoData || null,
                    groundingType: 'endpoint_demo_data'
                }).slice(0, 8000)
            };
        }
    }
    if (agentApiResult != null) {
        return {
            expectedDataButMissing: true,
            reason: 'demo_data_only_mode'
        };
    }
    if (finalCommand?.intent === 'backend_action') {
        const pl = finalCommand.payload || {};
        if (Array.isArray(pl.missingPathParams) && pl.missingPathParams.length > 0) {
            return {
                expectedDataButMissing: true,
                reason: 'missing_path_params',
                detail: pl.missingPathParams.join(', ')
            };
        }
        if (originalCommand?.requiresConfirmation) {
            return { expectedDataButMissing: true, reason: 'awaiting_user_confirmation' };
        }
        return {
            expectedDataButMissing: true,
            reason: 'request_not_executed'
        };
    }
    return { strictNoInvent: true };
};

const streamAssistantText = async ({ message, currentPath, user, history = [], onToken, groundedContext }) => {
    const { additionalPrompt, finalPrompt } = buildStreamingPromptParts({
        message,
        currentPath,
        userName: user?.name || user?.username,
        history,
        groundedContext: groundedContext || { strictNoInvent: true }
    });

    const primary = config.server.llmProvider;
    const fallback = config.server.llmFallbackProvider;
    let providerUsed = primary;
    let modelUsed = resolveModelForProvider(primary, config.server.agentModelPrimary);

    try {
        if (primary === 'openai' && config.server.openaiApiKey) {
            const text = await streamFromOpenAI({ prompt: finalPrompt, model: modelUsed, onToken });
            return { text, providerUsed, modelUsed, additionalPrompt, finalPrompt };
        }
        if (primary === 'ollama' && isOllamaAvailable()) {
            const text = await streamFromOllama({ prompt: finalPrompt, model: modelUsed, onToken });
            return { text, providerUsed, modelUsed, additionalPrompt, finalPrompt };
        }
        // For non-OpenAI providers, skip token-streaming to avoid buffered chunk behavior.
        if (primary === 'google' && config.server.googleApiKey) {
            return { text: '', providerUsed, modelUsed, additionalPrompt, finalPrompt };
        }
    } catch (error) {
        // try fallback
    }

    if (config.server.agentEnableFallback) {
        try {
            providerUsed = fallback;
            modelUsed = resolveModelForProvider(fallback, config.server.agentModelFallback);
            if (fallback === 'openai' && config.server.openaiApiKey) {
                const text = await streamFromOpenAI({ prompt: finalPrompt, model: modelUsed, onToken });
                return { text, providerUsed, modelUsed, additionalPrompt, finalPrompt };
            }
            if (fallback === 'ollama' && isOllamaAvailable()) {
                const text = await streamFromOllama({ prompt: finalPrompt, model: modelUsed, onToken });
                return { text, providerUsed, modelUsed, additionalPrompt, finalPrompt };
            }
            if (fallback === 'google' && config.server.googleApiKey) {
                return { text: '', providerUsed, modelUsed, additionalPrompt, finalPrompt };
            }
        } catch (error) {
            // fallback failed
        }
    }

    const fallbackText = `Hello ${user?.name?.split(' ')[0] || 'there'}, how may I help you?`;
    onToken(fallbackText);
    return {
        text: fallbackText,
        providerUsed,
        modelUsed,
        additionalPrompt,
        finalPrompt
    };
};

const classifyCommand = async ({ message, currentPath, user, history = [] }) => {
    const { topActions, topScore, scored } = getActionShortlist(message);
    const { topDomains, topScore: topDomainScore, scored: domainScored } = getDomainShortlist(message);
    const minKw = config.server.agentKeywordMinScore || 2;
    let rerankHint = '';
    let selectionStrategy = topScore >= minKw ? 'keyword' : 'keyword_weak';
    let rerankSuggestion = null;

    if (topScore < minKw && topActions.length) {
        const rr = await rerankShortlistWithLlm({ message, shortlist: topActions });
        if (rr?.actionId) {
            rerankSuggestion = { actionId: rr.actionId, confidence: Number(rr.confidence) || 0 };
            rerankHint = `Classifier pre-selection: ${rr.actionId} (model confidence ${Number(rr.confidence || 0).toFixed(2)}).`;
            selectionStrategy = 'rerank';
        }
    }

    const providerResult = await callProvider({
        message,
        currentPath,
        userName: user?.name || user?.username,
        history,
        shortlistActions: topActions,
        domainShortlist: topDomains,
        rerankHint
    });

    const candidateSummaries = scored.map((r) => ({ id: r.action.id, score: r.score }));

    const buildRouting = (strategy) => ({
        selectionStrategy: strategy,
        keywordTopScore: topScore,
        keywordMinThreshold: minKw,
        shortlist: candidateSummaries,
        rerankSuggestion,
        classifierProvider: providerResult.providerUsed,
        classifierModel: providerResult.modelUsed,
        rawClassifierActionId: providerResult.ai?.command?.payload?.actionId ? String(providerResult.ai.command.payload.actionId) : '',
        rawClassifierKind: providerResult.ai?.command?.kind || '',
        rawClassifierIntent: providerResult.ai?.command?.intent || '',
        shortlistOnlyPrompt: true,
        howEndpointWasChosen: [
            `Keyword scores ranked ${candidateSummaries.length} catalog actions; top score ${topScore} (min ${minKw}).`,
            rerankSuggestion ? `LLM rerank suggested ${rerankSuggestion.actionId} (confidence ${rerankSuggestion.confidence}).` : 'No rerank pass (keyword score strong enough or rerank empty).',
            providerResult.ai
                ? 'Main classifier JSON chose kind/intent/actionId (constrained to shortlist; invalid ids coerced to top shortlist item).'
                : 'Classifier LLM returned no JSON; used deterministic route or keyword fallback.'
        ]
    });

    if (providerResult.ai) {
        const normalized = normalizeAiResult(providerResult.ai, message, topActions);
        return {
            ...normalized,
            candidates: candidateSummaries,
            selectionStrategy,
            routing: buildRouting(selectionStrategy),
            providerUsed: providerResult.providerUsed,
            modelUsed: providerResult.modelUsed,
            additionalPrompt: providerResult.additionalPrompt,
            finalPrompt: providerResult.finalPrompt
        };
    }

    const route = mapRouteFromMessage(message);
    if (route) {
        return {
            message: `Done. Redirecting you to ${route}.`,
            command: buildCommand('frontend', 'navigate_page', { path: route }, false, 0.8),
            candidates: candidateSummaries,
            selectionStrategy: 'deterministic_route',
            routing: {
                ...buildRouting('deterministic_route'),
                howEndpointWasChosen: ['Classifier LLM unavailable or failed.', `Matched navigation keywords in user text and mapped to frontend path ${route}.`]
            },
            providerUsed: providerResult.providerUsed,
            modelUsed: providerResult.modelUsed,
            additionalPrompt: providerResult.additionalPrompt,
            finalPrompt: providerResult.finalPrompt
        };
    }

    if (isLikelyReadIntent(message)) {
        const bestDom = domainScored[0];
        if (bestDom && bestDom.score >= minKw) {
            return {
                message: `I matched this request to domain: ${bestDom.domain.id}`,
                command: buildCommand(
                    'backend',
                    'backend_action',
                    { mode: 'domain_query', domainId: bestDom.domain.id, args: {}, rawMessage: message },
                    false,
                    Math.min(0.88, 0.55 + bestDom.score / 25)
                ),
                candidates: candidateSummaries,
                selectionStrategy: 'keyword_domain_top',
                routing: {
                    ...buildRouting('keyword_domain_top'),
                    howEndpointWasChosen: ['Classifier LLM unavailable or failed.', `Domain keyword winner: ${bestDom.domain.id} (score ${bestDom.score}) — highest among domains.`]
                },
                providerUsed: providerResult.providerUsed,
                modelUsed: providerResult.modelUsed,
                additionalPrompt: providerResult.additionalPrompt,
                finalPrompt: providerResult.finalPrompt
            };
        }
        const guessedAction = guessGetActionFromMessage(message);
        if (guessedAction) {
            return {
                message: `I found the best data action for this request: ${guessedAction.description}`,
                command: buildCommand('backend', 'backend_action', buildGetActionPayload(guessedAction, message), false, 0.7),
                candidates: candidateSummaries,
                selectionStrategy: 'keyword_guess',
                routing: {
                    ...buildRouting('keyword_guess'),
                    howEndpointWasChosen: ['Classifier LLM unavailable or failed.', `Legacy catalog guess: ${guessedAction.id} (score threshold relaxed).`]
                },
                providerUsed: providerResult.providerUsed,
                modelUsed: providerResult.modelUsed,
                additionalPrompt: providerResult.additionalPrompt,
                finalPrompt: providerResult.finalPrompt
            };
        }
    }

    return {
        message: `Hello ${user?.name?.split(' ')[0] || 'there'}, how may I help you?`,
        command: buildCommand('clarify', 'clarify', {}, false, 0.5),
        candidates: candidateSummaries,
        selectionStrategy: 'fallback',
        routing: {
            ...buildRouting('fallback'),
            howEndpointWasChosen: ['Classifier LLM unavailable or failed.', 'No deterministic route and no keyword match above threshold.']
        },
        providerUsed: providerResult.providerUsed,
        modelUsed: providerResult.modelUsed,
        additionalPrompt: providerResult.additionalPrompt,
        finalPrompt: providerResult.finalPrompt
    };
};

const executeConfirmedCommand = async ({ command }) => {
    if (command?.intent === 'backend_action' && command?.payload?.mode === 'domain_query' && command?.payload?.domainId) {
        const domainId = String(command.payload.domainId).trim().toLowerCase();
        if (!AI_DOMAINS_BY_ID[domainId]) {
            return {
                message: `Unknown AI domain: ${domainId}.`,
                command
            };
        }
        const routePrefix = config.server.route;
        const resolvedPath = `/${routePrefix}/ai/${domainId}/query`;
        let query = { ...(command.payload.args && typeof command.payload.args === 'object' ? command.payload.args : {}) };
        query = mergeAgentQueryDefaults(`domain.${domainId}`, query);
        return {
            message: `Prepared domain query: ${domainId}.`,
            command: {
                ...command,
                payload: {
                    ...command.payload,
                    method: 'GET',
                    path: `/ai/${domainId}/query`,
                    resolvedPath,
                    description: AI_DOMAINS_BY_ID[domainId].description,
                    queryParams: Object.keys(query),
                    pathParams: [],
                    query,
                    missingPathParams: [],
                    actionId: `domain:${domainId}`
                }
            }
        };
    }

    if (command?.intent === 'backend_action' && command?.payload?.actionId) {
        const action = GET_ACTIONS_BY_ID[command.payload.actionId];
        if (!action) {
            return {
                message: 'Requested action is not available in the GET action catalog.',
                command
            };
        }

        const args = command.payload?.args || {};
        const missingPathParams = (action.pathParams || []).filter((name) => args[name] === undefined || args[name] === null || String(args[name]).trim() === '');
        const resolvedPath = (action.pathParams || []).reduce((path, name) => path.replace(`:${name}`, encodeURIComponent(String(args[name] || ''))), action.path);
        let query = Object.entries(args).reduce((acc, [key, value]) => {
            if ((action.pathParams || []).includes(key)) return acc;
            if (value === undefined || value === null || String(value).trim() === '') return acc;
            acc[key] = value;
            return acc;
        }, {});

        query = mergeAgentQueryDefaults(action.id, query);

        return {
            message:
                missingPathParams.length > 0
                    ? `Prepared ${action.method} ${action.path}, but missing required parameters: ${missingPathParams.join(', ')}.`
                    : `Prepared ${action.method} ${resolvedPath}.`,
            command: {
                ...command,
                payload: {
                    ...command.payload,
                    method: action.method,
                    path: action.path,
                    resolvedPath,
                    description: action.description,
                    queryParams: action.queryParams || [],
                    pathParams: action.pathParams || [],
                    query,
                    missingPathParams
                }
            }
        };
    }

    return {
        message: 'Your command is executed successfully',
        command
    };
};

const listGetActions = () => GET_ACTION_CATALOG;

const generateConversationTitle = async ({ message, user }) => {
    const prompt = `Write a short chat title (max 6 words) for this user message.
Return plain text only, no quotes.
User: ${user?.name || user?.username || 'User'}
Message: ${String(message || '')
        .trim()
        .slice(0, 500)}`;

    try {
        if (config.server.llmProvider === 'openai' && config.server.openaiApiKey) {
            const response = await axios.post(
                'https://api.openai.com/v1/chat/completions',
                {
                    model: config.server.agentModelPrimary || config.server.agentModelFallback,
                    temperature: 0.2,
                    max_tokens: 24,
                    messages: [{ role: 'user', content: prompt }]
                },
                {
                    timeout: config.server.agentTimeoutMs,
                    headers: { Authorization: `Bearer ${config.server.openaiApiKey}` }
                }
            );
            const raw = response?.data?.choices?.[0]?.message?.content || '';
            const cleaned = String(raw)
                .replace(/["`\n\r]/g, ' ')
                .trim();
            if (cleaned) return cleaned.slice(0, 80);
        }
        if (config.server.llmProvider === 'ollama' && isOllamaAvailable()) {
            const response = await axios.post(
                `${config.server.ollamaBaseUrl}/api/chat`,
                {
                    model: config.server.ollamaModel,
                    stream: false,
                    options: { temperature: 0.2, num_predict: 24 },
                    messages: [{ role: 'user', content: prompt }]
                },
                { timeout: config.server.agentTimeoutMs }
            );
            const raw = response?.data?.message?.content || '';
            const cleaned = String(raw)
                .replace(/["`\n\r]/g, ' ')
                .trim();
            if (cleaned) return cleaned.slice(0, 80);
        }

        if (config.server.googleApiKey) {
            const model = config.server.agentModelPrimary;
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.server.googleApiKey}`;
            const response = await axios.post(
                url,
                {
                    contents: [{ role: 'user', parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0.2, maxOutputTokens: 24 }
                },
                { timeout: config.server.agentTimeoutMs }
            );
            const raw = response?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            const cleaned = String(raw)
                .replace(/["`\n\r]/g, ' ')
                .trim();
            if (cleaned) return cleaned.slice(0, 80);
        }
    } catch (error) {
        // fallback to deterministic title below
    }

    return (
        String(message || '')
            .trim()
            .slice(0, 50) || 'New Chat'
    );
};

module.exports = {
    classifyCommand,
    executeConfirmedCommand,
    streamAssistantText,
    buildGroundedStreamContext,
    generateConversationTitle,
    listGetActions,
    /** @internal Rendered classifier system+user prompt (for debugging / docs). */
    buildClassifierPromptParts: buildPromptParts
};
