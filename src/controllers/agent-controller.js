const { wrapAsync } = require('../utils/wrapAsync');
const AgentCommandService = require('../services/agent-command-service');
const { performAgentGetForPreparedPayload } = require('../services/agent-get-action-http');
const { recordAgentPromptTrace } = require('../services/agent-prompt-trace-service');
const AgentCommandLog = require('../models/agent-command-log-model');
const AgentConversation = require('../models/agent-conversation-model');
const AgentMessage = require('../models/agent-message-model');
const AgentPromptTrace = require('../models/agent-prompt-trace-model');
const config = require('../config/config');
const { USER_ROLE } = require('../helpers/constant-enums');
const { buildSuperAdminLifecycle } = require('../utils/agent-super-admin-lifecycle');
const User = require('../models/user-model');
const { GET_ACTIONS_BY_ID } = require('../config/agent-get-action-catalog');
const mongoose = require('mongoose');

/** Web chat: natural reply when Google stream is empty; tables/cards come from agentApiResult on the client. */
const resolveWebAssistantText = ({ streamedText, agentApiResult, classifierMessage }) => {
    const streamed = String(streamedText || '').trim();
    if (streamed) return streamed;
    if (agentApiResult?.ok) {
        const msg = String(classifierMessage || '').trim();
        return msg || 'Here are the results.';
    }
    return String(classifierMessage || '').trim();
};

const buildQueryStringForLog = (q) => {
    if (!q || typeof q !== 'object') return '';
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) {
        if (v === undefined || v === null || String(v).trim() === '') continue;
        usp.set(k, String(v));
    }
    return usp.toString();
};

const sendSuccess = (res, data, message = 'OK') => {
    res.status(200).json({
        status: true,
        message,
        data
    });
};

const getOrganizationId = (user) => user?.organization?._id || user?.organization;
const serializeSse = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** Chronological plain turns for classifier / stream (no command JSON in history). */
const mapHistory = (rows = []) =>
    [...rows].reverse().map((row) => ({
        role: row.role,
        content: String(row.content || '').trim()
    }));
const resolveModelForProvider = (provider) => {
    if (provider === 'ollama') return config.server.ollamaModel;
    if (provider === 'openai') return config.server.agentModelPrimary;
    return config.server.agentModelPrimary;
};

const createConversation = wrapAsync(async (req, res) => {
    const conversation = await AgentConversation.create({
        user: req.user?._id,
        organization: getOrganizationId(req.user),
        title: req.body?.title?.trim() || 'New Chat',
        lastMessageAt: new Date()
    });
    sendSuccess(res, conversation, 'Conversation created');
});

const listConversations = wrapAsync(async (req, res) => {
    const rows = await AgentConversation.find({
        user: req.user?._id,
        organization: getOrganizationId(req.user),
        isArchived: false,
        channel: { $ne: 'whatsapp' }
    })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .limit(50)
        .lean();
    sendSuccess(res, rows, 'Conversations fetched');
});

const listGetActions = wrapAsync(async (req, res) => {
    const actions = AgentCommandService.listGetActions();
    sendSuccess(res, actions, 'GET actions fetched');
});

const updateConversationUiState = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const conversation = await AgentConversation.findOne({
        _id: id,
        user: req.user?._id,
        organization: getOrganizationId(req.user),
        isArchived: false
    });
    if (!conversation) {
        return res.status(404).json({ status: false, message: 'Conversation not found', data: null });
    }

    conversation.uiState = {
        embeddedPath: req.body?.embeddedPath || '',
        embeddedFilters: req.body?.embeddedFilters || {}
    };
    await conversation.save();
    sendSuccess(res, conversation, 'Conversation ui state updated');
});

