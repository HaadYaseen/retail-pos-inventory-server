const mongoose = require('mongoose');
const config = require('../config/config');
const User = require('../models/user-model');
const AgentConversation = require('../models/agent-conversation-model');
const AgentMessage = require('../models/agent-message-model');
const AgentCommandService = require('../services/agent-command-service');
const { performAgentGetForPreparedPayload } = require('../services/agent-get-action-http');
const { recordAgentPromptTrace } = require('../services/agent-prompt-trace-service');
const AgentCommandLog = require('../models/agent-command-log-model');
const { USER_ROLE } = require('../helpers/constant-enums');
const generateToken = require('../helpers/generate-token');
const { buildSuperAdminLifecycle } = require('../utils/agent-super-admin-lifecycle');
const { formatAgentApiResultForWhatsApp, splitWhatsAppOutboundText } = require('./whatsapp-agent-data-format');
const { createAgentPdfExport, buildWhatsAppPdfLinkBlock } = require('./agent-pdf-export-service');

const ACK_EN =
    'Thanks — we received your message and are preparing a reply. Please wait a moment.\n\n' + 'شکریہ — ہمیں آپ کا پیغام مل گیا ہے، ہم جواب تیار کر رہے ہیں۔ براہ کرم ایک لمحہ انتظار فرمائیں۔';

const FAIL_EN = 'Sorry, something went wrong while preparing a reply. Please try again.\n\n' + 'معاف کیجیے، جواب تیار کرنے میں مسئلہ آ گیا۔ براہ کرم دوبارہ کوشش کریں۔';

const NO_ACTING_USER =
    'Automatic replies are not available: no active user was found for this organization in the app. Please ask an admin to add or activate a user.\n\n' +
    'خودکار جواب دستیاب نہیں: ایپ میں اس تنظیم کے لیے کوئی فعال صارف نہیں ملا۔ براہ کرم ایڈمن سے رابطہ کریں۔';

const MAX_WA_REPLY = 3900;
const MAX_USER_CONTENT = 8000;

const mapHistory = (rows = []) =>
    [...rows].reverse().map((row) => ({
        role: row.role,
        content: row.content
    }));

const truncateAgentContent = (s) => {
    const t = String(s || '').trim();
    if (t.length <= MAX_USER_CONTENT) return t;
    return t.slice(0, MAX_USER_CONTENT);
};

/**
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
const getAgentScheduleGate = ({ direction, type, inboundCategory, inboundText, text }) => {
    const messageBody = inboundText ?? text;
    if (!config.server.agentWhatsappEnabled) {
        return { ok: false, reason: 'AGENT_WHATSAPP_ENABLED is false' };
    }
    if (direction !== 'in') {
        return { ok: false, reason: `direction is "${direction}" (only inbound triggers the agent)` };
    }
    if (type !== 'text') {
        return { ok: false, reason: `type is "${type}" (only text messages trigger the agent)` };
    }
    if (inboundCategory === 'test') {
        return { ok: false, reason: 'inbound category is "test" (keyword ping; agent skipped)' };
    }
    if (!String(messageBody || '').trim()) {
        return { ok: false, reason: 'text is empty after normalize/extract' };
    }
    return { ok: true };
};

const shouldScheduleAgent = (args) => getAgentScheduleGate(args).ok;

async function pickActingUser(organizationId) {
    const orgOid = new mongoose.Types.ObjectId(String(organizationId));
    let user = await User.findOne({
        organization: orgOid,
        role: USER_ROLE.ADMIN,
        isDeleted: false,
        isActive: true
    });
    if (!user) {
        user = await User.findOne({
            organization: orgOid,
            isDeleted: false,
            isActive: true
        }).sort({ createdAt: 1 });
    }
    return user;
}

function bearerForUser(user) {
    const org = user.organization?._id || user.organization;
    const token = generateToken(user._id, user.role, org, '3d');
    return `Bearer ${token}`;
}

async function findOrCreateWhatsappConversation({ organizationId, connectionId, chatJid, actingUserId }) {
    const orgOid = new mongoose.Types.ObjectId(String(organizationId));
    const connOid = new mongoose.Types.ObjectId(String(connectionId));
    /** Match `WhatsAppMessage.chatJid` from persist (LID/PN resolution); do not re-normalize. */
    const canonJid = String(chatJid).trim();
    const filter = {
        organization: orgOid,
        channel: 'whatsapp',
        'whatsapp.connection': connOid,
        'whatsapp.chatJid': canonJid
    };
    let conv = await AgentConversation.findOne(filter);
    if (conv) return conv;
    try {
        conv = await AgentConversation.create({
            user: actingUserId,
            organization: orgOid,
            channel: 'whatsapp',
            title: 'WhatsApp',
            whatsapp: {
                connection: connOid,
                chatJid: canonJid
            },
            lastMessageAt: new Date()
        });
    } catch (e) {
        if (e.code === 11000) {
            conv = await AgentConversation.findOne(filter);
            if (conv) return conv;
        }
        throw e;
    }
    return conv;
}

