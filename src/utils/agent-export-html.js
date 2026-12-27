const renderExpiredExportHtml = ({ expiredAt }) => {
    const when = expiredAt ? new Date(expiredAt).toLocaleString() : '';
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Link expired</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: linear-gradient(145deg, #f0fdf4 0%, #ecfdf5 40%, #f8fafc 100%);
      color: #111827;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      max-width: 420px;
      width: 100%;
      background: #fff;
      border-radius: 16px;
      box-shadow: 0 10px 40px rgba(15, 118, 110, 0.12);
      padding: 32px 28px;
      text-align: center;
      border: 1px solid #d1fae5;
    }
    .icon {
      width: 64px;
      height: 64px;
      margin: 0 auto 20px;
      border-radius: 50%;
      background: #fef3c7;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
    }
    h1 { font-size: 1.35rem; margin: 0 0 12px; color: #0f766e; }
    p { margin: 0 0 10px; line-height: 1.55; color: #4b5563; font-size: 0.95rem; }
    .muted { font-size: 0.85rem; color: #6b7280; margin-top: 16px; }
    .urdu { direction: rtl; font-size: 0.95rem; color: #374151; margin-top: 20px; padding-top: 16px; border-top: 1px solid #e5e7eb; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">⏱</div>
    <h1>This download link has expired</h1>
    <p>For your security, PDF report links are only valid for <strong>1 hour</strong> after they are sent.</p>
    ${when ? `<p class="muted">Expired at: ${when}</p>` : ''}
    <p class="muted">Send your question again in WhatsApp to receive a new link.</p>
    <p class="urdu">یہ ڈاؤن لوڈ لنک ختم ہو چکا ہے۔ نیا PDF حاصل کرنے کے لیے WhatsApp میں دوبارہ سوال بھیجیں۔</p>
  </div>
</body>
</html>`;
};

const renderDownloadExportHtml = ({ title, downloadUrl, expiresAt }) => {
    const exp = expiresAt ? new Date(expiresAt).toLocaleString() : '';
    const safeTitle = String(title || 'Report').replace(/</g, '&lt;');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} — PDF</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #f0fdf4;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      color: #111827;
    }
    .card {
      max-width: 420px;
      width: 100%;
      background: #fff;
      border-radius: 16px;
      box-shadow: 0 8px 30px rgba(15, 118, 110, 0.15);
      padding: 32px 24px;
      text-align: center;
      border: 1px solid #a7f3d0;
    }
    h1 { font-size: 1.25rem; color: #0f766e; margin: 0 0 8px; }
    p { color: #4b5563; line-height: 1.5; font-size: 0.95rem; }
    .btn {
      display: inline-block;
      margin-top: 20px;
      padding: 14px 28px;
      background: #0f766e;
      color: #fff !important;
      text-decoration: none;
      border-radius: 10px;
      font-weight: 600;
      font-size: 1rem;
    }
    .btn:hover { background: #0d9488; }
    .muted { font-size: 0.8rem; color: #6b7280; margin-top: 16px; }
    .spin { margin-top: 16px; font-size: 0.85rem; color: #6b7280; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>Your PDF report is ready.</p>
    <a class="btn" href="${downloadUrl}">Download PDF</a>
    <p class="spin">If download does not start automatically, tap the button above.</p>
    ${exp ? `<p class="muted">Link expires: ${exp}</p>` : ''}
  </div>
  <script>
    setTimeout(function () {
      window.location.href = ${JSON.stringify(downloadUrl)};
    }, 600);
  </script>
</body>
</html>`;
};

module.exports = {
    renderExpiredExportHtml,
    renderDownloadExportHtml
};
