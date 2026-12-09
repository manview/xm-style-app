import {
  getDb,
  uid,
  roundPrice,
  ensureUserWallets,
  mapTransaction
} from '../db.mjs';
import { getWalletSummary } from './trading.mjs';
import { sendDepositBillEmail, sendWithdrawalBillEmail } from '../email.mjs';

const DEPOSIT_DETAILS_MAP = {
  USDT: {
    method: 'USDT',
    title: 'USDT Deposit Wallet',
    network: 'TRC20 (Tron)',
    networks: ['TRC20 (Tron)', 'ERC20 (Ethereum)', 'BEP20 (BSC)'],
    address: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
    minDeposit: 10,
    confirmations: '20 network confirmations',
    note: 'Send only USDT on the selected network. Sending other assets may result in permanent loss.'
  },
  Cryptocurrencies: {
    method: 'Cryptocurrencies',
    title: 'Crypto Deposit Wallet',
    network: 'BTC / ETH / USDT',
    networks: ['Bitcoin (BTC)', 'Ethereum (ERC20)', 'USDT (TRC20)'],
    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    minDeposit: 15,
    confirmations: '3 network confirmations',
    note: 'Funds are credited after blockchain confirmation.'
  },
  'Binance Pay': {
    method: 'Binance Pay',
    title: 'Binance Pay Merchant',
    network: 'Binance Pay ID',
    networks: ['Binance Pay ID'],
    address: '482910384',
    accountName: 'Aurelia Fx Pay',
    minDeposit: 10,
    confirmations: 'Instant verification',
    note: 'Open Binance App -> Pay -> Send to Pay ID 482910384 and enter your Order ID below.'
  },
  UPI: {
    method: 'UPI',
    title: 'UPI Instant Deposit',
    network: 'Unified Payments Interface',
    networks: ['GPay / PhonePe / Paytm / BHIM'],
    address: 'xmglobal.pay@okicici',
    accountName: 'Aurelia Fx Markets',
    fxRate: 91.2592,
    minDeposit: 10,
    confirmations: '1-5 minutes',
    note: 'Pay via any UPI app and paste your 12-digit UTR number below.'
  },
  IMPS: {
    method: 'IMPS',
    title: 'IMPS Bank Deposit',
    network: 'IMPS / NEFT',
    networks: ['IMPS Instant'],
    address: '91827364550123',
    ifsc: 'HDFC0001234',
    accountName: 'Aurelia Fx Markets Pvt Ltd',
    fxRate: 91.2592,
    minDeposit: 15,
    confirmations: '5-15 minutes',
    note: 'Transfer using IMPS and enter your UTR / Reference ID below.'
  },
  'Online Bank Transfer': {
    method: 'Online Bank Transfer',
    title: 'Bank Wire / Online Transfer',
    network: 'Bank Transfer',
    networks: ['Online Bank Transfer'],
    address: '91827364550123',
    ifsc: 'HDFC0001234',
    accountName: 'Aurelia Fx Markets Pvt Ltd',
    fxRate: 91.2592,
    minDeposit: 15,
    confirmations: '15-30 minutes',
    note: 'Transfer from your own bank account only.'
  }
};