const getConversationMessages = wrapAsync(async (req, res) => {
    const { id } = req.params;
    const conversation = await AgentConversation.findOne({
        _id: id,
        user: req.user?._id,
        organization: getOrganizationId(req.user),
        isArchived: false
    }).lean();
    if (!conversation) {
        return res.status(404).json({ status: false, message: 'Conversation not found', data: null });
    }

    const messages = await AgentMessage.find({
        conversation: id,
        user: req.user?._id,
        organization: getOrganizationId(req.user)
    })
        .sort({ createdAt: 1 })
        .lean();
    sendSuccess(res, { conversation, messages }, 'Conversation messages fetched');
});

const chat = wrapAsync(async (req, res) => {
    const { message, currentPath, conversationId } = req.body;
    const organizationId = getOrganizationId(req.user);

    let conversation = null;
    if (conversationId) {
        conversation = await AgentConversation.findOne({
            _id: conversationId,
            user: req.user?._id,
            organization: organizationId,
            isArchived: false
        });
    }
    if (!conversation) {
        const title = 'New Chat';
        conversation = await AgentConversation.create({
            user: req.user?._id,
            organization: organizationId,
            title,
            lastMessageAt: new Date()
        });
    }

    await AgentMessage.create({
        conversation: conversation._id,
        user: req.user?._id,
        organization: organizationId,
        role: 'user',
        content: message,
        meta: {
            currentPath: currentPath || ''
        }
    });

    const recentMessages = await AgentMessage.find({
        conversation: conversation._id,
        user: req.user?._id,
        organization: organizationId
    })
        .sort({ createdAt: -1 })
        .limit(config.server.agentHistoryMessageLimit)
        .lean();
    const history = mapHistory(recentMessages);

    const traceId = `${Date.now()}-${req.user?._id || 'unknown'}`;
    const result = await AgentCommandService.classifyCommand({
        message,
        currentPath,
        user: req.user,
        history
    });

    let finalCommand = result.command;
    let agentApiResult = null;
    if (result.command?.kind === 'backend' && result.command?.intent === 'backend_action') {
        const preparedExec = await AgentCommandService.executeConfirmedCommand({ command: result.command });
        finalCommand = preparedExec.command;
        if (!result.command.requiresConfirmation) {
            const pl = finalCommand.payload || {};
            const missing = pl.missingPathParams || [];
            if (!missing.length && String(pl.method || 'GET').toUpperCase() === 'GET' && pl.resolvedPath) {
                agentApiResult = await performAgentGetForPreparedPayload({
                    payload: pl,
                    authorization: req.headers.authorization || '',
                    user: req.user
                });
            }
        }
    }

    if (conversation.title === 'New Chat') {
        const generatedTitle = await AgentCommandService.generateConversationTitle({
            message,
            user: req.user
        });
        if (generatedTitle) {
            await AgentConversation.findByIdAndUpdate(conversation._id, { title: generatedTitle });
            conversation.title = generatedTitle;
        }
    }

    await AgentMessage.create({
        conversation: conversation._id,
        user: req.user?._id,
        organization: organizationId,
        role: 'assistant',
        content: result.message,
        meta: {
            command: finalCommand,
            agentApiResult: agentApiResult || undefined
        }
    });

    await AgentConversation.findByIdAndUpdate(conversation._id, {
        lastMessageAt: new Date()
    });

    await AgentCommandLog.create({
        provider: result.providerUsed || config.server.llmProvider,
        model: result.modelUsed || config.server.agentModelPrimary,
        classifierModel: config.server.agentClassifierModel,
        fallbackProvider: config.server.llmFallbackProvider,
        user: req.user?._id,
        organization: organizationId,
        prompt: message,
        promptAdditional: result.additionalPrompt || '',
        promptFinal: result.finalPrompt || '',
        promptClassifierAdditional: result.additionalPrompt || '',
        promptClassifierFinal: result.finalPrompt || '',
        promptStreamAdditional: '',
        promptStreamFinal: '',
        currentPath: currentPath || '',
        commandKind: finalCommand.kind,
        intent: finalCommand.intent,
        requiresConfirmation: Boolean(finalCommand.requiresConfirmation),
        status: 'prepared',
        traceId,
        metadata: {
            confidence: finalCommand.confidence,
            candidateCount: Array.isArray(result.candidates) ? result.candidates.length : 0,
            selectionStrategy: result.selectionStrategy || '',
            topCandidates: Array.isArray(result.candidates) ? result.candidates.slice(0, 5) : [],
            agentApiStatus: agentApiResult?.status,
            agentApiOk: agentApiResult?.ok,
            agentActionId: agentApiResult?.actionId || ''
        }
    });

    await recordAgentPromptTrace({
        source: 'chat',
        traceId,
        conversationId: conversation._id,
        userId: req.user?._id,
        organizationId,
        userPrompt: message,
        currentPath,
        streamProvider: '',
        streamModel: '',
        classifyResult: result,
        finalCommand,
        agentApiResult
    });

    sendSuccess(
        res,
        {
            message: result.message,
            command: finalCommand,
            candidates: result.candidates,
            traceId,
            conversationId: conversation._id,
            agentApiResult
        },
        'Agent command prepared'
    );
});

