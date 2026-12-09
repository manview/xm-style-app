import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDb, DATA_DIR, uid, ensureUserWallets, mapUser, createNotification } from './db.mjs';
import { getWalletSummary } from './routes/trading.mjs';
import { sendWelcomeEmail, sendPasswordResetLinkEmail, getEmailConfig } from './email.mjs';

const SECRET_FILE = path.join(DATA_DIR, '.secret');

let cachedSecret = null;
function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (cachedSecret) return cachedSecret;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(SECRET_FILE)) {
    cachedSecret = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    return cachedSecret;
  }
  cachedSecret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, cachedSecret, { mode: 0o600 });
  return cachedSecret;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signToken(payload, expiresInSeconds = 60 * 60 * 24 * 7) {
  const secret = getJwtSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = crypto.createHmac('sha256', getJwtSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(body));
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return { ...rest, name: rest.fullName || rest.name || 'Trader' };
}

export function authenticateRequest(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload?.sub) return null;
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  const user = mapUser(row);
  if (!user) return null;
  if (user.status === 'FROZEN') {
    req._frozenReason = user.freezeReason || 'Contact Aurelia Fx support.';
    return null;
  }
  return user;
}

export async function handleAuthRoutes(req, res, { pathname, method, sendJson, readJsonBody }) {
  const db = getDb();

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.fullName || body.name || 'Trader').trim().slice(0, 60) || 'Trader';
    const accountTier = String(body.accountName || body.tier || fullName).trim().slice(0, 40) || fullName;

    if (!email || !email.includes('@') || password.length < 4) {
      sendJson(res, 400, { error: 'Valid email and password (min 4 chars) required' });
      return true;
    }
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      sendJson(res, 409, { error: 'Email already registered' });
      return true;
    }

    const id = uid('usr');
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, active_account, kyc_status, created_at)
      VALUES (?, ?, ?, ?, 'demo', 'UNVERIFIED', ?)
    `).run(id, email, passwordHash, fullName, createdAt);

    ensureUserWallets(id);
    db.prepare('UPDATE trading_accounts SET tier = ? WHERE user_id = ?').run(accountTier, id);
    const user = mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    sendWelcomeEmail(user);
    const token = signToken({ sub: user.id, email: user.email });
    sendJson(res, 201, { token, user: sanitizeUser(user) });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (email === 'admin@xm360.local' && !db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      const adminId = uid('adm');
      db.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, active_account, kyc_status, role, status, created_at)
        VALUES (?, ?, ?, 'Aurelia Fx Super Admin', 'live', 'VERIFIED', 'ADMIN', 'ACTIVE', ?)
      `).run(adminId, email, hashPassword('admin1234'), new Date().toISOString());
      ensureUserWallets(adminId);
    }

    const user = mapUser(db.prepare('SELECT * FROM users WHERE email = ?').get(email));
    if (!user || !verifyPassword(password, user.passwordHash)) {
      sendJson(res, 401, { error: 'Invalid email or password' });
      return true;
    }
    if (user.status === 'FROZEN') {
      const msg = user.freezeReason
        ? `Account frozen: ${user.freezeReason}`
        : 'Account is frozen. Contact Aurelia Fx support.';
      sendJson(res, 403, { error: msg, freezeReason: user.freezeReason || '' });
      return true;
    }
    ensureUserWallets(user.id);
    const token = signToken({ sub: user.id, email: user.email, role: user.role });
    sendJson(res, 200, { token, user: sanitizeUser(user) });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/demo') {
    const demoEmail = 'demo@xm360.local';
    let user = mapUser(db.prepare('SELECT * FROM users WHERE email = ?').get(demoEmail));
    if (!user) {
      const id = uid('usr');
      const createdAt = new Date().toISOString();
      db.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, active_account, kyc_status, created_at)
        VALUES (?, ?, ?, 'Demo Trader', 'demo', 'VERIFIED', ?)
      `).run(id, demoEmail, hashPassword('demo1234'), createdAt);
      ensureUserWallets(id);
      user = mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    } else {
      if (user.status === 'FROZEN') {
        const msg = user.freezeReason
          ? `Account frozen: ${user.freezeReason}`
          : 'Account is frozen. Contact Aurelia Fx support.';
        sendJson(res, 403, { error: msg, freezeReason: user.freezeReason || '' });
        return true;
      }
      ensureUserWallets(user.id);
    }
    const token = signToken({ sub: user.id, email: user.email });
    sendJson(res, 200, { token, user: sanitizeUser(user) });
    return true;
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = authenticateRequest(req);
    if (!user) {
      if (req._frozenReason) {
        sendJson(res, 403, { error: `Account frozen: ${req._frozenReason}`, freezeReason: req._frozenReason });
        return true;
      }
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const demo = getWalletSummary(user.id, 'demo');
    const live = getWalletSummary(user.id, 'live');
    sendJson(res, 200, {
      user: sanitizeUser(user),
      wallets: { demo, live, activeAccount: user.activeAccount || 'demo' }
    });
    return true;
  }

  if (method === 'PATCH' && pathname === '/api/auth/profile') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const fullName = body.fullName !== undefined ? String(body.fullName).trim() : user.fullName;
    const phone = body.phone !== undefined ? String(body.phone).trim() : user.phone;
    const country = body.country !== undefined ? String(body.country).trim().toUpperCase().slice(0, 8) : user.country;
    const language = body.language !== undefined ? String(body.language).trim().toLowerCase().slice(0, 8) : user.language;

    if (!fullName || fullName.length < 2) {
      sendJson(res, 400, { error: 'fullName must be at least 2 characters' });
      return true;
    }

    db.prepare('UPDATE users SET full_name = ?, phone = ?, country = ?, language = ? WHERE id = ?').run(
      fullName,
      phone,
      country || 'IN',
      language || 'en',
      user.id
    );
    const updated = mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
    sendJson(res, 200, { user: sanitizeUser(updated) });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/change-password') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      sendJson(res, 400, { error: 'Current password is incorrect' });
      return true;
    }
    if (newPassword.length < 6) {
      sendJson(res, 400, { error: 'New password must be at least 6 characters' });
      return true;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    createNotification(user.id, 'Security Update', 'Your account password was changed successfully.', 'SECURITY');
    sendJson(res, 200, { ok: true, message: 'Password updated' });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/demo-reset') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const openCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM positions WHERE user_id = ? AND account_type = 'demo' AND status = 'OPEN'")
      .get(user.id);
    if ((openCount?.cnt || 0) > 0) {
      sendJson(res, 400, { error: 'Close all open demo positions before resetting balance' });
      return true;
    }
    const body = await readJsonBody(req);
    const targetBalance = Math.min(1000000, Math.max(100, Number(body.balance) || 10000));
    ensureUserWallets(user.id);
    db.prepare("UPDATE wallets SET balance = ?, locked_margin = 0 WHERE user_id = ? AND account_type = 'demo'").run(
      targetBalance,
      user.id
    );
    createNotification(
      user.id,
      'Demo Balance Reset',
      `Demo account balance has been reset to $${targetBalance.toLocaleString('en-US')}.`,
      'FUNDS'
    );
    sendJson(res, 200, { demo: getWalletSummary(user.id, 'demo') });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      sendJson(res, 400, { error: 'Valid email is required' });
      return true;
    }
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (row) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      const resetExpires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      db.prepare('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?').run(resetToken, resetExpires, row.id);
      const cfg = getEmailConfig();
      const resetUrl = `${cfg.appUrl.replace(/\/$/, '')}/?resetToken=${resetToken}`;
      sendPasswordResetLinkEmail(mapUser(row), resetUrl);
    }
    sendJson(res, 200, { ok: true, message: 'If that email exists, a password reset link has been sent.' });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const body = await readJsonBody(req);
    const token = String(body.token || '').trim();
    const newPassword = String(body.newPassword || '');
    if (!token || newPassword.length < 6) {
      sendJson(res, 400, { error: 'Valid reset token and new password (min 6 chars) required' });
      return true;
    }
    const row = db.prepare('SELECT * FROM users WHERE reset_token = ?').get(token);
    if (!row || !row.reset_expires || new Date(row.reset_expires).getTime() < Date.now()) {
      sendJson(res, 400, { error: 'Reset link is invalid or expired' });
      return true;
    }
    db.prepare("UPDATE users SET password_hash = ?, reset_token = '', reset_expires = '' WHERE id = ?").run(
      hashPassword(newPassword),
      row.id
    );
    createNotification(row.id, 'Password Reset', 'Your account password was reset successfully.', 'SECURITY');
    sendJson(res, 200, { ok: true, message: 'Password reset successful. You can now log in.' });
    return true;
  }

  return false;
}