/**
 * @param {{ direction: string, type: string, inboundCategory: string, connectionId: string, organizationId: string, chatJid: string, inboundText: string, waMessageId?: string }} payload
 */
async function processWhatsappAgentInbound(payload) {
    const { connectionId, organizationId, chatJid, inboundText, waMessageId, inboundCategory } = payload;

    console.log('[WhatsApp agent] pipeline start', {
        connectionId: String(connectionId),
        organizationId: String(organizationId),
        chatJid,
        waMessageId,
        inboundCategory,
        promptPreview: String(inboundText || '').slice(0, 80)
    });

    const { waitForWhatsAppOnline, sendTextMessageAndPersist, sendTypingState } = require('./whatsapp-session-manager');

    const stopTypingQuiet = async () => {
        try {
            await sendTypingState(connectionId, chatJid, false);
        } catch (_) {
            /* ignore */
        }
    };

    try {
        await waitForWhatsAppOnline(connectionId, { timeoutMs: 10000, intervalMs: 100 });
        console.log('[WhatsApp agent] session online, proceeding', { connectionId: String(connectionId) });
    } catch (e) {
        console.error('[WhatsApp agent] session not online', String(connectionId), e.message);
        return;
    }

    const actingUser = await pickActingUser(organizationId);
    if (!actingUser) {
        console.error('[WhatsApp agent] no acting user for org', organizationId);
        try {
            await sendTextMessageAndPersist(connectionId, chatJid, NO_ACTING_USER, {
                category: 'sent_by_us',
                organizationId: String(organizationId)
            });
        } catch (e) {
            console.error('[WhatsApp agent] no-acting-user notify failed', e.message);
        }
        return;
    }

    const orgOid = new mongoose.Types.ObjectId(String(organizationId));

    try {
        try {
            await sendTypingState(connectionId, chatJid, true);
        } catch (_) {
            /* ignore */
        }

        if (config.server.agentWhatsappSendAck) {
            await sendTextMessageAndPersist(connectionId, chatJid, ACK_EN, {
                category: 'sent_by_us',
                organizationId: String(organizationId)
            });
            console.log('[WhatsApp agent] ack sent (please wait)', {
                connectionId: String(connectionId),
                actingUserId: String(actingUser._id)
            });
        }
    } catch (e) {
        console.error('[WhatsApp agent] ack/typing failed', connectionId, e.message);
        await stopTypingQuiet();
        return;
    }

    const auth = bearerForUser(actingUser);
    const currentPath = '';
    const classifyUser = {
        _id: actingUser._id,
        name: actingUser.name,
        username: actingUser.username,
        role: actingUser.role,
        organization: actingUser.organization || orgOid
    };

    try {
        const conversation = await findOrCreateWhatsappConversation({
            organizationId,
            connectionId,
            chatJid,
            actingUserId: actingUser._id
        });

        const userContent = truncateAgentContent(inboundText);

        await AgentMessage.create({
            conversation: conversation._id,
            user: actingUser._id,
            organization: orgOid,
            role: 'user',
            content: userContent,
            meta: {
                currentPath: '',
                source: 'whatsapp',
                waMessageId: waMessageId || '',
                chatJid,
                inboundCategory: inboundCategory || ''
            }
        });

        const recentMessages = await AgentMessage.find({
            conversation: conversation._id,
            user: actingUser._id,
            organization: orgOid
        })
            .sort({ createdAt: -1 })
            .limit(config.server.agentHistoryMessageLimit)
            .lean();
        const history = mapHistory(recentMessages);

        const traceId = `wa-${Date.now()}-${waMessageId || 'unknown'}`;

        const result = await AgentCommandService.classifyCommand({
            message: userContent,
            currentPath,
            user: classifyUser,
            history
        });

        console.log('[WhatsApp agent] classify done', {
            intent: result.command?.intent,
            kind: result.command?.kind,
            requiresConfirmation: Boolean(result.command?.requiresConfirmation),
            selectionStrategy: result.selectionStrategy || ''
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
                        authorization: auth,
                        user: classifyUser
                    });
                    console.log('[WhatsApp agent] catalog GET finished', {
                        path: pl.resolvedPath,
                        ok: agentApiResult?.ok,
                        status: agentApiResult?.status,
                        actionId: pl.actionId
                    });
                } else {
                    console.log('[WhatsApp agent] catalog GET skipped', {
                        missingPathParams: pl.missingPathParams,
                        method: pl.method,
                        hasResolvedPath: Boolean(pl.resolvedPath)
                    });
                }
            }
        }

        const hasApiData = Boolean(agentApiResult?.ok);
        let streamResult = {
            providerUsed: '',
            modelUsed: '',
            additionalPrompt: '',
            finalPrompt: ''
        };
        let streamedText = '';

        if (!hasApiData) {
            const groundedContext = AgentCommandService.buildGroundedStreamContext({
                finalCommand,
                agentApiResult,
                originalCommand: result.command
            });
            streamResult = await AgentCommandService.streamAssistantText({
                message: userContent,
                currentPath,
                user: classifyUser,
                history,
                groundedContext,
                onToken: (chunk) => {
                    streamedText += chunk;
                }
            });
            console.log('[WhatsApp agent] stream finished', {
                provider: streamResult.providerUsed,
                model: streamResult.modelUsed,
                streamedLen: String(streamedText || '').length
            });
        } else {
            console.log('[WhatsApp agent] skipping LLM stream — API data ready for instant reply');
        }

        const streamedTrim = String(streamedText || '').trim();
        let waReplyFromData = '';
        if (hasApiData) {
            waReplyFromData = formatAgentApiResultForWhatsApp(agentApiResult, { maxChars: MAX_WA_REPLY });
        }

        let assistantContent;
        if (hasApiData && waReplyFromData) {
            assistantContent = waReplyFromData;
        } else {
            assistantContent = (streamedTrim || waReplyFromData || result.message || '').trim();
        }

        if (assistantContent.length > MAX_USER_CONTENT) {
            assistantContent = assistantContent.slice(0, MAX_USER_CONTENT);
        }

        await AgentMessage.create({
            conversation: conversation._id,
            user: actingUser._id,
            organization: orgOid,
            role: 'assistant',
            content: assistantContent,
            meta: {
                command: finalCommand,
                agentApiResult: agentApiResult || undefined,
                source: 'whatsapp'
            }
        });

        await AgentConversation.findByIdAndUpdate(conversation._id, {
            lastMessageAt: new Date()
        });

        let waReply = assistantContent;
        if (!waReply.trim() && agentApiResult?.ok) {
            waReply = formatAgentApiResultForWhatsApp(agentApiResult, { maxChars: MAX_WA_REPLY });
        }

        const waParts = splitWhatsAppOutboundText(waReply, MAX_WA_REPLY);
        if (!waParts.length) {
            waParts.push('Done.');
        }

        await stopTypingQuiet();
        for (let i = 0; i < waParts.length; i++) {
            const part = waParts[i];
            await sendTextMessageAndPersist(connectionId, chatJid, part, {
                category: 'sent_by_us',
                organizationId: String(organizationId)
            });
            if (i < waParts.length - 1) {
                await new Promise((r) => setTimeout(r, 150));
            }
        }

        if (agentApiResult?.ok) {
            void (async () => {
                try {
                    const exportInfo = await createAgentPdfExport({
                        agentApiResult,
                        organizationId: orgOid,
                        userQuery: userContent
                    });
                    if (exportInfo?.url) {
                        const pdfMsg = buildWhatsAppPdfLinkBlock(exportInfo);
                        await sendTextMessageAndPersist(connectionId, chatJid, pdfMsg.trim(), {
                            category: 'sent_by_us',
                            organizationId: String(organizationId)
                        });
                    }
                } catch (pdfErr) {
                    console.error('[WhatsApp agent] PDF export create failed', pdfErr.message);
                }
            })();
        }

        console.log('[WhatsApp agent] final reply sent', {
            connectionId: String(connectionId),
            parts: waParts.length,
            replyLen: waReply.length,
            replyPreview: waParts[0].slice(0, 100)
        });

        if (conversation.title === 'WhatsApp' || conversation.title === 'New Chat') {
            void (async () => {
                try {
                    const generatedTitle = await AgentCommandService.generateConversationTitle({
                        message: userContent,
                        user: classifyUser
                    });
                    if (generatedTitle) {
                        await AgentConversation.findByIdAndUpdate(conversation._id, { title: generatedTitle });
                    }
                } catch (titleErr) {
                    console.error('[WhatsApp agent] title generation failed', titleErr.message);
                }
            })();
        }

        await AgentCommandLog.create({
            provider: streamResult.providerUsed || config.server.llmProvider,
            model: streamResult.modelUsed || config.server.agentModelPrimary,
            classifierModel: config.server.agentClassifierModel,
            fallbackProvider: config.server.llmFallbackProvider,
            user: actingUser._id,
            organization: orgOid,
            prompt: userContent,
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
                source: 'whatsapp',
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
            message: userContent,
            currentPath,
            conversationId: conversation._id,
            traceId,
            result,
            finalCommand,
            agentApiResult,
            streamedText: assistantContent,
            streamResult
        });

        await recordAgentPromptTrace({
            source: 'whatsapp',
            traceId,
            conversationId: conversation._id,
            userId: actingUser._id,
            organizationId: orgOid,
            userPrompt: userContent,
            currentPath,
            streamProvider: streamResult.providerUsed || '',
            streamModel: streamResult.modelUsed || '',
            classifyResult: result,
            finalCommand,
            agentApiResult,
            lifecycleSnapshot
        });
    } catch (e) {
        console.error('[WhatsApp agent] pipeline failed', connectionId, e.message);
        await stopTypingQuiet();
        try {
            await waitForWhatsAppOnline(connectionId, { timeoutMs: 12000, intervalMs: 100 });
            await sendTextMessageAndPersist(connectionId, chatJid, FAIL_EN, {
                category: 'sent_by_us',
                organizationId: String(organizationId)
            });
        } catch (_) {
            /* ignore */
        }
    }
}