const chatStream = async (req, res, next) => {
    try {
        const { message, currentPath, conversationId } = req.body;
        const organizationId = getOrganizationId(req.user);
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        if (res.flushHeaders) {
            res.flushHeaders();
        }

        const initialProvider = config.server.llmProvider;
        const initialModel = resolveModelForProvider(initialProvider);
        res.write(serializeSse('status', { step: 'thinking', provider: initialProvider, model: initialModel }));

        let conversation = null;
        if (conversationId) {
            conversation = await AgentConversation.findOne({
                _id: conversationId,
                user: req.user?._id,
                organization: organizationId,
                isArchived: false
            });
        }
        if (!conversation) {
            const title = 'New Chat';
            conversation = await AgentConversation.create({
                user: req.user?._id,
                organization: organizationId,
                title,
                lastMessageAt: new Date()
            });
        }

        await AgentMessage.create({
            conversation: conversation._id,
            user: req.user?._id,
            organization: organizationId,
            role: 'user',
            content: message,
            meta: {
                currentPath: currentPath || ''
            }
        });

        const recentMessages = await AgentMessage.find({
            conversation: conversation._id,
            user: req.user?._id,
            organization: organizationId
        })
            .sort({ createdAt: -1 })
            .limit(config.server.agentHistoryMessageLimit)
            .lean();
        const history = mapHistory(recentMessages);

        const traceId = `${Date.now()}-${req.user?._id || 'unknown'}`;

        const result = await AgentCommandService.classifyCommand({
            message,
            currentPath,
            user: req.user,
            history
        });

        let finalCommand = result.command;
        let agentApiResult = null;
        if (result.command?.kind === 'backend' && result.command?.intent === 'backend_action') {
            const preparedExec = await AgentCommandService.executeConfirmedCommand({ command: result.command });
            finalCommand = preparedExec.command;
            if (!result.command.requiresConfirmation) {
                const pl = finalCommand.payload || {};
                const missing = pl.missingPathParams || [];
                if (!missing.length && String(pl.method || 'GET').toUpperCase() === 'GET' && pl.resolvedPath) {
                    agentApiResult = await performAgentGetForPreparedPayload({
                        payload: pl,
                        authorization: req.headers.authorization || '',
                        user: req.user
                    });
                }
            }
        }

        const groundedContext = AgentCommandService.buildGroundedStreamContext({
            finalCommand,
            agentApiResult,
            originalCommand: result.command
        });

        let streamedText = '';
        const streamResult = await AgentCommandService.streamAssistantText({
            message,
            currentPath,
            user: req.user,
            history,
            groundedContext,
            onToken: (chunk) => {
                streamedText += chunk;
                res.write(serializeSse('token', { chunk }));
            }
        });

        if (conversation.title === 'New Chat') {
            const generatedTitle = await AgentCommandService.generateConversationTitle({
                message,
                user: req.user
            });
            if (generatedTitle) {
                await AgentConversation.findByIdAndUpdate(conversation._id, { title: generatedTitle });
                conversation.title = generatedTitle;
            }
        }

        if (result.command?.kind === 'frontend' && result.command?.intent === 'navigate_page') {
            await AgentConversation.findByIdAndUpdate(conversation._id, {
                uiState: {
                    embeddedPath: String(result.command?.payload?.path || ''),
                    embeddedFilters: result.command?.payload?.filters || {}
                }
            });
        }

        const assistantText = resolveWebAssistantText({
            streamedText,
            agentApiResult,
            classifierMessage: result.message
        });
        if (!String(streamedText || '').trim() && assistantText) {
            res.write(serializeSse('token', { chunk: assistantText }));
            streamedText = assistantText;
        }

        await AgentMessage.create({
            conversation: conversation._id,
            user: req.user?._id,
            organization: organizationId,
            role: 'assistant',
            content: assistantText,
            meta: {
                command: finalCommand,
                agentApiResult: agentApiResult || undefined
            }
        });

        await AgentConversation.findByIdAndUpdate(conversation._id, {
            lastMessageAt: new Date()
        });

        await AgentCommandLog.create({
            provider: streamResult.providerUsed || result.providerUsed || config.server.llmProvider,
            model: streamResult.modelUsed || result.modelUsed || config.server.agentModelPrimary,
            classifierModel: config.server.agentClassifierModel,
            fallbackProvider: config.server.llmFallbackProvider,
            user: req.user?._id,
            organization: organizationId,
            prompt: message,
            promptAdditional: result.additionalPrompt || '',
            promptFinal: result.finalPrompt || '',
            promptClassifierAdditional: result.additionalPrompt || '',
            promptClassifierFinal: result.finalPrompt || '',
            promptStreamAdditional: streamResult.additionalPrompt || '',
            promptStreamFinal: streamResult.finalPrompt || '',
            currentPath: currentPath || '',
            commandKind: finalCommand.kind,
            intent: finalCommand.intent,
            requiresConfirmation: Boolean(finalCommand.requiresConfirmation),
            status: 'prepared',
            traceId,
            metadata: {
                confidence: finalCommand.confidence,
                candidateCount: Array.isArray(result.candidates) ? result.candidates.length : 0,
                selectionStrategy: result.selectionStrategy || '',
                topCandidates: Array.isArray(result.candidates) ? result.candidates.slice(0, 5) : [],
                agentApiStatus: agentApiResult?.status,
                agentApiOk: agentApiResult?.ok,
                agentActionId: agentApiResult?.actionId || ''
            }
        });

        const lifecycleSnapshot = buildSuperAdminLifecycle({
            message,
            currentPath,
            conversationId: conversation._id,
            traceId,
            result,
            finalCommand,
            agentApiResult,
            streamedText,
            streamResult
        });

        await recordAgentPromptTrace({
            source: 'chat_stream',
            traceId,
            conversationId: conversation._id,
            userId: req.user?._id,
            organizationId,
            userPrompt: message,
            currentPath,
            streamProvider: streamResult.providerUsed || '',
            streamModel: streamResult.modelUsed || '',
            classifyResult: result,
            finalCommand,
            agentApiResult,
            lifecycleSnapshot
        });

        const normalizedRole = String(req.user?.role || '')
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, '_');
        const isSuperAdminRequest = normalizedRole === USER_ROLE.SUPER_ADMIN || normalizedRole === 'superadmin';

        const superAdminLifecycle = isSuperAdminRequest ? lifecycleSnapshot : undefined;

        res.write(
            serializeSse('done', {
                command: finalCommand,
                candidates: result.candidates || [],
                traceId,
                conversationId: conversation._id,
                conversationTitle: conversation.title || 'New Chat',
                provider: streamResult.providerUsed || initialProvider,
                model: streamResult.modelUsed || initialModel,
                requiresConfirmation: Boolean(finalCommand.requiresConfirmation),
                agentApiResult,
                ...(superAdminLifecycle ? { superAdminLifecycle } : {})
            })
        );
        res.end();
    } catch (error) {
        if (!res.headersSent) {
            return next(error);
        }
        res.write(serializeSse('error', { message: error.message || 'Stream failed' }));
        res.end();
    }
};

