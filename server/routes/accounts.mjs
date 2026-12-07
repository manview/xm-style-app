import {
  getDb,
  uid,
  ensureUserTradingAccounts,
  createNotification
} from '../db.mjs';

const ALLOWED_LEVERAGES = [50, 100, 200, 500, 888, 1000];
const ALLOWED_TIERS = ['Standard', 'Ultra Low', 'Shares', 'Zero'];

function mapTradingAccount(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    accountNumber: row.account_number,
    accountType: row.account_type,
    platform: row.platform,
    tier: row.tier,
    currency: row.currency,
    leverage: row.leverage,
    serverName: row.server_name,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at
  };
}

export async function handleAccountRoutes(
  req,
  res,
  { pathname, method, sendJson, readJsonBody, authenticateRequest }
) {
  if (!pathname.startsWith('/api/accounts')) return false;

  const user = authenticateRequest(req);
  if (!user) {
    sendJson(res, 401, { error: 'Unauthorized' });
    return true;
  }

  const db = getDb();

  if (method === 'GET' && pathname === '/api/accounts') {
    const rows = ensureUserTradingAccounts(user.id);
    sendJson(res, 200, { accounts: rows.map(mapTradingAccount) });
    return true;
  }

  if (method === 'POST' && pathname === '/api/accounts') {
    const body = await readJsonBody(req);
    const accountType = body.accountType === 'live' ? 'live' : 'demo';
    const tier = ALLOWED_TIERS.includes(body.tier) ? body.tier : 'Standard';
    const leverage = ALLOWED_LEVERAGES.includes(Number(body.leverage)) ? Number(body.leverage) : 500;
    const currency = ['USD', 'EUR', 'GBP'].includes(String(body.currency || '').toUpperCase())
      ? String(body.currency).toUpperCase()
      : 'USD';

    const countRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM trading_accounts WHERE user_id = ?')
      .get(user.id);
    if ((countRow?.cnt || 0) >= 8) {
      sendJson(res, 400, { error: 'Maximum 8 trading accounts allowed per profile' });
      return true;
    }

    const id = uid('acc');
    const accountNumber = String(10000000 + Math.floor(Math.random() * 89999999));
    const serverName = accountType === 'demo' ? 'AureliaFx-MT5 Demo' : 'AureliaFx-MT5 4';
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO trading_accounts (
        id, user_id, account_number, account_type, platform, tier, currency, leverage, server_name, is_active, created_at
      ) VALUES (?, ?, ?, ?, 'MT5', ?, ?, ?, ?, 0, ?)
    `).run(id, user.id, accountNumber, accountType, tier, currency, leverage, serverName, createdAt);

    createNotification(
      user.id,
      'New Trading Account Opened',
      `MT5 ${accountType.toUpperCase()} (${tier}, 1:${leverage}) #${accountNumber} is ready.`,
      'ACCOUNT'
    );

    const row = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(id);
    sendJson(res, 201, { account: mapTradingAccount(row) });
    return true;
  }

  const levMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/leverage$/);
  if (method === 'PATCH' && levMatch) {
    const accId = levMatch[1];
    const body = await readJsonBody(req);
    const leverage = Number(body.leverage);
    if (!ALLOWED_LEVERAGES.includes(leverage)) {
      sendJson(res, 400, { error: `Leverage must be one of: ${ALLOWED_LEVERAGES.join(', ')}` });
      return true;
    }
    const row = db
      .prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?')
      .get(accId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Trading account not found' });
      return true;
    }
    db.prepare('UPDATE trading_accounts SET leverage = ? WHERE id = ?').run(leverage, accId);
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    sendJson(res, 200, { account: mapTradingAccount(updated) });
    return true;
  }

  const actMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/activate$/);
  if (method === 'POST' && actMatch) {
    const accId = actMatch[1];
    const row = db
      .prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?')
      .get(accId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Trading account not found' });
      return true;
    }
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE trading_accounts SET is_active = 0 WHERE user_id = ?').run(user.id);
      db.prepare('UPDATE trading_accounts SET is_active = 1 WHERE id = ?').run(accId);
      db.prepare('UPDATE users SET active_account = ? WHERE id = ?').run(row.account_type, user.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    sendJson(res, 200, { account: mapTradingAccount(updated), activeAccount: row.account_type });
    return true;
  }

  return false;
}
