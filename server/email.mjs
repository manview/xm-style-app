import { getDb, uid } from './db.mjs';

export function getEmailConfig() {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM system_settings WHERE key LIKE 'email_%'").all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    provider: (map.email_provider || process.env.EMAIL_PROVIDER || 'resend').toLowerCase(),
    apiKey: map.email_api_key || process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || '',
    fromEmail: map.email_from || process.env.EMAIL_FROM || 'noreply@aureliafx.com',
    fromName: map.email_from_name || process.env.EMAIL_FROM_NAME || 'Aurelia Fx',
    appUrl: map.email_app_url || process.env.APP_URL || 'https://aureliafx.up.railway.app'
  };
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapBrandedHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#111827;border:1px solid #1f2937;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="padding:20px 24px;background:linear-gradient(135deg,#0f172a,#1e293b);border-bottom:1px solid #1f2937;">
            <div style="font-size:20px;font-weight:800;letter-spacing:0.4px;color:#ffffff;">Aurelia <span style="color:#2fbd85;">Fx</span></div>
            <div style="font-size:12px;color:#94a3b8;margin-top:4px;">${esc(title)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px;font-size:14px;line-height:1.6;color:#cbd5e1;">
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px;background:#0f172a;border-top:1px solid #1f2937;font-size:11.5px;color:#64748b;text-align:center;">
            Aurelia Fx Trading Platform • Automated Notification<br/>
            If you did not authorize this activity, please contact Support immediately.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function kvTable(rows) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#0f172a;border:1px solid #1e293b;border-radius:10px;overflow:hidden;">
    ${rows
      .map(
        ([k, v]) => `<tr>
          <td style="padding:10px 14px;font-size:12.5px;color:#94a3b8;border-bottom:1px solid #1e293b;">${esc(k)}</td>
          <td style="padding:10px 14px;font-size:13px;font-weight:700;color:#f8fafc;text-align:right;border-bottom:1px solid #1e293b;">${esc(v)}</td>
        </tr>`
      )
      .join('')}
  </table>`;
}

function logEmailAttempt({ to, subject, template, status, provider, error = '' }) {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO email_logs (id, to_email, subject, template, status, provider, error, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uid('eml'), String(to || ''), String(subject || ''), String(template || 'GENERAL'), status, provider || '', String(error || '').slice(0, 400), new Date().toISOString());
  } catch {
    // non-fatal
  }
}

export async function sendTransactionalEmail({ to, subject, template = 'GENERAL', html, text = '' }) {
  if (!to) return { ok: false, status: 'SKIPPED_NO_EMAIL' };
  const cfg = getEmailConfig();
  const fullHtml = wrapBrandedHtml(subject, html);

  if (!cfg.apiKey) {
    logEmailAttempt({ to, subject, template, status: 'QUEUED_NO_PROVIDER', provider: cfg.provider, error: 'Email API key not configured in Admin → Email & SMTP' });
    return { ok: false, status: 'QUEUED_NO_PROVIDER' };
  }

  try {
    let res;
    if (cfg.provider === 'brevo') {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': cfg.apiKey
        },
        body: JSON.stringify({
          sender: { name: cfg.fromName, email: cfg.fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: fullHtml,
          textContent: text || subject
        }),
        signal: AbortSignal.timeout(8000)
      });
    } else {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`
        },
        body: JSON.stringify({
          from: `${cfg.fromName} <${cfg.fromEmail}>`,
          to: [to],
          subject,
          html: fullHtml,
          text: text || subject
        }),
        signal: AbortSignal.timeout(8000)
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => `HTTP ${res.status}`);
      logEmailAttempt({ to, subject, template, status: 'FAILED', provider: cfg.provider, error: errText });
      return { ok: false, status: 'FAILED', error: errText };
    }

    logEmailAttempt({ to, subject, template, status: 'SENT', provider: cfg.provider });
    return { ok: true, status: 'SENT' };
  } catch (err) {
    logEmailAttempt({ to, subject, template, status: 'FAILED', provider: cfg.provider, error: err?.message || 'Network error' });
    return { ok: false, status: 'FAILED', error: err?.message };
  }
}

