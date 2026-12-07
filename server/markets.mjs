import { WebSocketServer, WebSocket } from 'ws';
import { getDb, roundPrice } from './db.mjs';

export const INSTRUMENTS = {
  XAUUSD: {
    symbol: 'XAUUSD',
    binanceSymbol: 'PAXGUSDT',
    name: 'Gold / US Dollar',
    category: 'Metals',
    base: 2685.50,
    spread: 0.35,
    digits: 2,
    contractSize: 100,
    minLot: 0.01,
    maxLot: 100,
    step: 0.28,
    source: 'binance'
  },
  EURUSD: {
    symbol: 'EURUSD',
    binanceSymbol: 'EURUSDT',
    name: 'Euro / US Dollar',
    category: 'Forex',
    base: 1.08520,
    spread: 0.00012,
    digits: 5,
    contractSize: 100000,
    minLot: 0.01,
    maxLot: 100,
    step: 0.00011,
    source: 'binance'
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    category: 'Forex',
    base: 1.27450,
    spread: 0.00018,
    digits: 5,
    contractSize: 100000,
    minLot: 0.01,
    maxLot: 100,
    step: 0.00014,
    source: 'sim'
  },
  BTCUSDT: {
    symbol: 'BTCUSDT',
    name: 'Bitcoin / Tether',
    category: 'Crypto',
    base: 96500.00,
    spread: 12.0,
    digits: 2,
    contractSize: 1,
    minLot: 0.01,
    maxLot: 50,
    step: 18.0,
    source: 'binance'
  },
  ETHUSDT: {
    symbol: 'ETHUSDT',
    name: 'Ethereum / Tether',
    category: 'Crypto',
    base: 3650.00,
    spread: 1.2,
    digits: 2,
    contractSize: 1,
    minLot: 0.01,
    maxLot: 200,
    step: 1.4,
    source: 'binance'
  },
  SOLUSDT: {
    symbol: 'SOLUSDT',
    name: 'Solana / Tether',
    category: 'Crypto',
    base: 235.00,
    spread: 0.15,
    digits: 2,
    contractSize: 1,
    minLot: 0.1,
    maxLot: 1000,
    step: 0.18,
    source: 'binance'
  }
};

export const marketState = {};
for (const [sym, cfg] of Object.entries(INSTRUMENTS)) {
  const open24h = roundPrice(cfg.base * (1 - (Math.random() * 0.016 - 0.008)), cfg.digits);
  marketState[sym] = {
    symbol: sym,
    bid: cfg.base,
    ask: roundPrice(cfg.base + cfg.spread, cfg.digits),
    open24h,
    change24h: roundPrice(((cfg.base - open24h) / open24h) * 100, 2),
    ts: Date.now()
  };
}

export function getMarketsList() {
  return Object.values(INSTRUMENTS).map((cfg) => {
    const st = marketState[cfg.symbol];
    return {
      symbol: cfg.symbol,
      name: cfg.name,
      category: cfg.category,
      digits: cfg.digits,
      spread: cfg.spread,
      contractSize: cfg.contractSize,
      minLot: cfg.minLot,
      maxLot: cfg.maxLot,
      bid: st.bid,
      ask: st.ask,
      change24h: st.change24h,
      ts: st.ts
    };
  });
}

let wss = null;
let binanceConnected = false;
let lastBinanceTickTs = 0;
let binanceRetryMs = 5000;
let priceUpdateHook = null;
let simTimer = null;

const BINANCE_WS_URL =
  'wss://stream.binance.com:9443/stream?streams=btcusdt@bookTicker/ethusdt@bookTicker/solusdt@bookTicker/paxgusdt@bookTicker/eurusdt@bookTicker';
const BINANCE_TO_LOCAL = {
  PAXGUSDT: 'XAUUSD',
  EURUSDT: 'EURUSD'
};

function broadcastTick(symbol) {
  const st = marketState[symbol];
  if (!st || !wss) return;
  const payload = JSON.stringify({
    type: 'tick',
    symbol,
    bid: st.bid,
    ask: st.ask,
    ts: st.ts
  });
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (client.subscribedSymbols && !client.subscribedSymbols.has(symbol)) continue;
    client.send(payload);
  }
}

