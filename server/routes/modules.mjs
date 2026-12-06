import { getDb, uid, roundPrice, mapKycDocument } from '../db.mjs';
import { INSTRUMENTS, marketState, fetchCandles } from '../markets.mjs';

const SOCIAL_LEADERS = [
  {
    id: 'ldr_1',
    name: 'Elena Vance',
    handle: '@gold_quant',
    badge: 'Pro',
    winRate: 78.4,
    roi30d: 42.6,
    followers: 4820,
    copiers: 1290,
    drawdown: 4.8,
    riskScore: 3,
    favoriteSymbol: 'XAUUSD',
    bio: 'London/NY session Gold liquidity sweeps & macro momentum.'
  },
  {
    id: 'ldr_2',
    name: 'Marcus Sterling',
    handle: '@fx_london',
    badge: 'Elite',
    winRate: 71.2,
    roi30d: 29.4,
    followers: 3150,
    copiers: 840,
    drawdown: 6.1,
    riskScore: 4,
    favoriteSymbol: 'EURUSD',
    bio: 'Intraday G10 FX swing trader focusing on central bank rate differentials.'
  },
  {
    id: 'ldr_3',
    name: 'Kenji Takahashi',
    handle: '@satoshi_flow',
    badge: 'Pro',
    winRate: 66.8,
    roi30d: 64.1,
    followers: 6410,
    copiers: 1940,
    drawdown: 11.4,
    riskScore: 6,
    favoriteSymbol: 'BTCUSDT',
    bio: 'Crypto perpetual funding & orderbook imbalance scalper.'
  },
  {
    id: 'ldr_4',
    name: 'Sofia Lindqvist',
    handle: '@nordic_macro',
    badge: 'Verified',
    winRate: 74.0,
    roi30d: 19.8,
    followers: 1920,
    copiers: 510,
    drawdown: 3.2,
    riskScore: 2,
    favoriteSymbol: 'GBPUSD',
    bio: 'Low-drawdown multi-day trend following across major FX pairs.'
  }
];

const COMPETITIONS_DATA = {
  contests: [
    {
      id: 'cmp_gold_rush',
      title: 'XM360 Gold Rush Weekly',
      prizePool: 25000,
      currency: 'USD',
      participants: 1842,
      minEquity: 100,
      status: 'ACTIVE',
      endsAt: new Date(Date.now() + 4 * 86400000).toISOString()
    },
    {
      id: 'cmp_crypto_sprint',
      title: 'Crypto Volatility Sprint',
      prizePool: 50000,
      currency: 'USD',
      participants: 2690,
      minEquity: 250,
      status: 'ACTIVE',
      endsAt: new Date(Date.now() + 9 * 86400000).toISOString()
    },
    {
      id: 'cmp_demo_cup',
      title: 'Zero-Risk Demo Masters',
      prizePool: 10000,
      currency: 'USD',
      participants: 5120,
      minEquity: 0,
      status: 'ACTIVE',
      endsAt: new Date(Date.now() + 14 * 86400000).toISOString()
    }
  ],
  leaderboard: [
    { rank: 1, trader: 'A.Volkov', roi: 148.4, profit: 14840.5, winRate: 79.2 },
    { rank: 2, trader: 'GoldBull_99', roi: 112.7, profit: 11270.0, winRate: 74.5 },
    { rank: 3, trader: 'S.Nakamoto_FX', roi: 94.3, profit: 9430.2, winRate: 68.9 },
    { rank: 4, trader: 'Mia_Trades', roi: 81.6, profit: 8160.8, winRate: 72.1 },
    { rank: 5, trader: 'DeltaNeutral', roi: 67.2, profit: 6720.0, winRate: 83.0 }
  ]
};

