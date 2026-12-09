import {
  getDb,
  uid,
  roundPrice,
  mapKycDocument,
  createNotification,
  ensureUserWallets,
  awardLoyaltyPoints
} from '../db.mjs';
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
      title: 'Aurelia Fx Gold Rush Weekly',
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

let researchNewsCache = { data: null, fetchedAt: 0 };
const RESEARCH_NEWS_TTL_MS = 3 * 60 * 1000;

function decodeXmlEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatRelativeTime(tsMs, now = Date.now()) {
  if (!Number.isFinite(tsMs)) return 'Today';
  const diffSec = Math.round((now - tsMs) / 1000);
  if (diffSec < 0) {
    const absMin = Math.max(1, Math.round(-diffSec / 60));
    if (absMin < 60) return `in ${absMin}m`;
    const absHr = Math.round(absMin / 60);
    if (absHr < 24) return `in ${absHr}h`;
    return `in ${Math.round(absHr / 24)}d`;
  }
  if (diffSec < 60) return 'Just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function classifyForexHeadline(text = '') {
  const t = text.toLowerCase();
  let symbol = 'EURUSD';
  let category = 'FOREX';
  if (/gold|xau|silver|xag|oil|wti|brent/.test(t)) {
    symbol = 'XAUUSD';
    category = 'TOP';
  } else if (/bitcoin|btc|crypto|eth|solana|sol\b/.test(t)) {
    symbol = 'BTCUSDT';
    category = 'CRYPTO';
  } else if (/s&p|nasdaq|dow|equit|stock|tech|apple|nvidia/.test(t)) {
    symbol = 'SPX500';
    category = 'STOCKS';
  } else if (/usd\/jpy|yen|boj|japan/.test(t)) {
    symbol = 'USDJPY';
  } else if (/gbp|pound|sterling|boe|uk /.test(t)) {
    symbol = 'GBPUSD';
  } else if (/aud|aussie|rba/.test(t)) {
    symbol = 'AUDUSD';
  } else if (/eur|ecb|eurozone/.test(t)) {
    symbol = 'EURUSD';
  }
  return { symbol, category };
}

function parseRssItems(xmlText, sourceLabel, limit = 10) {
  const items = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const now = Date.now();
  for (let i = 0; i < Math.min(itemMatches.length, limit); i++) {
    const block = itemMatches[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const title = decodeXmlEntities(titleMatch?.[1] || '');
    if (!title) continue;
    const summary = decodeXmlEntities(descMatch?.[1] || '') || `${title} — live market coverage.`;
    const pubMs = dateMatch ? Date.parse(decodeXmlEntities(dateMatch[1])) : now - i * 15 * 60000;
    const { symbol, category } = classifyForexHeadline(`${title} ${summary}`);
    items.push({
      id: `ff_rss_${i}_${Math.abs(pubMs || now)}`,
      title,
      summary: summary.length > 220 ? `${summary.slice(0, 217)}...` : summary,
      aiSummary: `AI Takeaway: ${summary.length > 220 ? `${summary.slice(0, 217)}...` : summary}`,
      category,
      symbol,
      impact: i < 3 ? 'HIGH' : 'MEDIUM',
      source: sourceLabel,
      time: formatRelativeTime(pubMs, now),
      publishedAt: new Date(Number.isFinite(pubMs) ? pubMs : now).toISOString(),
      url: decodeXmlEntities(linkMatch?.[1] || ''),
    });
  }
  return items;
}

async function fetchWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AureliaFX/1.0)' },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

function getFallbackResearchNews() {
  const now = Date.now();
  return {
    news: [
      {
        id: 'news_1',
        title: 'Gold Holds Firm Near Key Psychological Zone Ahead of US Payrolls',
        summary: 'Spot XAU/USD consolidates as Treasury yields steady and traders price in upcoming Fed commentary.',
        category: 'TOP',
        symbol: 'XAUUSD',
        impact: 'HIGH',
        source: 'FOREX FACTORY',
        time: '25m ago',
        publishedAt: new Date(now - 25 * 60000).toISOString()
      },
      {
        id: 'news_2',
        title: 'EUR/USD Tests London Session Range Amid Eurozone CPI Print',
        summary: 'Core inflation readings keep ECB policy expectations anchored, limiting downside follow-through.',
        category: 'FOREX',
        symbol: 'EURUSD',
        impact: 'MEDIUM',
        source: 'FXSTREET',
        time: '1h ago',
        publishedAt: new Date(now - 75 * 60000).toISOString()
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
      }
    ]
  };
}