function updateMarketPrice(symbol, bid, ask) {
  const cfg = INSTRUMENTS[symbol];
  if (!cfg) return;
  const st = marketState[symbol];
  st.bid = roundPrice(bid, cfg.digits);
  st.ask = roundPrice(ask, cfg.digits);
  st.change24h = roundPrice(((st.bid - st.open24h) / st.open24h) * 100, 2);
  st.ts = Date.now();
  if (typeof priceUpdateHook === 'function') {
    priceUpdateHook(symbol);
  }
  broadcastTick(symbol);
}

function connectBinanceWs() {
  let bws;
  try {
    bws = new WebSocket(BINANCE_WS_URL);
  } catch (err) {
    console.warn('[binance-ws] Init error, using fallback simulation:', err.message);
    setTimeout(connectBinanceWs, binanceRetryMs);
    return;
  }

  bws.on('open', () => {
    binanceConnected = true;
    binanceRetryMs = 5000;
    console.log('[binance-ws] Connected to Binance bookTicker stream');
  });

  bws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      const d = msg?.data;
      if (!d || !d.s || !d.b || !d.a) return;
      const rawSym = d.s.toUpperCase();
      const sym = BINANCE_TO_LOCAL[rawSym] || rawSym;
      if (!INSTRUMENTS[sym]) return;
      const bid = parseFloat(d.b);
      const ask = parseFloat(d.a);
      if (!Number.isFinite(bid) || !Number.isFinite(ask)) return;
      lastBinanceTickTs = Date.now();
      updateMarketPrice(sym, bid, ask);
    } catch {
      // ignore malformed frame
    }
  });

  bws.on('error', (err) => {
    binanceConnected = false;
    console.warn('[binance-ws] Error (falling back to simulation):', err.message);
  });

  bws.on('close', () => {
    binanceConnected = false;
    setTimeout(connectBinanceWs, binanceRetryMs);
    binanceRetryMs = Math.min(binanceRetryMs * 2, 30000);
  });
}

export function setupWebSocket(server, onPriceUpdate = null) {
  priceUpdateHook = onPriceUpdate;

  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    ws.subscribedSymbols = null;

    for (const sym of Object.keys(INSTRUMENTS)) {
      const st = marketState[sym];
      ws.send(
        JSON.stringify({
          type: 'tick',
          symbol: sym,
          bid: st.bid,
          ask: st.ask,
          ts: st.ts
        })
      );
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'subscribe' && Array.isArray(msg.symbols)) {
          ws.subscribedSymbols = new Set(msg.symbols.map((s) => String(s).toUpperCase()));
        }
      } catch {
        // ignore invalid client frames
      }
    });
  });

  if (!simTimer) {
    simTimer = setInterval(() => {
      const now = Date.now();
      const binanceAlive = binanceConnected && now - lastBinanceTickTs < 5000;

      for (const [sym, cfg] of Object.entries(INSTRUMENTS)) {
        if (cfg.source === 'binance' && binanceAlive) continue;
        const st = marketState[sym];
        const drift = (cfg.base - st.bid) * 0.015;
        const shock = (Math.random() - 0.5) * 2 * cfg.step;
        const nextBid = Math.max(cfg.spread, st.bid + drift + shock);
        updateMarketPrice(sym, nextBid, nextBid + cfg.spread);
      }
    }, 800);
    connectBinanceWs();
  }

  return wss;
}

const TF_SECONDS = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

function generateHistoricalCandles(symbol, tf = '15m', limit = 200) {
  const cfg = INSTRUMENTS[symbol] || INSTRUMENTS.XAUUSD;
  const st = marketState[cfg.symbol];
  const intervalSec = TF_SECONDS[tf] || 900;
  const nowSec = Math.floor(Date.now() / 1000);
  const endBarSec = nowSec - (nowSec % intervalSec);

  const volScale = Math.sqrt(intervalSec / 900);
  const barVol = cfg.step * 2.2 * volScale;
  const candles = new Array(limit);

  let close = st.bid;
  for (let i = limit - 1; i >= 0; i--) {
    const time = endBarSec - (limit - 1 - i) * intervalSec;
    const change = (Math.random() - 0.5) * 2 * barVol;
    const open = Math.max(cfg.spread, close - change);
    const wickUp = Math.random() * barVol * 0.85;
    const wickDown = Math.random() * barVol * 0.85;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(cfg.spread * 0.5, Math.min(open, close) - wickDown);

    candles[i] = {
      time,
      open: roundPrice(open, cfg.digits),
      high: roundPrice(high, cfg.digits),
      low: roundPrice(low, cfg.digits),
      close: roundPrice(close, cfg.digits),
      volume: Math.round(80 + Math.random() * 900)
    };
    close = open;
  }
  return candles;
}