export function getUserByIdForEmail(userId) {
  try {
    const db = getDb();
    return db.prepare('SELECT id, email, full_name FROM users WHERE id = ?').get(userId);
  } catch {
    return null;
  }
}

export function sendWelcomeEmail(user) {
  if (!user?.email) return;
  const cfg = getEmailConfig();
  return sendTransactionalEmail({
    to: user.email,
    subject: 'Welcome to Aurelia Fx — Account Created',
    template: 'ACC_CREATED',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Your <strong>Aurelia Fx</strong> trading profile has been successfully created.</p>
      ${kvTable([
        ['Account Email', user.email],
        ['Status', 'Active'],
        ['Portal URL', cfg.appUrl]
      ])}
      <p>You can now open Demo &amp; Real MT5 accounts, fund your wallet, and start trading.</p>
    `
  });
}

export function sendMt5AccountCreatedEmail(user, acc) {
  if (!user?.email || !acc) return;
  return sendTransactionalEmail({
    to: user.email,
    subject: `MT5 ${String(acc.accountType || '').toUpperCase()} Login Details — #${acc.accountNumber}`,
    template: 'MT5_LOGIN_DETAILS',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Your new MetaTrader 5 account is ready. Please save your login credentials below:</p>
      ${kvTable([
        ['Account Type', `${String(acc.accountType || '').toUpperCase()} (${acc.tier})`],
        ['MT5 Server', acc.serverName],
        ['MT5 Login ID', `#${acc.accountNumber}`],
        ['Master Password', acc.masterPassword || '—'],
        ['Investor (Read-Only)', acc.investorPassword || '—'],
        ['Leverage', `1:${acc.leverage}`],
        ['Currency', acc.currency || 'USD']
      ])}
      <p style="font-size:12.5px;color:#94a3b8;">Keep your Master Password private. Use the Investor Password for read-only sharing.</p>
    `
  });
}

export function sendAccountFrozenEmail(user, isFrozen, reason = '') {
  if (!user?.email) return;
  return sendTransactionalEmail({
    to: user.email,
    subject: isFrozen ? 'Important: Your Aurelia Fx Account Has Been Frozen' : 'Your Aurelia Fx Account Is Now Active',
    template: isFrozen ? 'ACCOUNT_FROZEN' : 'ACCOUNT_UNFROZEN',
    html: isFrozen
      ? `
        <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
        <p>Your Aurelia Fx account has been temporarily <strong style="color:#ef4444;">FROZEN</strong> by compliance/administration.</p>
        ${kvTable([
          ['Account Email', user.email],
          ['Status', 'FROZEN'],
          ['Reason', reason || 'Security / Compliance Review']
        ])}
        <p>Please contact Support to resolve this restriction.</p>
      `
      : `
        <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
        <p>Good news! Your Aurelia Fx account has been <strong style="color:#2fbd85;">REACTIVATED</strong> and is ready for trading.</p>
      `
  });
}

export function sendPasswordResetLinkEmail(user, resetUrl) {
  if (!user?.email) return;
  return sendTransactionalEmail({
    to: user.email,
    subject: 'Aurelia Fx — Password Reset Request',
    template: 'PASSWORD_RESET_LINK',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>We received a request to reset your Aurelia Fx account password. Click the button below within 30 minutes:</p>
      <p style="text-align:center;margin:22px 0;">
        <a href="${esc(resetUrl)}" style="display:inline-block;padding:12px 24px;background:#2f7df6;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Reset Password</a>
      </p>
      <p style="font-size:12px;color:#94a3b8;">Or copy this link: ${esc(resetUrl)}</p>
    `
  });
}

