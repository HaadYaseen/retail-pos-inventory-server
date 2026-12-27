const express = require('express');
const { celebrate, Segments } = require('celebrate');
const checkAuth = require('../middleware/check-auth.js');
const { authorizePermissions } = require('../middleware/authorized-permissions.js');
const authorizeRoles = require('../middleware/authorized-roles.js');
const { PERMISSION_SCOPES } = require('../utils/common.js');
const CONSTANT_ENUM = require('../helpers/constant-enums.js');
const checkObjectId = require('../helpers/check-object-id.js');
const WhatsAppValidator = require('../request-schemas/whatsapp-schema.js');
const WhatsAppController = require('../controllers/whatsapp-controllers.js');

const router = express.Router();

const superAdminOnly = authorizeRoles([CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN]);

router.post('/connections', checkAuth, superAdminOnly, celebrate(WhatsAppValidator.createConnection), WhatsAppController.createConnection);

router.get('/connections', checkAuth, superAdminOnly, WhatsAppController.listConnections);

router.patch(
    '/connections/:id/organizations',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.BODY]: WhatsAppValidator.patchOrganizationsBody[Segments.BODY]
    }),
    WhatsAppController.patchConnectionOrganizations
);

router.patch(
    '/connections/:id/label',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.BODY]: WhatsAppValidator.updateLabelBody[Segments.BODY]
    }),
    WhatsAppController.updateConnectionLabel
);

router.post('/connections/:id/start', checkAuth, checkObjectId, superAdminOnly, celebrate(WhatsAppValidator.connectionIdParam), WhatsAppController.startConnection);

router.get('/connections/:id/session', checkAuth, checkObjectId, superAdminOnly, celebrate(WhatsAppValidator.connectionIdParam), WhatsAppController.getConnectionSession);

router.post('/connections/:id/disconnect', checkAuth, checkObjectId, superAdminOnly, WhatsAppController.disconnectConnection);

router.post('/connections/:id/logout', checkAuth, checkObjectId, superAdminOnly, WhatsAppController.logoutConnection);

router.delete('/connections/:id', checkAuth, checkObjectId, superAdminOnly, celebrate(WhatsAppValidator.connectionIdParam), WhatsAppController.deleteConnection);

router.get(
    '/connections/:id/chats',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.QUERY]: WhatsAppValidator.listChatsQuery[Segments.QUERY]
    }),
    WhatsAppController.listChats
);

router.post(
    '/connections/:id/open-chat',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.BODY]: WhatsAppValidator.openChatBody[Segments.BODY]
    }),
    WhatsAppController.openChat
);

router.get(
    '/connections/:id/messages',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.QUERY]: WhatsAppValidator.listMessagesQuery[Segments.QUERY]
    }),
    WhatsAppController.listMessages
);

router.post(
    '/connections/:id/send',
    checkAuth,
    checkObjectId,
    superAdminOnly,
    celebrate({
        [Segments.PARAMS]: WhatsAppValidator.connectionIdParam[Segments.PARAMS],
        [Segments.BODY]: WhatsAppValidator.sendMessageBody[Segments.BODY]
    }),
    WhatsAppController.sendMessage
);

router.get('/settings', checkAuth, authorizePermissions(PERMISSION_SCOPES.whatsapp), WhatsAppController.getWhatsAppSettings);

router.patch('/settings', checkAuth, authorizePermissions(PERMISSION_SCOPES.whatsapp), celebrate(WhatsAppValidator.whatsappSettingsBody), WhatsAppController.patchWhatsAppSettings);

router.post('/test-send', checkAuth, authorizePermissions(PERMISSION_SCOPES.whatsapp), celebrate(WhatsAppValidator.testSendBody), WhatsAppController.testSendWhatsApp);

router.get('/conversation-log', checkAuth, authorizePermissions(PERMISSION_SCOPES.whatsapp), celebrate(WhatsAppValidator.conversationLogQuery), WhatsAppController.listWhatsAppConversationLog);

router.get('/messages/:id/media', checkAuth, checkObjectId, authorizePermissions(PERMISSION_SCOPES.whatsapp), celebrate(WhatsAppValidator.messageIdParam), WhatsAppController.downloadMessageMedia);

module.exports = router;