async function getResearchNews() {
  const now = Date.now();
  if (researchNewsCache.data && now - researchNewsCache.fetchedAt < RESEARCH_NEWS_TTL_MS) {
    return researchNewsCache.data;
  }

  const fallback = getFallbackResearchNews();
  let calendar = [];
  let ffNewsStories = [];
  let liveRssStories = [];

  const [calResult, rssResult] = await Promise.allSettled([
    fetchWithTimeout('https://nfs.faireconomy.media/ff_calendar_thisweek.json').then((r) => r.json()),
    fetchWithTimeout('https://www.fxstreet.com/rss/news')
      .then((r) => r.text())
      .catch(() => fetchWithTimeout('https://www.investing.com/rss/news_1.rss').then((r) => r.text())),
  ]);

  if (calResult.status === 'fulfilled' && Array.isArray(calResult.value)) {
    const rawEvents = calResult.value;
    calendar = rawEvents.slice(0, 40).map((ev, idx) => ({
      id: `ff_cal_${idx}`,
      time: ev.date || new Date(now).toISOString(),
      currency: ev.country || 'USD',
      event: ev.title || 'Macro Release',
      impact: String(ev.impact || 'LOW').toUpperCase(),
      forecast: ev.forecast || '—',
      previous: ev.previous || '—',
      actual: ev.actual || null,
    }));

    // Promote upcoming/recent High-impact ForexFactory releases into Top Stories
    const windowMs = 24 * 60 * 60 * 1000;
    ffNewsStories = rawEvents
      .filter((ev) => /high/i.test(ev.impact || '') && ev.date)
      .map((ev, idx) => {
        const ts = Date.parse(ev.date);
        return { ev, ts, idx };
      })
      .filter(({ ts }) => Number.isFinite(ts) && Math.abs(ts - now) <= windowMs)
      .sort((a, b) => Math.abs(a.ts - now) - Math.abs(b.ts - now))
      .slice(0, 4)
      .map(({ ev, ts, idx }) => {
        const ccy = ev.country || 'USD';
        const parts = [];
        if (ev.forecast) parts.push(`Forecast: ${ev.forecast}`);
        if (ev.previous) parts.push(`Previous: ${ev.previous}`);
        if (ev.actual) parts.push(`Actual: ${ev.actual}`);
        const detail = parts.length ? parts.join(' · ') : 'High-impact macro event';
        return {
          id: `ff_story_${idx}_${ts}`,
          title: `[${ccy}] ${ev.title} (${detail})`,
          summary: `ForexFactory High-Impact ${ccy} release — ${detail}. Expect elevated volatility on ${ccy} pairs.`,
          aiSummary: `AI Takeaway: ForexFactory High-Impact ${ccy} event (${detail}). Watch spreads and breakout levels around release time.`,
          category: 'FOREX',
          symbol: ccy === 'USD' ? 'EURUSD' : `${ccy}USD`,
          impact: 'HIGH',
          source: 'FOREX FACTORY',
          time: formatRelativeTime(ts, now),
          publishedAt: new Date(ts).toISOString(),
        };
      });
  }

  if (rssResult.status === 'fulfilled' && typeof rssResult.value === 'string') {
    const label = rssResult.value.includes('FXStreet') ? 'FXSTREET' : 'INVESTING';
    liveRssStories = parseRssItems(rssResult.value, label, 12);
  }

  // Interleave ForexFactory high-impact alerts with live Forex RSS headlines
  const mergedNews = [];
  const maxLen = Math.max(liveRssStories.length, ffNewsStories.length);
  for (let i = 0; i < maxLen; i++) {
    if (liveRssStories[i]) mergedNews.push(liveRssStories[i]);
    if (ffNewsStories[i]) mergedNews.push(ffNewsStories[i]);
  }

  const payload = {
    news: mergedNews.length ? mergedNews : fallback.news,
    calendar: calendar.length ? calendar : fallback.calendar,
    sources: {
      forexFactoryCalendar: calendar.length > 0,
      liveForexRss: liveRssStories.length > 0,
    },
  };

  if (mergedNews.length || calendar.length) {
    researchNewsCache = { data: payload, fetchedAt: now };
  }
  return payload;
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
    const user = authenticateRequest(req);
    let joinedIds = [];
    if (user) {
      joinedIds = getDb()
        .prepare('SELECT competition_id FROM competition_entries WHERE user_id = ?')
        .all(user.id)
        .map((r) => r.competition_id);
    }
    sendJson(res, 200, { ...COMPETITIONS_DATA, joinedIds });
    return true;
  }

  if (method === 'GET' && pathname === '/api/research/news') {
    sendJson(res, 200, await getResearchNews());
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

  // --- Social Copy Trading ---
  if (method === 'GET' && pathname === '/api/social/following') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM copy_subscriptions WHERE user_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC")
      .all(user.id);
    sendJson(res, 200, { subscriptions: rows });
    return true;
  }

  if (method === 'POST' && pathname === '/api/social/follow') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const leader = SOCIAL_LEADERS.find((l) => l.id === body.leaderId);
    if (!leader) {
      sendJson(res, 404, { error: 'Strategy leader not found' });
      return true;
    }
    const allocatedAmount = Math.max(50, Number(body.allocatedAmount) || 250);
    const lotMultiplier = Math.min(10, Math.max(0.1, Number(body.lotMultiplier) || 1.0));
    const db = getDb();
    const now = new Date().toISOString();
    const existing = db
      .prepare('SELECT * FROM copy_subscriptions WHERE user_id = ? AND leader_id = ?')
      .get(user.id, leader.id);

    if (existing) {
      db.prepare(`
        UPDATE copy_subscriptions
        SET allocated_amount = ?, lot_multiplier = ?, status = 'ACTIVE', stopped_at = NULL
        WHERE id = ?
      `).run(allocatedAmount, lotMultiplier, existing.id);
    } else {
      db.prepare(`
        INSERT INTO copy_subscriptions (
          id, user_id, leader_id, leader_name, allocated_amount, lot_multiplier, status, pnl, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
      `).run(uid('cpy'), user.id, leader.id, leader.name, allocatedAmount, lotMultiplier, now);
    }

    createNotification(
      user.id,
      'Copy Trading Started',
      `Now copying ${leader.name} (${leader.handle}) with $${allocatedAmount}.`,
      'SOCIAL'
    );
    const row = db
      .prepare('SELECT * FROM copy_subscriptions WHERE user_id = ? AND leader_id = ?')
      .get(user.id, leader.id);
    sendJson(res, 201, { subscription: row });
    return true;
  }

  const unfollowMatch = pathname.match(/^\/api\/social\/follow\/([^/]+)$/);
  if (method === 'DELETE' && unfollowMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const leaderId = unfollowMatch[1];
    const db = getDb();
    db.prepare(`
      UPDATE copy_subscriptions SET status = 'STOPPED', stopped_at = ?
      WHERE user_id = ? AND leader_id = ?
    `).run(new Date().toISOString(), user.id, leaderId);
    sendJson(res, 200, { ok: true, leaderId });
    return true;
  }

  // --- Competitions Join ---
  const compJoinMatch = pathname.match(/^\/api\/competitions\/([^/]+)\/join$/);
  if (method === 'POST' && compJoinMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const compId = compJoinMatch[1];
    const comp = COMPETITIONS_DATA.contests.find((c) => c.id === compId);
    if (!comp) {
      sendJson(res, 404, { error: 'Competition not found' });
      return true;
    }
    const body = await readJsonBody(req);
    const nickname = String(body.nickname || user.fullName || 'Trader').trim().slice(0, 32);
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR IGNORE INTO competition_entries (id, user_id, competition_id, nickname, score, joined_at)
      VALUES (?, ?, ?, ?, 0, ?)
    `).run(uid('cmp'), user.id, compId, nickname, now);

    createNotification(user.id, 'Competition Joined', `Registered for ${comp.title} as ${nickname}.`, 'COMPETITION');
    const entry = db
      .prepare('SELECT * FROM competition_entries WHERE user_id = ? AND competition_id = ?')
      .get(user.id, compId);
    sendJson(res, 201, { entry, competition: comp });
    return true;
  }

  // --- Price Alerts ---
  if (method === 'GET' && pathname === '/api/alerts') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const rows = getDb()
      .prepare('SELECT * FROM price_alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(user.id);
    sendJson(res, 200, { alerts: rows });
    return true;
  }

  if (method === 'POST' && pathname === '/api/alerts') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const symbol = String(body.symbol || '').toUpperCase();
    const condition = String(body.condition || 'ABOVE').toUpperCase();
    const targetPrice = Number(body.targetPrice);
    if (!INSTRUMENTS[symbol] || !['ABOVE', 'BELOW'].includes(condition) || !Number.isFinite(targetPrice) || targetPrice <= 0) {
      sendJson(res, 400, { error: 'Valid symbol, condition (ABOVE|BELOW), and targetPrice required' });
      return true;
    }
    const id = uid('alr');
    const now = new Date().toISOString();
    getDb()
      .prepare(`
        INSERT INTO price_alerts (id, user_id, symbol, condition, target_price, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)
      `)
      .run(id, user.id, symbol, condition, targetPrice, now);
    const row = getDb().prepare('SELECT * FROM price_alerts WHERE id = ?').get(id);
    sendJson(res, 201, { alert: row });
    return true;
  }

  const delAlertMatch = pathname.match(/^\/api\/alerts\/([^/]+)$/);
  if (method === 'DELETE' && delAlertMatch) {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    getDb().prepare('DELETE FROM price_alerts WHERE id = ? AND user_id = ?').run(delAlertMatch[1], user.id);
    sendJson(res, 200, { ok: true });
    return true;
  }

  // --- Notifications ---
  if (method === 'GET' && pathname === '/api/notifications') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(user.id);
    const unreadCount = rows.filter((r) => !r.is_read).length;
    sendJson(res, 200, { notifications: rows, unreadCount });
    return true;
  }

  if (method === 'POST' && pathname === '/api/notifications/read-all') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    getDb().prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
    sendJson(res, 200, { ok: true });
    return true;
  }

  // --- Traders Club / AFx Loyalty ---
  if (method === 'GET' && pathname === '/api/loyalty') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const loyalty = awardLoyaltyPoints(user.id, 0);
    sendJson(res, 200, {
      ...loyalty,
      creditRateUsdPerXmp: 0.33,
      redeemableUsd: roundPrice(loyalty.xmpPoints * 0.33, 2)
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/loyalty/redeem') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const points = Number(body.points);
    const loyalty = awardLoyaltyPoints(user.id, 0);
    if (!Number.isFinite(points) || points < 30 || points > loyalty.xmpPoints) {
      sendJson(res, 400, { error: `Redeemable AFx must be between 30 and ${loyalty.xmpPoints}` });
      return true;
    }
    const bonusUsd = roundPrice(points * 0.33, 2);
    const db = getDb();
    const accountType = user.activeAccount === 'live' ? 'live' : 'demo';
    const wallets = ensureUserWallets(user.id);
    const targetWallet = accountType === 'live' ? wallets.live : wallets.demo;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE loyalty_accounts SET xmp_points = ?, updated_at = ? WHERE user_id = ?').run(
        roundPrice(loyalty.xmpPoints - points, 2),
        now,
        user.id
      );
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(bonusUsd, targetWallet.id);
      db.prepare(`
        INSERT INTO transactions (id, user_id, wallet_id, account_type, type, method, amount, status, reference_id, created_at)
        VALUES (?, ?, ?, ?, 'DEPOSIT', 'AFx Loyalty Redeem', ?, 'SUCCESS', ?, ?)
      `).run(uid('txn'), user.id, targetWallet.id, accountType, bonusUsd, uid('AFx'), now);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    createNotification(user.id, 'AFx Points Redeemed', `Converted ${points} AFx into $${bonusUsd} trading credit.`, 'LOYALTY');
    sendJson(res, 200, {
      redeemedPoints: points,
      creditedUsd: bonusUsd,
      accountType,
      remainingXmp: roundPrice(loyalty.xmpPoints - points, 2)
    });
    return true;
  }

  // --- Refer-a-Friend ---
  if (method === 'GET' && pathname === '/api/referrals') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const code = `AFX-${user.id.slice(-6).toUpperCase()}`;
    sendJson(res, 200, {
      referralCode: code,
      referralLink: `https://xm360.app/invite/${code}`,
      rewardPerFriendUsd: 35,
      invitedCount: 0,
      pendingCount: 0,
      totalEarnedUsd: 0
    });
    return true;
  }

  // --- Support Tickets ---
  if (method === 'GET' && pathname === '/api/support/tickets') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const rows = getDb()
      .prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id);
    sendJson(res, 200, { tickets: rows });
    return true;
  }

  if (method === 'POST' && pathname === '/api/support/tickets') {
    const user = authenticateRequest(req);
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }
    const body = await readJsonBody(req);
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();
    const category = String(body.category || 'General').trim();
    if (!subject || !message) {
      sendJson(res, 400, { error: 'subject and message are required' });
      return true;
    }
    const id = uid('tkt');
    const now = new Date().toISOString();
    getDb()
      .prepare(`
        INSERT INTO support_tickets (id, user_id, subject, category, message, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'OPEN', ?)
      `)
      .run(id, user.id, subject, category, message, now);
    createNotification(user.id, 'Support Ticket Created', `Ticket #${id}: ${subject}`, 'SUPPORT');
    const row = getDb().prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
    sendJson(res, 201, { ticket: row });
    return true;
  }

  // --- Analytics Event Tracking ---
  if (method === 'POST' && pathname === '/api/analytics/event') {
    const user = authenticateRequest(req);
    const body = await readJsonBody(req);
    const eventName = String(body.event || 'page_view').trim().slice(0, 64);
    const metaJson = body.meta ? JSON.stringify(body.meta).slice(0, 500) : null;
    getDb()
      .prepare('INSERT INTO analytics_events (id, user_id, event_name, meta_json, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uid('evt'), user?.id || null, eventName, metaJson, new Date().toISOString());
    sendJson(res, 201, { ok: true });
    return true;
  }

  return false;
}
