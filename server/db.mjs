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
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some((c) => c.name === 'kyc_status')) {
    db.exec("ALTER TABLE users ADD COLUMN kyc_status TEXT DEFAULT 'VERIFIED'");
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
