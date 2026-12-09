import {
  getDb,
  uid,
  roundPrice,
  mapUser,
  mapTransaction,
  mapKycDocument,
  mapPosition,
  createNotification,
  ensureUserWallets
} from '../db.mjs';
import { hashPassword } from '../auth.mjs';
import {
  INSTRUMENTS,
  marketState,
  testFeedFetch,
  registerCustomFeed,
  unregisterCustomFeed
} from '../markets.mjs';
import { calculatePositionPnl, getWalletSummary } from './trading.mjs';
import { ensurePaymentConfigs } from './funds.mjs';
import {
  getEmailConfig,
  getUserByIdForEmail,
  sendTransactionalEmail,
  sendAccountFrozenEmail,
  sendKycStatusEmail,
  sendDepositBillEmail,
  sendWithdrawalBillEmail
} from '../email.mjs';

function requireAdmin(req, res, sendJson, authenticateRequest) {
  const user = authenticateRequest(req);
  if (!user) {
    sendJson(res, 401, { error: 'Unauthorized' });
    return null;
  }
  if ((user.role || '').toUpperCase() !== 'ADMIN') {
    sendJson(res, 403, { error: 'Admin privileges required' });
    return null;
  }
  return user;
}

export async function handleAdminRoutes(
  req,
  res,
  { pathname, method, urlObj, sendJson, readJsonBody, authenticateRequest }
) {
  if (!pathname.startsWith('/api/admin')) return false;

  const admin = requireAdmin(req, res, sendJson, authenticateRequest);
  if (!admin) return true;

  const db = getDb();

  // 1. Dashboard Overview KPIs
  if (method === 'GET' && pathname === '/api/admin/dashboard') {
    const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt || 0;
    const verifiedUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE kyc_status = 'VERIFIED'").get()?.cnt || 0;
    const pendingKyc = db.prepare("SELECT COUNT(*) AS cnt FROM kyc_documents WHERE status = 'PENDING'").get()?.cnt || 0;
    const openPositionsCount = db.prepare("SELECT COUNT(*) AS cnt FROM positions WHERE status = 'OPEN'").get()?.cnt || 0;
    const closedTradesCount = db.prepare("SELECT COUNT(*) AS cnt FROM positions WHERE status = 'CLOSED'").get()?.cnt || 0;
    const pendingTxCount = db.prepare("SELECT COUNT(*) AS cnt FROM transactions WHERE status = 'PENDING'").get()?.cnt || 0;
    const openTicketsCount = db.prepare("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status = 'OPEN'").get()?.cnt || 0;

    const totalDeposits =
      db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'DEPOSIT' AND status = 'SUCCESS' AND account_type = 'live'").get()?.s || 0;
    const totalWithdrawals =
      db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'WITHDRAWAL' AND status = 'SUCCESS' AND account_type = 'live'").get()?.s || 0;
    const totalLiveBalance =
      db.prepare("SELECT COALESCE(SUM(balance), 0) AS s FROM wallets WHERE account_type = 'live'").get()?.s || 0;

    const recentTransactions = db
      .prepare(`
        SELECT t.*, u.email AS user_email, u.full_name AS user_name
        FROM transactions t
        LEFT JOIN users u ON u.id = t.user_id
        ORDER BY t.created_at DESC
        LIMIT 12
      `)
      .all();

    const openPosRows = db
      .prepare("SELECT * FROM positions WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 20")
      .all();
    let totalFloatingPnl = 0;
    for (const r of openPosRows) {
      totalFloatingPnl += calculatePositionPnl(mapPosition(r));
    }

    sendJson(res, 200, {
      kpis: {
        totalUsers,
        verifiedUsers,
        pendingKyc,
        openPositionsCount,
        closedTradesCount,
        pendingTxCount,
        openTicketsCount,
        totalDeposits: roundPrice(totalDeposits, 2),
        totalWithdrawals: roundPrice(totalWithdrawals, 2),
        netDeposits: roundPrice(totalDeposits - totalWithdrawals, 2),
        totalLiveBalance: roundPrice(totalLiveBalance, 2),
        totalFloatingPnl: roundPrice(totalFloatingPnl, 2)
      },
      recentTransactions
    });
    return true;
  }

  // 2. Users Management
  if (method === 'GET' && pathname === '/api/admin/users') {
    const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 100').all();
    const users = rows
      .map(mapUser)
      .filter((u) => !q || u.email.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q))
      .map((u) => {
        const wallets = db.prepare('SELECT account_type, balance, locked_margin FROM wallets WHERE user_id = ?').all(u.id);
        const demoWal = wallets.find((w) => w.account_type === 'demo');
        const liveWal = wallets.find((w) => w.account_type === 'live');
        return {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          phone: u.phone,
          country: u.country,
          role: u.role,
          status: u.status,
          kycStatus: u.kycStatus,
          activeAccount: u.activeAccount,
          demoBalance: roundPrice(demoWal?.balance || 0, 2),
          liveBalance: roundPrice(liveWal?.balance || 0, 2),
          createdAt: u.createdAt
        };
      });
    sendJson(res, 200, { users });
    return true;
  }

  const userDetailMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (method === 'GET' && userDetailMatch) {
    const targetId = userDetailMatch[1];
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!row) {
      sendJson(res, 404, { error: 'User not found' });
      return true;
    }
    const u = mapUser(row);
    const demo = getWalletSummary(u.id, 'demo');
    const live = getWalletSummary(u.id, 'live');
    const positions = db
      .prepare('SELECT * FROM positions WHERE user_id = ? ORDER BY opened_at DESC LIMIT 30')
      .all(u.id)
      .map((r) => {
        const pos = mapPosition(r);
        return {
          ...pos,
          unrealizedPnl: pos.status === 'OPEN' ? calculatePositionPnl(pos) : pos.realizedPnl
        };
      });
    const transactions = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(u.id);
    const kycDocs = db
      .prepare('SELECT * FROM kyc_documents WHERE user_id = ? ORDER BY created_at DESC')
      .all(u.id);
    const tradingAccounts = db
      .prepare('SELECT id, account_number, account_type, platform, tier, leverage, balance, is_active FROM trading_accounts WHERE user_id = ? ORDER BY account_type DESC, is_active DESC, created_at ASC')
      .all(u.id)
      .map((a) => ({
        id: a.id,
        accountNumber: a.account_number,
        accountType: a.account_type,
        platform: a.platform || 'MT5',
        tier: a.tier || 'Ultra Low',
        leverage: a.leverage,
        balance: Number(a.balance || 0),
        isActive: Boolean(a.is_active),
      }));

    sendJson(res, 200, {
      user: {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        country: u.country,
        role: u.role,
        status: u.status,
        freezeReason: u.freezeReason || '',
        kycStatus: u.kycStatus,
        activeAccount: u.activeAccount,
        createdAt: u.createdAt
      },
      wallets: { demo, live },
      tradingAccounts,
      positions,
      transactions,
      kycDocs
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/users') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || 'xm123456');
    const fullName = String(body.fullName || 'Trader').trim();
    const phone = String(body.phone || '').trim();
    const country = String(body.country || 'IN').trim().toUpperCase();
    const kycStatus = ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED'].includes(body.kycStatus)
      ? body.kycStatus
      : 'VERIFIED';

    if (!email || !email.includes('@') || password.length < 4) {
      sendJson(res, 400, { error: 'Valid email and password (min 4 chars) required' });
      return true;
    }
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      sendJson(res, 409, { error: 'Email already exists' });
      return true;
    }
    const id = uid('usr');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, phone, country, active_account, kyc_status, role, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'live', ?, 'USER', 'ACTIVE', ?)
    `).run(id, email, hashPassword(password), fullName, phone, country, kycStatus, now);
    ensureUserWallets(id);
    if (Number.isFinite(Number(body.liveBalance)) && Number(body.liveBalance) >= 0) {
      db.prepare("UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = 'live'").run(
        roundPrice(Number(body.liveBalance), 2),
        id
      );
    }
    if (Number.isFinite(Number(body.demoBalance)) && Number(body.demoBalance) >= 0) {
      db.prepare("UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = 'demo'").run(
        roundPrice(Number(body.demoBalance), 2),
        id
      );
    }
    sendJson(res, 201, { user: { id, email, fullName, phone, country, kycStatus } });
    return true;
  }

  const userPatchMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (method === 'PATCH' && userPatchMatch) {
    const targetId = userPatchMatch[1];
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!row) {
      sendJson(res, 404, { error: 'User not found' });
      return true;
    }
    const body = await readJsonBody(req);
    const nextStatus = ['ACTIVE', 'FROZEN'].includes(body.status) ? body.status : row.status || 'ACTIVE';
    if (targetId === admin.id && nextStatus === 'FROZEN') {
      sendJson(res, 400, { error: 'Cannot freeze your own admin account' });
      return true;
    }
    const nextKyc = ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED'].includes(body.kycStatus)
      ? body.kycStatus
      : row.kyc_status;
    const nextRole = ['USER', 'ADMIN'].includes(body.role) ? body.role : row.role || 'USER';
    const nextName = body.fullName !== undefined ? String(body.fullName).trim() || row.full_name : row.full_name;
    const nextPhone = body.phone !== undefined ? String(body.phone).trim() : row.phone || '';
    const nextCountry = body.country !== undefined ? String(body.country).trim().toUpperCase().slice(0, 8) || 'IN' : row.country || 'IN';

    let nextEmail = row.email;
    if (body.email !== undefined) {
      const candidate = String(body.email).trim().toLowerCase();
      if (!candidate || !candidate.includes('@')) {
        sendJson(res, 400, { error: 'Valid email / Gmail is required' });
        return true;
      }
      const dup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(candidate, targetId);
      if (dup) {
        sendJson(res, 409, { error: 'Another user already uses this email' });
        return true;
      }
      nextEmail = candidate;
    }

    let nextPasswordHash = row.password_hash;
    if (body.newPassword !== undefined && String(body.newPassword).trim() !== '') {
      const pw = String(body.newPassword);
      if (pw.length < 4) {
        sendJson(res, 400, { error: 'New password must be at least 4 characters' });
        return true;
      }
      nextPasswordHash = hashPassword(pw);
    }

    const nextFreezeReason =
      body.freezeReason !== undefined
        ? String(body.freezeReason).trim().slice(0, 300)
        : nextStatus === 'ACTIVE'
          ? ''
          : row.freeze_reason || '';

    db.prepare(`
      UPDATE users
      SET email = ?, password_hash = ?, status = ?, freeze_reason = ?, kyc_status = ?, role = ?, full_name = ?, phone = ?, country = ?
      WHERE id = ?
    `).run(nextEmail, nextPasswordHash, nextStatus, nextFreezeReason, nextKyc, nextRole, nextName, nextPhone, nextCountry, targetId);

    const setExactBalance = (accountType, nextVal) => {
      const targetBal = roundPrice(Math.max(0, Number(nextVal)), 2);
      const wal = db.prepare('SELECT id, balance FROM wallets WHERE user_id = ? AND account_type = ?').get(targetId, accountType);
      if (!wal) return;
      const diff = roundPrice(targetBal - wal.balance, 2);
      if (diff === 0) return;
      db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(targetBal, wal.id);
      db.prepare(`
        INSERT INTO transactions (id, user_id, wallet_id, account_type, type, method, amount, status, reference_id, created_at)
        VALUES (?, ?, ?, ?, ?, 'Admin Balance Edit', ?, 'SUCCESS', ?, ?)
      `).run(uid('txn'), targetId, wal.id, accountType, diff >= 0 ? 'DEPOSIT' : 'WITHDRAWAL', Math.abs(diff), uid('ADM'), new Date().toISOString());
    };

    if (body.setLiveBalance !== undefined && Number.isFinite(Number(body.setLiveBalance))) {
      setExactBalance('live', body.setLiveBalance);
    }
    if (body.setDemoBalance !== undefined && Number.isFinite(Number(body.setDemoBalance))) {
      setExactBalance('demo', body.setDemoBalance);
    }

    if (Array.isArray(body.tradingAccountUpdates)) {
      const updateAccStmt = db.prepare('UPDATE trading_accounts SET tier = ? WHERE id = ? AND user_id = ?');
      for (const accUpd of body.tradingAccountUpdates) {
        if (!accUpd || !accUpd.id) continue;
        const nextTier = String(accUpd.tier || '').trim().slice(0, 40);
        if (!nextTier) continue;
        updateAccStmt.run(nextTier, String(accUpd.id), targetId);
      }
    }

    if (body.adjustLiveBalance !== undefined && Number.isFinite(Number(body.adjustLiveBalance))) {
      const delta = roundPrice(Number(body.adjustLiveBalance), 2);
      if (delta !== 0) {
        const wal = db.prepare("SELECT id, balance FROM wallets WHERE user_id = ? AND account_type = 'live'").get(targetId);
        if (wal) {
          db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(roundPrice(Math.max(0, wal.balance + delta), 2), wal.id);
          db.prepare(`
            INSERT INTO transactions (id, user_id, wallet_id, account_type, type, method, amount, status, reference_id, created_at)
            VALUES (?, ?, ?, 'live', ?, 'Admin Adjustment', ?, 'SUCCESS', ?, ?)
          `).run(uid('txn'), targetId, wal.id, delta >= 0 ? 'DEPOSIT' : 'WITHDRAWAL', Math.abs(delta), uid('ADM'), new Date().toISOString());
        }
      }
    }

    const updated = mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(targetId));
    if (nextStatus !== row.status && (nextStatus === 'FROZEN' || nextStatus === 'ACTIVE')) {
      sendAccountFrozenEmail(updated, nextStatus === 'FROZEN', nextFreezeReason);
    }
    sendJson(res, 200, {
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        phone: updated.phone,
        role: updated.role,
        status: updated.status,
        kycStatus: updated.kycStatus
      },
      wallets: {
        demo: getWalletSummary(updated.id, 'demo'),
        live: getWalletSummary(updated.id, 'live')
      }
    });
    return true;
  }

  // 3. Transactions Management (Deposits & Withdrawals)
  if (method === 'GET' && pathname === '/api/admin/transactions') {
    const statusFilter = String(urlObj.searchParams.get('status') || '').toUpperCase();
    const rows = db
      .prepare(`
        SELECT t.*, u.email AS user_email, u.full_name AS user_name
        FROM transactions t
        LEFT JOIN users u ON u.id = t.user_id
        ORDER BY t.created_at DESC
        LIMIT 100
      `)
      .all()
      .filter((r) => !statusFilter || r.status === statusFilter);
    sendJson(res, 200, { transactions: rows });
    return true;
  }

  const txMatch = pathname.match(/^\/api\/admin\/transactions\/([^/]+)\/(approve|reject)$/);
  if (method === 'POST' && txMatch) {
    const [, txId, action] = txMatch;
    const txRow = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
    if (!txRow) {
      sendJson(res, 404, { error: 'Transaction not found' });
      return true;
    }
    if (txRow.status !== 'PENDING') {
      sendJson(res, 400, { error: `Transaction already ${txRow.status}` });
      return true;
    }

    db.exec('BEGIN');
    try {
      if (action === 'approve') {
        db.prepare("UPDATE transactions SET status = 'SUCCESS' WHERE id = ?").run(txId);
        let bonusAmount = 0;
        if (txRow.type === 'DEPOSIT') {
          db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(txRow.amount, txRow.wallet_id);
          db.prepare('UPDATE trading_accounts SET balance = balance + ? WHERE user_id = ? AND account_type = ? AND is_active = 1')
            .run(txRow.amount, txRow.user_id, txRow.account_type);
          if (txRow.account_type === 'live') {
            const usedBonus =
              db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE user_id = ? AND type = 'BONUS' AND status = 'SUCCESS'")
                .get(txRow.user_id)?.s || 0;
            const remainingCap = Math.max(0, 500 - Number(usedBonus));
            bonusAmount = Math.min(remainingCap, roundPrice(Number(txRow.amount) * 0.5, 2));
            if (bonusAmount > 0) {
              db.prepare('UPDATE wallets SET credit = COALESCE(credit, 0) + ? WHERE id = ?').run(bonusAmount, txRow.wallet_id);
              db.prepare(`
                INSERT INTO transactions (id, user_id, wallet_id, account_type, type, method, amount, status, reference_id, created_at)
                VALUES (?, ?, ?, 'live', 'BONUS', '50% Deposit Bonus', ?, 'SUCCESS', ?, ?)
              `).run(uid('bon'), txRow.user_id, txRow.wallet_id, bonusAmount, `BON-${txRow.reference_id || txId}`, new Date().toISOString());
            }
          }
        }
        createNotification(
          txRow.user_id,
          `${txRow.type === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} Approved`,
          bonusAmount > 0
            ? `Your deposit of $${txRow.amount} (${txRow.method}) was approved + $${bonusAmount.toFixed(2)} (50% Bonus) credited!`
            : `Your ${txRow.type.toLowerCase()} of $${txRow.amount} (${txRow.method}) was approved.`,
          'FUNDS'
        );
        const txUser = getUserByIdForEmail(txRow.user_id);
        if (txRow.type === 'DEPOSIT') sendDepositBillEmail(txUser, txRow, 'SUCCESS', bonusAmount);
        else if (txRow.type === 'WITHDRAWAL') sendWithdrawalBillEmail(txUser, txRow, 'SUCCESS');
      } else {
        db.prepare("UPDATE transactions SET status = 'REJECTED' WHERE id = ?").run(txId);
        if (txRow.type === 'WITHDRAWAL') {
          db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(txRow.amount, txRow.wallet_id);
        }
        createNotification(
          txRow.user_id,
          `${txRow.type === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} Rejected`,
          `Your ${txRow.type.toLowerCase()} of $${txRow.amount} (${txRow.method}) was rejected.`,
          'FUNDS'
        );
        const txUser = getUserByIdForEmail(txRow.user_id);
        if (txRow.type === 'DEPOSIT') sendDepositBillEmail(txUser, txRow, 'REJECTED', 0);
        else if (txRow.type === 'WITHDRAWAL') sendWithdrawalBillEmail(txUser, txRow, 'REJECTED');
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = mapTransaction(db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId));
    sendJson(res, 200, { transaction: updated });
    return true;
  }

  // 4. KYC Verification Queue
  if (method === 'GET' && pathname === '/api/admin/kyc') {
    const rows = db
      .prepare(`
        SELECT k.*, u.email AS user_email, u.full_name AS user_name
        FROM kyc_documents k
        LEFT JOIN users u ON u.id = k.user_id
        ORDER BY k.created_at DESC
        LIMIT 100
      `)
      .all();
    sendJson(res, 200, { documents: rows });
    return true;
  }

  const kycMatch = pathname.match(/^\/api\/admin\/kyc\/([^/]+)\/(verify|reject)$/);
  if (method === 'POST' && kycMatch) {
    const [, docId, action] = kycMatch;
    const doc = db.prepare('SELECT * FROM kyc_documents WHERE id = ?').get(docId);
    if (!doc) {
      sendJson(res, 404, { error: 'KYC document not found' });
      return true;
    }
    const nextStatus = action === 'verify' ? 'VERIFIED' : 'REJECTED';
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE kyc_documents SET status = ? WHERE id = ?').run(nextStatus, docId);
      db.prepare('UPDATE users SET kyc_status = ? WHERE id = ?').run(nextStatus, doc.user_id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    createNotification(
      doc.user_id,
      `KYC ${nextStatus}`,
      `Your ${doc.doc_type} document (${doc.doc_number}) has been ${nextStatus.toLowerCase()}.`,
      'KYC'
    );
    const kycUser = getUserByIdForEmail(doc.user_id);
    sendKycStatusEmail(kycUser, nextStatus, doc);
    sendJson(res, 200, { document: mapKycDocument(db.prepare('SELECT * FROM kyc_documents WHERE id = ?').get(docId)) });
    return true;
  }

  // 5. Open Positions (Risk Monitor)
  if (method === 'GET' && pathname === '/api/admin/positions') {
    const rows = db
      .prepare(`
        SELECT p.*, u.email AS user_email
        FROM positions p
        LEFT JOIN users u ON u.id = p.user_id
        WHERE p.status = 'OPEN'
        ORDER BY p.opened_at DESC
        LIMIT 100
      `)
      .all();
    const positions = rows.map((r) => {
      const pos = mapPosition(r);
      const st = marketState[pos.symbol];
      return {
        ...pos,
        userEmail: r.user_email,
        currentPrice: st ? (pos.side === 'BUY' ? st.bid : st.ask) : pos.openPrice,
        unrealizedPnl: calculatePositionPnl(pos)
      };
    });
    sendJson(res, 200, { positions });
    return true;
  }

  const closePosMatch = pathname.match(/^\/api\/admin\/positions\/([^/]+)\/close$/);
  if (method === 'POST' && closePosMatch) {
    const posId = closePosMatch[1];
    const row = db.prepare("SELECT * FROM positions WHERE id = ? AND status = 'OPEN'").get(posId);
    if (!row) {
      sendJson(res, 404, { error: 'Open position not found' });
      return true;
    }
    const pos = mapPosition(row);
    const st = marketState[pos.symbol];
    const closePrice = st ? (pos.side === 'BUY' ? st.bid : st.ask) : pos.openPrice;
    const pnl = calculatePositionPnl(pos);
    const closedAt = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE positions
        SET status = 'CLOSED', close_price = ?, realized_pnl = ?, close_reason = 'ADMIN_FORCE', closed_at = ?
        WHERE id = ?
      `).run(closePrice, pnl, closedAt, posId);
      db.prepare('UPDATE wallets SET balance = balance + ?, locked_margin = MAX(0, locked_margin - ?) WHERE user_id = ? AND account_type = ?').run(
        pnl,
        pos.margin || 0,
        pos.userId,
        pos.accountType
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    createNotification(pos.userId, `Position Force-Closed: ${pos.symbol}`, `Admin closed ${pos.side} ${pos.lots} lots at ${closePrice}.`, 'TRADE');
    sendJson(res, 200, { ok: true, id: posId, closePrice, realizedPnl: pnl });
    return true;
  }

  // 6. Support Tickets
  if (method === 'GET' && pathname === '/api/admin/tickets') {
    const rows = db
      .prepare(`
        SELECT s.*, u.email AS user_email, u.full_name AS user_name
        FROM support_tickets s
        LEFT JOIN users u ON u.id = s.user_id
        ORDER BY s.created_at DESC
        LIMIT 100
      `)
      .all();
    sendJson(res, 200, { tickets: rows });
    return true;
  }

  const ticketPatchMatch = pathname.match(/^\/api\/admin\/tickets\/([^/]+)$/);
  if (method === 'PATCH' && ticketPatchMatch) {
    const ticketId = ticketPatchMatch[1];
    const row = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticketId);
    if (!row) {
      sendJson(res, 404, { error: 'Ticket not found' });
      return true;
    }
    const body = await readJsonBody(req);
    const status = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(body.status) ? body.status : 'RESOLVED';
    db.prepare('UPDATE support_tickets SET status = ? WHERE id = ?').run(status, ticketId);
    createNotification(row.user_id, `Ticket Updated (#${ticketId})`, `Your support ticket "${row.subject}" is now ${status}.`, 'SUPPORT');
    sendJson(res, 200, { ticket: db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticketId) });
    return true;
  }

  // 7. Platform Analytics
  if (method === 'GET' && pathname === '/api/admin/analytics') {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dayKey = d.toISOString().slice(0, 10);
      const dep =
        db
          .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'DEPOSIT' AND status = 'SUCCESS' AND substr(created_at, 1, 10) = ?")
          .get(dayKey)?.s || 0;
      const wd =
        db
          .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'WITHDRAWAL' AND status = 'SUCCESS' AND substr(created_at, 1, 10) = ?")
          .get(dayKey)?.s || 0;
      const lots =
        db
          .prepare('SELECT COALESCE(SUM(lots), 0) AS s FROM positions WHERE substr(opened_at, 1, 10) = ?')
          .get(dayKey)?.s || 0;
      days.push({
        day: dayKey.slice(5),
        deposits: roundPrice(dep, 2),
        withdrawals: roundPrice(wd, 2),
        lots: roundPrice(lots, 2)
      });
    }

    const topSymbols = db
      .prepare(`
        SELECT symbol, COUNT(*) AS trades, COALESCE(SUM(lots), 0) AS totalLots, COALESCE(SUM(realized_pnl), 0) AS totalPnl
        FROM positions
        GROUP BY symbol
        ORDER BY trades DESC
        LIMIT 8
      `)
      .all();

    const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt || 0;
    const verifiedUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE kyc_status = 'VERIFIED'").get()?.cnt || 0;
    const fundedUsers = db.prepare("SELECT COUNT(DISTINCT user_id) AS cnt FROM transactions WHERE type = 'DEPOSIT' AND status = 'SUCCESS'").get()?.cnt || 0;
    const activeTraders = db.prepare('SELECT COUNT(DISTINCT user_id) AS cnt FROM positions').get()?.cnt || 0;
    const copyTraders = db.prepare("SELECT COUNT(DISTINCT user_id) AS cnt FROM copy_subscriptions WHERE status = 'ACTIVE'").get()?.cnt || 0;

    const recentEvents = db
      .prepare(`
        SELECT e.*, u.email AS user_email
        FROM analytics_events e
        LEFT JOIN users u ON u.id = e.user_id
        ORDER BY e.created_at DESC
        LIMIT 25
      `)
      .all();

    sendJson(res, 200, {
      dailySeries: days,
      topSymbols,
      funnel: { totalUsers, verifiedUsers, fundedUsers, activeTraders, copyTraders },
      recentEvents
    });
    return true;
  }

  // 8. Live Data Feeds Management
  if (method === 'GET' && pathname === '/api/admin/feeds') {
    const customFeeds = db.prepare('SELECT * FROM market_feeds ORDER BY created_at DESC').all();
    const builtinFeeds = Object.values(INSTRUMENTS)
      .filter((i) => !i.isCustom)
      .map((i) => ({
        symbol: i.symbol,
        name: i.name,
        category: i.category,
        provider: i.source,
        bid: marketState[i.symbol]?.bid,
        ask: marketState[i.symbol]?.ask
      }));
    sendJson(res, 200, { customFeeds, builtinFeeds });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/feeds/test') {
    const body = await readJsonBody(req);
    const result = await testFeedFetch(body);
    sendJson(res, result.ok ? 200 : 400, result);
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/feeds') {
    const body = await readJsonBody(req);
    const symbol = String(body.symbol || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const name = String(body.name || symbol).trim();
    const category = String(body.category || 'Forex').trim();
    const provider = ['rest_poll', 'binance_symbol', 'custom_ws', 'sim'].includes(body.provider)
      ? body.provider
      : 'rest_poll';
    const endpointUrl = String(body.endpointUrl || '').trim();
    const jsonPath = String(body.jsonPath || 'price').trim();
    const remoteSymbol = String(body.remoteSymbol || symbol).trim().toUpperCase();
    const basePrice = Number(body.basePrice) || 100;
    const spread = Number(body.spread) >= 0 ? Number(body.spread) : 0.01;
    const digits = Math.min(6, Math.max(0, Number(body.digits) ?? 2));
    const contractSize = Number(body.contractSize) || 1;
    const pollIntervalMs = Math.max(1000, Math.min(60000, Number(body.pollIntervalMs) || 3000));
    const apiKey = body.apiKey ? String(body.apiKey).trim() : null;

    if (!symbol) {
      sendJson(res, 400, { error: 'Valid symbol is required' });
      return true;
    }

    const now = new Date().toISOString();
    const existing = db.prepare('SELECT id FROM market_feeds WHERE symbol = ?').get(symbol);
    if (existing) {
      db.prepare(`
        UPDATE market_feeds
        SET name = ?, category = ?, provider = ?, endpoint_url = ?, json_path = ?, remote_symbol = ?,
            base_price = ?, spread = ?, digits = ?, contract_size = ?, poll_interval_ms = ?, api_key = ?, enabled = 1
        WHERE id = ?
      `).run(name, category, provider, endpointUrl, jsonPath, remoteSymbol, basePrice, spread, digits, contractSize, pollIntervalMs, apiKey, existing.id);
    } else {
      db.prepare(`
        INSERT INTO market_feeds (
          id, symbol, name, category, provider, endpoint_url, json_path, remote_symbol,
          base_price, spread, digits, contract_size, poll_interval_ms, api_key, enabled, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(uid('fed'), symbol, name, category, provider, endpointUrl, jsonPath, remoteSymbol, basePrice, spread, digits, contractSize, pollIntervalMs, apiKey, now);
    }

    const row = db.prepare('SELECT * FROM market_feeds WHERE symbol = ?').get(symbol);
    registerCustomFeed(row);
    sendJson(res, 201, { feed: row });
    return true;
  }

  const delFeedMatch = pathname.match(/^\/api\/admin\/feeds\/([^/]+)$/);
  if (method === 'DELETE' && delFeedMatch) {
    const feedId = delFeedMatch[1];
    const row = db.prepare('SELECT * FROM market_feeds WHERE id = ?').get(feedId);
    if (!row) {
      sendJson(res, 404, { error: 'Feed not found' });
      return true;
    }
    db.prepare('DELETE FROM market_feeds WHERE id = ?').run(feedId);
    unregisterCustomFeed(row.symbol);
    sendJson(res, 200, { ok: true, symbol: row.symbol });
    return true;
  }

  // 9. Payment Methods, Wallet Addresses & Gateways
  if (method === 'GET' && pathname === '/api/admin/payment-configs') {
    ensurePaymentConfigs(db);
    const rows = db.prepare('SELECT * FROM payment_configs ORDER BY method_key ASC').all();
    sendJson(res, 200, { configs: rows });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/payment-configs') {
    ensurePaymentConfigs(db);
    const body = await readJsonBody(req);
    const methodKey = String(body.methodKey || '').trim();
    const address = String(body.address || '').trim();
    if (!methodKey || !address) {
      sendJson(res, 400, { error: 'methodKey and address/UPI/account are required' });
      return true;
    }
    const title = String(body.title || methodKey).trim();
    const type = ['CRYPTO', 'UPI', 'BANK', 'GATEWAY'].includes(String(body.type || '').toUpperCase())
      ? String(body.type).toUpperCase()
      : 'CRYPTO';
    const network = String(body.network || '').trim();
    const accountName = String(body.accountName || '').trim();
    const ifsc = String(body.ifsc || '').trim();
    const minDeposit = Math.max(1, Number(body.minDeposit) || 10);
    const fxRate = body.fxRate ? Number(body.fxRate) : null;
    const gatewayKey = body.gatewayKey ? String(body.gatewayKey).trim() : null;
    const gatewaySecret = body.gatewaySecret ? String(body.gatewaySecret).trim() : null;
    const note = String(body.note || '').trim();
    const enabled = body.enabled === false || body.enabled === 0 ? 0 : 1;
    const now = new Date().toISOString();

    const existing = db.prepare('SELECT id, method_key, gateway_secret FROM payment_configs WHERE LOWER(method_key) = LOWER(?)').get(methodKey);
    if (existing) {
      const nextSecret = gatewaySecret !== null ? gatewaySecret : existing.gateway_secret;
      db.prepare(`
        UPDATE payment_configs
        SET title = ?, type = ?, network = ?, address = ?, account_name = ?, ifsc = ?, min_deposit = ?,
            fx_rate = ?, gateway_key = ?, gateway_secret = ?, note = ?, enabled = ?, updated_at = ?
        WHERE id = ?
      `).run(title, type, network, address, accountName, ifsc, minDeposit, fxRate, gatewayKey, nextSecret, note, enabled, now, existing.id);
    } else {
      db.prepare(`
        INSERT INTO payment_configs (
          id, method_key, title, type, network, address, account_name, ifsc, min_deposit, fx_rate,
          gateway_key, gateway_secret, note, enabled, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(uid('pay'), methodKey, title, type, network, address, accountName, ifsc, minDeposit, fxRate, gatewayKey, gatewaySecret, note, enabled, now);
    }

    const row = db.prepare('SELECT * FROM payment_configs WHERE LOWER(method_key) = LOWER(?)').get(methodKey);
    sendJson(res, 201, { config: row });
    return true;
  }

  const delPayMatch = pathname.match(/^\/api\/admin\/payment-configs\/([^/]+)$/);
  if (method === 'DELETE' && delPayMatch) {
    db.prepare('DELETE FROM payment_configs WHERE id = ?').run(delPayMatch[1]);
    sendJson(res, 200, { ok: true });
    return true;
  }

  // 10. MT5 Server & Bridge Configuration
  if (method === 'GET' && pathname === '/api/admin/mt5-config') {
    const rows = db.prepare("SELECT key, value, updated_at FROM system_settings WHERE key LIKE 'mt5_%'").all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    sendJson(res, 200, {
      config: {
        serverLive: map.mt5_server_live || 'AureliaFx-MT5 4',
        serverDemo: map.mt5_server_demo || 'AureliaFx-MT5 Demo',
        bridgeUrl: map.mt5_bridge_url || '',
        bridgeToken: map.mt5_bridge_token || ''
      }
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/mt5-config') {
    const body = await readJsonBody(req);
    const now = new Date().toISOString();
    const pairs = [
      ['mt5_server_live', String(body.serverLive || 'AureliaFx-MT5 4').trim()],
      ['mt5_server_demo', String(body.serverDemo || 'AureliaFx-MT5 Demo').trim()],
      ['mt5_bridge_url', String(body.bridgeUrl || '').trim()],
      ['mt5_bridge_token', String(body.bridgeToken || '').trim()]
    ];
    const upsert = db.prepare(`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    for (const [k, v] of pairs) {
      upsert.run(k, v, now);
    }
    sendJson(res, 200, {
      ok: true,
      config: {
        serverLive: pairs[0][1],
        serverDemo: pairs[1][1],
        bridgeUrl: pairs[2][1],
        bridgeToken: pairs[3][1]
      }
    });
    return true;
  }

  // 11. Email & SMTP Integration Settings + Logs
  if (method === 'GET' && pathname === '/api/admin/email-config') {
    const cfg = getEmailConfig();
    const logs = db.prepare('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 40').all();
    sendJson(res, 200, {
      config: {
        provider: cfg.provider,
        apiKey: cfg.apiKey ? `${cfg.apiKey.slice(0, 6)}••••` : '',
        hasApiKey: Boolean(cfg.apiKey),
        fromEmail: cfg.fromEmail,
        fromName: cfg.fromName,
        appUrl: cfg.appUrl
      },
      logs
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/email-config') {
    const body = await readJsonBody(req);
    const now = new Date().toISOString();
    const pairs = [
      ['email_provider', String(body.provider || 'resend').trim().toLowerCase()],
      ['email_from', String(body.fromEmail || 'noreply@aureliafx.com').trim()],
      ['email_from_name', String(body.fromName || 'Aurelia Fx').trim()],
      ['email_app_url', String(body.appUrl || 'https://aureliafx.up.railway.app').trim()]
    ];
    if (body.apiKey && !String(body.apiKey).includes('••••')) {
      pairs.push(['email_api_key', String(body.apiKey).trim()]);
    }
    const upsert = db.prepare(`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    for (const [k, v] of pairs) {
      upsert.run(k, v, now);
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/email-test') {
    const body = await readJsonBody(req);
    const to = String(body.to || adminUser.email || '').trim();
    if (!to || !to.includes('@')) {
      sendJson(res, 400, { error: 'Valid recipient email required' });
      return true;
    }
    const result = await sendTransactionalEmail({
      to,
      subject: 'Aurelia Fx — Test Email Integration',
      template: 'ADMIN_TEST',
      html: `<p>Hello from <strong>Aurelia Fx</strong>! Your transactional email integration is working.</p>`
    });
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