const confirm = wrapAsync(async (req, res) => {
    const { command, context } = req.body;
    const result = await AgentCommandService.executeConfirmedCommand({ command, user: req.user });

    await AgentCommandLog.create({
        provider: config.server.llmProvider,
        model: config.server.agentModelPrimary,
        classifierModel: config.server.agentClassifierModel,
        fallbackProvider: config.server.llmFallbackProvider,
        user: req.user?._id,
        organization: getOrganizationId(req.user),
        prompt: `confirm:${command.intent}`,
        currentPath: context?.currentPath || '',
        commandKind: command.kind,
        intent: command.intent,
        requiresConfirmation: Boolean(command.requiresConfirmation),
        confirmed: true,
        status: 'confirmed',
        traceId: context?.traceId || `${Date.now()}-${req.user?._id || 'unknown'}`,
        metadata: {
            source: context?.source || 'chat_widget',
            actionId: command?.payload?.actionId || '',
            resolvedPath: command?.payload?.resolvedPath || '',
            method: command?.payload?.method || ''
        }
    });

    const confirmTraceId = context?.traceId || `${Date.now()}-${req.user?._id || 'unknown'}`;
    await recordAgentPromptTrace({
        source: 'confirm',
        traceId: confirmTraceId,
        conversationId: context?.conversationId,
        userId: req.user?._id,
        organizationId: getOrganizationId(req.user),
        userPrompt: `confirm:${command.intent}`,
        currentPath: context?.currentPath || '',
        streamProvider: '',
        streamModel: '',
        classifyResult: null,
        finalCommand: result.command,
        agentApiResult: null
    });

    sendSuccess(res, result, 'Agent command confirmed');
});

