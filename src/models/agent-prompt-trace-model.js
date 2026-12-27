const mongoose = require('mongoose');

/**
 * One row per user prompt: models used, chosen GET/catalog endpoint, and how routing decided it.
 * Complements AgentCommandLog (which keeps full prompts); this table is optimized for auditing and dashboards.
 */
const shortlistEntrySchema = new mongoose.Schema(
    {
        id: { type: String, trim: true },
        score: { type: Number }
    },
    { _id: false }
);

const agentPromptTraceSchema = new mongoose.Schema(
    {
        traceId: { type: String, trim: true, index: true },
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'AgentConversation',
            required: false,
            index: true
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: false,
            index: true
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: false,
            index: true
        },
        userPrompt: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000
        },
        currentPath: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ''
        },
        source: {
            type: String,
            enum: ['chat', 'chat_stream', 'confirm', 'whatsapp'],
            default: 'chat_stream'
        },
        streamProvider: { type: String, trim: true, default: '' },
        streamModel: { type: String, trim: true, default: '' },
        classifierProvider: { type: String, trim: true, default: '' },
        classifierModel: { type: String, trim: true, default: '' },
        configClassifierModel: { type: String, trim: true, default: '' },
        selectionStrategy: { type: String, trim: true, default: '' },
        keywordTopScore: { type: Number, default: 0 },
        keywordMinThreshold: { type: Number, default: 0 },
        shortlist: { type: [shortlistEntrySchema], default: [] },
        rerankSuggestedActionId: { type: String, trim: true, default: '' },
        rerankConfidence: { type: Number, default: null },
        rawClassifierActionId: { type: String, trim: true, default: '' },
        rawClassifierKind: { type: String, trim: true, default: '' },
        rawClassifierIntent: { type: String, trim: true, default: '' },
        actionIdCoerced: { type: Boolean, default: false },
        finalActionId: { type: String, trim: true, default: '' },
        catalogPathTemplate: { type: String, trim: true, default: '' },
        resolvedPath: { type: String, trim: true, default: '' },
        httpMethod: { type: String, trim: true, default: '' },
        queryArgs: { type: mongoose.Schema.Types.Mixed, default: {} },
        missingPathParams: { type: [String], default: [] },
        endpointInvoked: { type: Boolean, default: false },
        httpStatus: { type: Number, default: null },
        httpOk: { type: Boolean, default: null },
        commandKind: { type: String, trim: true, default: '' },
        intent: { type: String, trim: true, default: '' },
        confidence: { type: Number, default: null },
        requiresConfirmation: { type: Boolean, default: false },
        howEndpointWasChosen: { type: [String], default: [] },
        extra: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    { timestamps: true }
);

agentPromptTraceSchema.index({ organization: 1, createdAt: -1 });
agentPromptTraceSchema.index({ user: 1, createdAt: -1 });
agentPromptTraceSchema.index({ finalActionId: 1, createdAt: -1 });
agentPromptTraceSchema.index({ selectionStrategy: 1, createdAt: -1 });

module.exports = mongoose.model('AgentPromptTrace', agentPromptTraceSchema);
