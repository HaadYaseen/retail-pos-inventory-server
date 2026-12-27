const { Joi, Segments } = require('celebrate');

const objectId = Joi.string().hex().length(24);

const createConnection = {
    [Segments.BODY]: Joi.object()
        .keys({
            label: Joi.string().max(120).optional().allow(''),
            organizationId: objectId.optional(),
            organizationIds: Joi.array().items(objectId).optional()
        })
        .custom((v, helpers) => {
            const hasSingle = Boolean(v.organizationId);
            const hasMany = Array.isArray(v.organizationIds) && v.organizationIds.length > 0;
            if (!hasSingle && !hasMany) {
                return helpers.error('any.custom', { message: 'organizationId or organizationIds is required' });
            }
            return v;
        })
};

const patchOrganizationsBody = {
    [Segments.BODY]: Joi.object().keys({
        add: Joi.array().items(objectId).optional().default([]),
        remove: Joi.array().items(objectId).optional().default([])
    })
};

const listChatsQuery = {
    [Segments.QUERY]: Joi.object().keys({
        organizationId: objectId.optional()
    })
};

const whatsappSettingsBody = {
    [Segments.BODY]: Joi.object().keys({
        whatsappCustomerPhone: Joi.string().max(32).optional().allow('')
    })
};

const testSendBody = {
    [Segments.BODY]: Joi.object().keys({
        text: Joi.string().max(8000).optional().allow('')
    })
};

const conversationLogQuery = {
    [Segments.QUERY]: Joi.object().keys({
        page: Joi.number().integer().min(1).optional(),
        limit: Joi.number().integer().min(1).max(100).optional(),
        category: Joi.string().valid('test', 'sent_by_us', 'business').optional()
    })
};

const connectionIdParam = {
    [Segments.PARAMS]: Joi.object().keys({
        id: objectId.required()
    })
};

const listMessagesQuery = {
    [Segments.QUERY]: Joi.object().keys({
        chatJid: Joi.string().min(3).max(120).required(),
        limit: Joi.number().integer().min(1).max(200).optional().default(80),
        before: Joi.string().optional()
    })
};

const openChatBody = {
    [Segments.BODY]: Joi.object().keys({
        phone: Joi.string().min(8).max(32).required(),
        organizationId: objectId.optional()
    })
};

const sendMessageBody = {
    [Segments.BODY]: Joi.object()
        .keys({
            chatJid: Joi.string().optional().allow('', null),
            phone: Joi.string().optional().allow('', null),
            text: Joi.string().max(8000).required(),
            organizationId: objectId.optional()
        })
        .custom((v, helpers) => {
            const hasJid = v.chatJid && String(v.chatJid).trim().length >= 3;
            const hasPhone = v.phone && String(v.phone).replace(/\D/g, '').length >= 8;
            if (!hasJid && !hasPhone) {
                return helpers.error('any.custom', { message: 'Either chatJid or phone is required' });
            }
            return v;
        })
};

const updateLabelBody = {
    [Segments.BODY]: Joi.object().keys({
        label: Joi.string().max(120).optional().allow('')
    })
};

const messageIdParam = {
    [Segments.PARAMS]: Joi.object().keys({
        id: objectId.required()
    })
};

module.exports = {
    createConnection,
    connectionIdParam,
    listMessagesQuery,
    listChatsQuery,
    openChatBody,
    sendMessageBody,
    updateLabelBody,
    messageIdParam,
    whatsappSettingsBody,
    testSendBody,
    conversationLogQuery,
    patchOrganizationsBody
};
