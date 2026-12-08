import {
  getDb,
  uid,
  ensureUserTradingAccounts,
  createNotification,
  randMt5Password,
  getMt5Config
} from '../db.mjs';
import {
  sendMt5AccountCreatedEmail,
  sendMt5PasswordChangedEmail,
  sendInternalTransferBillEmail
} from '../email.mjs';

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
    masterPassword: row.master_password || '',
    investorPassword: row.investor_password || '',
    mt5BridgeId: row.mt5_bridge_id || '',
    balance: Number(row.balance ?? 0),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at
  };
}

async function provisionViaBridge(cfg, payload) {
  if (!cfg.bridgeUrl) return null;
  try {
    const url = `${cfg.bridgeUrl.replace(/\/$/, '')}/accounts`;
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.bridgeToken) headers.Authorization = `Bearer ${cfg.bridgeToken}`;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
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
    const customName = typeof body.name === 'string' ? body.name.trim().slice(0, 32) : '';
    const tier = customName || (ALLOWED_TIERS.includes(body.tier) ? body.tier : 'Standard');
    const leverage = ALLOWED_LEVERAGES.includes(Number(body.leverage)) ? Number(body.leverage) : 500;
    const currency = ['USD', 'EUR', 'GBP'].includes(String(body.currency || '').toUpperCase())
      ? String(body.currency).toUpperCase()
      : 'USD';
    const initialBalance = accountType === 'demo'
      ? Math.max(0, Math.min(1000000, Number(body.initialBalance ?? 10000) || 10000))
      : 0;

    const countRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM trading_accounts WHERE user_id = ?')
      .get(user.id);
    if ((countRow?.cnt || 0) >= 8) {
      sendJson(res, 400, { error: 'Maximum 8 trading accounts allowed per profile' });
      return true;
    }

    const cfg = getMt5Config();
    const id = uid('acc');
    let accountNumber = String(10000000 + Math.floor(Math.random() * 89999999));
    let serverName = accountType === 'demo' ? cfg.serverDemo : cfg.serverLive;
    let masterPassword = randMt5Password('Ax');
    let investorPassword = randMt5Password('Ro');
    let mt5BridgeId = '';
    const createdAt = new Date().toISOString();

    const bridgeRes = await provisionViaBridge(cfg, {
      email: user.email,
      name: user.name,
      accountType,
      tier,
      leverage,
      currency,
      serverName,
      masterPassword,
      investorPassword
    });
    if (bridgeRes) {
      if (bridgeRes.login || bridgeRes.accountNumber) {
        accountNumber = String(bridgeRes.login || bridgeRes.accountNumber);
      }
      if (bridgeRes.server || bridgeRes.serverName) {
        serverName = String(bridgeRes.server || bridgeRes.serverName);
      }
      if (bridgeRes.masterPassword || bridgeRes.password) {
        masterPassword = String(bridgeRes.masterPassword || bridgeRes.password);
      }
      if (bridgeRes.investorPassword) {
        investorPassword = String(bridgeRes.investorPassword);
      }
      mt5BridgeId = String(bridgeRes.id || bridgeRes.bridgeId || 'connected');
    }

    db.prepare(`
      INSERT INTO trading_accounts (
        id, user_id, account_number, account_type, platform, tier, currency, leverage, server_name, master_password, investor_password, mt5_bridge_id, balance, is_active, created_at
      ) VALUES (?, ?, ?, ?, 'MT5', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, user.id, accountNumber, accountType, tier, currency, leverage, serverName, masterPassword, investorPassword, mt5BridgeId, initialBalance, createdAt);

    createNotification(
      user.id,
      'New Trading Account Opened',
      `MT5 ${accountType.toUpperCase()} (${tier}, 1:${leverage}) #${accountNumber} is ready.`,
      'ACCOUNT'
    );

    const row = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(id);
    const mapped = mapTradingAccount(row);
    sendMt5AccountCreatedEmail(user, mapped);
    sendJson(res, 201, { account: mapped, bridgeProvisioned: Boolean(bridgeRes) });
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

  const nameMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/name$/);
  if (method === 'PATCH' && nameMatch) {
    const accId = nameMatch[1];
    const body = await readJsonBody(req);
    const nextName = String(body.name || '').trim().slice(0, 32);
    if (!nextName) {
      sendJson(res, 400, { error: 'Account name is required' });
      return true;
    }
    const row = db
      .prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?')
      .get(accId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Trading account not found' });
      return true;
    }
    db.prepare('UPDATE trading_accounts SET tier = ? WHERE id = ?').run(nextName, accId);
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    sendJson(res, 200, { account: mapTradingAccount(updated) });
    return true;
  }

  const resetPwMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/reset-password$/);
  if (method === 'POST' && resetPwMatch) {
    const accId = resetPwMatch[1];
    const body = await readJsonBody(req);
    const row = db
      .prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?')
      .get(accId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Trading account not found' });
      return true;
    }
    const customPw = typeof body.password === 'string' ? body.password.trim() : '';
    if (customPw && customPw.length < 6) {
      sendJson(res, 400, { error: 'Password must be at least 6 characters' });
      return true;
    }
    const nextPw = customPw || randMt5Password('Ax');
    db.prepare('UPDATE trading_accounts SET master_password = ? WHERE id = ?').run(nextPw, accId);
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    const mapped = mapTradingAccount(updated);
    sendMt5PasswordChangedEmail(user, mapped, 'Master Password');
    sendJson(res, 200, { account: mapped, masterPassword: nextPw });
    return true;
  }

  const roPwMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/readonly-password$/);
  if (method === 'POST' && roPwMatch) {
    const accId = roPwMatch[1];
    const body = await readJsonBody(req);
    const row = db
      .prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?')
      .get(accId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Trading account not found' });
      return true;
    }
    const customPw = typeof body.password === 'string' ? body.password.trim() : '';
    if (customPw && customPw.length < 6) {
      sendJson(res, 400, { error: 'Read-only password must be at least 6 characters' });
      return true;
    }
    const nextPw = customPw || randMt5Password('Ro');
    db.prepare('UPDATE trading_accounts SET investor_password = ? WHERE id = ?').run(nextPw, accId);
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    const mapped = mapTradingAccount(updated);
    sendMt5PasswordChangedEmail(user, mapped, 'Investor (Read-Only) Password');
    sendJson(res, 200, { account: mapped, investorPassword: nextPw });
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
      const walletRow = db
        .prepare('SELECT balance FROM wallets WHERE user_id = ? AND account_type = ?')
        .get(user.id, row.account_type);
      const prevActive = db
        .prepare('SELECT * FROM trading_accounts WHERE user_id = ? AND account_type = ? AND is_active = 1')
        .get(user.id, row.account_type);
      if (prevActive && prevActive.id !== row.id && walletRow) {
        db.prepare('UPDATE trading_accounts SET balance = ? WHERE id = ?').run(Number(walletRow.balance ?? 0), prevActive.id);
      }

      db.prepare('UPDATE trading_accounts SET is_active = 0 WHERE user_id = ?').run(user.id);
      db.prepare('UPDATE trading_accounts SET is_active = 1 WHERE id = ?').run(accId);
      db.prepare('UPDATE users SET active_account = ? WHERE id = ?').run(row.account_type, user.id);

      if (walletRow) {
        db.prepare('UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = ?')
          .run(Number(row.balance ?? 0), user.id, row.account_type);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const updated = db.prepare('SELECT * FROM trading_accounts WHERE id = ?').get(accId);
    sendJson(res, 200, { account: mapTradingAccount(updated), activeAccount: row.account_type });
    return true;
  }

  if (method === 'POST' && pathname === '/api/accounts/transfer') {
    const body = await readJsonBody(req);
    const fromId = String(body.fromAccountId || '').trim();
    const toId = String(body.toAccountId || '').trim();
    const amount = Number(body.amount);

    if (!fromId || !toId || fromId === toId) {
      sendJson(res, 400, { error: 'Please select two different trading accounts' });
      return true;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      sendJson(res, 400, { error: 'Transfer amount must be greater than zero' });
      return true;
    }

    const fromAcc = db.prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?').get(fromId, user.id);
    const toAcc = db.prepare('SELECT * FROM trading_accounts WHERE id = ? AND user_id = ?').get(toId, user.id);
    if (!fromAcc || !toAcc) {
      sendJson(res, 404, { error: 'Source or destination account not found' });
      return true;
    }
    if (fromAcc.account_type !== toAcc.account_type) {
      sendJson(res, 400, { error: 'Internal transfers are allowed between same account types (Real→Real or Demo→Demo)' });
      return true;
    }

    const walletRow = db
      .prepare('SELECT id, balance FROM wallets WHERE user_id = ? AND account_type = ?')
      .get(user.id, fromAcc.account_type);
    const getEffectiveBal = (acc) => {
      if (acc.is_active && walletRow) {
        return Number(walletRow.balance ?? 0);
      }
      return Number(acc.balance ?? 0);
    };

    const fromBal = getEffectiveBal(fromAcc);
    const toBal = getEffectiveBal(toAcc);
    if (fromBal < amount) {
      sendJson(res, 400, { error: `Insufficient balance in #${fromAcc.account_number}` });
      return true;
    }

    const nextFrom = Number((fromBal - amount).toFixed(2));
    const nextTo = Number((toBal + amount).toFixed(2));
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE trading_accounts SET balance = ? WHERE id = ?').run(nextFrom, fromId);
      db.prepare('UPDATE trading_accounts SET balance = ? WHERE id = ?').run(nextTo, toId);
      if (walletRow) {
        if (fromAcc.is_active) {
          db.prepare('UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = ?')
            .run(nextFrom, user.id, fromAcc.account_type);
        } else if (toAcc.is_active) {
          db.prepare('UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = ?')
            .run(nextTo, user.id, toAcc.account_type);
        }
      }
      db.prepare(`
        INSERT INTO transactions (
          id, user_id, wallet_id, account_type, type, method, amount, tx_hash, status, reference_id, created_at
        ) VALUES (?, ?, ?, ?, 'INTERNAL_TRANSFER', 'INTERNAL', ?, ?, 'COMPLETED', ?, ?)
      `).run(
        uid('tx'),
        user.id,
        walletRow?.id || fromId,
        fromAcc.account_type,
        amount,
        `${fromAcc.account_number}->${toAcc.account_number}`,
        `INT-${fromAcc.account_number}-${toAcc.account_number}`,
        now
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const accounts = db.prepare('SELECT * FROM trading_accounts WHERE user_id = ? ORDER BY created_at ASC').all(user.id);
    sendInternalTransferBillEmail(user, {
      fromLabel: `${fromAcc.tier} (#${fromAcc.account_number})`,
      toLabel: `${toAcc.tier} (#${toAcc.account_number})`,
      amount,
      referenceId: `INT-${fromAcc.account_number}-${toAcc.account_number}`
    });
    sendJson(res, 200, { ok: true, accounts: accounts.map(mapTradingAccount) });
    return true;
  }

  return false;
}
