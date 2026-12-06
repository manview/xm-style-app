import { WebSocketServer, WebSocket } from 'ws';
import { roundPrice } from './db.mjs';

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
