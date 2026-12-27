const { Joi, Segments } = require('celebrate');
const { GET_ACTION_CATALOG } = require('../config/agent-get-action-catalog');

const getActionIds = GET_ACTION_CATALOG.map((action) => action.id);

const commandEnvelopeSchema = Joi.object({
    kind: Joi.string().valid('frontend', 'backend', 'clarify').required(),
    intent: Joi.string().required(),
    payload: Joi.object({
        actionId: Joi.string()
            .valid(...getActionIds)
            .optional(),
        args: Joi.object().unknown(true).optional()
    })
        .unknown(true)
        .required(),
    requiresConfirmation: Joi.boolean().required(),
    confidence: Joi.number().min(0).max(1).required()
});

const chat = {
    [Segments.BODY]: Joi.object().keys({
        message: Joi.string().trim().min(1).max(500).required().messages({
            'any.required': 'Message is required'
        }),
        currentPath: Joi.string().trim().max(300).optional().allow(''),
        conversationId: Joi.string().hex().length(24).optional()
    })
};

const createConversation = {
    [Segments.BODY]: Joi.object().keys({
        title: Joi.string().trim().max(120).optional().allow('')
    })
};

const conversationParams = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required()
    })
};

const updateConversationUiState = {
    [Segments.PARAMS]: Joi.object().keys({
        id: Joi.string().hex().length(24).required()
    }),
    [Segments.BODY]: Joi.object().keys({
        embeddedPath: Joi.string().trim().max(500).optional().allow(''),
        embeddedFilters: Joi.object().unknown(true).optional()
    })
};

const confirm = {
    [Segments.BODY]: Joi.object().keys({
        command: commandEnvelopeSchema.required(),
        context: Joi.object().unknown(true).optional()
    })
};

module.exports = {
    createConversation,
    conversationParams,
    updateConversationUiState,
    chat,
    confirm
};
