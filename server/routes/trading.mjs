import {
  getDb,
  uid,
  roundPrice,
  ensureUserWallets,
  mapOrder,
  mapPosition,
  createNotification,
  awardLoyaltyPoints
} from '../db.mjs';
import { INSTRUMENTS, marketState } from '../markets.mjs';

export function calculateMargin(symbol, lots, price) {
  const cfg = INSTRUMENTS[symbol];
  if (!cfg) return 0;
  const notional = lots * cfg.contractSize * price;
  return roundPrice(Math.max(lots * 100, notional * 0.01), 2);
}

export function calculatePositionPnl(pos) {
  const cfg = INSTRUMENTS[pos.symbol];
  const st = marketState[pos.symbol];
  if (!cfg || !st) return 0;
  const closePrice = pos.side === 'BUY' ? st.bid : st.ask;
  const diff = pos.side === 'BUY' ? closePrice - pos.openPrice : pos.openPrice - closePrice;
  return roundPrice(diff * pos.lots * cfg.contractSize, 2);
}

export function getWalletSummary(userId, accountType) {
  const db = getDb();
  const { demo, live } = ensureUserWallets(userId);
  const wallet = accountType === 'live' ? live : demo;

  const openRows = db
    .prepare("SELECT * FROM positions WHERE user_id = ? AND account_type = ? AND status = 'OPEN'")
    .all(userId, accountType);

  let unrealizedPnl = 0;
  let lockedMargin = 0;
  for (const row of openRows) {
    const pos = mapPosition(row);
    unrealizedPnl += calculatePositionPnl(pos);
    lockedMargin += pos.margin || 0;
  }

  unrealizedPnl = roundPrice(unrealizedPnl, 2);
  lockedMargin = roundPrice(lockedMargin, 2);
  const balance = roundPrice(wallet.balance, 2);
  const credit = roundPrice(wallet.credit || 0, 2);
  const equity = roundPrice(balance + credit + unrealizedPnl, 2);
  const freeMargin = roundPrice(equity - lockedMargin, 2);
  const marginLevel = lockedMargin > 0 ? roundPrice((equity / lockedMargin) * 100, 2) : 0;

  return {
    id: wallet.id,
    accountType,
    currency: wallet.currency,
    balance,
    credit,
    equity,
    lockedMargin,
    freeMargin,
    unrealizedPnl,
    marginLevel
  };
}

function syncWalletLockedMargin(userId, accountType) {
  const db = getDb();
  const row = db
    .prepare("SELECT COALESCE(SUM(margin), 0) AS total FROM positions WHERE user_id = ? AND account_type = ? AND status = 'OPEN'")
    .get(userId, accountType);
  const locked = roundPrice(row?.total || 0, 2);
  db.prepare('UPDATE wallets SET locked_margin = ? WHERE user_id = ? AND account_type = ?').run(
    locked,
    userId,
    accountType
  );
}

function closePositionInternal(pos, closePrice, reason = 'MANUAL') {
  const db = getDb();
  const cfg = INSTRUMENTS[pos.symbol];
  const diff = pos.side === 'BUY' ? closePrice - pos.openPrice : pos.openPrice - closePrice;
  const realizedPnl = roundPrice(diff * pos.lots * cfg.contractSize, 2);
  const closedAt = new Date().toISOString();

  db.prepare(`
    UPDATE positions
    SET status = 'CLOSED', close_price = ?, realized_pnl = ?, close_reason = ?, closed_at = ?
    WHERE id = ?
  `).run(closePrice, realizedPnl, reason, closedAt, pos.id);

  const walletRow = db
    .prepare('SELECT balance FROM wallets WHERE user_id = ? AND account_type = ?')
    .get(pos.userId, pos.accountType);
  if (walletRow) {
    const nextBalance = roundPrice(walletRow.balance + realizedPnl, 2);
    db.prepare('UPDATE wallets SET balance = ? WHERE user_id = ? AND account_type = ?').run(
      nextBalance,
      pos.userId,
      pos.accountType
    );
  }

  syncWalletLockedMargin(pos.userId, pos.accountType);
  awardLoyaltyPoints(pos.userId, pos.lots);

  if (reason !== 'MANUAL') {
    const sign = realizedPnl >= 0 ? '+' : '';
    createNotification(
      pos.userId,
      `${pos.symbol} Closed (${reason})`,
      `${pos.side} ${pos.lots} lots closed at ${closePrice} (${sign}$${realizedPnl.toFixed(2)}).`,
      'TRADE'
    );
  }

  return {
    ...pos,
    status: 'CLOSED',
    closePrice,
    realizedPnl,
    closeReason: reason,
    closedAt
  };
}