export function sendMt5PasswordChangedEmail(user, acc, passwordKind = 'Master Password') {
  if (!user?.email || !acc) return;
  return sendTransactionalEmail({
    to: user.email,
    subject: `MT5 ${passwordKind} Updated — #${acc.accountNumber}`,
    template: 'MT5_PASSWORD_CHANGED',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Your MetaTrader 5 <strong>${esc(passwordKind)}</strong> has been updated.</p>
      ${kvTable([
        ['MT5 Login ID', `#${acc.accountNumber}`],
        ['MT5 Server', acc.serverName],
        ['Updated Credential', passwordKind]
      ])}
    `
  });
}

export function sendKycStatusEmail(user, status, doc = {}) {
  if (!user?.email) return;
  const verified = String(status).toUpperCase() === 'VERIFIED';
  return sendTransactionalEmail({
    to: user.email,
    subject: verified ? 'KYC Verified — Full Access Unlocked' : 'KYC Verification Update — Action Required',
    template: verified ? 'KYC_VERIFIED' : 'KYC_REJECTED',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Your KYC document verification status is now: <strong style="color:${verified ? '#2fbd85' : '#ef4444'};">${esc(status)}</strong>.</p>
      ${kvTable([
        ['Document Type', doc.doc_type || doc.docType || 'ID'],
        ['Document Number', doc.doc_number || doc.docNumber || '—'],
        ['Status', status]
      ])}
      <p>${verified ? 'You now have full access to Live deposits, withdrawals, and all trading features.' : 'Please re-submit a clear, valid identity document in Profile → KYC Verification.'}</p>
    `
  });
}

export function sendDepositBillEmail(user, tx, status = 'PENDING', bonusAmount = 0) {
  if (!user?.email || !tx) return;
  const st = String(status).toUpperCase();
  const subj = st === 'SUCCESS'
    ? `Deposit Receipt (Confirmed) — $${Number(tx.amount).toFixed(2)}`
    : st === 'REJECTED'
      ? `Deposit Rejected — $${Number(tx.amount).toFixed(2)}`
      : `Deposit Processing Bill — $${Number(tx.amount).toFixed(2)}`;
  const rows = [
    ['Transaction Type', 'DEPOSIT'],
    ['Amount', `$${Number(tx.amount).toFixed(2)} USD`],
    ['Method', tx.method || '—'],
    ['Reference ID', tx.referenceId || tx.reference_id || tx.id],
    ['Status', st]
  ];
  if (bonusAmount > 0) {
    rows.push(['50% Deposit Bonus (Credit)', `+$${Number(bonusAmount).toFixed(2)} USD`]);
  }
  return sendTransactionalEmail({
    to: user.email,
    subject: subj,
    template: 'DEPOSIT_BILL',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Here is your Aurelia Fx deposit transaction bill:</p>
      ${kvTable(rows)}
    `
  });
}

export function sendWithdrawalBillEmail(user, tx, status = 'PENDING') {
  if (!user?.email || !tx) return;
  const st = String(status).toUpperCase();
  const subj = st === 'SUCCESS'
    ? `Withdrawal Receipt (Paid) — $${Number(tx.amount).toFixed(2)}`
    : st === 'REJECTED'
      ? `Withdrawal Rejected (Refunded) — $${Number(tx.amount).toFixed(2)}`
      : `Withdrawal Request Bill (Processing) — $${Number(tx.amount).toFixed(2)}`;
  return sendTransactionalEmail({
    to: user.email,
    subject: subj,
    template: 'WITHDRAWAL_BILL',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Here is your Aurelia Fx withdrawal transaction bill:</p>
      ${kvTable([
        ['Transaction Type', 'WITHDRAWAL'],
        ['Amount', `$${Number(tx.amount).toFixed(2)} USD`],
        ['Method', tx.method || '—'],
        ['Reference ID', tx.referenceId || tx.reference_id || tx.id],
        ['Status', st]
      ])}
    `
  });
}

export function sendInternalTransferBillEmail(user, { fromLabel, toLabel, amount, referenceId }) {
  if (!user?.email) return;
  return sendTransactionalEmail({
    to: user.email,
    subject: `Internal Transfer Receipt — $${Number(amount).toFixed(2)}`,
    template: 'INTERNAL_TRANSFER_BILL',
    html: `
      <p>Hi <strong>${esc(user.fullName || user.full_name || 'Trader')}</strong>,</p>
      <p>Your internal transfer has been completed:</p>
      ${kvTable([
        ['Transaction Type', 'INTERNAL TRANSFER'],
        ['From Account', fromLabel],
        ['To Account', toLabel],
        ['Amount', `$${Number(amount).toFixed(2)} USD`],
        ['Reference ID', referenceId],
        ['Status', 'COMPLETED']
      ])}
    `
  });
}