/** Super admin: audit all users’ AI prompt traces (cross-organization). */
const listPromptTraces = wrapAsync(async (req, res) => {
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
    const skip = Math.max(0, parseInt(String(req.query.skip || '0'), 10) || 0);
    const filter = {};
    if (req.query.organizationId && String(req.query.organizationId).trim()) {
        filter.organization = String(req.query.organizationId).trim();
    }
    const [rows, total] = await Promise.all([
        AgentPromptTrace.find(filter).populate('user', 'name email username role').populate('organization', 'organizationName').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        AgentPromptTrace.countDocuments(filter)
    ]);
    sendSuccess(res, { traces: rows, total, limit, skip }, 'Prompt traces fetched');
});

/** Super admin: users who have at least one agent command log (for Log Preview filter). */
const listPromptLogUsers = wrapAsync(async (req, res) => {
    const ids = await AgentCommandLog.distinct('user', {
        user: { $exists: true, $ne: null }
    });
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(String(id)));
    const users = await User.find({ _id: { $in: validIds } })
        .populate('organization', 'organizationName')
        .select('name email username role organization')
        .sort({ name: 1 })
        .lean();
    sendSuccess(res, users, 'Users with prompt logs');
});

/** Super admin: paginated command logs for one user (table rows). */
const listPromptLogsByUser = wrapAsync(async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ status: false, message: 'userId is required and must be valid', data: null });
    }
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '40'), 10) || 40));
    const skip = Math.max(0, parseInt(String(req.query.skip || '0'), 10) || 0);
    const filter = { user: userId };
    const [rows, total] = await Promise.all([
        AgentCommandLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('prompt traceId createdAt intent commandKind currentPath').lean(),
        AgentCommandLog.countDocuments(filter)
    ]);
    sendSuccess(res, { logs: rows, total, limit, skip }, 'Prompt logs fetched');
});