function getResearchNews() {
  const now = Date.now();
  return {
    news: [
      {
        id: 'news_1',
        title: 'Gold Holds Firm Near Key Psychological Zone Ahead of US Payrolls',
        summary: 'Spot XAU/USD consolidates as Treasury yields steady and traders price in upcoming Fed commentary.',
        category: 'Metals',
        symbol: 'XAUUSD',
        impact: 'HIGH',
        source: 'XM Research Desk',
        publishedAt: new Date(now - 25 * 60000).toISOString()
      },
      {
        id: 'news_2',
        title: 'Bitcoin Spot Inflows Accelerate as Institutional Desk Volume Rises',
        summary: 'BTCUSDT liquidity deepens around intraday support with perp funding rates remaining balanced.',
        category: 'Crypto',
        symbol: 'BTCUSDT',
        impact: 'HIGH',
        source: 'Digital Assets Wire',
        publishedAt: new Date(now - 75 * 60000).toISOString()
      },
      {
        id: 'news_3',
        title: 'EUR/USD Tests London Session Range Amid Eurozone CPI Print',
        summary: 'Core inflation readings keep ECB policy expectations anchored, limiting downside follow-through.',
        category: 'Forex',
        symbol: 'EURUSD',
        impact: 'MEDIUM',
        source: 'FX Macro Brief',
        publishedAt: new Date(now - 160 * 60000).toISOString()
      },
      {
        id: 'news_4',
        title: 'Solana Ecosystem DEX Volume Hits Monthly High',
        summary: 'SOLUSDT outperforms major altcoins on sustained spot demand and rising network throughput.',
        category: 'Crypto',
        symbol: 'SOLUSDT',
        impact: 'MEDIUM',
        source: 'Digital Assets Wire',
        publishedAt: new Date(now - 240 * 60000).toISOString()
      }
    ],
    calendar: [
      {
        id: 'cal_1',
        time: new Date(now + 90 * 60000).toISOString(),
        currency: 'USD',
        event: 'US Non-Farm Payrolls (NFP)',
        impact: 'HIGH',
        forecast: '185K',
        previous: '172K',
        actual: null
      },
      {
        id: 'cal_2',
        time: new Date(now + 180 * 60000).toISOString(),
        currency: 'EUR',
        event: 'ECB Monetary Policy Statement',
        impact: 'HIGH',
        forecast: '3.25%',
        previous: '3.25%',
        actual: null
      },
      {
        id: 'cal_3',
        time: new Date(now + 300 * 60000).toISOString(),
        currency: 'GBP',
        event: 'UK GDP (MoM)',
        impact: 'MEDIUM',
        forecast: '0.2%',
        previous: '0.1%',
        actual: null
      },
      {
        id: 'cal_4',
        time: new Date(now - 60 * 60000).toISOString(),
        currency: 'USD',
        event: 'Initial Jobless Claims',
        impact: 'MEDIUM',
        forecast: '220K',
        previous: '218K',
        actual: '215K'
      }
    ]
  };
}

function computeRsi(closes, period = 14) {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  if (losses === 0) return 100;
  const rs = gains / period / (losses / period);
  return roundPrice(100 - 100 / (1 + rs), 2);
}

async function analyzeSymbol(symbolRaw, question = '') {
  const symbol = INSTRUMENTS[symbolRaw?.toUpperCase()] ? symbolRaw.toUpperCase() : 'XAUUSD';
  const cfg = INSTRUMENTS[symbol];
  const st = marketState[symbol];
  const candles = await fetchCandles(symbol, '15m', 60);

  const closes = candles.map((c) => c.close);
  const recent20 = candles.slice(-20);
  const sma20 = roundPrice(
    recent20.reduce((s, c) => s + c.close, 0) / Math.max(1, recent20.length),
    cfg.digits
  );
  const rsi14 = computeRsi(closes, 14);
  const support = roundPrice(Math.min(...recent20.map((c) => c.low)), cfg.digits);
  const resistance = roundPrice(Math.max(...recent20.map((c) => c.high)), cfg.digits);
  const atr = roundPrice(
    recent20.reduce((s, c) => s + (c.high - c.low), 0) / Math.max(1, recent20.length),
    cfg.digits
  );

  const aboveSma = st.bid >= sma20;
  let bias = 'NEUTRAL';
  if (aboveSma && rsi14 > 52 && rsi14 < 72) bias = 'BULLISH';
  else if (!aboveSma && rsi14 < 48 && rsi14 > 28) bias = 'BEARISH';
  else if (rsi14 >= 72) bias = 'OVERBOUGHT';
  else if (rsi14 <= 28) bias = 'OVERSOLD';

  const trend = aboveSma ? 'Uptrend above 20-SMA' : 'Downtrend below 20-SMA';
  const summary =
    `${symbol} is trading at ${st.bid} (spread ${cfg.spread}), ${trend} (${sma20}). ` +
    `14-period RSI sits at ${rsi14} (${bias.toLowerCase()} momentum), with 15m ATR at ${atr}. ` +
    `Immediate support is near ${support} and resistance near ${resistance}.`;

  const answer = question
    ? `Regarding "${question}": ${summary} Watch for a clean break above ${resistance} for continuation or a retest of ${support} for mean-reversion entries.`
    : summary;

  return {
    symbol,
    price: { bid: st.bid, ask: st.ask, change24h: st.change24h },
    trend,
    bias,
    indicators: { sma20, rsi14, atr },
    keyLevels: { support, resistance },
    summary,
    answer,
    disclaimer: 'Simulated/educational technical insight only — not financial advice.',
    generatedAt: new Date().toISOString()
  };
}