export function evaluatePositionTriggers(symbol) {
  const st = marketState[symbol];
  if (!st) return;
  const db = getDb();

  const openRows = db
    .prepare("SELECT * FROM positions WHERE symbol = ? AND status = 'OPEN'")
    .all(symbol);
  const pendingRows = db
    .prepare("SELECT * FROM orders WHERE symbol = ? AND status = 'PENDING' AND order_type = 'LIMIT'")
    .all(symbol);
  const alertRows = db
    .prepare("SELECT * FROM price_alerts WHERE symbol = ? AND status = 'ACTIVE'")
    .all(symbol);

  if (openRows.length === 0 && pendingRows.length === 0 && alertRows.length === 0) return;

  db.exec('BEGIN');
  try {
    const affectedAccounts = new Set();

    // 1. Check SL / TP on open positions
    for (const row of openRows) {
      const pos = mapPosition(row);
      const closePrice = pos.side === 'BUY' ? st.bid : st.ask;
      const hitSl =
        pos.sl != null &&
        pos.sl > 0 &&
        ((pos.side === 'BUY' && closePrice <= pos.sl) || (pos.side === 'SELL' && closePrice >= pos.sl));
      const hitTp =
        pos.tp != null &&
        pos.tp > 0 &&
        ((pos.side === 'BUY' && closePrice >= pos.tp) || (pos.side === 'SELL' && closePrice <= pos.tp));

      if (hitSl || hitTp) {
        closePositionInternal(pos, closePrice, hitTp ? 'TP' : 'SL');
      } else {
        affectedAccounts.add(`${pos.userId}::${pos.accountType}`);
      }
    }

    // 2. Check pending LIMIT orders
    for (const row of pendingRows) {
      const ord = mapOrder(row);
      const fillPrice = ord.side === 'BUY' ? st.ask : st.bid;
      const triggered =
        (ord.side === 'BUY' && fillPrice <= ord.limitPrice) ||
        (ord.side === 'SELL' && fillPrice >= ord.limitPrice);
      if (!triggered) continue;

      const margin = calculateMargin(symbol, ord.lots, fillPrice);
      const summary = getWalletSummary(ord.userId, ord.accountType);
      if (summary.freeMargin < margin) {
        db.prepare("UPDATE orders SET status = 'REJECTED', reject_reason = ? WHERE id = ?").run(
          'Insufficient free margin',
          ord.id
        );
        continue;
      }

      const nowIso = new Date().toISOString();
      db.prepare("UPDATE orders SET status = 'FILLED', filled_price = ?, filled_at = ? WHERE id = ?").run(
        fillPrice,
        nowIso,
        ord.id
      );

      db.prepare(`
        INSERT INTO positions (
          id, user_id, order_id, account_type, symbol, side, lots, open_price,
          close_price, margin, sl, tp, realized_pnl, status, opened_at, closed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, 'OPEN', ?, NULL)
      `).run(
        uid('pos'),
        ord.userId,
        ord.id,
        ord.accountType,
        ord.symbol,
        ord.side,
        ord.lots,
        fillPrice,
        margin,
        ord.sl || null,
        ord.tp || null,
        nowIso
      );

      syncWalletLockedMargin(ord.userId, ord.accountType);
      createNotification(
        ord.userId,
        `Limit Order Filled: ${ord.symbol}`,
        `${ord.side} ${ord.lots} lots filled at ${fillPrice}.`,
        'TRADE'
      );
    }

    // 3. Check 20% Margin Stop-Out on accounts with open positions
    for (const key of affectedAccounts) {
      const [userId, accountType] = key.split('::');
      const summary = getWalletSummary(userId, accountType);
      if (summary.lockedMargin > 0 && summary.marginLevel < 20) {
        const acctOpen = db
          .prepare("SELECT * FROM positions WHERE user_id = ? AND account_type = ? AND status = 'OPEN'")
          .all(userId, accountType)
          .map(mapPosition);
        if (acctOpen.length > 0) {
          acctOpen.sort((a, b) => calculatePositionPnl(a) - calculatePositionPnl(b));
          const worst = acctOpen[0];
          const worstSt = marketState[worst.symbol];
          if (worstSt) {
            const closePrice = worst.side === 'BUY' ? worstSt.bid : worstSt.ask;
            closePositionInternal(worst, closePrice, 'STOP_OUT');
          }
        }
      }
    }

    // 4. Check Price Alerts
    for (const alert of alertRows) {
      const hit =
        (alert.condition === 'ABOVE' && st.bid >= alert.target_price) ||
        (alert.condition === 'BELOW' && st.bid <= alert.target_price);
      if (hit) {
        const nowIso = new Date().toISOString();
        db.prepare("UPDATE price_alerts SET status = 'TRIGGERED', triggered_at = ? WHERE id = ?").run(
          nowIso,
          alert.id
        );
        createNotification(
          alert.user_id,
          `Price Alert: ${alert.symbol}`,
          `${alert.symbol} reached ${st.bid} (${alert.condition} ${alert.target_price}).`,
          'ALERT'
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[trading] Trigger evaluation error:', err.message);
  }
}

export async function handleTradingRoutes(
  req,
  res,
  { pathname, method, urlObj, sendJson, readJsonBody, authenticateRequest }
) {
  const db = getDb();

  if (method === 'POST' && pathname === '/api/orders') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const body = await readJsonBody(req);
    const symbol = String(body.symbol || '').toUpperCase();
    const side = String(body.side || '').toUpperCase();
    const orderType = String(body.orderType || 'MARKET').toUpperCase();
    const lots = Number(body.lots);
    const sl = body.sl != null && body.sl !== '' ? Number(body.sl) : null;
    const tp = body.tp != null && body.tp !== '' ? Number(body.tp) : null;
    const limitPrice = body.limitPrice != null && body.limitPrice !== '' ? Number(body.limitPrice) : null;

    const cfg = INSTRUMENTS[symbol];
    if (!cfg) {
      sendJson(res, 400, { error: 'Invalid symbol' });
      return true;
    }
    if (side !== 'BUY' && side !== 'SELL') {
      sendJson(res, 400, { error: 'Side must be BUY or SELL' });
      return true;
    }
    if (!Number.isFinite(lots) || lots <= 0) {
      sendJson(res, 400, { error: 'Lots must be > 0' });
      return true;
    }
    if (!['MARKET', 'LIMIT', 'STOP'].includes(orderType)) {
      sendJson(res, 400, { error: 'orderType must be MARKET, LIMIT, or STOP' });
      return true;
    }
    const isPendingOrder = orderType === 'LIMIT' || orderType === 'STOP';
    if (isPendingOrder && (!Number.isFinite(limitPrice) || limitPrice <= 0)) {
      sendJson(res, 400, { error: 'Valid limitPrice required for pending order' });
      return true;
    }

    const accountType = user.activeAccount || 'demo';
    const st = marketState[symbol];
    const execPrice = orderType === 'MARKET' ? (side === 'BUY' ? st.ask : st.bid) : limitPrice;
    const margin = calculateMargin(symbol, lots, execPrice);
    const walletSummary = getWalletSummary(user.id, accountType);

    if (walletSummary.freeMargin < margin) {
      sendJson(res, 400, {
        error: `Insufficient free margin (need $${margin.toFixed(2)}, free $${walletSummary.freeMargin.toFixed(2)})`
      });
      return true;
    }

    const nowIso = new Date().toISOString();
    const orderId = uid('ord');
    const cleanLimit = isPendingOrder ? roundPrice(limitPrice, cfg.digits) : null;
    const cleanSl = sl && Number.isFinite(sl) ? roundPrice(sl, cfg.digits) : null;
    const cleanTp = tp && Number.isFinite(tp) ? roundPrice(tp, cfg.digits) : null;
    const status = orderType === 'MARKET' ? 'FILLED' : 'PENDING';
    const filledPrice = orderType === 'MARKET' ? execPrice : null;

    db.prepare(`
      INSERT INTO orders (
        id, user_id, account_type, symbol, side, order_type, lots, limit_price,
        sl, tp, status, filled_price, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      user.id,
      accountType,
      symbol,
      side,
      orderType,
      lots,
      cleanLimit,
      cleanSl,
      cleanTp,
      status,
      filledPrice,
      nowIso
    );

    const order = mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));
    let position = null;

    if (orderType === 'MARKET') {
      const posId = uid('pos');
      db.prepare(`
        INSERT INTO positions (
          id, user_id, order_id, account_type, symbol, side, lots, open_price,
          close_price, margin, sl, tp, realized_pnl, status, opened_at, closed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, 'OPEN', ?, NULL)
      `).run(posId, user.id, orderId, accountType, symbol, side, lots, execPrice, margin, cleanSl, cleanTp, nowIso);
      syncWalletLockedMargin(user.id, accountType);
      position = mapPosition(db.prepare('SELECT * FROM positions WHERE id = ?').get(posId));
    }

    sendJson(res, 201, { order, position });
    return true;
  }

  if (method === 'GET' && pathname === '/api/positions') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const accountType = urlObj.searchParams.get('accountType') || user.activeAccount || 'demo';

    const openPositions = db
      .prepare("SELECT * FROM positions WHERE user_id = ? AND account_type = ? AND status = 'OPEN'")
      .all(user.id, accountType)
      .map(mapPosition)
      .map((p) => {
        const st = marketState[p.symbol];
        const currentPrice = st ? (p.side === 'BUY' ? st.bid : st.ask) : p.openPrice;
        return {
          ...p,
          currentPrice,
          pnl: calculatePositionPnl(p)
        };
      });

    const pendingOrders = db
      .prepare(
        "SELECT * FROM orders WHERE user_id = ? AND account_type = ? AND status = 'PENDING' ORDER BY created_at DESC"
      )
      .all(user.id, accountType)
      .map(mapOrder);

    const closedPositions = db
      .prepare(
        "SELECT * FROM positions WHERE user_id = ? AND account_type = ? AND status = 'CLOSED' ORDER BY closed_at DESC LIMIT 100"
      )
      .all(user.id, accountType)
      .map(mapPosition);

    sendJson(res, 200, {
      positions: openPositions,
      orders: pendingOrders,
      closedPositions
    });
    return true;
  }

  const closeMatch = pathname.match(/^\/api\/positions\/([^/]+)\/close$/);
  if (method === 'POST' && closeMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const posId = closeMatch[1];
    const row = db
      .prepare("SELECT * FROM positions WHERE id = ? AND user_id = ? AND status = 'OPEN'")
      .get(posId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Open position not found' });
      return true;
    }

    const pos = mapPosition(row);
    const st = marketState[pos.symbol];
    const closePrice = pos.side === 'BUY' ? st.bid : st.ask;
    const closedPos = closePositionInternal(pos, closePrice, 'MANUAL');

    sendJson(res, 200, {
      position: closedPos,
      wallet: getWalletSummary(user.id, pos.accountType)
    });
    return true;
  }

  const patchPosMatch = pathname.match(/^\/api\/positions\/([^/]+)$/);
  if (method === 'PATCH' && patchPosMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const posId = patchPosMatch[1];
    const row = db
      .prepare("SELECT * FROM positions WHERE id = ? AND user_id = ? AND status = 'OPEN'")
      .get(posId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Open position not found' });
      return true;
    }

    const pos = mapPosition(row);
    const body = await readJsonBody(req);
    const cfg = INSTRUMENTS[pos.symbol];
    let nextSl = pos.sl;
    let nextTp = pos.tp;

    if ('sl' in body) {
      nextSl =
        body.sl != null && body.sl !== '' && Number(body.sl) > 0
          ? roundPrice(Number(body.sl), cfg.digits)
          : null;
    }
    if ('tp' in body) {
      nextTp =
        body.tp != null && body.tp !== '' && Number(body.tp) > 0
          ? roundPrice(Number(body.tp), cfg.digits)
          : null;
    }

    db.prepare('UPDATE positions SET sl = ?, tp = ? WHERE id = ?').run(nextSl, nextTp, pos.id);
    const updated = mapPosition(db.prepare('SELECT * FROM positions WHERE id = ?').get(pos.id));
    sendJson(res, 200, { position: { ...updated, pnl: calculatePositionPnl(updated) } });
    return true;
  }

  const delOrderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (method === 'DELETE' && delOrderMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    const ordId = delOrderMatch[1];
    const row = db
      .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'PENDING'")
      .get(ordId, user.id);
    if (!row) {
      sendJson(res, 404, { error: 'Pending order not found' });
      return true;
    }

    const cancelledAt = new Date().toISOString();
    db.prepare("UPDATE orders SET status = 'CANCELLED', cancelled_at = ? WHERE id = ?").run(cancelledAt, ordId);
    const ord = mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(ordId));
    sendJson(res, 200, { order: ord });
    return true;
  }

  return false;
}