/** Super admin: full prompt lifecycle for one log row + matching trace + catalog whitelist. */
const getPromptLogDetail = wrapAsync(async (req, res) => {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: false, message: 'Invalid log id', data: null });
    }
    const log = await AgentCommandLog.findById(id).populate('user', 'name email username role').populate('organization', 'organizationName').lean();
    if (!log) {
        return res.status(404).json({ status: false, message: 'Log not found', data: null });
    }

    const trace = log.traceId ? await AgentPromptTrace.findOne({ traceId: log.traceId }).lean() : null;

    const actionId = trace?.finalActionId || log.metadata?.agentActionId || '';
    const catalog = actionId && GET_ACTIONS_BY_ID[actionId] ? GET_ACTIONS_BY_ID[actionId] : null;

    const qs = trace?.queryArgs ? buildQueryStringForLog(trace.queryArgs) : '';
    const path = trace?.resolvedPath || '';
    const method = (trace?.httpMethod || 'GET').toUpperCase();
    const oneLineEndpoint = path && qs ? `${method} ${path}?${qs}` : path ? `${method} ${path}` : method;

    const whitelist = catalog
        ? {
              actionId: catalog.id,
              method: catalog.method,
              pathTemplate: catalog.path,
              allowedQueryParams: catalog.queryParams || [],
              allowedPathParams: catalog.pathParams || [],
              description: catalog.description || ''
          }
        : null;

    sendSuccess(
        res,
        {
            log,
            trace,
            preview: {
                userName: log.user?.name || log.user?.username || '—',
                userEmail: log.user?.email || '',
                organizationName: log.organization?.organizationName || '—',
                userRole: log.user?.role || '',
                userPrompt: log.prompt || '',
                clientPath: log.currentPath || '',
                finalPromptClassifier: log.promptClassifierFinal || log.promptFinal || '',
                finalPromptStream: log.promptStreamFinal || '',
                classifierModel: log.classifierModel || '',
                streamModel: log.model || '',
                streamProvider: log.provider || '',
                chosenEndpoint: trace
                    ? {
                          oneLine: oneLineEndpoint,
                          method,
                          resolvedPath: path || null,
                          queryString: qs || '',
                          queryArgs: trace.queryArgs || {},
                          actionCatalogId: trace.finalActionId || '',
                          endpointInvoked: Boolean(trace.endpointInvoked),
                          httpStatus: trace.httpStatus,
                          httpOk: trace.httpOk,
                          missingPathParams: trace.missingPathParams || [],
                          catalogPathTemplate: trace.catalogPathTemplate || '',
                          howChosen: trace.howEndpointWasChosen || []
                      }
                    : {
                          oneLine: log.metadata?.resolvedPath ? `${String(log.metadata?.method || 'GET').toUpperCase()} ${log.metadata.resolvedPath}` : '— (no trace row — log may be older)',
                          method: log.metadata?.method || '',
                          resolvedPath: log.metadata?.resolvedPath || null,
                          queryString: '',
                          queryArgs: {},
                          actionCatalogId: log.metadata?.agentActionId || '',
                          endpointInvoked: false,
                          httpStatus: log.metadata?.agentApiStatus ?? null,
                          httpOk: log.metadata?.agentApiOk ?? null,
                          missingPathParams: [],
                          catalogPathTemplate: '',
                          howChosen: []
                      },
                whitelist,
                lifecycle: trace?.extra?.lifecycle || null,
                traceId: log.traceId || null
            }
        },
        'Prompt log detail'
    );
});

module.exports = {
    createConversation,
    listConversations,
    listGetActions,
    listPromptTraces,
    listPromptLogUsers,
    listPromptLogsByUser,
    getPromptLogDetail,
    updateConversationUiState,
    getConversationMessages,
    chat,
    chatStream,
    confirm
};
