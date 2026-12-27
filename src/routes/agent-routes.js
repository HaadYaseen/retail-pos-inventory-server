const express = require('express');
const { celebrate } = require('celebrate');
const checkAuth = require('../middleware/check-auth.js');
const authorizeRoles = require('../middleware/authorized-roles.js');
const ConstantEnum = require('../helpers/constant-enums.js');
const { authorizeAnyPermission } = require('../middleware/authorized-permissions.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const agentSchema = require('../request-schemas/agent-schema.js');
const AgentController = require('../controllers/agent-controller.js');
const AgentExportController = require('../controllers/agent-export-controller.js');
const audit = require('../middleware/audit.js');

const agentRouter = express.Router();

/** Public: expiring PDF download (token in URL, no auth). */
agentRouter.get('/export/:token', AgentExportController.getExportByToken);

const API = {
    ACTIONS: '/actions',
    PROMPT_TRACES: '/prompt-traces',
    ADMIN_PROMPT_LOG_USERS: '/admin/prompt-log/users',
    ADMIN_PROMPT_LOGS: '/admin/prompt-logs',
    ADMIN_PROMPT_LOG_DETAIL: '/admin/prompt-logs/:id',
    CONVERSATIONS: '/conversations',
    CONVERSATION_UI_STATE: '/conversations/:id/ui-state',
    CONVERSATION_MESSAGES: '/conversations/:id/messages',
    CHAT: '/chat',
    CHAT_STREAM: '/chat/stream',
    CONFIRM: '/confirm'
};

agentRouter.get(
    API.ACTIONS,
    checkAuth,
    authorizeAnyPermission([PERMISSION_SCOPES.dashboard, PERMISSION_SCOPES.sales, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.customers, PERMISSION_SCOPES.suppliers]),
    AgentController.listGetActions
);

agentRouter.get(
    API.PROMPT_TRACES,
    checkAuth,
    authorizeRoles([ConstantEnum.USER_ROLE.SUPER_ADMIN]),
    AgentController.listPromptTraces
);

agentRouter.get(
    API.ADMIN_PROMPT_LOG_USERS,
    checkAuth,
    authorizeRoles([ConstantEnum.USER_ROLE.SUPER_ADMIN]),
    AgentController.listPromptLogUsers
);

agentRouter.get(
    API.ADMIN_PROMPT_LOGS,
    checkAuth,
    authorizeRoles([ConstantEnum.USER_ROLE.SUPER_ADMIN]),
    AgentController.listPromptLogsByUser
);

agentRouter.get(
    API.ADMIN_PROMPT_LOG_DETAIL,
    checkAuth,
    authorizeRoles([ConstantEnum.USER_ROLE.SUPER_ADMIN]),
    AgentController.getPromptLogDetail
);

agentRouter.get(
    API.CONVERSATIONS,
    checkAuth,
    authorizeAnyPermission([PERMISSION_SCOPES.dashboard, PERMISSION_SCOPES.sales, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.customers, PERMISSION_SCOPES.suppliers]),
    AgentController.listConversations
);

agentRouter.patch(
    API.CONVERSATION_UI_STATE,
    checkAuth,
    authorizeAnyPermission([PERMISSION_SCOPES.dashboard, PERMISSION_SCOPES.sales, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.customers, PERMISSION_SCOPES.suppliers]),
    celebrate(agentSchema.updateConversationUiState),
    AgentController.updateConversationUiState
);

agentRouter.post(
    API.CONVERSATIONS,
    checkAuth,
    authorizeAnyPermission([PERMISSION_SCOPES.dashboard, PERMISSION_SCOPES.sales, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.customers, PERMISSION_SCOPES.suppliers]),
    celebrate(agentSchema.createConversation),
    AgentController.createConversation
);

agentRouter.get(
    API.CONVERSATION_MESSAGES,
    checkAuth,
    authorizeAnyPermission([PERMISSION_SCOPES.dashboard, PERMISSION_SCOPES.sales, PERMISSION_SCOPES.stocks, PERMISSION_SCOPES.customers, PERMISSION_SCOPES.suppliers]),
    celebrate(agentSchema.conversationParams),
    AgentController.getConversationMessages
);

agentRouter.post(
    API.CHAT,
    checkAuth,
    authorizeAnyPermission([
        PERMISSION_SCOPES.dashboard,
        PERMISSION_SCOPES.sales,
        PERMISSION_SCOPES.stocks,
        PERMISSION_SCOPES.customers,
        PERMISSION_SCOPES.suppliers,
        PERMISSION_SCOPES.customer_payments,
        PERMISSION_SCOPES.supplier_payments
    ]),
    audit,
    celebrate(agentSchema.chat),
    AgentController.chat
);

agentRouter.post(
    API.CHAT_STREAM,
    checkAuth,
    authorizeAnyPermission([
        PERMISSION_SCOPES.dashboard,
        PERMISSION_SCOPES.sales,
        PERMISSION_SCOPES.stocks,
        PERMISSION_SCOPES.customers,
        PERMISSION_SCOPES.suppliers,
        PERMISSION_SCOPES.customer_payments,
        PERMISSION_SCOPES.supplier_payments
    ]),
    audit,
    celebrate(agentSchema.chat),
    AgentController.chatStream
);

agentRouter.post(
    API.CONFIRM,
    checkAuth,
    authorizeAnyPermission([
        PERMISSION_SCOPES.dashboard,
        PERMISSION_SCOPES.sales,
        PERMISSION_SCOPES.stocks,
        PERMISSION_SCOPES.customers,
        PERMISSION_SCOPES.suppliers,
        PERMISSION_SCOPES.customer_payments,
        PERMISSION_SCOPES.supplier_payments
    ]),
    audit,
    celebrate(agentSchema.confirm),
    AgentController.confirm
);

module.exports = agentRouter;
