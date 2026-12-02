// Branded HTML wrapper for the "Wishes" greeting emails (client request,
// 2026-12). Separate from bookingEmailTemplates.js — that one's shape
// (greetingName + a details table) doesn't fit a single free-form blessing
// message, and this is the first template to actually embed the logo as an
// image rather than just the brand name as text.
//
// LOGO_URL points at a real PNG (frontend/public/images/damma-logo-email.png,
// 300x128) added specifically for this — the site's existing "logo" files
// (Damma-Senasanaya-Logo.png/.jpg) are actually WebP bytes under a
// misleading extension (confirmed by inspecting their raw header bytes).
// Browsers content-sniff and render them fine, which is why they work on
// the site itself, but several email clients (notably desktop Outlook)
// don't support WebP and trust the declared type instead of sniffing, so
// reusing those files here would show a broken-image icon for some
// recipients. This file must be deployed (part of the frontend's static
// assets) before its URL actually resolves.
const BRAND_NAME = 'Dhammahadaya Senasanaya';
const LOGO_URL = 'https://www.dhammahadaya.net/images/damma-logo-email.png';
const COLOR_ACCENT = '#fda042'; // --color-primary
const COLOR_INK = '#45311c'; // --color-text-accent / --color-ink
const COLOR_MUTED = '#7a6852'; // --color-text-muted
const COLOR_BORDER = '#f0d9bd'; // --color-border
const COLOR_BG = '#fffaf3'; // --color-background
// Same Sinhala-capable font stack as bookingEmailTemplates.js, for the
// same reason — plain Arial/sans-serif renders Sinhala as tofu boxes on
// clients that don't have a Sinhala font installed.
const FONT_STACK = "'Noto Sans Sinhala', 'Iskoola Pota', Arial, sans-serif";

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// The blessing text is plain multi-line text with blank lines between
// paragraphs (see AdminGreetingsPage.jsx's buildMessageLines) — split on
// blank lines for paragraph spacing, keep single newlines within a
// paragraph as <br> so the line breaks match what's in the saved text.
function messageToHtml(messageText) {
  return messageText
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="font-size:15px; line-height:1.7; margin:0 0 14px;">${escapeHtml(block).replace(/\n/g, '<br>')}</p>`
    )
    .join('');
}

function buildGreetingEmailHtml({ subject, messageText }) {
  return `<!doctype html>
<html lang="si">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0; padding:0; background:${COLOR_BG}; font-family:${FONT_STACK};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR_BG}; padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid ${COLOR_BORDER};">
          <tr>
            <td style="background:${COLOR_ACCENT}; padding:24px 28px; text-align:center;">
              <img src="${LOGO_URL}" alt="${escapeHtml(BRAND_NAME)}" width="150" height="64" style="display:block; margin:0 auto 10px; max-width:150px; height:auto; border:0;">
              <span style="font-size:17px; font-weight:700; color:${COLOR_INK}; font-family:${FONT_STACK};">${escapeHtml(BRAND_NAME)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px; color:${COLOR_INK}; font-family:${FONT_STACK};">
              ${messageToHtml(messageText)}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px; border-top:1px solid ${COLOR_BORDER}; font-size:12px; color:${COLOR_MUTED}; font-family:${FONT_STACK};">
              This is an automated message from ${escapeHtml(BRAND_NAME)}. Please do not reply directly to this email.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

module.exports = { buildGreetingEmailHtml };
