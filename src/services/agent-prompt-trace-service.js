const AgentPromptTrace = require('../models/agent-prompt-trace-model');
const config = require('../config/config');

const shrinkLifecycleForStorage = (lc) => {
    if (!lc || typeof lc !== 'object') return undefined;
    try {
        const copy = JSON.parse(JSON.stringify(lc));
        const streamStep = copy.steps?.find((s) => s.key === 'stream');
        if (streamStep?.detail?.fullAssistantText) {
            const t = String(streamStep.detail.fullAssistantText);
            const max = 12000;
            if (t.length > max) {
                streamStep.detail.fullAssistantText = `${t.slice(0, max)}\n…[truncated ${t.length - max} chars]`;
            }
        }
        const apiStep = copy.steps?.find((s) => s.key === 'api_request' || s.key === 'backend_http');
        const apiExecuted =
            apiStep?.detail?.callWasExecuted === true ||
            apiStep?.detail?.executed === true;
        if (apiStep?.detail?.response?.body && apiExecuted) {
            const rb = apiStep.detail.response.body;
            if (rb && rb.format === 'json' && rb.truncated === false && rb.body != null) {
                try {
                    const s = JSON.stringify(rb.body);
                    const maxB = 20000;
                    if (s.length > maxB) {
                        apiStep.detail.response.body = {
                            format: 'json',
                            truncated: true,
                            characterCount: s.length,
                            bodyAsText: `${s.slice(0, maxB)}\n… [truncated, total ${s.length} chars]`
                        };
                    }
                } catch (_) {
                    /* keep as-is */
                }
            }
            const rb2 = apiStep.detail.response.body;
            if (typeof rb2?.bodyAsText === 'string' && rb2.bodyAsText.length > 22000) {
                rb2.bodyAsText = `${rb2.bodyAsText.slice(0, 22000)}\n…[truncated]`;
            }
        }
        return copy;
    } catch {
        return lc;
    }
};

const recordAgentPromptTrace = async ({
    source = 'chat_stream',
    traceId,
    conversationId,
    userId,
    organizationId,
    userPrompt,
    currentPath,
    streamProvider,
    streamModel,
    classifyResult,
    finalCommand,
    agentApiResult,
    lifecycleSnapshot
}) => {
    const routing = classifyResult?.routing || {};
    const defaultHow = source === 'confirm' ? ['User explicitly confirmed a pending command; endpoint comes from the prior assistant message (no new classifier run).'] : [];
    const pl = finalCommand?.payload || {};
    const finalActionId = pl.actionId ? String(pl.actionId) : '';
    const rawAid = routing.rawClassifierActionId ? String(routing.rawClassifierActionId) : '';
    const actionIdCoerced = Boolean(finalCommand?.intent === 'backend_action' && rawAid && finalActionId && rawAid !== finalActionId);

    const rr = routing.rerankSuggestion;
    const shrunkLifecycle = shrinkLifecycleForStorage(lifecycleSnapshot);

    await AgentPromptTrace.create({
        traceId: traceId || '',
        conversation: conversationId || undefined,
        user: userId || undefined,
        organization: organizationId || undefined,
        userPrompt: String(userPrompt || '').slice(0, 4000),
        currentPath: String(currentPath || '').slice(0, 500),
        source,
        streamProvider: streamProvider || '',
        streamModel: streamModel || '',
        classifierProvider: routing.classifierProvider || classifyResult?.providerUsed || '',
        classifierModel: routing.classifierModel || classifyResult?.modelUsed || '',
        configClassifierModel: config.server.agentClassifierModel || '',
        selectionStrategy: routing.selectionStrategy || classifyResult?.selectionStrategy || (source === 'confirm' ? 'user_confirm' : ''),
        keywordTopScore: Number.isFinite(Number(routing.keywordTopScore)) ? Number(routing.keywordTopScore) : 0,
        keywordMinThreshold: Number.isFinite(Number(routing.keywordMinThreshold)) ? Number(routing.keywordMinThreshold) : 0,
        shortlist: Array.isArray(routing.shortlist) ? routing.shortlist.slice(0, 24) : [],
        rerankSuggestedActionId: rr?.actionId ? String(rr.actionId) : '',
        rerankConfidence: rr && Number.isFinite(Number(rr.confidence)) ? Number(rr.confidence) : null,
        rawClassifierActionId: rawAid,
        rawClassifierKind: routing.rawClassifierKind || '',
        rawClassifierIntent: routing.rawClassifierIntent || '',
        actionIdCoerced,
        finalActionId,
        catalogPathTemplate: pl.path ? String(pl.path) : '',
        resolvedPath: pl.resolvedPath ? String(pl.resolvedPath) : '',
        httpMethod: pl.method ? String(pl.method) : '',
        queryArgs: pl.query && typeof pl.query === 'object' ? pl.query : {},
        missingPathParams: Array.isArray(pl.missingPathParams) ? pl.missingPathParams : [],
        endpointInvoked: Boolean(agentApiResult),
        httpStatus: agentApiResult != null && Number.isFinite(Number(agentApiResult.status)) ? Number(agentApiResult.status) : null,
        httpOk: agentApiResult != null ? Boolean(agentApiResult.ok) : null,
        commandKind: finalCommand?.kind || '',
        intent: finalCommand?.intent || '',
        confidence: Number.isFinite(Number(finalCommand?.confidence)) ? Number(finalCommand.confidence) : null,
        requiresConfirmation: Boolean(finalCommand?.requiresConfirmation),
        howEndpointWasChosen: Array.isArray(routing.howEndpointWasChosen) && routing.howEndpointWasChosen.length > 0 ? routing.howEndpointWasChosen : defaultHow,
        extra: {
            candidateCount: Array.isArray(classifyResult?.candidates) ? classifyResult.candidates.length : 0,
            ...(shrunkLifecycle ? { lifecycle: shrunkLifecycle } : {})
        }
    });
};

module.exports = {
    recordAgentPromptTrace
};