export async function fetchCandles(symbol, tf = '15m', limit = 200) {
  const cfg = INSTRUMENTS[symbol];
  if (!cfg) return [];
  const safeTf = TF_SECONDS[tf] ? tf : '15m';
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 10), 500);

  if (cfg.source === 'binance') {
    try {
      const apiSym = cfg.binanceSymbol || cfg.symbol;
      const url = `https://api.binance.com/api/v3/klines?symbol=${apiSym}&interval=${safeTf}&limit=${safeLimit}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          return rows.map((r) => ({
            time: Math.floor(r[0] / 1000),
            open: roundPrice(parseFloat(r[1]), cfg.digits),
            high: roundPrice(parseFloat(r[2]), cfg.digits),
            low: roundPrice(parseFloat(r[3]), cfg.digits),
            close: roundPrice(parseFloat(r[4]), cfg.digits),
            volume: roundPrice(parseFloat(r[5]), 2)
          }));
        }
      }
    } catch {
      // fallback to generated candles below
    }
  }
  return generateHistoricalCandles(cfg.symbol, safeTf, safeLimit);
}

export async function handleMarketRoutes(req, res, { pathname, method, urlObj, sendJson }) {
  if (method === 'GET' && pathname === '/api/markets') {
    sendJson(res, 200, { markets: getMarketsList() });
    return true;
  }

  if (method === 'GET' && pathname === '/api/candles') {
    const symbol = (urlObj.searchParams.get('symbol') || 'XAUUSD').toUpperCase();
    const tf = urlObj.searchParams.get('tf') || '15m';
    const limit = urlObj.searchParams.get('limit') || '200';
    if (!INSTRUMENTS[symbol]) {
      sendJson(res, 404, { error: `Unknown symbol: ${symbol}` });
      return true;
    }
    const candles = await fetchCandles(symbol, tf, limit);
    sendJson(res, 200, { symbol, tf, candles });
    return true;
  }

  return false;
}

// ==================== DYNAMIC ADMIN LIVE DATA FEEDS ====================
const customPollers = new Map();
const customSockets = new Map();
const BUILTIN_SYMBOLS = new Set(Object.keys(INSTRUMENTS));

export function extractByPath(obj, dotPath = 'price') {
  if (obj == null) return null;
  if (typeof obj === 'number') return obj;
  const parts = String(dotPath || 'price').split('.').filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return null;
    cur = cur[part];
  }
  const num = Number(cur);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export async function testFeedFetch(feed) {
  const provider = feed.provider || 'rest_poll';
  if (provider === 'sim') {
    const base = Number(feed.basePrice || feed.base_price) || 100;
    return { ok: true, price: base, provider };
  }

  let url = String(feed.endpointUrl || feed.endpoint_url || '').trim();
  let jsonPath = String(feed.jsonPath || feed.json_path || 'price').trim();

  if (provider === 'binance_symbol') {
    const sym = String(feed.remoteSymbol || feed.remote_symbol || feed.symbol || '').toUpperCase();
    url = `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(sym)}`;
    jsonPath = 'price';
  }

  if (!url) return { ok: false, error: 'endpointUrl is required' };

  const headers = { Accept: 'application/json' };
  const apiKey = feed.apiKey || feed.api_key;
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
  if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
  const json = await resp.json();
  const price = extractByPath(json, jsonPath);
  if (price == null) {
    return { ok: false, error: `Could not extract numeric price at path "${jsonPath}"` };
  }
  return { ok: true, price, provider };
}

function stopCustomFeedWorkers(symbol) {
  if (customPollers.has(symbol)) {
    clearInterval(customPollers.get(symbol));
    customPollers.delete(symbol);
  }
  if (customSockets.has(symbol)) {
    try {
      customSockets.get(symbol).close();
    } catch {
      // ignore
    }
    customSockets.delete(symbol);
  }
}

export function unregisterCustomFeed(symbol) {
  const sym = String(symbol || '').toUpperCase();
  stopCustomFeedWorkers(sym);
  if (!BUILTIN_SYMBOLS.has(sym)) {
    delete INSTRUMENTS[sym];
    delete marketState[sym];
  }
}

export function registerCustomFeed(row) {
  const sym = String(row.symbol || '').toUpperCase();
  if (!sym) return;
  stopCustomFeedWorkers(sym);
  if (!row.enabled) return;

  const digits = Math.min(6, Math.max(0, Number(row.digits) ?? 2));
  const spread = Number(row.spread) >= 0 ? Number(row.spread) : 0.01;
  const base = Number(row.last_price || row.base_price) || 100;

  INSTRUMENTS[sym] = {
    symbol: sym,
    binanceSymbol: row.provider === 'binance_symbol' ? String(row.remote_symbol || sym).toUpperCase() : undefined,
    name: row.name || sym,
    category: row.category || 'Forex',
    base,
    spread,
    digits,
    contractSize: Number(row.contract_size) || 1,
    minLot: 0.01,
    maxLot: 100,
    step: roundPrice(Math.max(spread * 0.8, Math.pow(10, -digits)), digits),
    source: row.provider === 'binance_symbol' ? 'binance' : row.provider || 'rest_poll',
    isCustom: !BUILTIN_SYMBOLS.has(sym)
  };

  if (!marketState[sym]) {
    const open24h = roundPrice(base, digits);
    marketState[sym] = {
      symbol: sym,
      bid: roundPrice(base, digits),
      ask: roundPrice(base + spread, digits),
      open24h,
      change24h: 0,
      ts: Date.now()
    };
  }

  const db = getDb();
  const intervalMs = Math.max(1000, Math.min(60000, Number(row.poll_interval_ms) || 3000));

  if (row.provider === 'custom_ws' && row.endpoint_url) {
    const connectCustomWs = () => {
      try {
        const sock = new WebSocket(row.endpoint_url);
        customSockets.set(sym, sock);
        sock.on('message', (buf) => {
          try {
            const data = JSON.parse(buf.toString());
            const price = extractByPath(data, row.json_path || 'price');
            if (price != null) {
              updateMarketPrice(sym, price, price + spread);
              db.prepare('UPDATE market_feeds SET last_price = ?, last_error = NULL, last_sync_at = ? WHERE symbol = ?').run(
                price,
                new Date().toISOString(),
                sym
              );
            }
          } catch {
            // ignore non-json frames
          }
        });
        sock.on('error', (err) => {
          db.prepare('UPDATE market_feeds SET last_error = ? WHERE symbol = ?').run(err.message, sym);
        });
      } catch (err) {
        db.prepare('UPDATE market_feeds SET last_error = ? WHERE symbol = ?').run(err.message, sym);
      }
    };
    connectCustomWs();
    return;
  }

  if (row.provider === 'sim') {
    const timer = setInterval(() => {
      const cur = marketState[sym]?.bid || base;
      const delta = (Math.random() - 0.5) * 2 * (INSTRUMENTS[sym]?.step || 0.01);
      const next = Math.max(0.0001, cur + delta);
      updateMarketPrice(sym, next, next + spread);
    }, intervalMs);
    customPollers.set(sym, timer);
    return;
  }

  // rest_poll or binance_symbol
  const pollOnce = async () => {
    try {
      const res = await testFeedFetch(row);
      if (res.ok) {
        updateMarketPrice(sym, res.price, res.price + spread);
        db.prepare('UPDATE market_feeds SET last_price = ?, last_error = NULL, last_sync_at = ? WHERE symbol = ?').run(
          res.price,
          new Date().toISOString(),
          sym
        );
      } else {
        db.prepare('UPDATE market_feeds SET last_error = ? WHERE symbol = ?').run(res.error, sym);
      }
    } catch (err) {
      db.prepare('UPDATE market_feeds SET last_error = ? WHERE symbol = ?').run(err.message, sym);
    }
  };

  pollOnce();
  customPollers.set(sym, setInterval(pollOnce, intervalMs));
}

export function loadCustomFeedsFromDb() {
  try {
    const rows = getDb().prepare('SELECT * FROM market_feeds WHERE enabled = 1').all();
    for (const row of rows) {
      registerCustomFeed(row);
    }
    if (rows.length > 0) {
      console.log(`[markets] Loaded ${rows.length} custom live feed(s) from SQLite`);
    }
  } catch (err) {
    console.warn('[markets] Could not load custom feeds:', err.message);
  }
}

