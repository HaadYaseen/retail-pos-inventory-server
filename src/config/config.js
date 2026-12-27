function cleanEnvUrl(raw) {
    let s = String(raw || '').trim();
    if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
        s = s.slice(1, -1).trim();
    }
    return s.replace(/\/$/, '');
}

const config = {
    server: {
        mongoHost: process.env.MONGO_DB_HOST || '127.0.0.1',
        mongoPort: parseInt(process.env.MONGO_DB_PORT || '27017'),
        mongoDb: process.env.MONGO_DB,
        poolSize: process.env.MONGO_POOL_SIZE || '100',
        route: process.env.ROUTE || 'api',
        port: process.env.PORT || '4000',
        nodeEnv: process.env.NODE_ENV || 'dev',
        jwtSecretKey: process.env.JWT_SECRET,
        db: process.env.MONGO_DB || 'template',
        backendLink: cleanEnvUrl(process.env.BACKEND_LINK),
        /** Public HTTPS URL for WhatsApp PDF links (phones cannot open localhost). Falls back to backendLink. */
        publicApiBaseUrl: cleanEnvUrl(process.env.PUBLIC_API_BASE_URL || process.env.WHATSAPP_PUBLIC_BASE_URL),
        smtpMail: process.env.SMTP_MAIL || '',
        smtpPassword: process.env.SMTP_PASS || '',
        adminEmail: process.env.ADMIN_EMAIL || 'admin@gmail.com',
        adminPassword: process.env.ADMIN_PASSWORD || '12345678',
        adminName: process.env.ADMIN_NAME || 'Admin',
        adminPhoneNumber: process.env.ADMIN_PHONE || '03156036212',
        adminOtp: process.env.ADMIN_OTP || '123456',
        llmProvider: process.env.LLM_PROVIDER || 'google',
        llmFallbackProvider: process.env.LLM_FALLBACK_PROVIDER || 'openai',
        agentModelPrimary: process.env.AGENT_MODEL_PRIMARY || 'gemini-1.5-pro',
        agentModelFallback: process.env.AGENT_MODEL_FALLBACK || 'gpt-4o-mini',
        agentClassifierModel: process.env.AGENT_CLASSIFIER_MODEL || 'gemini-1.5-flash',
        googleApiKey: process.env.GOOGLE_API_KEY || '',
        openaiApiKey: process.env.OPENAI_API_KEY || '',
        ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
        ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:7b-instruct',
        /** LLM + internal catalog HTTP (e.g. GET /api/sale/all); raise if lists time out. */
        agentTimeoutMs: Number(process.env.AGENT_TIMEOUT_MS || 60000),
        agentMaxTokens: Number(process.env.AGENT_MAX_TOKENS || 1200),
        /** Prior user/assistant turns sent to classifier + stream prompts (plain text only). */
        agentHistoryMessageLimit: Number(process.env.AGENT_HISTORY_MESSAGE_LIMIT || 8),
        agentClassifierConfidenceThreshold: Number(process.env.AGENT_CLASSIFIER_CONFIDENCE_THRESHOLD || 0.8),
        agentMaxSteps: Number(process.env.AGENT_MAX_STEPS || 4),
        agentEnableFallback: String(process.env.AGENT_ENABLE_FALLBACK || 'true') === 'true',
        agentDailyBudgetUsd: Number(process.env.AGENT_DAILY_BUDGET_USD || 2),
        agentRequestsPerMinute: Number(process.env.AGENT_REQUESTS_PER_MINUTE || 20),
        agentInternalHttpBaseUrl: (process.env.AGENT_INTERNAL_HTTP_BASE_URL || '').replace(/\/$/, ''),
        agentActionShortlistSize: Number(process.env.AGENT_ACTION_SHORTLIST_SIZE || 12),
        agentKeywordMinScore: Number(process.env.AGENT_KEYWORD_MIN_SCORE || 2),
        agentClarifyConfidence: Number(process.env.AGENT_CLARIFY_CONFIDENCE || 0.42),
        /** When true, inbound WhatsApp text (non-test) triggers the same agent pipeline as web chat and replies on the thread. */
        agentWhatsappEnabled: String(process.env.AGENT_WHATSAPP_ENABLED || 'true') === 'true',
        /**
         * When true, sends a short "please wait" WhatsApp message before the agent runs (extra round-trip; slower).
         * Default false: show typing + only the final reply (feels faster).
         */
        agentWhatsappSendAck: String(process.env.AGENT_WHATSAPP_SEND_ACK || 'false') === 'true',
        /**
         * WhatsApp history sync behavior on (re)connect:
         * true  => process historical/missed backlog from WhatsApp
         * false => process only near-real-time messages after socket start
         */
        syncAllWhatsAppMessages: String(process.env.SYNC_ALL_WHATSAPP_MESSAGES || 'true') === 'true',
        whatsappAuthBaseDir: process.env.WHATSAPP_AUTH_DIR || 'data/whatsapp-auth',
        whatsappMediaDir: process.env.WHATSAPP_MEDIA_DIR || 'data/whatsapp-media',
        /** Optional 64-char hex or passphrase for AES-256-GCM on Baileys keys in Mongo; falls back to scrypt(JWT secret). */
        whatsappAuthEncryptionKey: process.env.WHATSAPP_AUTH_ENCRYPTION_KEY || ''
    }
};

module.exports = config;