const FEATURE_FLAGS = {
  tapTrading: true,
  copyTrading: true,
  competitions: true,
  aiAssistant: true,
  tradersClub: true,
  kycEnabled: true
};

function computeTradeWrap(userId) {
  const db = getDb();
  const positions = db.prepare('SELECT * FROM positions WHERE user_id = ?').all(userId);
  const closed = positions.filter((p) => p.status === 'CLOSED');
  const open = positions.filter((p) => p.status === 'OPEN');
  const wins = closed.filter((p) => Number(p.realized_pnl || 0) > 0);
  const totalVolume = roundPrice(
    positions.reduce((sum, p) => sum + Number(p.lots || 0), 0),
    2
  );
  const netPnl = roundPrice(
    closed.reduce((sum, p) => sum + Number(p.realized_pnl || 0), 0),
    2
  );
  const winRate = closed.length > 0 ? roundPrice((wins.length / closed.length) * 100, 1) : 0;

  let bestTrade = null;
  for (const pos of closed) {
    const pnl = roundPrice(Number(pos.realized_pnl || 0), 2);
    if (!bestTrade || pnl > bestTrade.pnl) {
      bestTrade = {
        id: pos.id,
        symbol: pos.symbol,
        side: pos.side,
        lots: Number(pos.lots || 0),
        pnl
      };
    }
  }

  return {
    totalTrades: positions.length,
    openTrades: open.length,
    closedTrades: closed.length,
    winRate,
    totalVolume,
    netPnl,
    bestTrade
  };
}

export async function handleModuleRoutes(
  req,
  res,
  { pathname, method, sendJson, readJsonBody, authenticateRequest }
) {
  if (method === 'GET' && pathname === '/api/config/features') {
    sendJson(res, 200, FEATURE_FLAGS);
    return true;
  }

  if (method === 'GET' && pathname === '/api/kyc/documents') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM kyc_documents WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id);
    sendJson(res, 200, {
      kycStatus: user.kycStatus || 'UNVERIFIED',
      documents: rows.map(mapKycDocument)
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/kyc/documents') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const docType = String(body.docType || '').trim();
    const docNumber = String(body.docNumber || '').trim();
    if (!docType || !docNumber) {
      sendJson(res, 400, { error: 'docType and docNumber are required' });
      return true;
    }

    const db = getDb();
    const docId = uid('kyc');
    const createdAt = new Date().toISOString();
    const docStatus = 'VERIFIED';
    const nextKycStatus = 'VERIFIED';

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO kyc_documents (id, user_id, doc_type, doc_number, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(docId, user.id, docType, docNumber, docStatus, createdAt);
      db.prepare('UPDATE users SET kyc_status = ? WHERE id = ?').run(nextKycStatus, user.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const row = db.prepare('SELECT * FROM kyc_documents WHERE id = ?').get(docId);
    sendJson(res, 201, {
      kycStatus: nextKycStatus,
      document: mapKycDocument(row)
    });
    return true;
  }

  if (method === 'GET' && pathname === '/api/social/leaders') {
    sendJson(res, 200, { leaders: SOCIAL_LEADERS });
    return true;
  }

  if (method === 'GET' && pathname === '/api/competitions') {
    sendJson(res, 200, COMPETITIONS_DATA);
    return true;
  }

  if (method === 'GET' && pathname === '/api/research/news') {
    sendJson(res, 200, getResearchNews());
    return true;
  }

  if (method === 'GET' && pathname === '/api/research/trade-wrap') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    sendJson(res, 200, computeTradeWrap(user.id));
    return true;
  }

  if (method === 'POST' && pathname === '/api/ai/analyze') {
    const body = await readJsonBody(req);
    const analysis = await analyzeSymbol(body.symbol, body.question);
    sendJson(res, 200, analysis);
    return true;
  }

  return false;
}