function scheduleWhatsappAgentReply(args) {
    const gate = getAgentScheduleGate(args);
    if (!gate.ok) {
        console.log('[WhatsApp agent] not scheduling:', gate.reason, {
            connectionId: String(args.connectionId || ''),
            organizationId: String(args.organizationId || ''),
            direction: args.direction,
            type: args.type,
            inboundCategory: args.inboundCategory
        });
        return;
    }
    const payload = {
        direction: args.direction,
        type: args.type,
        inboundCategory: args.inboundCategory,
        connectionId: String(args.connectionId),
        organizationId: String(args.organizationId),
        chatJid: args.chatJid,
        inboundText: String(args.inboundText || '').trim(),
        waMessageId: args.waMessageId
    };
    console.log('[WhatsApp agent] scheduling async pipeline', {
        connectionId: payload.connectionId,
        organizationId: payload.organizationId,
        waMessageId: payload.waMessageId
    });
    setImmediate(() => {
        const { isRegisteredOrgWhatsAppCustomer } = require('./whatsapp-session-manager');
        isRegisteredOrgWhatsAppCustomer(payload.organizationId, payload.connectionId, payload.chatJid)
            .then((check) => {
                if (!check.allowed) {
                    console.log('[WhatsApp agent] not scheduling:', check.reason, {
                        connectionId: payload.connectionId,
                        organizationId: payload.organizationId,
                        chatJid: payload.chatJid,
                        registered: check.registered,
                        sender: check.sender
                    });
                    return;
                }
                return processWhatsappAgentInbound(payload);
            })
            .catch((err) => {
                console.error('[WhatsApp agent] unhandled', err);
            });
    });
}

module.exports = {
    scheduleWhatsappAgentReply,
    shouldScheduleAgent,
    getAgentScheduleGate
};
