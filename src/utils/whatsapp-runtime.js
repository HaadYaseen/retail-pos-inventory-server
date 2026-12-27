/**
 * WhatsApp/Baileys needs long-lived sockets and ESM — not supported on Vercel serverless.
 * VPS / local Node keeps WhatsApp enabled unless DISABLE_WHATSAPP=true.
 */
function isVercelRuntime() {
    return Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
}

function isWhatsAppRuntimeEnabled() {
    if (process.env.DISABLE_WHATSAPP === 'true') {
        return false;
    }
    if (isVercelRuntime()) {
        return false;
    }
    return true;
}

module.exports = {
    isVercelRuntime,
    isWhatsAppRuntimeEnabled
};