export function ensurePaymentConfigs(db) {
  const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM payment_configs').get()?.cnt || 0;
  if (cnt > 0) return;
  const now = new Date().toISOString();
  const ins = db.prepare(`
    INSERT OR IGNORE INTO payment_configs (
      id, method_key, title, type, network, address, account_name, ifsc, min_deposit, fx_rate, note, enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const [key, d] of Object.entries(DEPOSIT_DETAILS_MAP)) {
    const type = key === 'UPI' ? 'UPI' : (key === 'IMPS' || key === 'Online Bank Transfer') ? 'BANK' : 'CRYPTO';
    ins.run(
      uid('pay'),
      key,
      d.title,
      type,
      d.network || '',
      d.address,
      d.accountName || '',
      d.ifsc || '',
      d.minDeposit || 10,
      d.fxRate || null,
      d.note || '',
      now
    );
  }
}

export async function handleFundsRoutes(
  req,
  res,
  { pathname, method, urlObj, sendJson, readJsonBody, authenticateRequest }
) {
  const prefixMatch = pathname.match(/^\/(?:api|pubapi)\/funds\/v1(\/.*)$/);
  if (!prefixMatch) return false;

  const subPath = prefixMatch[1];
  const db = getDb();

  if (method === 'GET' && subPath === '/deposit-methods') {
    ensurePaymentConfigs(db);
    const rows = db
      .prepare('SELECT method_key, title, type, network, min_deposit, fx_rate, note FROM payment_configs WHERE enabled = 1 ORDER BY method_key ASC')
      .all()
      .map((r) => ({
        id: r.method_key,
        name: r.title || r.method_key,
        sub: r.network || r.type || 'Instant Deposit',
        type: r.type,
        minDeposit: r.min_deposit,
        fxRate: r.fx_rate,
      }));
    sendJson(res, 200, { methods: rows });
    return true;
  }

  if (method === 'GET' && subPath === '/deposit-details') {
    ensurePaymentConfigs(db);
    const m = String(urlObj.searchParams.get('method') || 'USDT').trim();
    const row =
      db.prepare('SELECT * FROM payment_configs WHERE LOWER(method_key) = LOWER(?) AND enabled = 1').get(m) ||
      db.prepare('SELECT * FROM payment_configs WHERE enabled = 1 LIMIT 1').get();
    if (row) {
      const base = DEPOSIT_DETAILS_MAP[row.method_key] || {};
      sendJson(res, 200, {
        ...base,
        method: row.method_key,
        title: row.title,
        type: row.type,
        network: row.network || base.network || '',
        address: row.address,
        accountName: row.account_name || base.accountName || '',
        ifsc: row.ifsc || base.ifsc || '',
        minDeposit: row.min_deposit,
        fxRate: row.fx_rate || base.fxRate || undefined,
        note: row.note || base.note || '',
        gatewayConfigured: Boolean(row.gateway_key)
      });
      return true;
    }
    sendJson(res, 200, DEPOSIT_DETAILS_MAP[m] || DEPOSIT_DETAILS_MAP.USDT);
    return true;
  }

  if (method === 'GET' && subPath === '/wallets') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    sendJson(res, 200, {
      demo: getWalletSummary(user.id, 'demo'),
      live: getWalletSummary(user.id, 'live'),
      activeAccount: user.activeAccount || 'demo'
    });
    return true;
  }

  if (method === 'POST' && subPath === '/account-switch') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const body = await readJsonBody(req);
    const accountType = String(body.accountType || '').toLowerCase();
    if (accountType !== 'demo' && accountType !== 'live') {
      sendJson(res, 400, { error: 'accountType must be demo or live' });
      return true;
    }

    db.prepare('UPDATE users SET active_account = ? WHERE id = ?').run(accountType, user.id);
    sendJson(res, 200, {
      activeAccount: accountType,
      demo: getWalletSummary(user.id, 'demo'),
      live: getWalletSummary(user.id, 'live')
    });
    return true;
  }

  if (method === 'POST' && subPath === '/deposits') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const body = await readJsonBody(req);
    const amount = Number(body.amount);
    const methodUsed = String(body.method || 'Card').trim();
    const accountType = String(body.accountType || user.activeAccount || 'demo').toLowerCase();
    const txHash = body.txHash ? String(body.txHash).trim() : '';

    if (!Number.isFinite(amount) || amount <= 0) {
      sendJson(res, 400, { error: 'Deposit amount must be > 0' });
      return true;
    }
    if (accountType !== 'demo' && accountType !== 'live') {
      sendJson(res, 400, { error: 'accountType must be demo or live' });
      return true;
    }

    const { demo, live } = ensureUserWallets(user.id);
    const targetWallet = accountType === 'live' ? live : demo;
    const isPending = accountType === 'live';
    const cleanAmount = roundPrice(amount, 2);
    const txId = uid('tx');
    const status = isPending ? 'PENDING' : 'SUCCESS';
    const referenceId = txHash || `DEP-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    db.exec('BEGIN');
    try {
      if (!isPending) {
        const nextBal = roundPrice(targetWallet.balance + cleanAmount, 2);
        db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(nextBal, targetWallet.id);
      }

      db.prepare(`
        INSERT INTO transactions (
          id, user_id, wallet_id, account_type, type, method, amount, tx_hash, status, reference_id, created_at
        ) VALUES (?, ?, ?, ?, 'DEPOSIT', ?, ?, ?, ?, ?, ?)
      `).run(
        txId,
        user.id,
        targetWallet.id,
        accountType,
        methodUsed,
        cleanAmount,
        txHash || null,
        status,
        referenceId,
        createdAt
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const tx = mapTransaction(db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId));
    if (accountType === 'live') {
      sendDepositBillEmail(user, tx, status, 0);
    }
    sendJson(res, 201, {
      transaction: tx,
      wallet: getWalletSummary(user.id, accountType)
    });
    return true;
  }

  if (method === 'POST' && subPath === '/withdrawals') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const body = await readJsonBody(req);
    const amount = Number(body.amount);
    const methodUsed = String(body.method || 'Bank Transfer').trim();
    const accountType = String(body.accountType || user.activeAccount || 'live').toLowerCase();

    if (!Number.isFinite(amount) || amount <= 0) {
      sendJson(res, 400, { error: 'Withdrawal amount must be > 0' });
      return true;
    }
    if (accountType !== 'demo' && accountType !== 'live') {
      sendJson(res, 400, { error: 'accountType must be demo or live' });
      return true;
    }

    const summary = getWalletSummary(user.id, accountType);
    if (summary.freeMargin < amount) {
      sendJson(res, 400, {
        error: `Insufficient free balance (available $${summary.freeMargin.toFixed(2)})`
      });
      return true;
    }

    const { demo, live } = ensureUserWallets(user.id);
    const wallet = accountType === 'live' ? live : demo;
    const cleanAmount = roundPrice(amount, 2);
    const txId = uid('tx');
    const referenceId = `WDR-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const nextBal = roundPrice(wallet.balance - cleanAmount, 2);
      db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(nextBal, wallet.id);

      db.prepare(`
        INSERT INTO transactions (
          id, user_id, wallet_id, account_type, type, method, amount, tx_hash, status, reference_id, created_at
        ) VALUES (?, ?, ?, ?, 'WITHDRAWAL', ?, ?, NULL, 'PENDING', ?, ?)
      `).run(txId, user.id, wallet.id, accountType, methodUsed, cleanAmount, referenceId, createdAt);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const tx = mapTransaction(db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId));
    if (accountType === 'live') {
      sendWithdrawalBillEmail(user, tx, 'PENDING');
    }
    sendJson(res, 201, {
      transaction: tx,
      wallet: getWalletSummary(user.id, accountType)
    });
    return true;
  }

  if (method === 'POST' && subPath === '/transfer') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const body = await readJsonBody(req);
    const from = String(body.from || '').toLowerCase();
    const to = String(body.to || '').toLowerCase();
    const amount = Number(body.amount);

    if ((from !== 'demo' && from !== 'live') || (to !== 'demo' && to !== 'live') || from === to) {
      sendJson(res, 400, { error: 'Transfer requires distinct from/to accounts (demo or live)' });
      return true;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      sendJson(res, 400, { error: 'Transfer amount must be > 0' });
      return true;
    }

    const fromSummary = getWalletSummary(user.id, from);
    if (fromSummary.freeMargin < amount) {
      sendJson(res, 400, {
        error: `Insufficient free balance in ${from} (available $${fromSummary.freeMargin.toFixed(2)})`
      });
      return true;
    }

    const { demo, live } = ensureUserWallets(user.id);
    const srcWallet = from === 'live' ? live : demo;
    const dstWallet = to === 'live' ? live : demo;
    const cleanAmount = roundPrice(amount, 2);
    const txId = uid('tx');
    const referenceId = `TRF-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(
        roundPrice(srcWallet.balance - cleanAmount, 2),
        srcWallet.id
      );
      db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(
        roundPrice(dstWallet.balance + cleanAmount, 2),
        dstWallet.id
      );
      db.prepare(`
        INSERT INTO transactions (
          id, user_id, wallet_id, account_type, type, method, amount, tx_hash, status, reference_id, created_at
        ) VALUES (?, ?, ?, ?, 'TRANSFER', ?, ?, NULL, 'SUCCESS', ?, ?)
      `).run(
        txId,
        user.id,
        srcWallet.id,
        from,
        `${from.toUpperCase()} -> ${to.toUpperCase()}`,
        cleanAmount,
        referenceId,
        createdAt
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const tx = mapTransaction(db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId));
    sendJson(res, 201, {
      transaction: tx,
      demo: getWalletSummary(user.id, 'demo'),
      live: getWalletSummary(user.id, 'live')
    });
    return true;
  }

  if (method === 'GET' && subPath === '/history') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const transactions = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map(mapTransaction);

    sendJson(res, 200, { transactions });
    return true;
  }

  const txActionMatch = subPath.match(/^\/transactions\/([^/]+)\/(approve|cancel)$/);
  if (method === 'POST' && txActionMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const txId = decodeURIComponent(txActionMatch[1]);
    const action = txActionMatch[2];
    if (action === 'approve' && (user.role || '').toUpperCase() !== 'ADMIN') {
      sendJson(res, 403, { error: 'Only Admin can approve deposit/withdrawal requests' });
      return true;
    }

    const txRow = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(txId, user.id);

    if (!txRow) {
      sendJson(res, 404, { error: 'Transaction not found' });
      return true;
    }
    if (txRow.status !== 'PENDING') {
      sendJson(res, 400, { error: 'Only PENDING transactions can be updated' });
      return true;
    }

    const nextStatus = action === 'approve' ? 'SUCCESS' : 'CANCELLED';
    const shouldCreditDeposit = action === 'approve' && txRow.type === 'DEPOSIT';
    const shouldRefundWithdrawal = action === 'cancel' && txRow.type === 'WITHDRAWAL';

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(nextStatus, txRow.id);

      if (shouldCreditDeposit || shouldRefundWithdrawal) {
        const walletRow = db.prepare('SELECT * FROM wallets WHERE id = ?').get(txRow.wallet_id);
        if (walletRow) {
          const nextBal = roundPrice(Number(walletRow.balance) + Number(txRow.amount), 2);
          db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(nextBal, walletRow.id);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updatedTx = mapTransaction(db.prepare('SELECT * FROM transactions WHERE id = ?').get(txRow.id));
    sendJson(res, 200, {
      transaction: updatedTx,
      wallet: getWalletSummary(user.id, txRow.account_type)
    });
    return true;
  }

  return false;
}
