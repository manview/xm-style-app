import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');

let dbInstance = null;

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function roundPrice(val, digits = 2) {
  return Number(Number(val).toFixed(digits));
}

export function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || '',
    country: row.country || 'IN',
    language: row.language || 'en',
    role: row.role || 'USER',
    status: row.status || 'ACTIVE',
    freezeReason: row.freeze_reason || '',
    passwordHash: row.password_hash,
    activeAccount: row.active_account,
    kycStatus: row.kyc_status,
    createdAt: row.created_at
  };
}

export function mapWallet(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    accountType: row.account_type,
    currency: row.currency,
    balance: row.balance,
    credit: Number(row.credit ?? 0),
    lockedMargin: row.locked_margin,
    createdAt: row.created_at
  };
}

export function mapOrder(row) {
  if (!row) return null;
  const obj = {
    id: row.id,
    userId: row.user_id,
    accountType: row.account_type,
    symbol: row.symbol,
    side: row.side,
    orderType: row.order_type,
    lots: row.lots,
    limitPrice: row.limit_price,
    sl: row.sl,
    tp: row.tp,
    status: row.status,
    filledPrice: row.filled_price,
    createdAt: row.created_at
  };
  if (row.filled_at) obj.filledAt = row.filled_at;
  if (row.cancelled_at) obj.cancelledAt = row.cancelled_at;
  if (row.reject_reason) obj.rejectReason = row.reject_reason;
  return obj;
}

export function mapPosition(row) {
  if (!row) return null;
  const obj = {
    id: row.id,
    userId: row.user_id,
    accountType: row.account_type,
    orderId: row.order_id,
    symbol: row.symbol,
    side: row.side,
    lots: row.lots,
    openPrice: row.open_price,
    closePrice: row.close_price,
    sl: row.sl,
    tp: row.tp,
    margin: row.margin,
    realizedPnl: row.realized_pnl,
    status: row.status,
    openedAt: row.opened_at,
    closedAt: row.closed_at
  };
  if (row.close_reason) obj.closeReason = row.close_reason;
  return obj;
}

export function mapTransaction(row) {
  if (!row) return null;
  const obj = {
    id: row.id,
    userId: row.user_id,
    walletId: row.wallet_id,
    accountType: row.account_type,
    type: row.type,
    method: row.method,
    amount: row.amount,
    status: row.status,
    referenceId: row.reference_id,
    createdAt: row.created_at
  };
  if (row.tx_hash) obj.txHash = row.tx_hash;
  return obj;
}

export function mapKycDocument(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    docType: row.doc_type,
    docNumber: row.doc_number,
    status: row.status,
    createdAt: row.created_at
  };
}

function createSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      active_account TEXT NOT NULL DEFAULT 'demo',
      kyc_status TEXT NOT NULL DEFAULT 'VERIFIED',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      account_type TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      balance REAL NOT NULL DEFAULT 0,
      locked_margin REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, account_type)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      account_type TEXT NOT NULL,
      symbol TEXT NOT NULL,
      side TEXT NOT NULL,
      order_type TEXT NOT NULL,
      lots REAL NOT NULL,
      limit_price REAL,
      sl REAL,
      tp REAL,
      status TEXT NOT NULL,
      filled_price REAL,
      filled_at TEXT,
      cancelled_at TEXT,
      reject_reason TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS positions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      account_type TEXT NOT NULL,
      symbol TEXT NOT NULL,
      side TEXT NOT NULL,
      lots REAL NOT NULL,
      open_price REAL NOT NULL,
      close_price REAL,
      margin REAL NOT NULL,
      sl REAL,
      tp REAL,
      realized_pnl REAL,
      close_reason TEXT,
      status TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      wallet_id TEXT NOT NULL,
      account_type TEXT NOT NULL,
      type TEXT NOT NULL,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      tx_hash TEXT,
      status TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kyc_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      doc_number TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'VERIFIED',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id, account_type);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, account_type, status);
    CREATE INDEX IF NOT EXISTS idx_positions_user ON positions(user_id, account_type, status);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_kyc_docs_user ON kyc_documents(user_id, created_at);

    CREATE TABLE IF NOT EXISTS trading_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      account_number TEXT UNIQUE NOT NULL,
      account_type TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'MT5',
      tier TEXT NOT NULL DEFAULT 'Standard',
      currency TEXT NOT NULL DEFAULT 'USD',
      leverage INTEGER NOT NULL DEFAULT 500,
      server_name TEXT NOT NULL DEFAULT 'AureliaFx-MT5 4',
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS copy_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      leader_id TEXT NOT NULL,
      leader_name TEXT NOT NULL,
      allocated_amount REAL NOT NULL DEFAULT 100,
      lot_multiplier REAL NOT NULL DEFAULT 1.0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      pnl REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      stopped_at TEXT,
      UNIQUE(user_id, leader_id)
    );

    CREATE TABLE IF NOT EXISTS competition_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      competition_id TEXT NOT NULL,
      nickname TEXT NOT NULL,
      score REAL NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL,
      UNIQUE(user_id, competition_id)
    );

    CREATE TABLE IF NOT EXISTS price_alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      symbol TEXT NOT NULL,
      condition TEXT NOT NULL,
      target_price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      triggered_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'SYSTEM',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loyalty_accounts (
      user_id TEXT PRIMARY KEY,
      xmp_points REAL NOT NULL DEFAULT 120,
      tier TEXT NOT NULL DEFAULT 'Executive',
      lifetime_lots REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      event_name TEXT NOT NULL,
      meta_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seo_keywords (
      id TEXT PRIMARY KEY,
      keyword TEXT UNIQUE NOT NULL,
      target_url TEXT NOT NULL DEFAULT '/',
      search_volume INTEGER NOT NULL DEFAULT 0,
      difficulty INTEGER NOT NULL DEFAULT 0,
      current_rank INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seo_audits (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      score INTEGER NOT NULL,
      title TEXT,
      description TEXT,
      h1_count INTEGER NOT NULL DEFAULT 0,
      issues_json TEXT,
      load_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_feeds (
      id TEXT PRIMARY KEY,
      symbol TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Forex',
      provider TEXT NOT NULL DEFAULT 'rest_poll',
      endpoint_url TEXT,
      json_path TEXT DEFAULT 'price',
      remote_symbol TEXT,
      base_price REAL NOT NULL DEFAULT 100,
      spread REAL NOT NULL DEFAULT 0.01,
      digits INTEGER NOT NULL DEFAULT 2,
      contract_size INTEGER NOT NULL DEFAULT 1,
      poll_interval_ms INTEGER NOT NULL DEFAULT 3000,
      api_key TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_price REAL,
      last_error TEXT,
      last_sync_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_configs (
      id TEXT PRIMARY KEY,
      method_key TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'CRYPTO',
      network TEXT,
      address TEXT NOT NULL,
      account_name TEXT,
      ifsc TEXT,
      min_deposit REAL NOT NULL DEFAULT 10,
      fx_rate REAL,
      gateway_key TEXT,
      gateway_secret TEXT,
      note TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_trading_accounts_user ON trading_accounts(user_id, account_type);
    CREATE INDEX IF NOT EXISTS idx_alerts_symbol_status ON price_alerts(symbol, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at);

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      template TEXT NOT NULL,
      status TEXT NOT NULL,
      provider TEXT DEFAULT '',
      error TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all();
  const hasCol = (name) => userCols.some((c) => c.name === name);
  if (!hasCol('kyc_status')) {
    db.exec("ALTER TABLE users ADD COLUMN kyc_status TEXT DEFAULT 'VERIFIED'");
  }
  if (!hasCol('phone')) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT ''");
  }
  if (!hasCol('country')) {
    db.exec("ALTER TABLE users ADD COLUMN country TEXT DEFAULT 'IN'");
  }
  if (!hasCol('language')) {
    db.exec("ALTER TABLE users ADD COLUMN language TEXT DEFAULT 'en'");
  }
  if (!hasCol('role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'USER'");
  }
  if (!hasCol('status')) {
    db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'ACTIVE'");
  }
  if (!hasCol('freeze_reason')) {
    db.exec("ALTER TABLE users ADD COLUMN freeze_reason TEXT DEFAULT ''");
  }
  if (!hasCol('reset_token')) {
    db.exec("ALTER TABLE users ADD COLUMN reset_token TEXT DEFAULT ''");
  }
  if (!hasCol('reset_expires')) {
    db.exec("ALTER TABLE users ADD COLUMN reset_expires TEXT DEFAULT ''");
  }

  const accCols = db.prepare('PRAGMA table_info(trading_accounts)').all();
  const hasAccCol = (name) => accCols.some((c) => c.name === name);
  if (!hasAccCol('master_password')) {
    db.exec("ALTER TABLE trading_accounts ADD COLUMN master_password TEXT DEFAULT ''");
  }
  if (!hasAccCol('investor_password')) {
    db.exec("ALTER TABLE trading_accounts ADD COLUMN investor_password TEXT DEFAULT ''");
  }
  if (!hasAccCol('mt5_bridge_id')) {
    db.exec("ALTER TABLE trading_accounts ADD COLUMN mt5_bridge_id TEXT DEFAULT ''");
  }
  if (!hasAccCol('balance')) {
    db.exec("ALTER TABLE trading_accounts ADD COLUMN balance REAL DEFAULT 0");
  }

  const walCols = db.prepare('PRAGMA table_info(wallets)').all();
  if (!walCols.some((c) => c.name === 'credit')) {
    db.exec('ALTER TABLE wallets ADD COLUMN credit REAL NOT NULL DEFAULT 0');
  }
}

function importLegacyJsonIfEmpty(db) {
  const { cnt } = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (cnt > 0) return;

  const jsonPath = path.join(DATA_DIR, 'db.json');
  if (!fs.existsSync(jsonPath)) return;

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  } catch (err) {
    console.warn('[db] Failed to parse legacy data/db.json:', err.message);
    return;
  }

  const users = Array.isArray(parsed.users) ? parsed.users : [];
  const wallets = Array.isArray(parsed.wallets) ? parsed.wallets : [];
  const orders = Array.isArray(parsed.orders) ? parsed.orders : [];
  const positions = Array.isArray(parsed.positions) ? parsed.positions : [];
  const transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];

  if (!users.length && !wallets.length && !orders.length && !positions.length && !transactions.length) {
    return;
  }

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, password_hash, full_name, active_account, kyc_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertWallet = db.prepare(`
    INSERT OR IGNORE INTO wallets (id, user_id, account_type, currency, balance, locked_margin, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrder = db.prepare(`
    INSERT OR IGNORE INTO orders (
      id, user_id, account_type, symbol, side, order_type, lots, limit_price,
      sl, tp, status, filled_price, filled_at, cancelled_at, reject_reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPosition = db.prepare(`
    INSERT OR IGNORE INTO positions (
      id, user_id, order_id, account_type, symbol, side, lots, open_price,
      close_price, margin, sl, tp, realized_pnl, close_reason, status, opened_at, closed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTx = db.prepare(`
    INSERT OR IGNORE INTO transactions (
      id, user_id, wallet_id, account_type, type, method, amount, tx_hash, status, reference_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const u of users) {
      insertUser.run(
        u.id,
        u.email,
        u.passwordHash || '',
        u.fullName || 'Trader',
        u.activeAccount || 'demo',
        u.kycStatus || 'VERIFIED',
        u.createdAt || new Date().toISOString()
      );
    }
    for (const w of wallets) {
      insertWallet.run(
        w.id,
        w.userId,
        w.accountType,
        w.currency || 'USD',
        Number(w.balance) || 0,
        Number(w.lockedMargin) || 0,
        w.createdAt || new Date().toISOString()
      );
    }
    for (const o of orders) {
      insertOrder.run(
        o.id,
        o.userId,
        o.accountType,
        o.symbol,
        o.side,
        o.orderType || 'MARKET',
        Number(o.lots) || 0,
        o.limitPrice ?? null,
        o.sl ?? null,
        o.tp ?? null,
        o.status || 'FILLED',
        o.filledPrice ?? null,
        o.filledAt ?? null,
        o.cancelledAt ?? null,
        o.rejectReason ?? null,
        o.createdAt || new Date().toISOString()
      );
    }
    for (const p of positions) {
      insertPosition.run(
        p.id,
        p.userId,
        p.orderId || '',
        p.accountType,
        p.symbol,
        p.side,
        Number(p.lots) || 0,
        Number(p.openPrice) || 0,
        p.closePrice ?? null,
        Number(p.margin) || 0,
        p.sl ?? null,
        p.tp ?? null,
        p.realizedPnl ?? null,
        p.closeReason ?? null,
        p.status || 'OPEN',
        p.openedAt || new Date().toISOString(),
        p.closedAt ?? null
      );
    }
    for (const t of transactions) {
      insertTx.run(
        t.id,
        t.userId,
        t.walletId,
        t.accountType,
        t.type,
        t.method || '',
        Number(t.amount) || 0,
        t.txHash ?? null,
        t.status || 'SUCCESS',
        t.referenceId || '',
        t.createdAt || new Date().toISOString()
      );
    }
    db.exec('COMMIT');
    console.log(
      `[db] Imported legacy db.json (${users.length} users, ${wallets.length} wallets, ${orders.length} orders, ${positions.length} positions, ${transactions.length} transactions)`
    );
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[db] Failed importing legacy db.json:', err.message);
  }
}

export function initDb() {
  if (dbInstance) return dbInstance;
  const relOrAbs = process.env.DB_PATH || 'data/xm.db';
  const dbPath = path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(ROOT_DIR, relOrAbs);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  createSchema(db);
  importLegacyJsonIfEmpty(db);
  dbInstance = db;
  return dbInstance;
}

export function getDb() {
  return dbInstance || initDb();
}

export function ensureUserWallets(userId) {
  const db = getDb();
  const findStmt = db.prepare('SELECT * FROM wallets WHERE user_id = ? AND account_type = ?');
  let demoRow = findStmt.get(userId, 'demo');
  let liveRow = findStmt.get(userId, 'live');

  const insertStmt = db.prepare(`
    INSERT INTO wallets (id, user_id, account_type, currency, balance, locked_margin, created_at)
    VALUES (?, ?, ?, 'USD', ?, 0.0, ?)
  `);

  const now = new Date().toISOString();
  if (!demoRow) {
    const id = uid('wal');
    insertStmt.run(id, userId, 'demo', 10000.0, now);
    demoRow = findStmt.get(userId, 'demo');
  }
  if (!liveRow) {
    const id = uid('wal');
    insertStmt.run(id, userId, 'live', 0.0, now);
    liveRow = findStmt.get(userId, 'live');
  }

  return { demo: mapWallet(demoRow), live: mapWallet(liveRow) };
}

export function createNotification(userId, title, body, category = 'SYSTEM') {
  const db = getDb();
  const id = uid('ntf');
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, body, category, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(id, userId, title, body, category, createdAt);
  return { id, userId, title, body, category, isRead: false, createdAt };
}

export function awardLoyaltyPoints(userId, lots) {
  const db = getDb();
  const now = new Date().toISOString();
  let row = db.prepare('SELECT * FROM loyalty_accounts WHERE user_id = ?').get(userId);
  if (!row) {
    db.prepare(`
      INSERT INTO loyalty_accounts (user_id, xmp_points, tier, lifetime_lots, updated_at)
      VALUES (?, 120, 'Executive', 0, ?)
    `).run(userId, now);
    row = db.prepare('SELECT * FROM loyalty_accounts WHERE user_id = ?').get(userId);
  }
  const earned = Math.max(0, Number(lots) || 0) * 10;
  const nextPoints = roundPrice(row.xmp_points + earned, 2);
  const nextLots = roundPrice(row.lifetime_lots + (Number(lots) || 0), 2);
  const tier =
    nextLots >= 100 ? 'Elite' : nextLots >= 50 ? 'Diamond' : nextLots >= 15 ? 'Gold' : 'Executive';
  db.prepare(`
    UPDATE loyalty_accounts SET xmp_points = ?, tier = ?, lifetime_lots = ?, updated_at = ?
    WHERE user_id = ?
  `).run(nextPoints, tier, nextLots, now, userId);
  return { userId, xmpPoints: nextPoints, tier, lifetimeLots: nextLots, updatedAt: now };
}

export function randMt5Password(prefix = 'Ax') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = prefix;
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out + '!';
}

export function getMt5Config() {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM system_settings WHERE key LIKE 'mt5_%'").all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    serverLive: map.mt5_server_live || 'AureliaFx-MT5 4',
    serverDemo: map.mt5_server_demo || 'AureliaFx-MT5 Demo',
    bridgeUrl: map.mt5_bridge_url || '',
    bridgeToken: map.mt5_bridge_token || ''
  };
}

export function ensureUserTradingAccounts(userId) {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM trading_accounts WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId);
  if (existing.length > 0) {
    const walletRows = db.prepare('SELECT account_type, balance FROM wallets WHERE user_id = ?').all(userId);
    const walletByType = Object.fromEntries(walletRows.map((w) => [w.account_type, Number(w.balance ?? 0)]));
    const hasAnyDemoBal = existing.some((a) => a.account_type === 'demo' && Number(a.balance) > 0);
    const hasAnyLiveBal = existing.some((a) => a.account_type === 'live' && Number(a.balance) > 0);
    for (const acc of existing) {
      if (!acc.master_password || !acc.investor_password) {
        const mp = acc.master_password || randMt5Password('Ax');
        const ip = acc.investor_password || randMt5Password('Ro');
        db.prepare('UPDATE trading_accounts SET master_password = ?, investor_password = ? WHERE id = ?').run(mp, ip, acc.id);
        acc.master_password = mp;
        acc.investor_password = ip;
      }
      if (acc.account_type === 'demo' && !hasAnyDemoBal && (walletByType.demo ?? 0) > 0) {
        const target = existing.find((a) => a.account_type === 'demo' && a.is_active) || existing.find((a) => a.account_type === 'demo');
        if (target && target.id === acc.id) {
          acc.balance = walletByType.demo;
          db.prepare('UPDATE trading_accounts SET balance = ? WHERE id = ?').run(acc.balance, acc.id);
        }
      }
      if (acc.account_type === 'live' && !hasAnyLiveBal && (walletByType.live ?? 0) > 0) {
        const target = existing.find((a) => a.account_type === 'live' && a.is_active) || existing.find((a) => a.account_type === 'live');
        if (target && target.id === acc.id) {
          acc.balance = walletByType.live;
          db.prepare('UPDATE trading_accounts SET balance = ? WHERE id = ?').run(acc.balance, acc.id);
        }
      }
    }
    return existing;
  }

  const cfg = getMt5Config();
  const now = new Date().toISOString();
  const randNum = () => String(10000000 + Math.floor(Math.random() * 89999999));
  const ins = db.prepare(`
    INSERT INTO trading_accounts (
      id, user_id, account_number, account_type, platform, tier, currency, leverage, server_name, master_password, investor_password, balance, is_active, created_at
    ) VALUES (?, ?, ?, ?, 'MT5', ?, 'USD', ?, ?, ?, ?, ?, ?, ?)
  `);
  ins.run(uid('acc'), userId, randNum(), 'demo', 'Standard', 500, cfg.serverDemo, randMt5Password('Ax'), randMt5Password('Ro'), 10000, 1, now);
  ins.run(uid('acc'), userId, randNum(), 'live', 'Ultra Low', 500, cfg.serverLive, randMt5Password('Ax'), randMt5Password('Ro'), 0, 0, now);
  return db
    .prepare('SELECT * FROM trading_accounts WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId);
}

