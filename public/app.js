import { createChartEngine } from './chart.js';

const DEFAULT_MARKETS = [
  { symbol: 'XAUUSD', name: 'Gold / US Dollar', category: 'METALS', digits: 2, contractSize: 100, bid: 2685.40, ask: 2685.65 },
  { symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'FOREX', digits: 5, contractSize: 100000, bid: 1.05420, ask: 1.05434 },
  { symbol: 'GBPUSD', name: 'British Pound / USD', category: 'FOREX', digits: 5, contractSize: 100000, bid: 1.27150, ask: 1.27168 },
  { symbol: 'BTCUSDT', name: 'Bitcoin / Tether', category: 'CRYPTO', digits: 2, contractSize: 1, bid: 98450.00, ask: 98475.00 },
  { symbol: 'ETHUSDT', name: 'Ethereum / Tether', category: 'CRYPTO', digits: 2, contractSize: 1, bid: 3840.50, ask: 3842.10 },
  { symbol: 'SOLUSDT', name: 'Solana / Tether', category: 'CRYPTO', digits: 2, contractSize: 1, bid: 234.80, ask: 235.05 },
];

const TF_SECONDS = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1D': 86400 };

const MORE_CATALOG = {
  popular: [
    { key: 'social', title: 'Copy Trading', sub: 'Follow top traders', tone: 'emerald', icon: 'copy-trading.svg' },
    { key: 'competitions', title: 'Competitions', sub: '$25,000 weekly pool', tone: 'purple', icon: 'competitions.svg' },
  ],
  rewards: [
    { key: 'bonuses', title: 'Bonuses', sub: '50% deposit bonus', tone: 'amber', icon: 'gift.svg' },
    { key: 'club', title: 'Aurelia Traders Club', sub: 'Loyalty points & perks', tone: 'purple', icon: 'diamond.svg' },
  ],
  tools: [
    { key: 'news', title: 'News', sub: 'Live market headlines', tone: 'blue', icon: 'news.svg' },
    { key: 'ai', title: 'AI Assistant', sub: 'Smart chart & risk AI', tone: 'pink', icon: 'lightbulb.svg' },
    { key: 'calendar', title: 'Economic Calendar', sub: 'High-impact events', tone: 'amber', icon: 'calendar-economic.svg' },
  ],
  funding: [
    { key: 'deposit', title: 'Deposit', sub: 'Instant zero-fee funding', tone: 'emerald', icon: 'credit-card-download.svg' },
    { key: 'withdraw', title: 'Withdraw', sub: 'Fast payouts', tone: 'blue', icon: 'credit-card-upload.svg' },
    { key: 'transfer', title: 'Transfer', sub: 'Between Demo & Real', tone: 'purple', icon: 'switch-horizontal.svg' },
  ],
};

const TOP_STORIES_DATA = [
  {
    id: 'reuters-1',
    source: 'REUTERS',
    time: '12m ago',
    category: 'TOP',
    title: 'Gold holds near record highs as traders weigh Fed rate path and dollar softness',
    aiSummary: 'AI Takeaway: Spot gold (XAUUSD) remains supported above $2,670/oz on dovish Fed expectations. Watch US CPI and Treasury yields for breakout momentum.',
  },
  {
    id: 'reuters-2',
    source: 'REUTERS',
    time: '34m ago',
    category: 'FOREX',
    title: 'EUR/USD steadies above 1.0540 ahead of ECB policy commentary and Eurozone PMI',
    aiSummary: 'AI Takeaway: EURUSD faces near-term resistance at 1.0580 with support around 1.0500. Volatility expected around European session data.',
  },
  {
    id: 'reuters-3',
    source: 'REUTERS',
    time: '1h ago',
    category: 'CRYPTO',
    title: 'Bitcoin consolidates below $99,000 as institutional ETF inflows extend 5-day streak',
    aiSummary: 'AI Takeaway: BTCUSDT shows bullish accumulation near $98,000. A sustained push above $100,000 could trigger altcoin follow-through in ETH and SOL.',
  },
  {
    id: 'reuters-4',
    source: 'REUTERS',
    time: '2h ago',
    category: 'STOCKS',
    title: 'US tech megacaps lift S&P 500 futures as semiconductor earnings beat forecasts',
    aiSummary: 'AI Takeaway: Risk-on sentiment in US equities is supporting indices and reducing safe-haven USD demand in early trading.',
  },
  {
    id: 'reuters-5',
    source: 'REUTERS',
    time: '3h ago',
    category: 'FOREX',
    title: 'GBP/USD edges higher after UK services inflation surprises slightly to the upside',
    aiSummary: 'AI Takeaway: Sticky UK services inflation trims near-term BoE rate-cut bets, keeping GBPUSD bid above 1.2700.',
  },
];

const state = {
  token: localStorage.getItem('xm_token') || '',
  user: null,
  accountMode: localStorage.getItem('xm_account_mode') || 'demo',
  authMode: 'login',
  hideBalance: false,
  homeLoading: false,
  activeTab: 'home',
  activeCat: 'ALL',
  searchQuery: '',
  activeSymbol: 'XAUUSD',
  activeTf: '15m',
  activeTool: 'cursor',
  tradeDetailTab: 'insights',
  tradeNaTab: 'news',
  tradeCandles: [],
  posTab: 'open',
  walletTab: 'deposit',
  walletScreen: 'methods',
  walletSelectedMethod: null,
  walletSkeletonTimer: null,
  depositDetails: null,
  depositDetailsMethod: null,
  depositDetailsReqId: 0,
  accountMeta: {
    demo: { name: 'AFX-DEMO', id: '168517034', leverage: '500:1', credit: 0 },
    live: { name: 'Bonus', id: '382211100', leverage: '1000:1', credit: 0 },
  },
  moreCat: 'popular',
  moreItem: 'social',
  topMoversTab: 'gainers',
  newsFilter: 'ALL',
  expandedNewsAi: new Set(),
  markets: [...DEFAULT_MARKETS],
  ticks: {},
  basePrices: {},
  positions: [],
  orders: [],
  history: [],
  wallets: {
    demo: { balance: 10000, equity: 10000, freeMargin: 10000, lockedMargin: 0, marginLevel: 0 },
    live: { balance: 0, equity: 0, freeMargin: 0, lockedMargin: 0, marginLevel: 0 },
  },
  transactions: [],
  ws: null,
  wsTimer: null,
  wsBackoff: 1000,
  chartEngine: null,
  editingTarget: null,
  aiMessages: [
    { role: 'bot', text: 'Hi! I am Aurelia Fx AI Assistant. Ask me to analyze XAUUSD, BTCUSDT, or check portfolio risk.' },
  ],
  copiedTraders: new Set(),
  joinedContests: new Set(),
  leadersCache: null,
  competitionsCache: null,
  newsCache: null,
  tradersClub: {
    activeTab: 'home',
    status: 'Bronze',
    volume: 0,
    targetVolume: 1000000,
    xmcAvailable: 4.38,
    xmcRedeemed: 0,
    xmcReserved: 0,
    xmcExpired: 5.07,
    statusPill: 'Bronze',
    txFilter: 'all',
    howTab: 'faq',
    openFaq: 0,
    redeemType: 'bonus',
    calcResult: null,
    transactions: [
      { id: 'xmc-1', type: 'earned', title: 'XAUUSD Trade Reward (0.50 lots)', date: 'Dec 04, 2026', amount: 2.15 },
      { id: 'xmc-2', type: 'earned', title: 'EURUSD Trade Reward (0.80 lots)', date: 'Dec 01, 2026', amount: 2.23 },
      { id: 'xmc-3', type: 'expired', title: 'Inactive Period AFx Expiry', date: 'Nov 15, 2026', amount: -5.07 },
      { id: 'xmc-4', type: 'earned', title: 'Welcome Bonus AFx Credit', date: 'Oct 10, 2026', amount: 5.07 },
    ],
  },
};

const PM_ICONS = {
  crypto: `<img src="./assets/3dicons/3d-coin.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  binance: `<img src="./assets/3dicons/wallet.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  usdt: `<img src="./assets/3dicons/dollar.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  upi: `<img src="./assets/3dicons/rocket.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  imps: `<img src="./assets/3dicons/card.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  bank: `<img src="./assets/3dicons/money-bag.png" alt="" style="width:26px;height:26px;object-fit:contain;" />`,
  volet: `<img src="./assets/3dicons/eth.png" alt="" style="width:26px;height:26px;object-fit:contain;opacity:0.65;" />`,
};

const DEPOSIT_METHODS = [
  { id: 'Cryptocurrencies', name: 'Cryptocurrencies', sub: 'Instant • 0% fee', icon: PM_ICONS.crypto },
  { id: 'Binance Pay', name: 'Binance Pay', sub: 'Instant • 0% fee', icon: PM_ICONS.binance },
  { id: 'USDT', name: 'USDT', sub: 'TRC20 / ERC20', icon: PM_ICONS.usdt },
  { id: 'UPI', name: 'UPI', sub: 'Instant • INR/USD', icon: PM_ICONS.upi },
  { id: 'IMPS', name: 'IMPS', sub: 'Fast Bank Transfer', icon: PM_ICONS.imps },
  { id: 'Online Bank Transfer', name: 'Online Bank Transfer', sub: 'Local Bank • 0% fee', icon: PM_ICONS.bank },
];

const USD_TO_INR_RATE = 91.2592;

const WITHDRAWAL_METHODS = {
  saved: [
    { id: 'Online Bank Transfer', name: 'Online Bank Transfer', sub: 'Saved • 1-24h', icon: PM_ICONS.bank, disabled: false },
    { id: 'Binance Pay', name: 'Binance Pay', sub: 'Instant • 0% fee', icon: PM_ICONS.binance, disabled: false },
    { id: 'Cryptocurrency', name: 'Cryptocurrency', sub: 'USDT / BTC • 0% fee', icon: PM_ICONS.crypto, disabled: false },
  ],
  disabled: [
    { id: 'Volet.com', name: 'Volet.com', sub: 'Unavailable', icon: PM_ICONS.volet, disabled: true },
  ],
};

const $ = (id) => document.getElementById(id);
let toastTimer = null;

function showToast(message, type = 'info') {
  const container = $('toast-container');
  if (!container) return;
  clearTimeout(toastTimer);
  container.innerHTML = '';
  const el = document.createElement('div');
  el.className = `toast ${type}`;

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  if (type === 'success') {
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  } else if (type === 'error') {
    icon.textContent = '!';
  } else {
    icon.textContent = 'i';
  }

  const msg = document.createElement('span');
  msg.className = 'toast-msg';
  msg.textContent = message;

  el.appendChild(icon);
  el.appendChild(msg);
  el.addEventListener('click', () => {
    clearTimeout(toastTimer);
    el.remove();
  });
  container.appendChild(el);
  toastTimer = setTimeout(() => {
    el.remove();
  }, 3400);
}

function getApiBase() {
  try {
    const qApi = new URLSearchParams(window.location.search).get('api');
    if (qApi) {
      const clean = qApi.replace(/\/+$/, '');
      localStorage.setItem('xm360_api_base', clean);
      return clean;
    }
    return (window.XM_API_BASE || localStorage.getItem('xm360_api_base') || '').replace(/\/+$/, '');
  } catch {
    return '';
  }
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const url = path.startsWith('http') ? path : `${getApiBase()}${path}`;
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

function trackEvent(event, meta = null) {
  api('/api/analytics/event', {
    method: 'POST',
    body: JSON.stringify({ event, meta }),
  }).catch(() => {});
}

function getDigits(symbol) {
  const m = state.markets.find((x) => x.symbol === symbol);
  if (m && typeof m.digits === 'number') return m.digits;
  if (symbol.includes('EUR') || symbol.includes('GBP')) return 5;
  return 2;
}

function getContractSize(symbol) {
  const m = state.markets.find((x) => x.symbol === symbol);
  if (m && m.contractSize) return Number(m.contractSize);
  if (symbol === 'XAUUSD') return 100;
  if (symbol.endsWith('USDT')) return 1;
  return 100000;
}

function fmtPrice(symbol, value) {
  if (value == null || Number.isNaN(Number(value))) return '--';
  return Number(value).toFixed(getDigits(symbol));
}

function fmtMoney(val) {
  const n = Number(val) || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getTick(symbol) {
  if (state.ticks[symbol]) return state.ticks[symbol];
  const m = state.markets.find((x) => x.symbol === symbol);
  return m ? { bid: Number(m.bid), ask: Number(m.ask), dir: '' } : { bid: 0, ask: 0, dir: '' };
}

function getActiveWallet() {
  return state.wallets[state.accountMode] || state.wallets.demo;
}

function calcPositionPnl(pos) {
  const tick = getTick(pos.symbol);
  const side = (pos.side || 'BUY').toUpperCase();
  const exitPrice = side === 'BUY' ? tick.bid : tick.ask;
  const openPrice = Number(pos.openPrice ?? pos.open_price ?? 0);
  if (!exitPrice || !openPrice) return Number(pos.unrealizedPnl ?? pos.pnl ?? 0);
  const diff = side === 'BUY' ? exitPrice - openPrice : openPrice - exitPrice;
  return diff * Number(pos.lots || 0.01) * getContractSize(pos.symbol);
}

function renderSymbolIcon(symbol) {
  const s = String(symbol || '').toUpperCase();
  if (s === 'XAUUSD') return '<span class="coin-badge gold">Au</span>';
  if (s.startsWith('BTC')) return '<span class="coin-badge btc">₿</span>';
  if (s.startsWith('ETH')) return '<span class="coin-badge eth">Ξ</span>';
  if (s.startsWith('SOL')) return '<span class="coin-badge sol">S</span>';
  const flagMap = { EUR: 'EU', GBP: 'GB', USD: 'US', JPY: 'JP', AUD: 'AU', CAD: 'CA', CHF: 'CH' };
  const f1 = flagMap[s.slice(0, 3)] || 'US';
  const f2 = flagMap[s.slice(3, 6)] || 'US';
  return `<img src="/assets/flags/${f1}.svg" alt="${f1}" class="flag-circle" /><img src="/assets/flags/${f2}.svg" alt="${f2}" class="flag-circle second" />`;
}

function getChangeInfo(symbol) {
  const t = getTick(symbol);
  const base = state.basePrices[symbol] || t.bid || 1;
  const diff = t.bid - base;
  const pct = base ? (diff / base) * 100 : 0;
  return { diff, pct };
}

// ==================== AUTH ====================
function setAuthMode(mode) {
  state.authMode = mode;
  document.querySelectorAll('.auth-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authMode === mode);
  });
  $('auth-name-group').classList.toggle('hidden', mode !== 'register');
  if ($('auth-account-name-group')) $('auth-account-name-group').classList.toggle('hidden', mode !== 'register');
  $('auth-submit').textContent = mode === 'register' ? 'Create Account' : 'Sign In';
  $('auth-error').classList.add('hidden');
}

function showAuth() {
  document.documentElement.classList.remove('auth-booting');
  $('auth-screen').classList.remove('hidden');
  $('app-shell').classList.add('hidden');
}

function showApp() {
  document.documentElement.classList.remove('auth-booting');
  $('auth-screen').classList.add('hidden');
  $('app-shell').classList.remove('hidden');
}

async function handleAuthSuccess(res) {
  state.token = res.token || res.accessToken || '';
  if (state.token) localStorage.setItem('xm_token', state.token);
  state.user = res.user || { email: 'demo@xm360.app', name: 'Aurelia Trader' };
  if (state.user.activeAccount) state.accountMode = state.user.activeAccount;
  showApp();
  updateProfileUi();
  await bootstrapData();
  const initialTab = getTabFromPath(window.location.pathname);
  if (initialTab && initialTab !== 'home') {
    await switchTab(initialTab, { skipHistory: true });
  } else if (window.location.pathname === '/' || window.location.pathname === '') {
    window.history.replaceState({ tab: 'home' }, '', '/home');
  }
  connectWebSocket();
}

async function loginDemo() {
  const btn = $('btn-demo-auth');
  btn.disabled = true;
  try {
    const res = await api('/api/auth/demo', { method: 'POST', body: JSON.stringify({}) });
    await handleAuthSuccess(res);
    showToast('Demo account ready ($10,000)', 'success');
  } catch (err) {
    $('auth-error').textContent = err.message;
    $('auth-error').classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}

async function submitAuthForm(e) {
  e.preventDefault();
  const errEl = $('auth-error');
  errEl.classList.add('hidden');
  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;
  const fullName = $('auth-name').value.trim();
  const accountName = $('auth-account-name')?.value.trim() || fullName;
  const endpoint = state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
  const payload =
    state.authMode === 'register'
      ? { email, password, name: fullName, fullName, accountName }
      : { email, password };

  try {
    const res = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
    await handleAuthSuccess(res);
    showToast('Welcome to Aurelia Fx', 'success');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

function logout() {
  localStorage.removeItem('xm_token');
  state.token = '';
  state.user = null;
  if (state.ws) state.ws.close();
  clearTimeout(state.wsTimer);
  closeAllModals();
  showAuth();
}

// ==================== BOOTSTRAP & DATA ====================
function setHomeLoading(isLoading) {
  state.homeLoading = isLoading;
  const heroSkeleton = $('hero-skeleton');
  const heroLive = $('hero-live-content');
  if (heroSkeleton && heroLive) {
    heroSkeleton.classList.toggle('hidden', !isLoading);
    heroLive.classList.toggle('hidden', isLoading);
  }
  const preview = $('home-portfolio-preview');
  if (preview && isLoading) {
    preview.innerHTML = `<div class="skeleton-portfolio-list">${Array.from({ length: 4 })
      .map(
        () => `
        <div class="skeleton-row">
          <div class="skeleton-row-left">
            <span class="skeleton-dark-pill" style="width:30px;height:30px;border-radius:50%;"></span>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <span class="skeleton-dark-pill" style="width:78px;height:13px;"></span>
              <span class="skeleton-dark-pill" style="width:110px;height:10px;"></span>
            </div>
          </div>
          <span class="skeleton-dark-pill" style="width:66px;height:16px;"></span>
        </div>
      `,
      )
      .join('')}</div>`;
  }
  if (isLoading) {
    if ($('home-top-movers-grid')) {
      $('home-top-movers-grid').innerHTML = Array.from({ length: 6 })
        .map(() => '<div class="mover-mini-card" style="min-height:92px;justify-content:center;gap:8px;"><span class="skeleton-dark-pill" style="width:28px;height:28px;border-radius:50%;"></span><span class="skeleton-dark-pill" style="width:54px;height:12px;"></span><span class="skeleton-dark-pill" style="width:42px;height:11px;"></span></div>')
        .join('');
    }
    if ($('home-top-stories-list')) $('home-top-stories-list').innerHTML = renderSkeletonRowsHtml(3);
  }
}

async function loadUserExtras() {
  try {
    const [followingRes, loyaltyRes, accountsRes, notifsRes] = await Promise.allSettled([
      api('/api/social/following'),
      api('/api/loyalty'),
      api('/api/accounts'),
      api('/api/notifications'),
    ]);
    if (followingRes.status === 'fulfilled') {
      state.copiedTraders = new Set((followingRes.value.subscriptions || []).map((s) => s.leader_id));
    }
    if (loyaltyRes.status === 'fulfilled' && loyaltyRes.value) {
      state.tradersClub.xmcAvailable = Number(loyaltyRes.value.xmpPoints ?? state.tradersClub.xmcAvailable);
      if (loyaltyRes.value.tier) state.tradersClub.status = loyaltyRes.value.tier;
      syncClubBalanceEverywhere();
    }
    if (accountsRes.status === 'fulfilled') {
      state.accountsList = accountsRes.value.accounts || [];
      for (const acc of state.accountsList) {
        const mode = acc.accountType === 'live' ? 'live' : 'demo';
        if (state.accountMeta[mode] && (acc.isActive || !state.accountMeta[mode].accountId)) {
          state.accountMeta[mode].accountId = acc.id;
          state.accountMeta[mode].id = acc.accountNumber;
          state.accountMeta[mode].leverage = `${acc.leverage}:1`;
          state.accountMeta[mode].name = acc.tier;
          state.accountMeta[mode].serverName = acc.serverName || (mode === 'demo' ? 'AureliaFx-MT5 Demo' : 'AureliaFx-MT5 4');
          state.accountMeta[mode].masterPassword = acc.masterPassword || '';
          state.accountMeta[mode].investorPassword = acc.investorPassword || '';
          state.accountMeta[mode].mt5BridgeId = acc.mt5BridgeId || '';
        }
      }
    }
    if (notifsRes.status === 'fulfilled') {
      const unread = notifsRes.value.unreadCount || 0;
      document.querySelectorAll('.notif-dot').forEach((d) => d.classList.toggle('hidden', unread === 0));
    }
  } catch {
    // non-fatal
  }
}

function renderSkeletonRowsHtml(count = 4) {
  return `<div class="skeleton-portfolio-list" aria-hidden="true">${Array.from({ length: count })
    .map(
      () => `
      <div class="skeleton-row">
        <div class="skeleton-row-left">
          <span class="skeleton-dark-pill" style="width:36px;height:36px;border-radius:50%;"></span>
          <div style="display:grid;gap:6px;">
            <span class="skeleton-dark-pill" style="width:110px;height:13px;"></span>
            <span class="skeleton-dark-pill" style="width:74px;height:11px;"></span>
          </div>
        </div>
        <span class="skeleton-dark-pill" style="width:68px;height:18px;"></span>
      </div>`
    )
    .join('')}</div>`;
}

async function openNotificationsModal() {
  const modal = $('notifs-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  const body = modal.querySelector('.modal-body');
  if (!body) return;
  body.innerHTML = renderSkeletonRowsHtml(3);
  try {
    const res = await api('/api/notifications');
    const items = res.notifications || [];
    body.innerHTML = items.length
      ? items
          .map(
            (n) => `
          <div class="surface-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong style="font-size:13px;">${n.title}</strong>
              <span class="muted" style="font-size:10.5px;">${n.category || 'SYSTEM'}</span>
            </div>
            <p class="muted" style="font-size:12px;margin:4px 0 0;">${n.body}</p>
          </div>
        `
          )
          .join('')
      : '<div class="surface-card muted" style="text-align:center">No notifications yet</div>';
    if ((res.unreadCount || 0) > 0) {
      await api('/api/notifications/read-all', { method: 'POST', body: '{}' });
      document.querySelectorAll('.notif-dot').forEach((d) => d.classList.add('hidden'));
    }
  } catch (err) {
    body.innerHTML = `<div class="surface-card muted">Could not load notifications: ${err.message}</div>`;
  }
}

async function bootstrapData() {
  setHomeLoading(true);
  await Promise.allSettled([
    loadMarkets(),
    loadWallet(),
    loadPositions(),
    loadTransactions(),
    loadUserExtras(),
    loadResearchNews(),
  ]);
  setHomeLoading(false);
  renderWatchlist();
  updateAccountMetrics();
  renderHomePortfolioPreview();
  renderTopMovers();
  renderTopStories();
  renderPositionsView();
  renderWalletView();
  renderMoreGrid();
  renderMoreContent();
  updateTradeHeader();
  updateTradePrices();
}

async function loadMarkets() {
  try {
    const res = await api('/api/markets');
    const list = Array.isArray(res) ? res : res.markets || res.instruments || [];
    if (list.length) state.markets = list;
  } catch {
    // keep defaults
  }
  state.markets.forEach((m) => {
    const bid = Number(m.bid || 0);
    const ask = Number(m.ask || 0);
    if (!state.ticks[m.symbol]) state.ticks[m.symbol] = { bid, ask, dir: '' };
    if (!state.basePrices[m.symbol]) state.basePrices[m.symbol] = bid;
  });
}

async function loadWallet() {
  try {
    const res = await api('/api/funds/v1/wallets');
    if (res.demo) {
      state.wallets.demo = res.demo;
      if (state.accountMeta.demo) state.accountMeta.demo.credit = Number(res.demo.credit || 0);
    }
    if (res.live) {
      state.wallets.live = res.live;
      if (state.accountMeta.live) state.accountMeta.live.credit = Number(res.live.credit || 0);
    }
    if (res.activeAccount) state.accountMode = res.activeAccount;
  } catch {
    // ignore
  }
}

async function loadPositions() {
  try {
    const res = await api(`/api/positions?accountType=${encodeURIComponent(state.accountMode)}`);
    state.positions = Array.isArray(res.positions) ? res.positions : [];
    state.orders = Array.isArray(res.orders) ? res.orders : [];
    state.history = Array.isArray(res.closedPositions) ? res.closedPositions : [];
    if (state.chartEngine && typeof state.chartEngine.syncPositions === 'function') {
      state.chartEngine.syncPositions(state.positions.filter((p) => p.symbol === state.activeSymbol));
    }
  } catch {
    // ignore
  }
}

async function loadTransactions() {
  try {
    const res = await api('/api/funds/v1/history');
    state.transactions = Array.isArray(res) ? res : res.transactions || res.history || [];
  } catch {
    // ignore
  }
}

function closeAccountSheetModal() {
  $('account-sheet-modal')?.classList.add('hidden');
}

function renderAccountSheet() {
  const list = $('account-sheet-list');
  if (!list) return;
  const serverAccounts = Array.isArray(state.accountsList) && state.accountsList.length > 0 ? state.accountsList : null;
  const accounts = serverAccounts
    ? serverAccounts.map((acc) => {
        const mode = acc.accountType === 'live' ? 'live' : 'demo';
        const isCurrentActive = Boolean(acc.isActive) || (state.accountMeta[mode]?.accountId === acc.id && state.accountMode === mode);
        const bal = isCurrentActive
          ? Number(state.wallets[mode]?.balance ?? acc.balance ?? 0)
          : Number(acc.balance ?? 0);
        return {
          accountId: acc.id,
          mode,
          name: acc.tier || (mode === 'live' ? 'Bonus' : 'Standard'),
          id: acc.accountNumber,
          badge: mode === 'live' ? 'Real' : 'Demo',
          pillClass: mode === 'live' ? 'real' : 'demo',
          balance: bal,
          isActive: Boolean(acc.isActive),
        };
      })
    : [
        {
          accountId: state.accountMeta.live?.accountId || '',
          mode: 'live',
          name: state.accountMeta.live?.name || 'Bonus',
          id: state.accountMeta.live?.id || '382211100',
          badge: 'Real',
          pillClass: 'real',
          balance: Number(state.wallets.live?.balance ?? 0),
          isActive: state.accountMode === 'live',
        },
        {
          accountId: state.accountMeta.demo?.accountId || '',
          mode: 'demo',
          name: state.accountMeta.demo?.name || 'AFX-DEMO',
          id: state.accountMeta.demo?.id || '168517034',
          badge: 'Demo',
          pillClass: 'demo',
          balance: Number(state.wallets.demo?.balance ?? 10000),
          isActive: state.accountMode === 'demo',
        },
      ];

  list.innerHTML = accounts
    .map((acct) => {
      const isActive = serverAccounts ? acct.isActive : state.accountMode === acct.mode;
      return `
        <button class="account-sheet-item ${isActive ? 'active' : ''}" data-acct-id="${acct.accountId}" data-acct-mode="${acct.mode}" type="button">
          <div class="account-sheet-left">
            <div class="account-sheet-name-row">
              <span class="account-sheet-name">${acct.name}</span>
              <span class="account-sheet-pill ${acct.pillClass}">${acct.badge}</span>
            </div>
            <div class="account-sheet-sub">#${acct.id}, MT5</div>
          </div>
          <div class="account-sheet-right">
            <span class="account-sheet-bal num">${fmtMoney(acct.balance)}</span>
            ${isActive ? '<span class="account-sheet-check">✓ Active</span>' : ''}
          </div>
        </button>
      `;
    })
    .join('');

  list.querySelectorAll('[data-acct-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const accId = btn.dataset.acctId;
      if (accId) {
        activateTradingAccount(accId);
      } else {
        switchAccountMode(btn.dataset.acctMode);
      }
    });
  });
}

async function activateTradingAccount(accId) {
  closeAccountSheetModal();
  const current = (state.accountsList || []).find((a) => a.id === accId);
  if (current && current.isActive && current.accountType === state.accountMode) return;
  setHomeLoading(true);
  try {
    const res = await api(`/api/accounts/${encodeURIComponent(accId)}/activate`, { method: 'POST' });
    const acc = res.account;
    if (acc) {
      const mode = acc.accountType === 'live' ? 'live' : 'demo';
      state.accountMode = mode;
      state.accountsList = (state.accountsList || []).map((a) => ({
        ...a,
        isActive: a.id === acc.id,
        balance: a.id === acc.id ? acc.balance : a.balance,
      }));
      if (state.accountMeta[mode]) {
        state.accountMeta[mode].accountId = acc.id;
        state.accountMeta[mode].id = acc.accountNumber;
        state.accountMeta[mode].leverage = `${acc.leverage}:1`;
        state.accountMeta[mode].name = acc.tier;
        state.accountMeta[mode].serverName = acc.serverName;
        state.accountMeta[mode].masterPassword = acc.masterPassword || '';
        state.accountMeta[mode].investorPassword = acc.investorPassword || '';
      }
    }
    await Promise.all([loadWallet(), loadPositions(), loadTransactions()]);
    const acctRes = await api('/api/accounts').catch(() => null);
    if (acctRes?.accounts) state.accountsList = acctRes.accounts;
    applyAccountModeUI();
    showToast(`Switched to ${acc?.tier || ''} #${acc?.accountNumber || ''}`, 'info');
  } catch (err) {
    showToast(err.message || 'Could not switch account', 'error');
  } finally {
    setHomeLoading(false);
  }
}

function openAccountSheetModal() {
  renderAccountSheet();
  $('account-sheet-modal')?.classList.remove('hidden');
}

async function switchAccountMode(targetMode) {
  const next =
    targetMode === 'live' || targetMode === 'demo'
      ? targetMode
      : state.accountMode === 'demo'
        ? 'live'
        : 'demo';

  closeAccountSheetModal();
  if (next === state.accountMode) return;

  setHomeLoading(true);
  try {
    const res = await api('/api/funds/v1/account-switch', {
      method: 'POST',
      body: JSON.stringify({ accountType: next }),
    });
    state.accountMode = res.activeAccount || next;
    localStorage.setItem('xm_account_mode', state.accountMode);
    if (res.demo) state.wallets.demo = res.demo;
    if (res.live) state.wallets.live = res.live;
    await loadPositions();
    setHomeLoading(false);
    updateAccountMetrics();
    renderHomePortfolioPreview();
    renderPositionsView();
    renderWalletView();
    updateProfileUi();
    if ($('manage-modal') && !$('manage-modal').classList.contains('hidden')) {
      renderManageModal();
    }
    const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
    showToast(`You have successfully switched to your #${meta.id} - ${meta.name} account`, 'success');
  } catch (err) {
    setHomeLoading(false);
    updateAccountMetrics();
    renderHomePortfolioPreview();
    showToast(err.message, 'error');
  }
}

// ==================== WEBSOCKET ====================
function connectWebSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  state.ws = ws;

  ws.onopen = () => {
    state.wsBackoff = 1000;
    const dot = $('ws-status-dot');
    if (dot) dot.classList.add('connected');
    ws.send(JSON.stringify({ type: 'subscribe', symbols: state.markets.map((m) => m.symbol) }));
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'tick' && msg.symbol) handleTick(msg);
      else if (msg.type === 'ticks' && Array.isArray(msg.data)) msg.data.forEach(handleTick);
      else if (msg.symbol && msg.bid != null) handleTick(msg);
    } catch {
      // ignore malformed frames
    }
  };

  ws.onclose = () => {
    const dot = $('ws-status-dot');
    if (dot) dot.classList.remove('connected');
    clearTimeout(state.wsTimer);
    state.wsTimer = setTimeout(() => {
      state.wsBackoff = Math.min(state.wsBackoff * 1.5, 8000);
      if (state.token) connectWebSocket();
    }, state.wsBackoff);
  };

  ws.onerror = () => ws.close();
}

function handleTick(tick) {
  const prev = state.ticks[tick.symbol];
  const bid = Number(tick.bid);
  const ask = Number(tick.ask);
  let dir = '';
  if (prev) {
    if (bid > prev.bid) dir = 'up';
    else if (bid < prev.bid) dir = 'down';
  }
  state.ticks[tick.symbol] = { bid, ask, dir, ts: tick.ts || Date.now() };
  if (!state.basePrices[tick.symbol]) state.basePrices[tick.symbol] = bid;

  // Update Markets row in-place
  const row = document.querySelector(`.market-row[data-symbol="${tick.symbol}"]`);
  if (row) {
    const priceEl = row.querySelector('.market-price');
    const chgEl = row.querySelector('.market-chg');
    const { pct } = getChangeInfo(tick.symbol);
    if (priceEl) {
      priceEl.textContent = fmtPrice(tick.symbol, bid);
      priceEl.className = `market-price num ${dir}`;
    }
    if (chgEl) {
      chgEl.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      chgEl.className = `market-chg num ${pct >= 0 ? 'pos-color' : 'neg-color'}`;
    }
  }

  if (tick.symbol === state.activeSymbol) {
    updateTradePrices();
    updateTradeHeader();
    if (state.chartEngine && typeof state.chartEngine.updateTick === 'function') {
      state.chartEngine.updateTick(bid, ask, TF_SECONDS[state.activeTf] || 900);
    }
  }

  updateAccountMetrics();
  if (state.activeTab === 'portfolio' && state.posTab === 'open') updateOpenPositionsLive();
  if (!state.homeLoading && state.activeTab === 'home') {
    if (state.positions.length) renderHomePortfolioPreview();
    renderTopMovers();
  }
}

// ==================== ACCOUNT METRICS & HOME ====================
function updateAccountMetrics() {
  const w = getActiveWallet();
  const openPnl = state.positions.reduce((sum, p) => sum + calcPositionPnl(p), 0);
  const balance = Number(w.balance || 0);
  const credit = Number(w.credit ?? state.accountMeta[state.accountMode]?.credit ?? 0);
  const equity = balance + credit + openPnl;
  const marginUsed = state.positions.reduce((sum, p) => {
    const cs = getContractSize(p.symbol);
    const openPx = Number(p.openPrice ?? p.open_price ?? 1);
    return sum + (Number(p.lots || 0.01) * cs * openPx) / 100;
  }, 0);
  const freeMargin = equity - marginUsed;
  const marginLevel = marginUsed > 0 ? (equity / marginUsed) * 100 : 0;

  w.equity = equity;
  w.lockedMargin = marginUsed;
  w.freeMargin = freeMargin;
  w.marginLevel = marginLevel;

  const isLive = state.accountMode === 'live';
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  $('hero-acct-label').textContent = `${meta.name} #${meta.id}`;
  $('hero-mode-badge').textContent = isLive ? 'Real' : 'Demo';
  if ($('hero-tier-badge')) $('hero-tier-badge').textContent = isLive ? 'MT5 Live' : 'MT5 Demo';
  $('hero-account-card')?.classList.toggle('demo-theme', !isLive);
  const homeDepositLabel = $('home-btn-deposit')?.querySelector('span');
  if (homeDepositLabel) homeDepositLabel.textContent = isLive ? 'Deposit' : 'Set Balance';
  $('home-balance').textContent = state.hideBalance ? '••••••' : fmtMoney(balance);
  $('home-equity-pill').textContent = state.hideBalance
    ? 'Equity ••••••'
    : `Equity ${fmtMoney(equity)} • PnL ${openPnl >= 0 ? '+' : ''}${fmtMoney(openPnl)}`;

  document.querySelectorAll('.js-acct-letter').forEach((el) => {
    el.textContent = isLive ? 'R' : 'D';
    el.classList.toggle('live', isLive);
  });
  document.querySelectorAll('.js-acct-bal').forEach((el) => {
    el.textContent = state.hideBalance ? '••••••' : fmtMoney(balance);
  });

  const posBadge = $('nav-pos-badge');
  posBadge.textContent = String(state.positions.length);
  posBadge.classList.toggle('hidden', state.positions.length === 0);

  if ($('pos-floating-pnl')) {
    $('pos-floating-pnl').textContent = `${openPnl >= 0 ? '+' : ''}${fmtMoney(openPnl)}`;
    $('pos-floating-pnl').className = `num ${openPnl >= 0 ? 'pos-color' : 'neg-color'}`;
    $('pos-margin-used').textContent = fmtMoney(marginUsed);
    $('pos-free-margin').textContent = fmtMoney(freeMargin);
  }
  if ($('manage-modal') && !$('manage-modal').classList.contains('hidden')) {
    renderManageStats();
  }
}

function renderHomePortfolioPreview() {
  const host = $('home-portfolio-preview');
  if (!state.positions.length) {
    host.innerHTML = `
      <div class="home-empty-card">
        <p>No active trades at the moment. Once you create a trade, it will appear here.</p>
        <button id="home-trade-now-btn" class="btn-trade-now" type="button">Trade Now</button>
      </div>
    `;
    $('home-trade-now-btn').addEventListener('click', () => switchTab('trade'));
    return;
  }

  host.innerHTML = `<div class="card-list">${state.positions
    .slice(0, 3)
    .map((p) => {
      const pnl = calcPositionPnl(p);
      const side = (p.side || 'BUY').toUpperCase();
      return `
        <div class="pos-card">
          <div class="pos-top">
            <div class="pos-title">
              <span>${p.symbol}</span>
              <span class="side-tag ${side.toLowerCase()}">${side} ${Number(p.lots).toFixed(2)}</span>
            </div>
            <div class="pos-pnl num ${pnl >= 0 ? 'pos-color' : 'neg-color'}">${pnl >= 0 ? '+' : ''}${fmtMoney(pnl)}</div>
          </div>
          <div class="pos-meta num" style="margin-bottom:0">
            <span>Entry: ${fmtPrice(p.symbol, p.openPrice ?? p.open_price)}</span>
            <span>SL: ${p.sl || '—'} • TP: ${p.tp || '—'}</span>
          </div>
        </div>
      `;
    })
    .join('')}</div>`;
}

function renderTopMovers() {
  const grid = $('home-top-movers-grid');
  if (!grid) return;

  const ranked = state.markets
    .map((m) => ({
      symbol: m.symbol,
      pct: getChangeInfo(m.symbol).pct,
    }))
    .sort((a, b) => (state.topMoversTab === 'losers' ? a.pct - b.pct : b.pct - a.pct))
    .slice(0, 6);

  grid.innerHTML = ranked
    .map((item) => {
      const isUp = item.pct >= 0;
      const arrow = isUp ? '↑' : '↓';
      const sign = isUp ? '+' : '';
      return `
        <button class="mover-mini-card" data-symbol="${item.symbol}" type="button">
          <div class="mover-card-icons">${renderSymbolIcon(item.symbol)}</div>
          <div class="mover-sym">${item.symbol}</div>
          <div class="mover-pct num ${isUp ? 'pos-color' : 'neg-color'}">${arrow} ${sign}${item.pct.toFixed(2)}%</div>
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('.mover-mini-card').forEach((card) => {
    card.addEventListener('click', () => selectSymbolAndTrade(card.dataset.symbol));
  });
}

function getNewsStories() {
  const apiItems = state.newsCache?.news || state.newsCache?.articles || [];
  if (!apiItems.length) return TOP_STORIES_DATA;
  const normalized = apiItems.map((n, idx) => ({
    id: n.id || `api-news-${idx}`,
    source: n.source || 'REUTERS',
    time: n.time || n.publishedAt || 'Today',
    category: (n.category || 'TOP').toUpperCase(),
    title: n.title || n.event || 'Market Update',
    aiSummary:
      n.aiSummary ||
      n.summary ||
      `AI Takeaway: Key macro update impacting ${n.symbol || 'major FX and commodities'}. Monitor price action around session highs/lows.`,
  }));
  const seen = new Set(normalized.map((s) => s.title));
  return [...normalized, ...TOP_STORIES_DATA.filter((s) => !seen.has(s.title))];
}

function renderNewsCardHtml(story) {
  const isOpen = state.expandedNewsAi.has(story.id);
  return `
    <article class="news-story-row" data-story-id="${story.id}">
      <div class="news-story-meta">
        <div class="news-meta-left">
          <span class="news-source-badge">${story.source}</span>
          <span class="news-time">${story.time}</span>
        </div>
      </div>
      <div class="news-story-body">
        <h3 class="news-headline">${story.title}</h3>
        <button class="news-ai-btn ${isOpen ? 'active' : ''}" data-news-ai="${story.id}" type="button" aria-label="AI Summary" title="AI Summary">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z" />
            <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
          </svg>
        </button>
      </div>
      ${isOpen ? `<div class="news-ai-summary">${story.aiSummary}</div>` : ''}
    </article>
  `;
}

function bindNewsAiButtons(container, rerenderFn) {
  container.querySelectorAll('.news-ai-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.newsAi;
      if (state.expandedNewsAi.has(id)) state.expandedNewsAi.delete(id);
      else state.expandedNewsAi.add(id);
      rerenderFn();
    });
  });
}

function renderTopStories() {
  const list = $('home-top-stories-list');
  if (!list) return;
  const stories = getNewsStories().slice(0, 3);
  list.innerHTML = stories.map(renderNewsCardHtml).join('');
  bindNewsAiButtons(list, renderTopStories);
}

async function loadResearchNews() {
  try {
    state.newsCache = await api('/api/research/news');
  } catch {
    // keep curated fallback stories
  }
}

function closeNewsDrawer(skipHistory = false) {
  $('news-drawer-modal')?.classList.add('hidden');
  delete document.documentElement.dataset.bootModal;
  if (!skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/news') {
    const target = TAB_TO_ROUTE[state.activeTab] || '/home';
    window.history.pushState({ tab: state.activeTab }, '', target);
    document.title = TAB_TITLES[state.activeTab] || 'Aurelia Fx';
  }
}

async function openNewsDrawer(opts = {}) {
  const modal = $('news-drawer-modal');
  if (!modal) return;
  if (!opts?.skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') !== '/news') {
    window.history.pushState({ modal: 'news', tab: state.activeTab }, '', '/news');
  }
  document.title = 'Aurelia Fx — News';
  modal.classList.remove('hidden');
  const list = $('news-drawer-list');
  if (!state.newsCache && list) {
    list.innerHTML = renderSkeletonRowsHtml(6);
  } else {
    renderNewsDrawer();
  }
  if (!state.newsCache) {
    await loadResearchNews();
    renderTopStories();
    renderNewsDrawer();
  }
}

function renderNewsDrawer() {
  const list = $('news-drawer-list');
  if (!list) return;
  const stories = getNewsStories();
  const filtered =
    state.newsFilter === 'ALL'
      ? stories
      : stories.filter((s) => (s.category || '').toUpperCase() === state.newsFilter);

  list.innerHTML = filtered.length
    ? filtered.map(renderNewsCardHtml).join('')
    : '<div class="surface-card muted">No stories in this category right now.</div>';
  bindNewsAiButtons(list, () => {
    renderNewsDrawer();
    renderTopStories();
  });
}

// ==================== MARKETS TAB ====================
function renderWatchlist() {
  const container = $('watchlist-container');
  const q = state.searchQuery.toLowerCase();
  const filtered = state.markets.filter((m) => {
    const catOk = state.activeCat === 'ALL' || (m.category || '').toUpperCase() === state.activeCat;
    const qOk = !q || m.symbol.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q);
    return catOk && qOk;
  });

  if (!filtered.length) {
    container.innerHTML = '<div class="empty-portfolio"><h3>No matching instruments</h3></div>';
    return;
  }

  container.innerHTML = filtered
    .map((m) => {
      const t = getTick(m.symbol);
      const spreadPts = Math.max(0, Math.round((t.ask - t.bid) * Math.pow(10, getDigits(m.symbol))));
      const { pct } = getChangeInfo(m.symbol);
      return `
        <div class="market-row" data-symbol="${m.symbol}">
          <div class="market-left">
            <div class="sym-avatar-wrap">${renderSymbolIcon(m.symbol)}</div>
            <div>
              <div class="market-sym">${m.symbol}</div>
              <div class="market-sub">Live • Spread ${spreadPts}</div>
            </div>
          </div>
          <div class="market-right">
            <div class="market-price num ${t.dir}">${fmtPrice(m.symbol, t.bid)}</div>
            <div class="market-chg num ${pct >= 0 ? 'pos-color' : 'neg-color'}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.market-row').forEach((row) => {
    row.addEventListener('click', () => selectSymbolAndTrade(row.dataset.symbol));
  });
}

function selectSymbolAndTrade(symbol) {
  state.activeSymbol = symbol;
  switchTab('trade');
  updateTradeHeader();
  updateTradePrices();
  loadCandles(symbol, state.activeTf);
  if ($('ai-overview-sym')) $('ai-overview-sym').textContent = symbol;
}

// ==================== TRADE TAB & CHART ====================
function updateTradeHeader() {
  const sym = state.activeSymbol;
  if ($('trade-sym-name')) $('trade-sym-name').textContent = sym;
  if ($('trade-sym-icon')) $('trade-sym-icon').innerHTML = renderSymbolIcon(sym);
  if ($('ai-overview-sym')) $('ai-overview-sym').textContent = sym;
  if ($('fs-sym-name')) $('fs-sym-name').textContent = sym;
  if ($('fs-tf-label')) $('fs-tf-label').textContent = state.activeTf;
  if ($('tech-score-tf')) $('tech-score-tf').textContent = `${state.activeTf} Candles`;

  const { diff, pct } = getChangeInfo(sym);
  const subEl = $('trade-sym-change');
  if (subEl) {
    const arrow = diff >= 0 ? '↗' : '↘';
    subEl.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(getDigits(sym))} ${arrow} ${pct.toFixed(2)}% • ${state.activeTf}`;
    subEl.style.color = diff >= 0 ? 'var(--xm-emerald)' : 'var(--xm-red)';
  }
  renderTradeDetails();
}

function initChartIfNeeded() {
  if (state.chartEngine) return;
  const chartEl = $('chart');
  const drawLayerEl = $('draw-layer');
  const hintEl = $('chart-hint');
  if (!chartEl || !drawLayerEl) return;

  state.chartEngine = createChartEngine({
    chartEl,
    drawLayerEl,
    hintEl,
    onOhlcChange: () => {},
  });
}

async function loadCandles(symbol, tf) {
  initChartIfNeeded();
  $('trade-chart-skeleton')?.classList.remove('hidden');
  try {
    const res = await api(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`);
    const candles = Array.isArray(res) ? res : res.candles || res.bars || [];
    state.tradeCandles = candles;
    if (candles.length && state.chartEngine) {
      state.chartEngine.setData(candles, getDigits(symbol));
      state.chartEngine.syncPositions(state.positions.filter((p) => p.symbol === symbol));
    }
    renderTradeDetails();
  } catch {
    renderTradeDetails();
  } finally {
    $('trade-chart-skeleton')?.classList.add('hidden');
  }
}

function updateTradePrices() {
  const sym = state.activeSymbol;
  const t = getTick(sym);
  const bidStr = fmtPrice(sym, t.bid);
  const askStr = fmtPrice(sym, t.ask);
  $('trade-bid-price').textContent = bidStr;
  $('trade-ask-price').textContent = askStr;
  if ($('fs-bid-price')) $('fs-bid-price').textContent = bidStr;
  if ($('fs-ask-price')) $('fs-ask-price').textContent = askStr;
  const spread = Math.max(0, Math.round((t.ask - t.bid) * Math.pow(10, getDigits(sym))));
  $('trade-spread-pill').textContent = `${spread}`;
}

function openOrderTicketModal(side = 'BUY') {
  const modal = $('order-ticket-modal');
  const body = $('order-ticket-body');
  if (!modal || !body) return;

  const sym = state.activeSymbol || 'XAUUSD';
  const tick = state.prices[sym] || {};
  const digits = getDigits(sym);
  const inst = (state.instruments || []).find((i) => i.symbol === sym) || {};
  const contractSize = Number(inst.contractSize || (sym.includes('XAU') ? 100 : sym.includes('USD') && sym.length === 6 ? 100000 : 1));
  const unitLabel = sym.includes('XAU') ? 'Troy Ounce(s)' : sym.includes('XAG') ? 'Ounce(s)' : 'Unit(s)';
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  const leverage = parseInt(String(meta.leverage || '500'), 10) || 500;
  const activeWallet = getActiveWallet();
  const freeMargin = Number(activeWallet.freeMargin ?? activeWallet.balance ?? 0);

  const curPrice = side === 'SELL' ? Number(tick.bid || tick.price || 0) : Number(tick.ask || tick.price || 0);
  let sizeMode = 'lots'; // 'lots' | 'qty'
  let lots = 0.01;
  let pendingEnabled = false;
  let pendingPrice = curPrice;
  let gtcEnabled = true;
  let tpslEnabled = false;
  let tpslMode = 'price'; // 'price' | 'amount'
  let tpVal = '';
  let slVal = '';

  const fmtPx = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : '--');
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const getUnits = () => Math.max(1, Math.round(lots * contractSize));
  const getExecPrice = () => {
    const live = state.prices[sym] || {};
    const livePx = side === 'SELL' ? Number(live.bid || live.price || curPrice) : Number(live.ask || live.price || curPrice);
    return pendingEnabled ? (Number(pendingPrice) || livePx) : livePx;
  };

  const render = () => {
    const px = getExecPrice();
    const liveTick = state.prices[sym] || {};
    const livePx = side === 'SELL' ? Number(liveTick.bid || liveTick.price || curPrice) : Number(liveTick.ask || liveTick.price || curPrice);
    const reqMargin = (lots * contractSize * (px || 1)) / leverage;
    const pct = freeMargin > 0 ? Math.min(100, Math.round((reqMargin / freeMargin) * 100)) : (reqMargin > 0 ? 100 : 0);
    const noMargin = reqMargin > freeMargin;
    const isBuy = side === 'BUY';
    const step = sizeMode === 'lots' ? 0.01 : 1;
    const displaySize = sizeMode === 'lots' ? lots.toFixed(2) : String(getUnits());

    body.innerHTML = `
      <div style="display:flex;justify-content:center;">
        <div class="ot-seg-wrap">
          <button type="button" class="ot-seg-btn ${sizeMode === 'qty' ? 'active' : ''}" data-ot-mode="qty">Quantity</button>
          <button type="button" class="ot-seg-btn ${sizeMode === 'lots' ? 'active' : ''}" data-ot-mode="lots">Lots</button>
        </div>
      </div>

      <div class="ot-unit-pill">${sizeMode === 'lots' ? 'Lot(s)' : esc(unitLabel)}</div>

      <div class="ot-stepper-row">
        <button type="button" class="ot-circle-step" id="ot-size-minus">−</button>
        <input id="ot-size-input" class="ot-size-input num" type="number" step="${step}" min="${step}" value="${displaySize}" />
        <button type="button" class="ot-circle-step" id="ot-size-plus">+</button>
      </div>

      <div class="ot-margin-row">
        <span>Required Margin <strong class="num" id="ot-req-margin">${fmtMoney(reqMargin)}</strong></span>
        <div class="ot-margin-track"><div class="ot-margin-fill" style="width:${pct}%;background:${noMargin ? '#ef4444' : '#2fbd85'};"></div></div>
        <span class="num">${freeMargin > 0 ? `${pct}%` : '0%'}</span>
      </div>

      ${noMargin ? `<div class="ot-margin-err">You don't have enough margin to place this order.</div>` : ''}

      <div class="ot-card">
        <div class="ot-card-row">
          <span>${isBuy ? 'Buy' : 'Sell'} When Price is</span>
          <button type="button" class="ot-switch ${pendingEnabled ? 'on' : ''}" id="ot-pending-switch" aria-label="Toggle Pending Price"></button>
        </div>
        ${pendingEnabled ? `
          <div class="ot-card-sub">
            <div class="xm-field-box" style="margin-bottom:0;">
              <div class="xm-field-col">
                <span class="xm-field-label">Price</span>
                <input id="ot-pending-price" class="xm-field-input num" type="number" step="any" value="${fmtPx(pendingPrice)}" />
              </div>
              <button type="button" class="xm-field-icon-btn" id="ot-px-minus">−</button>
              <button type="button" class="xm-field-icon-btn" id="ot-px-plus">+</button>
            </div>
            <div class="muted num" style="font-size:12px;">Current ${isBuy ? 'Buy' : 'Sell'} Price: <strong>${fmtPx(livePx)}</strong></div>
            <div class="ot-card-row" style="padding:4px 0 0;">
              <span>Good Until Cancelled</span>
              <button type="button" class="ot-switch ${gtcEnabled ? 'on' : ''}" id="ot-gtc-switch" aria-label="Good Until Cancelled"></button>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="ot-card">
        <div class="ot-card-row">
          <span>TP/SL</span>
          <button type="button" class="ot-switch ${tpslEnabled ? 'on' : ''}" id="ot-tpsl-switch" aria-label="Toggle TP SL"></button>
        </div>
        ${tpslEnabled ? `
          <div class="ot-card-sub">
            <div class="ot-sub-seg">
              <button type="button" class="${tpslMode === 'price' ? 'active' : ''}" data-ot-tpsl="price">Price</button>
              <button type="button" class="${tpslMode === 'amount' ? 'active' : ''}" data-ot-tpsl="amount">Amount</button>
            </div>
            <div class="muted" style="font-size:12px;">Final amounts may differ from the input values.</div>
            <div class="xm-field-box" style="margin-bottom:0;">
              <div class="xm-field-col">
                <input id="ot-tp-input" class="xm-field-input num" type="number" step="any" placeholder="${tpslMode === 'price' ? 'Take Profit Level' : 'Take Profit Amount ($)'}" value="${esc(tpVal)}" />
              </div>
            </div>
            <div class="xm-field-box" style="margin-bottom:0;">
              <div class="xm-field-col">
                <input id="ot-sl-input" class="xm-field-input num" type="number" step="any" placeholder="${tpslMode === 'price' ? 'Stop Loss Level' : 'Stop Loss Amount ($)'}" value="${esc(slVal)}" />
              </div>
            </div>
          </div>
        ` : ''}
      </div>

      <button type="button" id="ot-submit-btn" class="ot-cta ${isBuy ? 'buy' : 'sell'}" ${noMargin ? 'disabled' : ''}>
        <span>Place Order at <span class="num">${fmtPx(px)}</span></span>
        <span>${isBuy ? '↗' : '↘'}</span>
      </button>
    `;

    body.querySelectorAll('[data-ot-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        sizeMode = b.dataset.otMode;
        render();
      });
    });

    $('ot-size-minus')?.addEventListener('click', () => {
      if (sizeMode === 'lots') {
        lots = Math.max(0.01, Number((lots - 0.01).toFixed(2)));
      } else {
        const nextU = Math.max(1, getUnits() - 1);
        lots = Math.max(0.01, Number((nextU / contractSize).toFixed(2)));
      }
      render();
    });
    $('ot-size-plus')?.addEventListener('click', () => {
      if (sizeMode === 'lots') {
        lots = Math.min(100, Number((lots + 0.01).toFixed(2)));
      } else {
        const nextU = getUnits() + 1;
        lots = Math.min(100, Math.max(0.01, Number((nextU / contractSize).toFixed(2))));
      }
      render();
    });
    $('ot-size-input')?.addEventListener('change', (e) => {
      const val = Number(e.target.value);
      if (!Number.isFinite(val) || val <= 0) return render();
      lots = sizeMode === 'lots'
        ? Math.min(100, Math.max(0.01, Number(val.toFixed(2))))
        : Math.min(100, Math.max(0.01, Number((val / contractSize).toFixed(2))));
      render();
    });

    $('ot-pending-switch')?.addEventListener('click', () => {
      pendingEnabled = !pendingEnabled;
      if (pendingEnabled) pendingPrice = livePx;
      render();
    });
    $('ot-gtc-switch')?.addEventListener('click', () => {
      gtcEnabled = !gtcEnabled;
      render();
    });
    $('ot-pending-price')?.addEventListener('input', (e) => {
      pendingPrice = Number(e.target.value) || livePx;
      const cta = $('ot-submit-btn');
      if (cta) cta.querySelector('.num').textContent = fmtPx(pendingPrice);
    });
    const pxStep = digits <= 2 ? 0.1 : digits <= 3 ? 0.01 : 0.0005;
    $('ot-px-minus')?.addEventListener('click', () => {
      pendingPrice = Math.max(0.0001, Number((Number(pendingPrice || livePx) - pxStep).toFixed(digits)));
      render();
    });
    $('ot-px-plus')?.addEventListener('click', () => {
      pendingPrice = Number((Number(pendingPrice || livePx) + pxStep).toFixed(digits));
      render();
    });

    $('ot-tpsl-switch')?.addEventListener('click', () => {
      tpslEnabled = !tpslEnabled;
      render();
    });
    body.querySelectorAll('[data-ot-tpsl]').forEach((b) => {
      b.addEventListener('click', () => {
        tpslMode = b.dataset.otTpsl;
        tpVal = '';
        slVal = '';
        render();
      });
    });
    $('ot-tp-input')?.addEventListener('input', (e) => { tpVal = e.target.value; });
    $('ot-sl-input')?.addEventListener('input', (e) => { slVal = e.target.value; });

    $('ot-submit-btn')?.addEventListener('click', async () => {
      const btn = $('ot-submit-btn');
      if (btn) btn.disabled = true;
      const entryPx = getExecPrice();
      let sl = null;
      let tp = null;
      if (tpslEnabled) {
        const rawTp = tpVal !== '' ? Number(tpVal) : null;
        const rawSl = slVal !== '' ? Number(slVal) : null;
        if (tpslMode === 'price') {
          tp = Number.isFinite(rawTp) && rawTp > 0 ? rawTp : null;
          sl = Number.isFinite(rawSl) && rawSl > 0 ? rawSl : null;
        } else {
          const unitMove = lots * contractSize || 1;
          if (Number.isFinite(rawTp) && rawTp > 0) {
            tp = Number((isBuy ? entryPx + rawTp / unitMove : entryPx - rawTp / unitMove).toFixed(digits));
          }
          if (Number.isFinite(rawSl) && rawSl > 0) {
            sl = Number((isBuy ? entryPx - rawSl / unitMove : entryPx + rawSl / unitMove).toFixed(digits));
          }
        }
      }

      const orderType = pendingEnabled
        ? (isBuy ? (entryPx < livePx ? 'LIMIT' : 'STOP') : (entryPx > livePx ? 'LIMIT' : 'STOP'))
        : 'MARKET';

      try {
        await api('/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            symbol: sym,
            side,
            orderType,
            lots,
            ...(pendingEnabled ? { limitPrice: entryPx } : {}),
            sl,
            tp,
          }),
        });
        modal.classList.add('hidden');
        showToast(
          pendingEnabled
            ? `${side} ${orderType} ${lots.toFixed(2)} ${sym} @ ${fmtPx(entryPx)} placed`
            : `${side} ${lots.toFixed(2)} ${sym} executed`,
          'success'
        );
        await Promise.all([loadPositions(), loadWallet()]);
        updateAccountMetrics();
        renderHomePortfolioPreview();
        renderPositionsView();
      } catch (err) {
        showToast(err.message || 'Order failed', 'error');
        if (btn) btn.disabled = false;
      }
    });
  };

  render();
  modal.classList.remove('hidden');
}

function placeMarketOrder(side) {
  openOrderTicketModal(side);
}

async function runTradeAiOverview() {
  const badge = $('ai-overview-badge');
  const txt = $('ai-overview-text');
  txt.textContent = `Analyzing ${state.activeSymbol} (${state.activeTf})...`;
  try {
    const res = await api('/api/ai/analyze', {
      method: 'POST',
      body: JSON.stringify({
        symbol: state.activeSymbol,
        question: `Provide concise technical bias and key support/resistance for ${state.activeSymbol} on ${state.activeTf}.`,
      }),
    });
    const summary = res.summary || res.analysis || res.reply || res.message || 'Bullish momentum holding above intraday support.';
    const bias = (res.bias || res.sentiment || 'Bullish').toString();
    const isBear = bias.toLowerCase().includes('bear');
    badge.textContent = isBear ? 'Bearish ↘' : 'Bullish ↗';
    badge.style.background = isBear ? 'rgba(239,68,68,0.18)' : 'rgba(16,185,129,0.16)';
    badge.style.color = isBear ? '#f87171' : 'var(--xm-emerald)';
    txt.textContent = summary;
  } catch (err) {
    txt.textContent = `AI analysis unavailable: ${err.message}`;
  }
}

// ==================== TRADE DETAILS: INSIGHTS / EVENTS / NEWS ====================
function scoreCandleWindow(slice) {
  if (!slice.length) {
    return { bias: 'Neutral', tone: 'neutral', segments: 3 };
  }
  const closes = slice.map((c) => Number(c.close));
  const avg = closes.reduce((a, b) => a + b, 0) / closes.length;
  const last = closes[closes.length - 1];
  const first = closes[0];
  const pctFromAvg = ((last - avg) / (avg || 1)) * 100;
  const slopePct = ((last - first) / (first || 1)) * 100;
  const score = pctFromAvg * 0.65 + slopePct * 0.35;

  if (score > 0.35) return { bias: 'Strong Buy', tone: 'buy', segments: 5 };
  if (score > 0.08) return { bias: 'Buy', tone: 'buy', segments: 4 };
  if (score < -0.35) return { bias: 'Strong Sell', tone: 'sell', segments: 5 };
  if (score < -0.08) return { bias: 'Sell', tone: 'sell', segments: 4 };
  return { bias: 'Neutral', tone: 'neutral', segments: 3 };
}

function computeTradeInsights(symbol, candles) {
  const tick = getTick(symbol);
  const current = tick.bid || (candles.length ? Number(candles[candles.length - 1].close) : 0);
  const { pct } = getChangeInfo(symbol);

  let buyPct = 54;
  if (candles.length >= 10) {
    const recent = candles.slice(-24);
    const bullCount = recent.filter((c) => Number(c.close) >= Number(c.open)).length;
    const raw = Math.round(40 + (bullCount / recent.length) * 28);
    buyPct = Math.max(32, Math.min(72, raw));
  }
  const sellPct = 100 - buyPct;

  const daySlice = candles.slice(-48);
  let low = daySlice.length ? Math.min(...daySlice.map((c) => Number(c.low))) : current * 0.994;
  let high = daySlice.length ? Math.max(...daySlice.map((c) => Number(c.high))) : current * 1.006;
  if (current < low) low = current;
  if (current > high) high = current;
  const span = high - low || 1;
  const posPct = Math.max(3, Math.min(97, ((current - low) / span) * 100));

  const shortScore = scoreCandleWindow(candles.slice(-10));
  const midScore = scoreCandleWindow(candles.slice(-25));
  const longScore = scoreCandleWindow(candles.slice(-60));

  const srSlice = candles.slice(-30);
  let support = low;
  let resistance = high;
  if (srSlice.length >= 3) {
    const swingHigh = Math.max(...srSlice.map((c) => Number(c.high)));
    const swingLow = Math.min(...srSlice.map((c) => Number(c.low)));
    const lastClose = Number(srSlice[srSlice.length - 1].close);
    const pivot = (swingHigh + swingLow + lastClose) / 3;
    support = Math.min(current * 0.9995, 2 * pivot - swingHigh);
    resistance = Math.max(current * 1.0005, 2 * pivot - swingLow);
  }

  return { buyPct, sellPct, pct, low, high, posPct, shortScore, midScore, longScore, support, resistance };
}

function renderTradeInsights() {
  const sym = state.activeSymbol;
  const data = computeTradeInsights(sym, state.tradeCandles);

  if ($('sentiment-buy-label')) $('sentiment-buy-label').textContent = `${data.buyPct}% Buy`;
  if ($('sentiment-sell-label')) $('sentiment-sell-label').textContent = `Sell ${data.sellPct}%`;
  if ($('sentiment-buy-bar')) $('sentiment-buy-bar').style.width = `${data.buyPct}%`;
  if ($('sentiment-sell-bar')) $('sentiment-sell-bar').style.width = `${data.sellPct}%`;

  const chgBadge = $('daily-change-pct');
  if (chgBadge) {
    const isUp = data.pct >= 0;
    chgBadge.textContent = `${isUp ? '↑ +' : '↓ '}${data.pct.toFixed(2)}%`;
    chgBadge.classList.toggle('down', !isUp);
  }
  if ($('daily-range-fill')) $('daily-range-fill').style.width = `${data.posPct.toFixed(1)}%`;
  if ($('daily-range-dot')) $('daily-range-dot').style.left = `${data.posPct.toFixed(1)}%`;
  if ($('daily-low-val')) $('daily-low-val').textContent = fmtPrice(sym, data.low);
  if ($('daily-high-val')) $('daily-high-val').textContent = fmtPrice(sym, data.high);

  const rowsEl = $('tech-score-rows');
  if (rowsEl) {
    const rows = [
      { label: 'Short-Term', ...data.shortScore },
      { label: 'Intermediate', ...data.midScore },
      { label: 'Long-Term', ...data.longScore },
    ];
    rowsEl.innerHTML = rows
      .map((r) => {
        const segs = Array.from({ length: 5 }, (_, i) => {
          const lit = i < r.segments ? `lit-${r.tone}` : '';
          return `<span class="tech-seg ${lit}"></span>`;
        }).join('');
        return `
          <div class="tech-score-row">
            <div class="tech-row-top">
              <span class="tech-row-tf">${r.label}</span>
              <span class="tech-row-bias ${r.tone}">${r.bias}</span>
            </div>
            <div class="tech-segments">${segs}</div>
          </div>
        `;
      })
      .join('');
  }

  if ($('tech-support-val')) $('tech-support-val').textContent = fmtPrice(sym, data.support);
  if ($('tech-resistance-val')) $('tech-resistance-val').textContent = fmtPrice(sym, data.resistance);
}

function renderTradeUpcomingEvents() {
  const container = $('trade-events-list');
  if (!container) return;

  const groups = [
    {
      date: 'Thu, Dec 10',
      items: [
        {
          flag: '/assets/flags/US.svg',
          currency: 'USD',
          expected: 'Expected in 4d',
          impact: 'High',
          title: 'Core Inflation Rate YoY',
          time: '13:30 UTC',
          forecast: '3.2%',
          previous: '3.3%',
        },
        {
          flag: '/assets/flags/US.svg',
          currency: 'USD',
          expected: 'Expected in 4d',
          impact: 'Medium',
          title: 'Initial Jobless Claims',
          time: '13:30 UTC',
          forecast: '218K',
          previous: '224K',
        },
      ],
    },
    {
      date: 'Wed, Dec 16',
      items: [
        {
          flag: '/assets/flags/US.svg',
          currency: 'USD',
          expected: 'Expected in 10d',
          impact: 'High',
          title: 'Fed Interest Rate Decision',
          time: '19:00 UTC',
          forecast: '4.50%',
          previous: '4.75%',
        },
        {
          flag: '/assets/flags/US.svg',
          currency: 'USD',
          expected: 'Expected in 10d',
          impact: 'High',
          title: 'FOMC Statement',
          time: '19:00 UTC',
          forecast: '—',
          previous: '—',
        },
      ],
    },
    {
      date: 'Thu, Dec 17',
      items: [
        {
          flag: '/assets/flags/EU.svg',
          currency: 'EUR',
          expected: 'Expected in 11d',
          impact: 'High',
          title: 'ECB Deposit Facility Rate',
          time: '13:15 UTC',
          forecast: '3.00%',
          previous: '3.25%',
        },
      ],
    },
  ];

  container.innerHTML = groups
    .map(
      (g) => `
      <div class="event-date-group">
        <div class="event-date-header">${g.date}</div>
        ${g.items
          .map(
            (ev) => `
            <div class="event-card">
              <div class="event-card-top">
                <div class="event-country-wrap">
                  <img class="event-flag" src="${ev.flag}" alt="${ev.currency}" />
                  <span class="event-expected-pill">${ev.expected}</span>
                </div>
                <span class="event-impact-badge ${ev.impact.toLowerCase()}">${ev.impact}</span>
              </div>
              <div class="event-title">${ev.title}</div>
              <div class="event-meta-row num">
                <span>${ev.currency} • ${ev.time}</span>
                <span>Fcst: <strong>${ev.forecast}</strong> | Prev: ${ev.previous}</span>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    `
    )
    .join('');
}

function renderTradeNewsAnalysis() {
  const container = $('trade-na-list');
  if (!container) return;
  const sym = state.activeSymbol;

  if (state.tradeNaTab === 'news') {
    const items = [
      {
        source: 'Reuters',
        time: '18m ago',
        title: `${sym} holds steady as traders weigh upcoming Fed policy guidance`,
        body: `Institutional flows in ${sym} remained constructive during the London-New York overlap while Treasury yields stabilized near session lows.`,
      },
      {
        source: 'Reuters',
        time: '1h ago',
        title: `Dollar momentum softens ahead of US Core Inflation print; ${sym} in focus`,
        body: `Market participants are pricing in measured volatility across major pairs and commodities ahead of key US macro releases.`,
      },
      {
        source: 'Reuters',
        time: '3h ago',
        title: `Global liquidity flows lift ${sym} volume above 20-day average`,
        body: `Cross-asset desks report tighter spreads and brisk intraday participation around psychological round-number levels.`,
      },
    ];
    container.innerHTML = items
      .map(
        (n) => `
        <article class="na-card">
          <div class="na-card-meta">
            <span class="na-source-badge">${n.source}</span>
            <span>${n.time}</span>
          </div>
          <h4 class="na-card-title">${n.title}</h4>
          <p class="na-card-body">${n.body}</p>
        </article>
      `
      )
      .join('');
    return;
  }

  const insights = computeTradeInsights(sym, state.tradeCandles);
  const briefs = [
    {
      source: 'Aurelia Technical Brief',
      time: `${state.activeTf} Structure`,
      title: `${sym}: ${insights.shortScore.bias} short-term bias above ${fmtPrice(sym, insights.support)}`,
      body: `Price action is testing ${insights.posPct.toFixed(0)}% of its daily range. Immediate resistance sits at ${fmtPrice(sym, insights.resistance)}, while buyers defend ${fmtPrice(sym, insights.support)}.`,
    },
    {
      source: 'Momentum Desk',
      time: 'Multi-Timeframe',
      title: `Intermediate (${insights.midScore.bias}) & Long-Term (${insights.longScore.bias}) alignment`,
      body: `Client positioning shows ${insights.buyPct}% Buy vs ${insights.sellPct}% Sell. A sustained break beyond ${fmtPrice(sym, insights.resistance)} opens room for trend continuation.`,
    },
  ];
  container.innerHTML = briefs
    .map(
      (b) => `
      <article class="na-card">
        <div class="na-card-meta">
          <span class="na-source-badge">${b.source}</span>
          <span>${b.time}</span>
        </div>
        <h4 class="na-card-title">${b.title}</h4>
        <p class="na-card-body">${b.body}</p>
      </article>
    `
    )
    .join('');
}

function renderTradeDetails() {
  const tab = state.tradeDetailTab;
  if ($('trade-panel-insights')) $('trade-panel-insights').classList.toggle('hidden', tab !== 'insights');
  if ($('trade-panel-events')) $('trade-panel-events').classList.toggle('hidden', tab !== 'events');
  if ($('trade-panel-news')) $('trade-panel-news').classList.toggle('hidden', tab !== 'news');

  if (tab === 'insights') renderTradeInsights();
  else if (tab === 'events') renderTradeUpcomingEvents();
  else if (tab === 'news') renderTradeNewsAnalysis();
}

function toggleFullscreenChart(force) {
  const ws = $('chart-workspace');
  if (!ws) return;
  const next = typeof force === 'boolean' ? force : !ws.classList.contains('fullscreen');
  ws.classList.toggle('fullscreen', next);
  document.body.classList.toggle('chart-fullscreen-active', next);
  if (next && $('draw-rail')) {
    $('draw-rail').classList.remove('collapsed');
  }
  updateFloatingTradeBtn();
}

function updateFloatingTradeBtn() {
  const btn = $('btn-trade-back-top');
  if (!btn) return;
  const show =
    state.activeTab === 'trade' &&
    window.scrollY > 220 &&
    !document.body.classList.contains('chart-fullscreen-active');
  btn.classList.toggle('hidden', !show);
}

function openSymbolPicker() {
  const list = $('symbol-picker-list');
  list.innerHTML = state.markets
    .map((m) => {
      const t = getTick(m.symbol);
      return `
        <div class="market-row js-pick-sym" data-symbol="${m.symbol}">
          <div class="market-left">
            <div class="sym-avatar-wrap">${renderSymbolIcon(m.symbol)}</div>
            <div>
              <div class="market-sym">${m.symbol}</div>
              <div class="market-sub">${m.name || m.category}</div>
            </div>
          </div>
          <div class="market-right">
            <div class="market-price num">${fmtPrice(m.symbol, t.bid)}</div>
          </div>
        </div>
      `;
    })
    .join('');
  list.querySelectorAll('.js-pick-sym').forEach((row) => {
    row.addEventListener('click', () => {
      $('symbol-picker-modal').classList.add('hidden');
      selectSymbolAndTrade(row.dataset.symbol);
    });
  });
  $('symbol-picker-modal').classList.remove('hidden');
}

// ==================== PORTFOLIO TAB ====================
function renderPositionsView() {
  $('count-open').textContent = String(state.positions.length);
  $('count-pending').textContent = String(state.orders.length);

  const list = $('positions-list');
  if (state.posTab === 'open') {
    if (!state.positions.length) {
      list.innerHTML = `
        <div class="empty-portfolio">
          <div class="empty-plus-circle">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </div>
          <h3>Nothing here yet!</h3>
          <p>Open your first position from Markets or Trade.</p>
          <button id="btn-empty-open-pos" class="btn-outlined-pill" type="button">Open a position</button>
        </div>
      `;
      $('btn-empty-open-pos').addEventListener('click', () => switchTab('trade'));
      return;
    }

    list.innerHTML = state.positions
      .map((p) => {
        const pnl = calcPositionPnl(p);
        const side = (p.side || 'BUY').toUpperCase();
        const t = getTick(p.symbol);
        const cur = side === 'BUY' ? t.bid : t.ask;
        return `
          <div class="pos-card" data-pos-id="${p.id}">
            <div class="pos-top">
              <div class="pos-title">
                <span>${p.symbol}</span>
                <span class="side-tag ${side.toLowerCase()}">${side} ${Number(p.lots).toFixed(2)}</span>
              </div>
              <div class="pos-pnl num ${pnl >= 0 ? 'pos-color' : 'neg-color'}">
                ${pnl >= 0 ? '+' : ''}${fmtMoney(pnl)}
              </div>
            </div>
            <div class="pos-meta num">
              <span>Entry: ${fmtPrice(p.symbol, p.openPrice ?? p.open_price)}</span>
              <span>Now: ${fmtPrice(p.symbol, cur)}</span>
              <span>SL: ${p.sl ? fmtPrice(p.symbol, p.sl) : '—'} | TP: ${p.tp ? fmtPrice(p.symbol, p.tp) : '—'}</span>
            </div>
            <div class="pos-actions">
              <button class="btn-sm-ghost btn-edit-sltp" data-id="${p.id}" type="button">SL / TP</button>
              <button class="btn-sm-sell btn-close-pos" data-id="${p.id}" type="button">Close</button>
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('.btn-close-pos').forEach((btn) => {
      btn.addEventListener('click', () => closePosition(btn.dataset.id));
    });
    list.querySelectorAll('.btn-edit-sltp').forEach((btn) => {
      btn.addEventListener('click', () => openSltpModal(btn.dataset.id));
    });
  } else if (state.posTab === 'pending') {
    if (!state.orders.length) {
      list.innerHTML = `
        <div class="empty-portfolio">
          <div class="empty-plus-circle">+</div>
          <h3>Nothing here yet!</h3>
          <p>No pending limit orders right now.</p>
          <button id="btn-empty-pending" class="btn-outlined-pill" type="button">Open a position</button>
        </div>
      `;
      $('btn-empty-pending').addEventListener('click', () => switchTab('trade'));
      return;
    }
    list.innerHTML = state.orders
      .map((o) => `
        <div class="pos-card">
          <div class="pos-top">
            <div class="pos-title">
              <span>${o.symbol}</span>
              <span class="side-tag ${(o.side || 'BUY').toLowerCase()}">${o.side} ${o.orderType || 'LIMIT'}</span>
            </div>
            <span class="num">${Number(o.lots).toFixed(2)} lots</span>
          </div>
          <div class="pos-meta num">
            <span>Target: ${fmtPrice(o.symbol, o.limitPrice ?? o.entry_price)}</span>
            <span>SL: ${o.sl || '—'} | TP: ${o.tp || '—'}</span>
          </div>
          <button class="btn-sm-ghost btn-cancel-order" style="width:100%" data-id="${o.id}" type="button">Cancel Order</button>
        </div>
      `)
      .join('');
    list.querySelectorAll('.btn-cancel-order').forEach((btn) => {
      btn.addEventListener('click', () => cancelOrder(btn.dataset.id));
    });
  } else {
    if (!state.history.length) {
      list.innerHTML = `
        <div class="empty-portfolio">
          <h3>Nothing here yet!</h3>
          <p>Closed trades will appear in your history.</p>
        </div>
      `;
      return;
    }
    list.innerHTML = state.history
      .map((h) => {
        const pnl = Number(h.realizedPnl ?? h.realized_pnl ?? h.pnl ?? 0);
        return `
          <div class="pos-card">
            <div class="pos-top">
              <div class="pos-title">
                <span>${h.symbol}</span>
                <span class="side-tag ${(h.side || 'BUY').toLowerCase()}">${h.side} ${Number(h.lots).toFixed(2)}</span>
              </div>
              <div class="pos-pnl num ${pnl >= 0 ? 'pos-color' : 'neg-color'}">${pnl >= 0 ? '+' : ''}${fmtMoney(pnl)}</div>
            </div>
            <div class="pos-meta num" style="margin-bottom:0">
              <span>Open: ${fmtPrice(h.symbol, h.openPrice ?? h.open_price)}</span>
              <span>Close: ${fmtPrice(h.symbol, h.closePrice ?? h.close_price)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

function updateOpenPositionsLive() {
  state.positions.forEach((p) => {
    const card = document.querySelector(`.pos-card[data-pos-id="${p.id}"]`);
    if (!card) return;
    const pnl = calcPositionPnl(p);
    const pnlEl = card.querySelector('.pos-pnl');
    if (pnlEl) {
      pnlEl.textContent = `${pnl >= 0 ? '+' : ''}${fmtMoney(pnl)}`;
      pnlEl.className = `pos-pnl num ${pnl >= 0 ? 'pos-color' : 'neg-color'}`;
    }
  });
}

async function closePosition(id) {
  try {
    await api(`/api/positions/${id}/close`, { method: 'POST', body: JSON.stringify({}) });
    showToast('Position closed', 'success');
    await Promise.all([loadPositions(), loadWallet()]);
    updateAccountMetrics();
    renderHomePortfolioPreview();
    renderPositionsView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function cancelOrder(id) {
  try {
    await api(`/api/orders/${id}`, { method: 'DELETE' });
    showToast('Order cancelled', 'success');
    await loadPositions();
    renderPositionsView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openSltpModal(posId) {
  const pos = state.positions.find((p) => String(p.id) === String(posId));
  if (!pos) return;
  state.editingTarget = pos;
  $('sltp-modal-title').textContent = `Modify ${pos.symbol} SL / TP`;
  $('edit-sl').value = pos.sl || '';
  $('edit-tp').value = pos.tp || '';
  $('sltp-modal').classList.remove('hidden');
}

async function saveSltp(e) {
  e.preventDefault();
  if (!state.editingTarget) return;
  const sl = $('edit-sl').value ? Number($('edit-sl').value) : null;
  const tp = $('edit-tp').value ? Number($('edit-tp').value) : null;
  try {
    await api(`/api/positions/${state.editingTarget.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ sl, tp }),
    });
    $('sltp-modal').classList.add('hidden');
    showToast('SL/TP updated', 'success');
    await loadPositions();
    renderPositionsView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==================== WALLET MODAL ====================
function closeWalletModal(skipHistory = false) {
  $('wallet-modal')?.classList.add('hidden');
  delete document.documentElement.dataset.bootFunding;
  if (!skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/funding') {
    const target = TAB_TO_ROUTE[state.activeTab] || '/home';
    window.history.pushState({ tab: state.activeTab }, '', target);
    document.title = TAB_TITLES[state.activeTab] || 'Aurelia Fx';
  }
}

function openWalletModal(tab = 'funding', opts = {}) {
  state.walletSelectedMethod = opts.method || null;
  if (!opts.skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') !== '/funding') {
    window.history.pushState({ modal: 'funding', tab: state.activeTab }, '', '/funding');
  }
  document.title = 'Aurelia Fx — Funding';
  if (tab === 'funding' || opts.screen === 'funding') {
    state.walletScreen = 'funding';
    state.walletTab = 'deposit';
    renderWalletView();
    updateWalletScreenVisibility();
  } else {
    state.walletScreen = tab === 'transfer' || opts.screen === 'form' ? 'form' : 'methods';
    setWalletTab(tab);
    renderWalletView();
  }
  $('wallet-modal').classList.remove('hidden');
  if ($('transactions-list')) {
    $('transactions-list').innerHTML = renderSkeletonRowsHtml(4);
  }
  Promise.allSettled([loadWallet(), loadTransactions(), loadDepositMethods()]).then(() => {
    updateAccountMetrics();
    renderWalletView();
    if (state.walletScreen === 'methods') renderWalletMethodsGrid();
  });
  if (opts.scrollToHistory) {
    setTimeout(() => {
      $('wallet-history-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
}

function renderWalletView() {
  const w = getActiveWallet();
  const isLive = state.accountMode === 'live';
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;

  $('wallet-balance').textContent = fmtMoney(w.balance);
  $('wallet-equity').textContent = fmtMoney(w.equity);
  $('wallet-free-margin').textContent = fmtMoney(w.freeMargin);
  $('wallet-margin-level').textContent = w.marginLevel ? `${Number(w.marginLevel).toFixed(0)}%` : '--%';

  if ($('wallet-acct-name')) $('wallet-acct-name').textContent = meta.name;
  if ($('wallet-acct-id')) $('wallet-acct-id').textContent = `#${meta.id}`;
  if ($('wallet-acct-type-badge')) {
    $('wallet-acct-type-badge').textContent = isLive ? 'Real' : 'Demo';
    $('wallet-acct-type-badge').className = `manage-outline-badge ${isLive ? 'real' : 'demo'}`;
  }

  const pill = $('wallet-mode-pill');
  pill.textContent = isLive ? 'REAL' : 'DEMO';
  pill.className = `mode-badge ${state.accountMode}`;

  const txList = $('transactions-list');
  if (!state.transactions.length) {
    txList.innerHTML = '<div class="surface-card muted" style="text-align:center">No wallet transactions yet</div>';
  } else {
    txList.innerHTML = state.transactions
      .map((tx) => {
        const statusRaw = (tx.status || 'SUCCESS').toUpperCase();
        const status = statusRaw.toLowerCase();
        const isPlus = (tx.type || '').toUpperCase() === 'DEPOSIT';
        const isPending = statusRaw === 'PENDING';
        return `
          <div class="tx-row">
            <div>
              <div class="tx-type">${tx.type} ${tx.method ? `• ${tx.method}` : ''}</div>
              <div class="tx-sub">${tx.referenceId || tx.reference_id || tx.id || ''}</div>
            </div>
            <div class="tx-right">
              <div class="num ${isPlus ? 'pos-color' : ''}">${isPlus ? '+' : ''}${fmtMoney(tx.amount)}</div>
              <div style="display:flex;align-items:center;justify-content:flex-end;gap:4px;margin-top:3px;">
                <span class="status-pill ${status.includes('fail') || status.includes('reject') || status.includes('cancel') ? 'fail' : status.includes('pend') ? 'pending' : 'success'}">${tx.status || 'Success'}</span>
                ${
                  isPending
                    ? `<button class="status-pill fail tx-action-btn" data-tx-action="cancel" data-tx-id="${tx.id}" type="button" style="border:none;cursor:pointer;">Cancel</button>`
                    : ''
                }
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    txList.querySelectorAll('.tx-action-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const txId = btn.dataset.txId;
        const action = btn.dataset.txAction;
        if (!txId || !action) return;
        btn.disabled = true;
        try {
          await api(`/api/funds/v1/transactions/${encodeURIComponent(txId)}/${action}`, {
            method: 'POST',
            body: JSON.stringify({})
          });
          await Promise.all([loadWallet(), loadTransactions()]);
          renderWalletView();
          showToast(
            action === 'approve' ? 'Transaction approved' : 'Transaction cancelled',
            action === 'approve' ? 'success' : 'info'
          );
        } catch (err) {
          showToast(err.message || 'Transaction update failed', 'error');
          btn.disabled = false;
        }
      });
    });
  }
}

function renderWalletMethodsSkeleton() {
  const host = $('wallet-methods-view');
  if (!host) return;
  const count = state.walletTab === 'withdraw' ? 4 : 6;
  const cards = Array.from({ length: count })
    .map(
      () => `
      <div class="wallet-method-skeleton-card">
        <span class="skeleton-dark-pill" style="width:36px;height:36px;border-radius:10px;"></span>
        <span class="skeleton-dark-pill" style="width:76%;height:12px;"></span>
        <span class="skeleton-dark-pill" style="width:52%;height:10px;"></span>
      </div>`
    )
    .join('');
  host.innerHTML = `<div class="wallet-methods-grid">${cards}</div>`;
}

function renderMethodCard(m) {
  return `
    <button class="wallet-method-card ${m.disabled ? 'disabled' : ''}" data-method-id="${m.id}" data-disabled="${m.disabled ? '1' : '0'}" type="button">
      ${m.disabled ? '<span class="wallet-method-lock" aria-label="Locked">🔒</span>' : ''}
      <span class="wallet-method-icon">${m.icon}</span>
      <div>
        <div class="wallet-method-name">${m.name}</div>
        <div class="wallet-method-sub">${m.sub}</div>
      </div>
    </button>
  `;
}

function getDepositMethodIcon(id = '', type = '') {
  const k = String(id).toLowerCase();
  const t = String(type).toUpperCase();
  if (k.includes('binance')) return PM_ICONS.binance;
  if (k.includes('usdt')) return PM_ICONS.usdt;
  if (k.includes('upi') || t === 'UPI') return PM_ICONS.upi;
  if (k.includes('imps')) return PM_ICONS.imps;
  if (k.includes('bank') || t === 'BANK') return PM_ICONS.bank;
  return PM_ICONS.crypto;
}

async function loadDepositMethods() {
  try {
    const res = await api('/api/funds/v1/deposit-methods');
    if (Array.isArray(res?.methods) && res.methods.length) {
      state.depositMethods = res.methods.map((m) => ({
        id: m.id,
        name: m.name || m.id,
        sub: m.sub || 'Instant Deposit',
        icon: getDepositMethodIcon(m.id, m.type),
      }));
    }
  } catch {
    // keep DEPOSIT_METHODS fallback
  }
}

function getActiveDepositMethods() {
  return Array.isArray(state.depositMethods) && state.depositMethods.length
    ? state.depositMethods
    : DEPOSIT_METHODS;
}

function renderWalletMethodsGrid() {
  const host = $('wallet-methods-view');
  if (!host) return;
  if (state.walletTab === 'deposit') {
    host.innerHTML = `<div class="wallet-methods-grid">${getActiveDepositMethods().map(renderMethodCard).join('')}</div>`;
  } else if (state.walletTab === 'withdraw') {
    host.innerHTML = `
      <div class="wallet-methods-section-title">SAVED METHODS</div>
      <div class="wallet-methods-grid">${WITHDRAWAL_METHODS.saved.map(renderMethodCard).join('')}</div>
      <div class="wallet-methods-section-title">DISABLED METHODS</div>
      <div class="wallet-methods-grid">${WITHDRAWAL_METHODS.disabled.map(renderMethodCard).join('')}</div>
    `;
  }

  host.querySelectorAll('.wallet-method-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.methodId;
      if (card.dataset.disabled === '1') {
        showToast(`${id} withdrawal is currently disabled`, 'info');
        return;
      }
      selectWalletMethod(id);
    });
  });
}

function getWalletMethodMeta(methodId) {
  const all = [...getActiveDepositMethods(), ...DEPOSIT_METHODS, ...WITHDRAWAL_METHODS.saved, ...WITHDRAWAL_METHODS.disabled];
  return all.find((m) => m.id === methodId) || { id: methodId, name: methodId, sub: 'Payment Method', icon: '💳' };
}

function isBankWithdrawMethod(methodId) {
  return methodId === 'Online Bank Transfer' || methodId === 'IMPS';
}

function isCryptoWithdrawMethod(methodId) {
  return ['Cryptocurrency', 'Cryptocurrencies', 'USDT', 'Binance Pay'].includes(methodId);
}

function escapeHtmlStr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function copyToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return;
  let copied = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      // Fallback below
    }
  }
  if (!copied) {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    ta.remove();
  }
  if (copied) {
    showToast('Copied to clipboard', 'success');
  } else {
    showToast('Unable to copy automatically', 'error');
  }
}

function getDepositAddressLabel(method) {
  const labels = {
    USDT: 'Wallet Address',
    Cryptocurrencies: 'Wallet Address',
    'Binance Pay': 'Binance Pay ID',
    UPI: 'UPI ID',
    IMPS: 'Account No.',
    'Online Bank Transfer': 'Account No.',
  };
  return labels[method] || 'Wallet Address / Account';
}

function updateDepositFxPreview() {
  const fxRate = Number(state.depositDetails?.fxRate);
  const preview = $('deposit-inr-preview');
  if (!preview || !Number.isFinite(fxRate) || fxRate <= 0) return;
  const rawAmt = Number($('wallet-amount')?.value);
  const validAmt = Number.isFinite(rawAmt) && rawAmt > 0 ? rawAmt : 0;
  const inr = (validAmt * fxRate).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  preview.textContent = `≈ ${inr} INR`;
}

function renderDepositDetailsCard(details) {
  const card = $('deposit-details-card');
  if (!card || !details) return;

  const networks = Array.isArray(details.networks) ? details.networks : [];
  const addressLabel = getDepositAddressLabel(details.method);
  const metaRows = [];
  if (details.accountName) {
    metaRows.push(`<div class="deposit-meta-row"><span class="deposit-meta-key">Account Name</span><span class="deposit-meta-val">${escapeHtmlStr(details.accountName)}</span></div>`);
  }
  if (details.ifsc) {
    metaRows.push(`<div class="deposit-meta-row"><span class="deposit-meta-key">IFSC</span><span class="deposit-meta-val mono">${escapeHtmlStr(details.ifsc)}</span></div>`);
  }
  if (details.confirmations) {
    metaRows.push(`<div class="deposit-meta-row"><span class="deposit-meta-key">Confirmations</span><span class="deposit-meta-val">${escapeHtmlStr(details.confirmations)}</span></div>`);
  }
  if (details.minDeposit != null) {
    metaRows.push(`<div class="deposit-meta-row"><span class="deposit-meta-key">Min Deposit</span><span class="deposit-meta-val num">${escapeHtmlStr(details.minDeposit)} USD</span></div>`);
  }

  const networkSelectHtml = networks.length > 1
    ? `
      <div class="form-group" style="margin-bottom:0;">
        <label for="deposit-network-select">Network / Channel</label>
        <select id="deposit-network-select">
          ${networks.map((n) => `<option value="${escapeHtmlStr(n)}" ${n === details.network ? 'selected' : ''}>${escapeHtmlStr(n)}</option>`).join('')}
        </select>
      </div>
    `
    : '';

  const fxHtml = details.fxRate
    ? `
      <div class="deposit-fx-box">
        <span class="muted num">1 USD = ${escapeHtmlStr(details.fxRate)} INR</span>
        <span id="deposit-inr-preview" class="withdraw-inr-val num">≈ 0.00 INR</span>
      </div>
    `
    : '';

  const noteHtml = details.note
    ? `
      <div class="deposit-note-box">
        <span aria-hidden="true">⚠</span>
        <span>${escapeHtmlStr(details.note)}</span>
      </div>
    `
    : '';

  card.innerHTML = `
    <div class="deposit-details-header">
      <span class="deposit-details-title">${escapeHtmlStr(details.title || 'Deposit Details')}</span>
      ${details.network ? `<span class="deposit-details-badge">${escapeHtmlStr(details.network)}</span>` : ''}
    </div>
    ${networkSelectHtml}
    <div class="deposit-address-box">
      <span class="deposit-field-label">${escapeHtmlStr(addressLabel)}</span>
      <div class="deposit-address-row">
        <span class="deposit-address-val">${escapeHtmlStr(details.address || '')}</span>
        <button id="btn-copy-deposit-address" class="deposit-copy-btn" type="button">Copy</button>
      </div>
    </div>
    ${metaRows.length ? `<div class="deposit-meta-grid">${metaRows.join('')}</div>` : ''}
    ${fxHtml}
    ${noteHtml}
  `;

  $('btn-copy-deposit-address')?.addEventListener('click', () => {
    copyToClipboard(details.address || '');
  });
  updateDepositFxPreview();
}

async function loadDepositDetails(methodOverride) {
  const card = $('deposit-details-card');
  if (!card) return;
  const method = methodOverride || state.walletSelectedMethod || $('wallet-method')?.value || 'USDT';

  const reqId = ++state.depositDetailsReqId;
  card.innerHTML = '<div class="deposit-details-loading">Loading deposit details...</div>';

  try {
    const details = await api(`/api/funds/v1/deposit-details?method=${encodeURIComponent(method)}`);
    if (reqId !== state.depositDetailsReqId) return;
    state.depositDetails = details;
    state.depositDetailsMethod = method;
    renderDepositDetailsCard(details);
  } catch (err) {
    if (reqId !== state.depositDetailsReqId) return;
    card.innerHTML = `<div class="deposit-note-box"><span>⚠</span><span>${escapeHtmlStr(err.message || 'Failed to load deposit details')}</span></div>`;
  }
}

function updateWithdrawFormState() {
  const isWithdraw = state.walletTab === 'withdraw';
  const isDepositForm = state.walletTab === 'deposit' && state.walletScreen === 'form';
  const method = state.walletSelectedMethod || $('wallet-method')?.value || '';
  const showBank = isWithdraw && isBankWithdrawMethod(method);
  const showCrypto = isWithdraw && isCryptoWithdrawMethod(method);

  $('wallet-deposit-fields')?.classList.toggle('hidden', !isDepositForm);
  $('withdraw-bank-fields')?.classList.toggle('hidden', !showBank);
  $('withdraw-crypto-fields')?.classList.toggle('hidden', !showCrypto);
  $('withdraw-amount-meta')?.classList.toggle('hidden', !isWithdraw);
  $('withdraw-declaration-box')?.classList.toggle('hidden', !isWithdraw);
  $('wallet-currency-group')?.classList.toggle('hidden', isWithdraw);
  $('wallet-amount-row')?.classList.toggle('single-col', isWithdraw);

  const amountLabel = $('wallet-amount-label');
  const amountInput = $('wallet-amount');
  if (amountLabel) amountLabel.textContent = isWithdraw ? 'Withdrawal Amount (USD)' : 'Amount (USD)';
  if (amountInput) {
    amountInput.min = isWithdraw ? '15' : '10';
    amountInput.step = isWithdraw ? 'any' : '10';
    amountInput.placeholder = isWithdraw ? 'Min 15 USD' : '';
  }

  const rawAmt = Number(amountInput?.value);
  const validAmt = Number.isFinite(rawAmt) && rawAmt > 0 ? rawAmt : 0;
  const inrPreview = $('withdraw-inr-preview');
  if (inrPreview) {
    const inr = (validAmt * USD_TO_INR_RATE).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    inrPreview.textContent = `≈ ${inr} INR`;
  }
  if (isDepositForm) {
    updateDepositFxPreview();
  }

  const submitBtn = $('wallet-submit-btn');
  if (submitBtn) {
    if (isWithdraw) {
      submitBtn.textContent = 'Request';
      const declared = Boolean($('withdraw-declaration-check')?.checked);
      submitBtn.disabled = !(declared && Number.isFinite(rawAmt) && rawAmt >= 15);
    } else {
      const labels = { deposit: 'Deposit Funds', transfer: 'Transfer Funds' };
      submitBtn.textContent = labels[state.walletTab] || 'Submit';
      submitBtn.disabled = false;
    }
  }
}

function selectWalletMethod(methodId) {
  state.walletSelectedMethod = methodId;
  state.walletScreen = 'form';
  const select = $('wallet-method');
  if (select) {
    const exists = Array.from(select.options).some((opt) => opt.value === methodId);
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = methodId;
      opt.textContent = methodId;
      select.appendChild(opt);
    }
    select.value = methodId;
  }
  const networkSelect = $('withdraw-crypto-network');
  if (networkSelect) {
    if (methodId === 'Binance Pay') {
      networkSelect.value = 'Binance Pay ID';
    } else if (isCryptoWithdrawMethod(methodId)) {
      networkSelect.value = 'USDT (TRC20)';
    }
  }
  const decl = $('withdraw-declaration-check');
  if (decl) decl.checked = false;
  updateWalletScreenVisibility();
  $('wallet-amount')?.focus();
}

function updateWalletScreenVisibility() {
  const isFunding = state.walletScreen === 'funding';
  const isTransfer = state.walletTab === 'transfer';
  const isForm = !isFunding && (isTransfer || state.walletScreen === 'form');
  const titles = {
    deposit: isForm ? 'Deposit Funds' : 'Deposit Methods',
    withdraw: isForm ? 'Withdraw Funds' : 'Withdrawal Methods',
    transfer: 'Transfer Funds',
  };
  if ($('wallet-modal-title')) {
    $('wallet-modal-title').textContent = isFunding ? 'Funding' : (titles[state.walletTab] || 'Aurelia Wallet');
  }
  if ($('wallet-back-btn')) $('wallet-back-btn').classList.toggle('hidden', isFunding);
  if ($('wallet-subtabs')) $('wallet-subtabs').classList.toggle('hidden', isFunding);
  if ($('wallet-funding-view')) $('wallet-funding-view').classList.toggle('hidden', !isFunding);
  if ($('wallet-methods-view')) $('wallet-methods-view').classList.toggle('hidden', isFunding || isForm);
  if ($('wallet-form-view')) $('wallet-form-view').classList.toggle('hidden', isFunding || !isForm);
  if ($('wallet-history-section')) $('wallet-history-section').classList.toggle('hidden', isFunding);
  if ($('transactions-list')) $('transactions-list').classList.toggle('hidden', isFunding);

  const banner = $('wallet-selected-method-banner');
  if (banner) {
    if (!isTransfer && isForm && state.walletSelectedMethod) {
      const meta = getWalletMethodMeta(state.walletSelectedMethod);
      banner.innerHTML = `
        <div class="wallet-selected-left">
          <span class="wallet-method-icon">${meta.icon}</span>
          <div>
            <div class="wallet-selected-title">${meta.name}</div>
            <div class="wallet-selected-sub">${meta.sub}</div>
          </div>
        </div>
        <span class="wallet-selected-change">Change</span>
      `;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
  updateWithdrawFormState();
  if (state.walletTab === 'deposit' && isForm) {
    loadDepositDetails();
  }
}

function populateInternalTransferAccounts() {
  const wrap = $('wallet-internal-accounts-wrap');
  const dirWrap = $('wallet-direction-wrap');
  const fromSel = $('wallet-transfer-from');
  const toSel = $('wallet-transfer-to');
  if (!wrap || !dirWrap || !fromSel || !toSel) return;

  const sameType = (state.accountsList || []).filter((a) => a.accountType === state.accountMode);
  if (sameType.length >= 2) {
    wrap.classList.remove('hidden');
    dirWrap.classList.add('hidden');
    const optsHtml = sameType
      .map((a) => {
        const bal = a.isActive ? Number(state.wallets[state.accountMode]?.balance ?? a.balance ?? 0) : Number(a.balance ?? 0);
        return `<option value="${a.id}">${a.tier} (#${a.accountNumber}) — ${fmtMoney(bal)}</option>`;
      })
      .join('');
    fromSel.innerHTML = optsHtml;
    toSel.innerHTML = optsHtml;
    const activeAcc = sameType.find((a) => a.isActive) || sameType[0];
    const otherAcc = sameType.find((a) => a.id !== activeAcc.id) || sameType[1];
    fromSel.value = activeAcc.id;
    toSel.value = otherAcc.id;
  } else {
    wrap.classList.add('hidden');
    dirWrap.classList.remove('hidden');
  }
}

function setWalletTab(tab) {
  state.walletTab = tab;
  if (tab === 'transfer') {
    state.walletScreen = 'form';
    populateInternalTransferAccounts();
  } else if (state.walletScreen !== 'form') {
    state.walletScreen = 'methods';
  }

  document.querySelectorAll('#wallet-subtabs .pill-white').forEach((b) => {
    b.classList.toggle('active', b.dataset.walletTab === tab);
  });
  $('wallet-method-group').classList.toggle('hidden', tab === 'transfer' || tab === 'withdraw');
  $('wallet-transfer-group').classList.toggle('hidden', tab !== 'transfer');

  updateWalletScreenVisibility();

  clearTimeout(state.walletSkeletonTimer);
  if (tab !== 'transfer' && state.walletScreen === 'methods') {
    renderWalletMethodsSkeleton();
    state.walletSkeletonTimer = setTimeout(() => {
      if (state.walletTab === tab && state.walletScreen === 'methods') {
        renderWalletMethodsGrid();
      }
    }, 300);
  }
}

async function submitWalletAction(e) {
  e.preventDefault();
  const amount = Number($('wallet-amount').value);
  const method = state.walletTab === 'withdraw'
    ? (state.walletSelectedMethod || $('wallet-method').value)
    : $('wallet-method').value;
  const [from, to] = $('wallet-direction').value.split(':');

  const isInternalAccountTransfer =
    state.walletTab === 'transfer' && !$('wallet-internal-accounts-wrap')?.classList.contains('hidden');

  if (state.walletTab === 'withdraw') {
    if (!Number.isFinite(amount) || amount < 15) {
      showToast('Minimum withdrawal amount is 15 USD', 'error');
      return;
    }
    if (!$('withdraw-declaration-check')?.checked) {
      showToast('Please accept the withdrawal declaration', 'error');
      return;
    }
    if (isBankWithdrawMethod(method)) {
      const bankName = $('withdraw-bank-name')?.value.trim();
      const ifsc = $('withdraw-ifsc')?.value.trim();
      const bankAcc = $('withdraw-bank-account')?.value.trim();
      if (!bankName || !ifsc || !bankAcc) {
        showToast('Please enter Bank Name, IFSC, and Bank Account Number', 'error');
        return;
      }
    } else if (isCryptoWithdrawMethod(method)) {
      const address = $('withdraw-crypto-address')?.value.trim();
      if (!address) {
        showToast('Please enter your Wallet Address / Pay ID', 'error');
        return;
      }
    }
  }

  const endpoints = {
    deposit: '/api/funds/v1/deposits',
    withdraw: '/api/funds/v1/withdrawals',
    transfer: isInternalAccountTransfer ? '/api/accounts/transfer' : '/api/funds/v1/transfer',
  };
  const txHash = state.walletTab === 'deposit' ? ($('deposit-tx-hash')?.value.trim() || '') : '';
  const payload =
    state.walletTab === 'transfer'
      ? isInternalAccountTransfer
        ? {
            fromAccountId: $('wallet-transfer-from')?.value,
            toAccountId: $('wallet-transfer-to')?.value,
            amount,
          }
        : { from, to, amount }
      : {
          amount,
          method,
          accountType: state.accountMode,
          ...(txHash ? { txHash } : {}),
        };

  try {
    const res = await api(endpoints[state.walletTab], { method: 'POST', body: JSON.stringify(payload) });
    if (isInternalAccountTransfer && res?.accounts) {
      state.accountsList = res.accounts;
      populateInternalTransferAccounts();
    }
    if (state.walletTab === 'deposit' && res?.transaction?.status === 'PENDING') {
      showToast('Deposit request submitted (Pending)', 'success');
    } else if (state.walletTab === 'withdraw') {
      showToast('Withdrawal request submitted', 'success');
    } else {
      showToast(isInternalAccountTransfer ? 'Internal transfer completed' : `${state.walletTab.toUpperCase()} completed`, 'success');
    }
    if (state.walletTab === 'deposit' && $('deposit-tx-hash')) {
      $('deposit-tx-hash').value = '';
    }
    await Promise.all([loadWallet(), loadTransactions()]);
    updateAccountMetrics();
    renderWalletView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==================== MANAGE MODAL ====================
function closeManageModal(skipHistory = false) {
  $('manage-modal')?.classList.add('hidden');
  delete document.documentElement.dataset.bootModal;
  if (!skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/manage') {
    const target = TAB_TO_ROUTE[state.activeTab] || '/home';
    window.history.pushState({ tab: state.activeTab }, '', target);
    document.title = TAB_TITLES[state.activeTab] || 'Aurelia Fx';
  }
}

function openManageModal(opts = {}) {
  if (!opts?.skipHistory && window.location.pathname.toLowerCase().replace(/\/+$/, '') !== '/manage') {
    window.history.pushState({ modal: 'manage', tab: state.activeTab }, '', '/manage');
  }
  document.title = 'Aurelia Fx — Manage';
  $('manage-demo-balance-form')?.classList.add('hidden');
  renderManageModal();
  $('manage-modal').classList.remove('hidden');
  if ($('manage-stats-list')) {
    $('manage-stats-list').innerHTML = renderSkeletonRowsHtml(4);
  }
  Promise.allSettled([
    loadWallet(),
    api('/api/accounts').then((r) => {
      if (r?.accounts) state.accountsList = r.accounts;
    }),
  ]).then(() => {
    updateAccountMetrics();
    renderManageModal();
  });
}

function renderManageStats() {
  const host = $('manage-stats-list');
  if (!host) return;
  const w = getActiveWallet();
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  const openPnl = state.positions.reduce((sum, p) => sum + calcPositionPnl(p), 0);
  const balance = Number(w.balance || 0);
  const equity = Number(w.equity ?? balance + openPnl);
  const margin = Number(w.lockedMargin || 0);
  const freeMargin = Number(w.freeMargin ?? equity - margin);
  const marginLevel = margin > 0 ? `${((equity / margin) * 100).toFixed(2)}%` : '--%';
  const credit = Number(meta.credit || 0);

  const rows = [
    { label: 'Equity', val: fmtMoney(equity) },
    { label: 'Unrealized P/L', val: `${openPnl >= 0 ? '+' : ''}${fmtMoney(openPnl)}`, cls: openPnl >= 0 ? 'pos-color' : 'neg-color' },
    { label: 'Balance', val: fmtMoney(balance) },
    { label: 'Margin', val: fmtMoney(margin) },
    { label: 'Free Margin', val: fmtMoney(freeMargin) },
    { label: 'Margin Level', val: marginLevel },
    { label: 'Credit', val: fmtMoney(credit) },
    { label: 'Leverage', val: meta.leverage },
  ];

  host.innerHTML = rows
    .map(
      (r) => `
      <div class="manage-stat-row">
        <span class="manage-stat-label">${r.label}</span>
        <span class="manage-stat-val num ${r.cls || ''}">${r.val}</span>
      </div>`
    )
    .join('');
}

function renderManageModal() {
  const isLive = state.accountMode === 'live';
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;

  $('manage-switcher-label').textContent = isLive ? `🇺🇸 Bonus #${meta.id}` : `🇺🇸 AFX-DEMO #${meta.id}`;

  const modeBadge = $('manage-mode-badge');
  modeBadge.textContent = isLive ? 'Real' : 'Demo';
  modeBadge.className = `manage-outline-badge ${isLive ? 'real' : 'demo'}`;

  $('manage-acct-name').textContent = meta.name;
  $('manage-acct-id').textContent = `#${meta.id}`;
  $('manage-leverage-pill').textContent = meta.leverage;

  renderManageStats();

  const actionsWrap = $('manage-actions-wrap');
  if (isLive) {
    $('manage-demo-balance-form')?.classList.add('hidden');
    actionsWrap.innerHTML = `
      <div class="manage-circle-actions">
        <button class="manage-circle-action" data-manage-action="deposit" type="button">
          <span class="manage-circle-icon">↑</span>
          <span>Deposit</span>
        </button>
        <button class="manage-circle-action" data-manage-action="withdraw" type="button">
          <span class="manage-circle-icon">↓</span>
          <span>Withdraw</span>
        </button>
        <button class="manage-circle-action" data-manage-action="transfer" type="button">
          <span class="manage-circle-icon">⇄</span>
          <span>Transfer</span>
        </button>
      </div>
    `;
    actionsWrap.querySelectorAll('[data-manage-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.manageAction;
        $('manage-modal').classList.add('hidden');
        openWalletModal(action);
      });
    });
  } else {
    actionsWrap.innerHTML = `
      <button id="manage-set-balance-btn" class="manage-set-balance-btn" type="button">
        <span>↑</span>
        <span>Set Balance</span>
      </button>
    `;
    $('manage-set-balance-btn').addEventListener('click', () => {
      const form = $('manage-demo-balance-form');
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden')) $('manage-demo-amount')?.focus();
    });
  }
}

async function submitDemoBalance(e) {
  e.preventDefault();
  const amount = Number($('manage-demo-amount').value);
  if (!Number.isFinite(amount) || amount < 10) {
    showToast('Enter at least $10', 'error');
    return;
  }
  try {
    await api('/api/funds/v1/deposits', {
      method: 'POST',
      body: JSON.stringify({ amount, method: 'DEMO_TOPUP', accountType: 'demo' }),
    });
    await Promise.all([loadWallet(), loadTransactions()]);
    updateAccountMetrics();
    renderManageModal();
    $('manage-demo-balance-form').classList.add('hidden');
    showToast(`Demo balance updated (+${fmtMoney(amount)})`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function getActiveMt5Account() {
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  const list = state.accountsList || [];
  return (
    list.find((a) => a.id === meta.accountId) ||
    list.find((a) => a.accountType === state.accountMode && a.isActive) ||
    list.find((a) => a.accountType === state.accountMode) ||
    null
  );
}

async function openMt5CredentialsModal(accountOverride = null, focusSection = 'details') {
  let acc = accountOverride || getActiveMt5Account();
  if (!acc || !acc.masterPassword) {
    try {
      const res = await api('/api/accounts');
      state.accountsList = res.accounts || [];
      acc = accountOverride || getActiveMt5Account();
    } catch {
      // keep fallback
    }
  }
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  const accId = acc?.id || meta.accountId || '';
  const loginId = acc?.accountNumber || meta.id || '—';
  const serverName = acc?.serverName || meta.serverName || (state.accountMode === 'demo' ? 'AureliaFx-MT5 Demo' : 'AureliaFx-MT5 4');
  const tier = acc?.tier || meta.name || 'Standard';
  const leverage = acc?.leverage ? `1:${acc.leverage}` : `1:${parseInt(meta.leverage || '500', 10) || 500}`;
  let masterPw = acc?.masterPassword || meta.masterPassword || '—';
  let investorPw = acc?.investorPassword || meta.investorPassword || '—';
  const isBridged = Boolean(acc?.mt5BridgeId || meta.mt5BridgeId);

  const modal = $('mt5-creds-modal');
  const body = $('mt5-creds-body');
  if (!modal || !body) return;

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const renderBody = (showMaster = false, showInvestor = false) => {
    body.innerHTML = `
      <div style="display:grid;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:var(--surface-2, #f5f7fb);border:1px solid var(--border, #e6e9f2);">
          <div>
            <div class="muted" style="font-size:11px;">MT5 Login ID</div>
            <div class="num" style="font-size:15px;font-weight:700;">${esc(loginId)}</div>
          </div>
          <button type="button" class="pill-white js-mt5-copy" data-copy="${esc(loginId)}">Copy</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:var(--surface-2, #f5f7fb);border:1px solid var(--border, #e6e9f2);">
          <div>
            <div class="muted" style="font-size:11px;">MT5 Server</div>
            <div style="font-size:14px;font-weight:700;">${esc(serverName)}</div>
          </div>
          <button type="button" class="pill-white js-mt5-copy" data-copy="${esc(serverName)}">Copy</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:12px;background:var(--surface-2, #f5f7fb);border:1px solid var(--border, #e6e9f2);font-size:12.5px;">
          <span class="muted">Account Type / Leverage</span>
          <strong class="num">MT5 • ${esc(tier)} • ${esc(leverage)}</strong>
        </div>

        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-2, #f5f7fb);border:1px solid var(--border, #e6e9f2);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div class="muted" style="font-size:11px;">Master Password (Trading)</div>
              <div class="num" style="font-size:14px;font-weight:700;">${showMaster ? esc(masterPw) : '••••••••••'}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="pill-white" id="mt5-toggle-master">${showMaster ? 'Hide' : 'Show'}</button>
              <button type="button" class="pill-white js-mt5-copy" data-copy="${esc(masterPw)}">Copy</button>
            </div>
          </div>
          ${accId ? `
            <form id="mt5-reset-master-form" style="display:flex;gap:8px;margin-top:10px;">
              <input id="mt5-new-master-input" type="text" minlength="6" placeholder="New password (blank = auto)" style="flex:1;min-width:0;padding:7px 10px;border-radius:8px;border:1px solid var(--border, #d8deea);font-size:12.5px;" />
              <button type="submit" class="btn-primary-compact">${focusSection === 'master' ? 'Update' : 'Reset'}</button>
            </form>
          ` : ''}
        </div>

        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-2, #f5f7fb);border:1px solid var(--border, #e6e9f2);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div class="muted" style="font-size:11px;">Investor Password (Read-Only)</div>
              <div class="num" style="font-size:14px;font-weight:700;">${showInvestor ? esc(investorPw) : '••••••••••'}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="pill-white" id="mt5-toggle-inv">${showInvestor ? 'Hide' : 'Show'}</button>
              <button type="button" class="pill-white js-mt5-copy" data-copy="${esc(investorPw)}">Copy</button>
            </div>
          </div>
          ${accId ? `
            <div style="margin-top:8px;display:flex;justify-content:flex-end;">
              <button type="button" class="pill-white" id="mt5-regen-inv-btn">Regenerate Read-Only Password</button>
            </div>
          ` : ''}
        </div>

        <div style="padding:10px 12px;border-radius:12px;background:${isBridged ? 'rgba(20,164,95,0.08)' : 'rgba(56,116,255,0.07)'};font-size:12px;line-height:1.45;">
          ${isBridged
            ? '<strong style="color:#14a45f;">✓ Live MT5 Broker Bridge Connected</strong><br/>Open MetaTrader 5 app → Manage Accounts → <b>+</b> → Search server above → Log in with Login ID & Master Password.'
            : '<strong>How to connect:</strong> Open MetaTrader 5 → Manage Accounts → <b>+</b> → Search <b>' + esc(serverName) + '</b> → Enter Login ID & Master Password.<br/><span class="muted">Note: Official MetaQuotes MT5 app requires an active MT5 Manager / MetaApi Bridge configured in Admin → MT5 Bridge; otherwise trades run on Aurelia Fx built-in MT5 engine.</span>'}
        </div>
      </div>
    `;

    body.querySelectorAll('.js-mt5-copy').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.copy || '';
        if (navigator.clipboard && val) navigator.clipboard.writeText(val).catch(() => {});
        showToast('Copied to clipboard', 'info');
      });
    });

    $('mt5-toggle-master')?.addEventListener('click', () => renderBody(!showMaster, showInvestor));
    $('mt5-toggle-inv')?.addEventListener('click', () => renderBody(showMaster, !showInvestor));

    $('mt5-reset-master-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!accId) return;
      const custom = $('mt5-new-master-input')?.value.trim() || '';
      try {
        const res = await api(`/api/accounts/${encodeURIComponent(accId)}/reset-password`, {
          method: 'POST',
          body: JSON.stringify(custom ? { password: custom } : {}),
        });
        masterPw = res.masterPassword || res.account?.masterPassword || masterPw;
        if (res.account) {
          state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          if (state.accountMeta[state.accountMode]?.accountId === accId) {
            state.accountMeta[state.accountMode].masterPassword = masterPw;
          }
        }
        renderBody(true, showInvestor);
        showToast('MT5 Master Password updated', 'success');
      } catch (err) {
        showToast(err.message || 'Failed to update password', 'error');
      }
    });

    $('mt5-regen-inv-btn')?.addEventListener('click', async () => {
      if (!accId) return;
      try {
        const res = await api(`/api/accounts/${encodeURIComponent(accId)}/readonly-password`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        investorPw = res.investorPassword || res.account?.investorPassword || investorPw;
        if (res.account) {
          state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          if (state.accountMeta[state.accountMode]?.accountId === accId) {
            state.accountMeta[state.accountMode].investorPassword = investorPw;
          }
        }
        renderBody(showMaster, true);
        showToast('Read-only investor password regenerated', 'success');
      } catch (err) {
        showToast(err.message || 'Failed to regenerate password', 'error');
      }
    });
  };

  renderBody(focusSection === 'master', focusSection === 'investor');
  modal.classList.remove('hidden');
}

const COPY_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
const EYE_OFF_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
const EYE_ON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

async function openManageSubScreen(screenKey) {
  let acc = getActiveMt5Account();
  if (!acc || !acc.masterPassword) {
    try {
      const res = await api('/api/accounts');
      state.accountsList = res.accounts || [];
      acc = getActiveMt5Account();
    } catch {
      // keep fallback
    }
  }
  const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
  const accId = acc?.id || meta.accountId || '';
  const accNum = acc?.accountNumber || meta.id || '—';
  const accName = acc?.tier || meta.name || (state.accountMode === 'live' ? 'Bonus' : 'AFX-DEMO');
  const serverName = acc?.serverName || meta.serverName || (state.accountMode === 'demo' ? 'AureliaFx-MT5 Demo' : 'AureliaFx-MT5 4');
  const masterPw = acc?.masterPassword || meta.masterPassword || '';
  const curLev = parseInt(acc?.leverage || meta.leverage || '500', 10) || 500;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const modal = $('manage-sub-modal');
  const body = $('manage-sub-body');
  const footer = $('manage-sub-footer');
  if (!modal || !body || !footer) return;

  footer.classList.add('hidden');
  footer.innerHTML = '';

  if (screenKey === 'login-details') {
    let showPw = false;
    const renderLogin = () => {
      body.innerHTML = `
        <h2 class="manage-sub-title">MetaTrader Login Details</h2>
        <div class="xm-field-box">
          <div class="xm-field-col">
            <span class="xm-field-label">Server</span>
            <div class="xm-field-val">${esc(serverName)}</div>
          </div>
          <button type="button" class="xm-field-icon-btn js-sub-copy" data-copy="${esc(serverName)}" aria-label="Copy Server">${COPY_SVG}</button>
        </div>
        <div class="xm-field-box">
          <div class="xm-field-col">
            <span class="xm-field-label">MT ID</span>
            <div class="xm-field-val num">${esc(accNum)}</div>
          </div>
          <button type="button" class="xm-field-icon-btn js-sub-copy" data-copy="${esc(accNum)}" aria-label="Copy MT ID">${COPY_SVG}</button>
        </div>
        <div class="xm-field-box">
          <div class="xm-field-col">
            <span class="xm-field-label">Password</span>
            <div class="xm-field-val num">${showPw ? esc(masterPw || '—') : '•••••••••••'}</div>
          </div>
          <button type="button" class="xm-field-icon-btn" id="sub-login-eye" aria-label="Toggle Password">${showPw ? EYE_ON_SVG : EYE_OFF_SVG}</button>
          <button type="button" class="xm-field-icon-btn js-sub-copy" data-copy="${esc(masterPw)}" aria-label="Copy Password">${COPY_SVG}</button>
        </div>
        <p class="manage-sub-desc">
          You will need these details to log in to MetaTrader. If you forget your MetaTrader password, you can
          <button type="button" class="xm-inline-link" id="sub-go-change-pw">change it</button> at any time.
        </p>
      `;
      body.querySelectorAll('.js-sub-copy').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.copy || '';
          if (navigator.clipboard && val) navigator.clipboard.writeText(val).catch(() => {});
          showToast('Copied to clipboard', 'info');
        });
      });
      $('sub-login-eye')?.addEventListener('click', () => {
        showPw = !showPw;
        renderLogin();
      });
      $('sub-go-change-pw')?.addEventListener('click', () => openManageSubScreen('change-password'));
    };
    renderLogin();
  } else if (screenKey === 'change-password') {
    body.innerHTML = `
      <h2 class="manage-sub-title">Change Trading Account Password</h2>
      <div class="manage-sub-acct num">${esc(accName)} (${esc(accNum)})</div>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <input id="sub-master-pw-input" class="xm-field-input" type="password" minlength="6" placeholder="New Trading Account Password" autocomplete="new-password" />
        </div>
        <button type="button" class="xm-field-icon-btn" id="sub-master-eye" aria-label="Show Password">${EYE_OFF_SVG}</button>
      </div>
      <p class="manage-sub-desc">This password grants access to your account on trading platforms.</p>
    `;
    footer.classList.remove('hidden');
    footer.innerHTML = `<button type="button" id="sub-master-submit" class="manage-sub-cta" disabled>Change Password</button>`;

    const input = $('sub-master-pw-input');
    const eye = $('sub-master-eye');
    const cta = $('sub-master-submit');
    input?.addEventListener('input', () => {
      cta.disabled = input.value.trim().length < 6;
    });
    eye?.addEventListener('click', () => {
      const nextType = input.type === 'password' ? 'text' : 'password';
      input.type = nextType;
      eye.innerHTML = nextType === 'text' ? EYE_ON_SVG : EYE_OFF_SVG;
    });
    cta?.addEventListener('click', async () => {
      if (!accId) return showToast('Account not found', 'error');
      cta.disabled = true;
      try {
        const res = await api(`/api/accounts/${encodeURIComponent(accId)}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ password: input.value.trim() }),
        });
        if (res.account) {
          state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          if (state.accountMeta[state.accountMode]?.accountId === accId) {
            state.accountMeta[state.accountMode].masterPassword = res.masterPassword || res.account.masterPassword;
          }
        }
        showToast('Trading account password updated', 'success');
        modal.classList.add('hidden');
      } catch (err) {
        showToast(err.message || 'Could not update password', 'error');
        cta.disabled = false;
      }
    });
  } else if (screenKey === 'change-leverage') {
    const allowed = [50, 100, 200, 500, 888, 1000];
    body.innerHTML = `
      <h2 class="manage-sub-title">Change Leverage</h2>
      <div class="manage-sub-acct num">${esc(accName)} (${esc(accNum)})</div>
      <p class="manage-sub-desc">
        Trading leveraged CFDs allows you to trade larger amounts with a small initial investment by borrowing from your broker.
        <button type="button" class="xm-info-q-btn" id="sub-lev-q" aria-label="How it works">?</button>
      </p>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Leverage</span>
          <select id="sub-lev-select" class="xm-field-select num">
            ${allowed.map((v) => `<option value="${v}" ${v === curLev ? 'selected' : ''}>${v}:1</option>`).join('')}
          </select>
        </div>
      </div>
      <div id="sub-lev-howitworks" class="xm-howitworks-card hidden">
        <div class="xm-howitworks-handle"></div>
        <div style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:8px;">How it works</div>
        <p class="manage-sub-desc" style="margin-bottom:0;">
          For instance, with 100:1 leverage, \$1,000 controls \$100,000 in the market. This can amplify profits but also increases the risk of larger losses, making careful risk management essential.
        </p>
      </div>
    `;
    footer.classList.remove('hidden');
    footer.innerHTML = `<button type="button" id="sub-lev-submit" class="manage-sub-cta" disabled>Change Leverage</button>`;

    const sel = $('sub-lev-select');
    const cta = $('sub-lev-submit');
    $('sub-lev-q')?.addEventListener('click', () => {
      $('sub-lev-howitworks')?.classList.toggle('hidden');
    });
    sel?.addEventListener('change', () => {
      cta.disabled = Number(sel.value) === curLev;
    });
    cta?.addEventListener('click', async () => {
      const nextLev = Number(sel.value);
      cta.disabled = true;
      try {
        if (accId) {
          const res = await api(`/api/accounts/${encodeURIComponent(accId)}/leverage`, {
            method: 'PATCH',
            body: JSON.stringify({ leverage: nextLev }),
          });
          if (res.account) {
            state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          }
        }
        meta.leverage = `${nextLev}:1`;
        renderManageModal();
        showToast(`Leverage updated to ${nextLev}:1`, 'success');
        modal.classList.add('hidden');
      } catch (err) {
        showToast(err.message || 'Could not update leverage', 'error');
        cta.disabled = false;
      }
    });
  } else if (screenKey === 'change-name') {
    body.innerHTML = `
      <h2 class="manage-sub-title">Change Account Name</h2>
      <div class="manage-sub-acct num">${esc(accName)} (${esc(accNum)})</div>
      <p class="manage-sub-desc">
        Give your account a nickname. This will help you to differentiate between your trading accounts, which will make it easier to manage strategies, asset classes or take actions on your account.
      </p>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Account Name</span>
          <input id="sub-name-input" class="xm-field-input" type="text" maxlength="32" value="${esc(accName)}" />
        </div>
      </div>
    `;
    footer.classList.remove('hidden');
    footer.innerHTML = `<button type="button" id="sub-name-submit" class="manage-sub-cta" disabled>Change Name</button>`;

    const input = $('sub-name-input');
    const cta = $('sub-name-submit');
    input?.addEventListener('input', () => {
      const val = input.value.trim();
      cta.disabled = !val || val === accName;
    });
    cta?.addEventListener('click', async () => {
      const nextName = input.value.trim();
      if (!nextName) return;
      cta.disabled = true;
      try {
        if (accId) {
          const res = await api(`/api/accounts/${encodeURIComponent(accId)}/name`, {
            method: 'PATCH',
            body: JSON.stringify({ name: nextName }),
          });
          if (res.account) {
            state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          }
        }
        meta.name = nextName;
        renderManageModal();
        showToast(`Account renamed to ${nextName}`, 'success');
        modal.classList.add('hidden');
      } catch (err) {
        showToast(err.message || 'Could not rename account', 'error');
        cta.disabled = false;
      }
    });
  } else if (screenKey === 'readonly-password') {
    body.innerHTML = `
      <h2 class="manage-sub-title">Set Read-Only Password</h2>
      <div class="manage-sub-acct num">${esc(accName)} (${esc(accNum)})</div>
      <p class="manage-sub-desc">
        You can share this password for read-only access to your trading account. It allows viewing your activity on trading platforms without the ability to trade or manage the account.
      </p>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <input id="sub-ro-pw-input" class="xm-field-input" type="password" minlength="6" placeholder="New Read-Only Password" autocomplete="new-password" />
        </div>
        <button type="button" class="xm-field-icon-btn" id="sub-ro-eye" aria-label="Show Password">${EYE_OFF_SVG}</button>
      </div>
      <p class="manage-sub-desc">Your Read-Only Password must differ from your Trading Account Password.</p>
    `;
    footer.classList.remove('hidden');
    footer.innerHTML = `<button type="button" id="sub-ro-submit" class="manage-sub-cta" disabled>Change Password</button>`;

    const input = $('sub-ro-pw-input');
    const eye = $('sub-ro-eye');
    const cta = $('sub-ro-submit');
    input?.addEventListener('input', () => {
      const val = input.value.trim();
      cta.disabled = val.length < 6 || (masterPw && val === masterPw);
    });
    eye?.addEventListener('click', () => {
      const nextType = input.type === 'password' ? 'text' : 'password';
      input.type = nextType;
      eye.innerHTML = nextType === 'text' ? EYE_ON_SVG : EYE_OFF_SVG;
    });
    cta?.addEventListener('click', async () => {
      if (!accId) return showToast('Account not found', 'error');
      const val = input.value.trim();
      if (masterPw && val === masterPw) {
        return showToast('Read-Only Password must differ from Master Password', 'error');
      }
      cta.disabled = true;
      try {
        const res = await api(`/api/accounts/${encodeURIComponent(accId)}/readonly-password`, {
          method: 'POST',
          body: JSON.stringify({ password: val }),
        });
        if (res.account) {
          state.accountsList = (state.accountsList || []).map((a) => (a.id === accId ? res.account : a));
          if (state.accountMeta[state.accountMode]?.accountId === accId) {
            state.accountMeta[state.accountMode].investorPassword = res.investorPassword || res.account.investorPassword;
          }
        }
        showToast('Read-only password updated', 'success');
        modal.classList.add('hidden');
      } catch (err) {
        showToast(err.message || 'Could not update read-only password', 'error');
        cta.disabled = false;
      }
    });
  } else if (screenKey === 'tx-history') {
    const modeLabel = state.accountMode === 'live' ? 'Real' : 'Demo';
    const balanceVal = Number(getActiveWallet()?.balance ?? 0).toFixed(2);
    let activeCat = 'DEPOSIT';
    let activeRange = 'Today';
    let searchTerm = '';

    const todayStr = new Date().toLocaleDateString('en-GB');
    const filterTxs = () => {
      const all = (state.transactions || []).filter((tx) => {
        if (tx.accountType && tx.accountType !== state.accountMode) return false;
        const t = String(tx.type || '').toUpperCase();
        const st = String(tx.status || '').toUpperCase();
        if (activeCat === 'DEPOSIT' && t !== 'DEPOSIT') return false;
        if (activeCat === 'WITHDRAWAL' && !(t === 'WITHDRAWAL' && st !== 'PENDING')) return false;
        if (activeCat === 'PENDING_WITHDRAWAL' && !(t === 'WITHDRAWAL' && st === 'PENDING')) return false;
        if (activeCat === 'OTHERS' && (t === 'DEPOSIT' || t === 'WITHDRAWAL')) return false;

        const dt = new Date(tx.createdAt || tx.created_at || Date.now());
        const now = new Date();
        if (activeRange === 'Today') {
          if (dt.toDateString() !== now.toDateString()) return false;
        } else if (activeRange !== 'Custom') {
          const months = { '1m': 1, '3m': 3, '6m': 6, '1y': 12 }[activeRange] || 12;
          const cutoff = new Date(now);
          cutoff.setMonth(cutoff.getMonth() - months);
          if (dt < cutoff) return false;
        }
        if (searchTerm) {
          const q = searchTerm.toLowerCase();
          const hay = `${tx.method || ''} ${tx.reference || ''} ${tx.status || ''} ${tx.amount || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      return all;
    };

    const renderTxHist = () => {
      const rows = filterTxs();
      const cats = [
        ['DEPOSIT', 'Deposits'],
        ['WITHDRAWAL', 'Withdrawals'],
        ['PENDING_WITHDRAWAL', 'Pending Withdrawals'],
        ['OTHERS', 'Others'],
      ];
      const ranges = ['Today', '1m', '3m', '6m', '1y'];

      body.innerHTML = `
        <h2 class="manage-sub-title">Transactions History</h2>
        <div class="txh-acct-card">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
            <strong style="font-size:15px;">${esc(accName)}</strong>
            <span class="manage-outline-badge ${state.accountMode === 'live' ? 'real' : 'demo'}">${modeLabel}</span>
          </div>
          <div class="num" style="font-size:17px;font-weight:700;margin-bottom:3px;">${balanceVal} USD</div>
          <div class="muted num" style="font-size:13px;">#${esc(accNum)}</div>
        </div>

        <div class="txh-pills-row">
          ${cats.map(([k, lbl]) => `<button type="button" class="txh-pill ${activeCat === k ? 'active' : ''}" data-tx-cat="${k}">${lbl}</button>`).join('')}
        </div>

        <div class="txh-range-row">
          <div class="txh-range-tabs">
            ${ranges.map((r) => `<button type="button" class="txh-range-tab ${activeRange === r ? 'active' : ''}" data-tx-range="${r}">${r}</button>`).join('')}
          </div>
          <button type="button" class="txh-range-tab ${activeRange === 'Custom' ? 'active' : ''}" data-tx-range="Custom">Custom ⌄</button>
        </div>

        <div class="txh-date-chip num">${todayStr}</div>

        <div class="txh-search-box">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.6;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="txh-search-input" type="search" placeholder="Search" value="${esc(searchTerm)}" />
        </div>

        <div id="txh-list-wrap">
          ${rows.length === 0
            ? `<div class="txh-empty-state">
                <div class="txh-empty-rings"><span></span></div>
                <div style="font-size:14px;line-height:1.45;max-width:250px;">We could not find any transactions for the selected date</div>
              </div>`
            : rows.map((tx) => `
              <div class="xm-field-box" style="margin-bottom:10px;">
                <div class="xm-field-col">
                  <div style="font-weight:600;font-size:14px;">${esc(tx.type || 'TX')} • ${esc(tx.method || 'Wallet')}</div>
                  <div class="muted" style="font-size:11.5px;">${new Date(tx.createdAt || tx.created_at).toLocaleString()}</div>
                </div>
                <div style="text-align:right;">
                  <div class="num" style="font-weight:700;font-size:14px;">${fmtMoney(tx.amount)}</div>
                  <span class="status-pill ${String(tx.status || '').toLowerCase()}" style="font-size:10.5px;padding:2px 7px;">${esc(tx.status || 'DONE')}</span>
                </div>
              </div>
            `).join('')}
        </div>
      `;

      body.querySelectorAll('[data-tx-cat]').forEach((b) => {
        b.addEventListener('click', () => {
          activeCat = b.dataset.txCat;
          renderTxHist();
        });
      });
      body.querySelectorAll('[data-tx-range]').forEach((b) => {
        b.addEventListener('click', () => {
          activeRange = b.dataset.txRange;
          renderTxHist();
        });
      });
      $('txh-search-input')?.addEventListener('input', (e) => {
        searchTerm = e.target.value;
        const wrap = $('txh-list-wrap');
        if (!wrap) return;
        const filtered = filterTxs();
        wrap.innerHTML = filtered.length === 0
          ? `<div class="txh-empty-state"><div class="txh-empty-rings"><span></span></div><div style="font-size:14px;line-height:1.45;max-width:250px;">We could not find any transactions for the selected date</div></div>`
          : filtered.map((tx) => `
              <div class="xm-field-box" style="margin-bottom:10px;">
                <div class="xm-field-col">
                  <div style="font-weight:600;font-size:14px;">${esc(tx.type || 'TX')} • ${esc(tx.method || 'Wallet')}</div>
                  <div class="muted" style="font-size:11.5px;">${new Date(tx.createdAt || tx.created_at).toLocaleString()}</div>
                </div>
                <div style="text-align:right;">
                  <div class="num" style="font-weight:700;font-size:14px;">${fmtMoney(tx.amount)}</div>
                  <span class="status-pill ${String(tx.status || '').toLowerCase()}" style="font-size:10.5px;padding:2px 7px;">${esc(tx.status || 'DONE')}</span>
                </div>
              </div>
            `).join('');
      });
    };
    renderTxHist();
  }

  modal.classList.remove('hidden');
}

function handleManageSetting(settingKey) {
  switch (settingKey) {
    case 'login-details':
    case 'change-password':
    case 'change-leverage':
    case 'change-name':
    case 'readonly-password':
    case 'tx-history':
      openManageSubScreen(settingKey);
      break;
    case 'close-account':
      showToast('Account closure requires confirmation via Support', 'error');
      break;
    default:
      break;
  }
}

// ==================== MORE TAB ====================
function renderMoreGrid() {
  const items = MORE_CATALOG[state.moreCat] || MORE_CATALOG.popular;
  const grid = $('more-grid');
  grid.innerHTML = items
    .map((item) => `
      <button class="more-tile ${state.moreItem === item.key ? 'active' : ''}" data-more-key="${item.key}" type="button">
        <span class="more-icon-box ${item.tone}">
          <img src="/assets/nav-tile-icons/${item.icon}" alt="" class="quick-icon-img" />
        </span>
        <div>
          <div class="more-tile-title">${item.title}</div>
          <div class="more-tile-sub">${item.sub}</div>
        </div>
      </button>
    `)
    .join('');

  grid.querySelectorAll('.more-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const key = tile.dataset.moreKey;
      if (key === 'deposit' || key === 'withdraw' || key === 'transfer') {
        openWalletModal(key);
        return;
      }
      if (key === 'club') {
        openTradersClubModal('home');
        return;
      }
      state.moreItem = key;
      renderMoreGrid();
      renderMoreContent();
    });
  });
}

async function renderMoreContent() {
  const host = $('more-content');
  const key = state.moreItem;

  if (key === 'social') {
    if (!state.leadersCache) {
      host.innerHTML = renderSkeletonRowsHtml(3);
      try {
        const res = await api('/api/social/leaders');
        state.leadersCache = res.leaders || [];
      } catch {
        state.leadersCache = [];
      }
    }
    const leaders = state.leadersCache;
    host.innerHTML = `<div class="card-list">${leaders
      .map((l) => {
        const id = l.id || l.name;
        const copied = state.copiedTraders.has(id);
        return `
          <div class="surface-card">
            <div class="pos-top">
              <div>
                <strong>${l.name}</strong>
                <div class="muted" style="font-size:11.5px">${l.strategy || l.focus || 'Multi-Asset'} • ${l.copiers || 0} copiers</div>
              </div>
              <span class="pos-color num" style="font-weight:700">${l.returnPct || l.roi || '+85%'}</span>
            </div>
            <div class="pos-meta" style="margin:8px 0">
              <span>Win Rate: <strong>${l.winRate || '68%'}</strong></span>
              <span>Risk: <strong>${l.riskScore || 'Low'}</strong></span>
            </div>
            <button class="btn-sm-primary copy-toggle-btn" style="width:100%" data-id="${id}" type="button">
              ${copied ? 'Copying Active (Tap to Stop)' : 'Copy Strategy'}
            </button>
          </div>
        `;
      })
      .join('')}</div>`;
    host.querySelectorAll('.copy-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        try {
          if (state.copiedTraders.has(id)) {
            await api(`/api/social/follow/${encodeURIComponent(id)}`, { method: 'DELETE' });
            state.copiedTraders.delete(id);
            showToast('Stopped copying trader', 'info');
          } else {
            await api('/api/social/follow', {
              method: 'POST',
              body: JSON.stringify({ leaderId: id, allocatedAmount: 250, lotMultiplier: 1.0 })
            });
            state.copiedTraders.add(id);
            showToast('Strategy copy enabled & saved', 'success');
          }
        } catch (err) {
          showToast(err.message || 'Copy trading update failed', 'error');
        }
        renderMoreContent();
      });
    });
  } else if (key === 'competitions') {
    if (!state.competitionsCache) {
      host.innerHTML = renderSkeletonRowsHtml(3);
      try {
        const res = await api('/api/competitions');
        state.competitionsCache = Array.isArray(res) ? res : res.contests || res.competitions || res.active || [];
        if (Array.isArray(res.joinedIds)) {
          res.joinedIds.forEach((cid) => state.joinedContests.add(cid));
        }
      } catch {
        state.competitionsCache = [];
      }
    }
    const list = state.competitionsCache.length
      ? state.competitionsCache
      : [{ id: 'cmp_gold_rush', title: 'Aurelia Fx Gold Rush Weekly', prizePool: '$25,000', participants: 1842, endsIn: '4d' }];
    host.innerHTML = `<div class="card-list">${list
      .map((c) => {
        const id = c.id || c.title;
        const joined = state.joinedContests.has(id);
        return `
          <div class="surface-card">
            <div class="pos-top">
              <strong>${c.title || c.name}</strong>
              <span class="mode-badge live">${typeof c.prizePool === 'number' ? '$' + c.prizePool.toLocaleString() : (c.prizePool || c.prize || '$25,000')}</span>
            </div>
            <div class="pos-meta" style="margin:8px 0">
              <span>Traders: ${c.participants || '1,800+'}</span>
              <span>Ends: ${c.endsIn || (c.endsAt ? new Date(c.endsAt).toLocaleDateString() : 'Weekly')}</span>
            </div>
            <button class="btn-sm-primary join-cmp-btn" style="width:100%" data-id="${id}" type="button">
              ${joined ? 'Registered ✓' : 'Join Contest'}
            </button>
          </div>
        `;
      })
      .join('')}</div>`;
    host.querySelectorAll('.join-cmp-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        try {
          await api(`/api/competitions/${encodeURIComponent(id)}/join`, {
            method: 'POST',
            body: JSON.stringify({ nickname: state.user?.fullName || 'Trader' })
          });
          state.joinedContests.add(id);
          showToast('Joined competition!', 'success');
        } catch (err) {
          showToast(err.message || 'Could not join competition', 'error');
        }
        renderMoreContent();
      });
    });
  } else if (key === 'news' || key === 'calendar') {
    if (!state.newsCache) {
      host.innerHTML = '<div class="surface-card muted">Loading market research...</div>';
      try {
        state.newsCache = await api('/api/research/news');
      } catch {
        state.newsCache = { news: [], calendar: [] };
      }
    }
    let tradeWrapHtml = '';
    if (key === 'news' && state.token) {
      try {
        const wrap = await api('/api/research/trade-wrap');
        const net = Number(wrap.netPnl || 0);
        const bestText = wrap.bestTrade
          ? `${wrap.bestTrade.symbol} (${wrap.bestTrade.pnl >= 0 ? '+' : ''}${fmtMoney(wrap.bestTrade.pnl)})`
          : 'No closed trades yet';
        tradeWrapHtml = `
          <div class="surface-card" style="margin-bottom:12px;">
            <div class="pos-top" style="margin-bottom:8px;">
              <strong style="font-size:14px;">Trade Wrap</strong>
              <span class="status-pill ${net >= 0 ? 'success' : 'fail'}">${net >= 0 ? '+' : ''}${fmtMoney(net)} Net PnL</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:12px;margin-bottom:8px;">
              <div>
                <div class="muted" style="font-size:10.5px;">Total Trades</div>
                <strong class="num">${wrap.totalTrades ?? 0}</strong>
              </div>
              <div>
                <div class="muted" style="font-size:10.5px;">Win Rate</div>
                <strong class="num">${Number(wrap.winRate || 0).toFixed(1)}%</strong>
              </div>
              <div>
                <div class="muted" style="font-size:10.5px;">Volume (Lots)</div>
                <strong class="num">${Number(wrap.totalVolume || 0).toFixed(2)}</strong>
              </div>
            </div>
            <div class="muted" style="font-size:11.5px;">Best Trade: <strong style="color:var(--text-primary);">${bestText}</strong></div>
          </div>
        `;
      } catch {
        // ignore if unavailable
      }
    }
    const items = key === 'calendar'
      ? (state.newsCache.calendar || state.newsCache.events || state.newsCache.news || [])
      : (state.newsCache.news || state.newsCache.articles || []);
    host.innerHTML = `${tradeWrapHtml}<div class="card-list">${(items.length ? items : [
      { title: 'US Non-Farm Payrolls & Fed Outlook', impact: 'HIGH', time: 'Today 13:30 UTC', symbol: 'XAUUSD' },
    ])
      .map((n) => `
        <div class="surface-card">
          <div class="pos-top" style="margin-bottom:4px">
            <span class="status-pill pending">${n.impact || n.category || 'MARKET'}</span>
            <span class="muted" style="font-size:11px">${n.time || n.publishedAt || 'Today'}</span>
          </div>
          <strong style="display:block;font-size:13.5px;margin-bottom:3px">${n.title || n.event}</strong>
          <span class="muted" style="font-size:11.5px">${n.summary || n.symbol || ''}</span>
        </div>
      `)
      .join('')}</div>`;
  } else if (key === 'ai') {
    host.innerHTML = `
      <div class="ai-chat-box">
        <div class="filter-pills-row">
          <button class="pill-white ai-quick-btn" data-q="Analyze ${state.activeSymbol} trend and key levels" type="button">Analyze ${state.activeSymbol}</button>
          <button class="pill-white ai-quick-btn" data-q="Summarize my open positions risk" type="button">Risk Check</button>
        </div>
        <div id="ai-messages" class="ai-messages">
          ${state.aiMessages.map((m) => `<div class="ai-msg ${m.role}">${m.text}</div>`).join('')}
        </div>
        <form id="ai-form" class="ai-input-row">
          <input id="ai-input" type="text" placeholder="Ask AI Market Assistant..." required />
          <button class="btn-sm-primary" type="submit">Ask</button>
        </form>
      </div>
    `;
    const box = $('ai-messages');
    box.scrollTop = box.scrollHeight;
    host.querySelectorAll('.ai-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => sendAiQuery(btn.dataset.q));
    });
    $('ai-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('ai-input').value.trim();
      if (q) {
        $('ai-input').value = '';
        sendAiQuery(q);
      }
    });
  } else if (key === 'bonuses') {
    host.innerHTML = `
      <div class="surface-card">
        <h3 style="margin:0 0 6px;font-size:15px;">50% Deposit Bonus</h3>
        <p class="muted" style="font-size:12.5px;margin:0 0 12px;">
          Boost your trading margin with a 50% bonus up to $500 on your next deposit.
        </p>
        <button class="btn-primary-full js-open-wallet-inline" type="button">Open Wallet &amp; Claim</button>
      </div>
    `;
    host.querySelector('.js-open-wallet-inline').addEventListener('click', () => openWalletModal('deposit'));
  } else if (key === 'club') {
    host.innerHTML = `
      <div class="surface-card">
        <h3 style="margin:0 0 6px;font-size:15px;">Aurelia Traders Club</h3>
        <p class="muted" style="font-size:12.5px;margin:0 0 12px;">
          Earn Aurelia Coins (AFx) on every trade and redeem them for trading bonuses or cash rewards.
        </p>
        <button class="btn-primary-full js-open-club-inline" type="button">Open Aurelia Traders Club</button>
      </div>
    `;
    host.querySelector('.js-open-club-inline').addEventListener('click', () => openTradersClubModal('home'));
  }
}

async function sendAiQuery(question) {
  state.aiMessages.push({ role: 'user', text: question });
  renderMoreContent();
  try {
    const res = await api('/api/ai/analyze', {
      method: 'POST',
      body: JSON.stringify({ symbol: state.activeSymbol, question }),
    });
    const reply = res.analysis || res.summary || res.reply || res.message || JSON.stringify(res);
    state.aiMessages.push({ role: 'bot', text: reply });
  } catch (err) {
    state.aiMessages.push({ role: 'bot', text: `AI Assistant error: ${err.message}` });
  }
  if (state.activeTab === 'more' && state.moreItem === 'ai') renderMoreContent();
}

// ==================== NAVIGATION & MODALS ====================
const TAB_TO_ROUTE = {
  home: '/home',
  markets: '/market',
  trade: '/trade',
  portfolio: '/portfolio',
  more: '/more',
};

const TAB_TITLES = {
  home: 'Aurelia Fx — Home',
  markets: 'Aurelia Fx — Markets',
  trade: 'Aurelia Fx — Trade',
  portfolio: 'Aurelia Fx — Portfolio',
  more: 'Aurelia Fx — More',
};

function getTabFromPath(pathname = '/') {
  const clean = String(pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/home') return 'home';
  if (clean === '/market' || clean === '/markets') return 'markets';
  if (clean === '/trade') return 'trade';
  if (clean === '/portfolio' || clean === '/profilo' || clean === '/profile') return 'portfolio';
  if (clean === '/more') return 'more';
  return 'home';
}

function getModalFromPath(pathname = '/') {
  const clean = String(pathname || '/').toLowerCase().replace(/\/+$/, '');
  if (clean === '/funding') return 'funding';
  if (clean === '/manage') return 'manage';
  if (clean === '/news') return 'news';
  return null;
}

window.addEventListener('popstate', () => {
  if (!state.user) return;
  const modal = getModalFromPath(window.location.pathname);
  if (modal === 'funding') {
    openWalletModal('funding', { skipHistory: true });
    return;
  }
  if (modal === 'manage') {
    openManageModal({ skipHistory: true });
    return;
  }
  if (modal === 'news') {
    openNewsDrawer({ skipHistory: true });
    return;
  }
  if (!$('wallet-modal')?.classList.contains('hidden')) closeWalletModal(true);
  if (!$('manage-modal')?.classList.contains('hidden')) closeManageModal(true);
  if (!$('news-drawer-modal')?.classList.contains('hidden')) closeNewsDrawer(true);
  const tab = getTabFromPath(window.location.pathname);
  switchTab(tab, { skipHistory: true });
});

function showTabSkeleton(tab) {
  if (tab === 'home') {
    setHomeLoading(true);
  } else if (tab === 'markets') {
    if ($('watchlist-container')) $('watchlist-container').innerHTML = renderSkeletonRowsHtml(8);
  } else if (tab === 'trade') {
    $('trade-chart-skeleton')?.classList.remove('hidden');
  } else if (tab === 'portfolio') {
    if ($('positions-list')) $('positions-list').innerHTML = renderSkeletonRowsHtml(7);
  } else if (tab === 'more') {
    if ($('more-content')) $('more-content').innerHTML = renderSkeletonRowsHtml(6);
  }
}

async function switchTab(tab, opts = {}) {
  if (!TAB_TO_ROUTE[tab]) tab = 'home';
  state.activeTab = tab;
  delete document.documentElement.dataset.bootTab;
  if (!opts.skipHistory) {
    const nextPath = TAB_TO_ROUTE[tab];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ tab }, '', nextPath);
    }
  }
  document.title = TAB_TITLES[tab] || 'Aurelia Fx';
  trackEvent('tab_view', { tab });
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  $(`view-${tab}`).classList.add('active');
  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (tab === 'trade') {
    initChartIfNeeded();
    updateTradeHeader();
    updateTradePrices();
    showTabSkeleton('trade');
    loadCandles(state.activeSymbol, state.activeTf);
  } else {
    toggleFullscreenChart(false);
    if (tab === 'markets') {
      showTabSkeleton('markets');
      await loadMarkets();
      renderWatchlist();
    } else if (tab === 'portfolio') {
      showTabSkeleton('portfolio');
      await loadPositions();
      renderPositionsView();
    } else if (tab === 'home') {
      setHomeLoading(true);
      await Promise.allSettled([loadWallet(), loadPositions()]);
      setHomeLoading(false);
      updateAccountMetrics();
      renderHomePortfolioPreview();
      renderTopMovers();
      renderTopStories();
    } else if (tab === 'more') {
      renderMoreGrid();
      showTabSkeleton('more');
      await loadUserExtras();
      renderMoreContent();
    }
  }
  updateFloatingTradeBtn();
}

function jumpToMore(cat, item) {
  state.moreCat = cat;
  state.moreItem = item;
  document.querySelectorAll('#more-cat-pills .pill-white').forEach((p) => {
    p.classList.toggle('active', p.dataset.moreCat === cat);
  });
  switchTab('more');
}

const CLUB_TIERS = [
  { name: 'Bronze', req: '$0', target: 1000000, icon: '/assets/loyalty-program/icons/bronze.webp', statusImg: '/assets/loyalty-program/icons/bronze-status.webp', cash: false, desc: 'Default starting tier ($0 volume)' },
  { name: 'Silver', req: '$1M', target: 10000000, icon: '/assets/loyalty-program/icons/silver.webp', statusImg: '/assets/loyalty-program/icons/silver-status.webp', cash: true, desc: '$1,000,000 Trading Volume' },
  { name: 'Gold', req: '$10M', target: 50000000, icon: '/assets/loyalty-program/icons/gold.webp', statusImg: '/assets/loyalty-program/icons/gold-status.webp', cash: true, desc: '$10,000,000 Trading Volume' },
  { name: 'Platinum', req: '$50M', target: 200000000, icon: '/assets/loyalty-program/icons/platinum.webp', statusImg: '/assets/loyalty-program/icons/platinum-status.webp', cash: true, desc: '$50,000,000 Trading Volume' },
  { name: 'Elite', req: '$200M', target: 200000000, icon: '/assets/loyalty-program/icons/elite.webp', statusImg: '/assets/loyalty-program/icons/elite-status.webp', cash: true, desc: '$200,000,000 Trading Volume' },
];

const CLUB_FAQS = [
  { q: 'How do I join the Aurelia Traders Club?', a: 'Every verified Aurelia Fx client is automatically enrolled in the Aurelia Traders Club at Bronze status upon opening a real trading account.' },
  { q: 'How do I upgrade?', a: 'Your status upgrades automatically as soon as your cumulative closed trading volume reaches the next tier milestone ($1M Silver, $10M Gold, $50M Platinum, $200M Elite).' },
  { q: 'What is AFx worth?', a: 'Aurelia Coins (AFx) can be redeemed anytime for Trading Bonus ($10 per AFx) or withdrawable Cash ($3 per AFx) directly in the Redeem Now tab.' },
  { q: 'When do my AFx expire?', a: 'AFx remain active as long as you place at least one trade every 90 days. Extended account inactivity may cause unused AFx to expire.' },
  { q: 'How do I redeem my AFx?', a: 'Open the Redeem Now tab in Aurelia Traders Club, choose Trading Bonus or Cash, enter the AFx amount, and tap Redeem Now for instant credit.' },
];

function getInitials(name) {
  const parts = String(name || 'Aurelia Trader').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(parts[0] || 'XT').slice(0, 2).toUpperCase();
}

function updateProfileUi() {
  const name = state.user?.fullName || state.user?.name || 'Aurelia Trader';
  const email = state.user?.email || 'demo@xm360.app';
  const club = state.tradersClub;
  const tierIdx = Math.max(0, CLUB_TIERS.findIndex((t) => t.name === club.status));
  const curTier = CLUB_TIERS[tierIdx] || CLUB_TIERS[0];
  const nextTier = CLUB_TIERS[Math.min(tierIdx + 1, CLUB_TIERS.length - 1)] || curTier;
  const pct = Math.max(4, Math.min(100, (club.volume / Math.max(1, club.targetVolume)) * 100));

  if ($('profile-avatar-initials')) $('profile-avatar-initials').textContent = getInitials(name);
  if ($('profile-name')) $('profile-name').textContent = `Hey, ${name}`;
  if ($('profile-email')) $('profile-email').textContent = email;
  if ($('profile-club-level')) $('profile-club-level').textContent = club.status;
  if ($('profile-club-volume')) {
    $('profile-club-volume').textContent = `$${club.volume.toLocaleString()} / $${club.targetVolume.toLocaleString()}`;
  }
  if ($('profile-progress-fill')) $('profile-progress-fill').style.width = `${pct}%`;
  if ($('profile-tier-from-icon')) $('profile-tier-from-icon').src = curTier.icon;
  if ($('profile-tier-to-icon')) $('profile-tier-to-icon').src = nextTier.icon;

  const verifBadge = $('profile-verification-badge');
  if (verifBadge) {
    const kycStatus = String(state.user?.kycStatus || (state.user?.verified === false ? 'UNVERIFIED' : 'VERIFIED')).toUpperCase();
    const isVerified = kycStatus === 'VERIFIED' || kycStatus === 'DEMO';
    const isPending = kycStatus === 'PENDING';
    const isRejected = kycStatus === 'REJECTED';
    verifBadge.textContent = isVerified ? 'Verified' : isPending ? 'Pending' : isRejected ? 'Rejected' : 'Unverified';
    verifBadge.className = `profile-verif-badge ${isVerified ? 'verified' : 'unverified'}`;
  }
}

function syncClubBalanceEverywhere() {
  const valStr = `${state.tradersClub.xmcAvailable.toFixed(2)} AFx`;
  document.querySelectorAll('.traders-club-card .club-balance-val').forEach((el) => {
    el.textContent = valStr;
  });
  updateProfileUi();
}

function openTradersClubModal(tab = 'home') {
  state.tradersClub.activeTab = tab;
  document.querySelectorAll('#traders-club-tabs .club-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.clubTab === tab);
  });
  renderTradersClubTab();
  $('traders-club-modal')?.classList.remove('hidden');
}

function renderTradersClubTab() {
  const host = $('traders-club-body');
  if (!host) return;
  const tab = state.tradersClub.activeTab;
  if (tab === 'home') renderClubHomeTab(host);
  else if (tab === 'dashboard') renderClubDashboardTab(host);
  else if (tab === 'how-it-works') renderClubHowItWorksTab(host);
  else if (tab === 'redeem') renderClubRedeemTab(host);
}

function renderClubHomeTab(host) {
  const club = state.tradersClub;
  const pct = Math.max(4, Math.min(100, (club.volume / Math.max(1, club.targetVolume)) * 100));
  const selectedTier = CLUB_TIERS.find((t) => t.name === club.statusPill) || CLUB_TIERS[0];

  host.innerHTML = `
    <p class="club-intro-text">
      Earn Aurelia Coins (AFx) every time you trade and redeem them for trading bonuses or cash rewards.
    </p>

    <div class="club-balance-hero-card">
      <div class="club-balance-left">
        <img src="./assets/logo/afx-coin.svg" alt="AFx" class="club-coin-lg" />
        <div class="club-balance-meta">
          <span class="club-muted-label">AFx Balance</span>
          <strong class="club-balance-val num">${club.xmcAvailable.toFixed(2)} AFx</strong>
        </div>
      </div>
      <button id="club-home-redeem-btn" class="club-redeem-cta-btn" type="button">Redeem Now</button>
    </div>

    <div class="club-warm-bronze-card">
      <div class="club-warm-top">
        <div>
          <span class="club-muted-label">Your Status</span>
          <div class="club-warm-tier">${club.status}</div>
        </div>
        <img src="/assets/loyalty-program/icons/bronze-status.webp" alt="${club.status}" class="club-warm-badge-img" />
      </div>
      <div class="club-progress-block">
        <div class="club-progress-track-row">
          <img src="/assets/loyalty-program/icons/bronze.webp" alt="Bronze" class="club-tier-icon" />
          <div class="club-progress-bar">
            <div class="club-progress-fill" style="width: ${pct}%;"></div>
          </div>
          <img src="/assets/loyalty-program/icons/silver.webp" alt="Silver" class="club-tier-icon" />
        </div>
        <div class="club-volume-row">
          <span>Trading Volume <strong class="num">$${club.volume.toLocaleString()} / $${club.targetVolume.toLocaleString()}</strong></span>
        </div>
      </div>
    </div>

    <h4 class="club-section-title">Your Aurelia Traders Club Journey</h4>
    <div class="club-journey-row">
      ${CLUB_TIERS.map((t) => `
        <div class="club-journey-card ${t.name === club.status ? 'current' : ''}">
          <img src="${t.icon}" alt="${t.name}" />
          <span class="club-journey-name">${t.name}</span>
          <span class="club-journey-req num">${t.req}</span>
        </div>
      `).join('')}
    </div>

    <h4 class="club-section-title">Aurelia Traders Club Statuses</h4>
    <div class="club-status-pills">
      ${CLUB_TIERS.map((t) => `
        <button class="pill-white ${t.name === club.statusPill ? 'active' : ''}" data-club-tier-pill="${t.name}" type="button">${t.name}</button>
      `).join('')}
    </div>

    <div class="club-status-detail-card">
      <div class="club-status-detail-head">
        <div>
          <strong style="font-size:16px;">${selectedTier.name}</strong>
          <div class="muted" style="font-size:12px;margin-top:2px;">${selectedTier.desc}</div>
        </div>
        <img src="${selectedTier.statusImg}" alt="${selectedTier.name}" />
      </div>
      <div class="club-perk-list">
        <div class="club-perk-row">
          <span>Bonus rewards</span>
          <span class="club-perk-ok">✓ Included</span>
        </div>
        <div class="club-perk-row">
          <span>Cash rewards</span>
          <span class="${selectedTier.cash ? 'club-perk-ok' : 'club-perk-no'}">${selectedTier.cash ? '✓ Included' : 'Unlocks at Silver'}</span>
        </div>
      </div>
    </div>
  `;

  $('club-home-redeem-btn')?.addEventListener('click', () => openTradersClubModal('redeem'));
  host.querySelectorAll('[data-club-tier-pill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradersClub.statusPill = btn.dataset.clubTierPill;
      renderClubHomeTab(host);
    });
  });
}

function renderClubDashboardTab(host) {
  const club = state.tradersClub;
  const totalEarned = club.xmcAvailable + club.xmcRedeemed + club.xmcReserved + club.xmcExpired;
  const denom = Math.max(0.01, totalEarned);
  const r = 64;
  const circ = 2 * Math.PI * r;

  const segments = [
    { label: 'Available', val: club.xmcAvailable, color: '#38bdf8' },
    { label: 'Redeemed', val: club.xmcRedeemed, color: '#10b981' },
    { label: 'Reserved', val: club.xmcReserved, color: '#f59e0b' },
    { label: 'Expired', val: club.xmcExpired, color: '#64748b' },
  ];

  let offset = 0;
  const svgCircles = segments.map((seg) => {
    const len = (seg.val / denom) * circ;
    const dash = `${len.toFixed(2)} ${(circ - len).toFixed(2)}`;
    const circle = `<circle cx="82" cy="82" r="${r}" fill="none" stroke="${seg.color}" stroke-width="16" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
    offset += len;
    return circle;
  }).join('');

  const filteredTx = club.transactions.filter((tx) => club.txFilter === 'all' || tx.type === club.txFilter);

  host.innerHTML = `
    <div class="club-donut-card">
      <div class="club-donut-wrap">
        <svg class="club-donut-svg" viewBox="0 0 164 164">
          <circle cx="82" cy="82" r="${r}" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="16" />
          ${svgCircles}
        </svg>
        <div class="club-donut-center">
          <span>Total Earned</span>
          <strong class="num">${totalEarned.toFixed(2)}</strong>
        </div>
      </div>

      <div class="club-donut-legend">
        ${segments.map((seg) => `
          <div class="club-legend-item">
            <span class="club-legend-left">
              <span class="club-legend-dot" style="background:${seg.color};"></span>
              <span>${seg.label}</span>
            </span>
            <strong class="num">${Number(seg.val.toFixed(2))}</strong>
          </div>
        `).join('')}
      </div>
    </div>

    <h4 class="club-section-title">AFx History &amp; Transaction History</h4>
    <div class="filter-pills-row">
      ${[
        { key: 'redeemed', label: 'Redeemed' },
        { key: 'expired', label: 'Expired' },
        { key: 'earned', label: 'Earned' },
        { key: 'all', label: 'All' },
      ].map((p) => `
        <button class="pill-white ${club.txFilter === p.key ? 'active' : ''}" data-club-tx-filter="${p.key}" type="button">${p.label}</button>
      `).join('')}
    </div>

    <div class="club-tx-list">
      ${filteredTx.length ? filteredTx.map((tx) => `
        <div class="club-tx-row">
          <div>
            <div class="tx-type">${tx.title}</div>
            <div class="tx-sub">${tx.date} • ${tx.type.toUpperCase()}</div>
          </div>
          <strong class="num" style="color:${tx.amount >= 0 ? 'var(--xm-emerald)' : '#f87171'};">
            ${tx.amount >= 0 ? '+' : ''}${tx.amount.toFixed(2)} AFx
          </strong>
        </div>
      `).join('') : '<div class="surface-card muted" style="text-align:center;">No transactions for this filter yet.</div>'}
    </div>
  `;

  host.querySelectorAll('[data-club-tx-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradersClub.txFilter = btn.dataset.clubTxFilter;
      renderClubDashboardTab(host);
    });
  });
}

function renderClubHowItWorksTab(host) {
  const club = state.tradersClub;
  const isFaq = club.howTab === 'faq';

  host.innerHTML = `
    <div class="club-toggle-row">
      <button class="club-toggle-btn ${isFaq ? 'active' : ''}" data-club-how="faq" type="button">FAQ</button>
      <button class="club-toggle-btn ${!isFaq ? 'active' : ''}" data-club-how="calculator" type="button">AFx Calculator</button>
    </div>

    ${isFaq ? `
      <div class="club-faq-list">
        ${CLUB_FAQS.map((item, idx) => {
          const open = club.openFaq === idx;
          return `
            <div class="club-faq-item">
              <button class="club-faq-q" data-faq-idx="${idx}" type="button">
                <span>${item.q}</span>
                <span>${open ? '−' : '+'}</span>
              </button>
              ${open ? `<div class="club-faq-a">${item.a}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <form id="club-calc-form" class="club-calc-card">
        <div class="club-calc-grid">
          <div class="club-calc-field">
            <label for="calc-status">Status</label>
            <select id="calc-status">
              ${CLUB_TIERS.map((t) => `<option value="${t.name}">${t.name}</option>`).join('')}
            </select>
          </div>
          <div class="club-calc-field">
            <label for="calc-acct-type">Account Type</label>
            <select id="calc-acct-type">
              <option value="Micro">Micro</option>
              <option value="Bonus" selected>Bonus</option>
              <option value="Ultra Low Micro">Ultra Low Micro</option>
              <option value="Ultra Low Standard">Ultra Low Standard</option>
            </select>
          </div>
          <div class="club-calc-field">
            <label for="calc-symbol">Symbol</label>
            <select id="calc-symbol">
              <option value="EURUSD">EURUSD</option>
              <option value="XAUUSD" selected>XAUUSD</option>
              <option value="GBPUSD">GBPUSD</option>
              <option value="USDJPY">USDJPY</option>
              <option value="BTCUSD">BTCUSD</option>
            </select>
          </div>
          <div class="club-calc-field">
            <label for="calc-lots">Trade Size (Lots)</label>
            <input id="calc-lots" class="num" type="number" step="0.01" min="0.01" value="1.00" required />
          </div>
          <div class="club-calc-field">
            <label for="calc-balance">Balance ($)</label>
            <input id="calc-balance" class="num" type="number" step="any" min="0" value="1000" />
          </div>
          <div class="club-calc-field">
            <label for="calc-bonus">Bonus Amount ($)</label>
            <input id="calc-bonus" class="num" type="number" step="any" min="0" value="0" />
          </div>
        </div>
        <button class="btn-primary-full" type="submit">Calculate Now</button>
        ${club.calcResult ? `
          <div class="club-calc-result">
            <div>
              <div class="muted" style="font-size:11.5px;">Estimated AFx Earned</div>
              <strong class="num" style="font-size:20px;color:var(--xm-blue);">${club.calcResult.xmc.toFixed(2)} AFx</strong>
            </div>
            <div style="text-align:right;">
              <div class="muted" style="font-size:11.5px;">Bonus / Cash Value</div>
              <strong class="num">$${club.calcResult.bonusUsd.toFixed(2)} / $${club.calcResult.cashUsd.toFixed(2)}</strong>
            </div>
          </div>
        ` : ''}
      </form>
    `}
  `;

  host.querySelectorAll('[data-club-how]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradersClub.howTab = btn.dataset.clubHow;
      renderClubHowItWorksTab(host);
    });
  });

  host.querySelectorAll('[data-faq-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.faqIdx);
      state.tradersClub.openFaq = state.tradersClub.openFaq === idx ? -1 : idx;
      renderClubHowItWorksTab(host);
    });
  });

  $('club-calc-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const statusMult = { Bronze: 1, Silver: 1.25, Gold: 1.5, Platinum: 1.75, Elite: 2 }[$('calc-status').value] || 1;
    const acctMult = { Micro: 0.5, Bonus: 1, 'Ultra Low Micro': 0.35, 'Ultra Low Standard': 0.7 }[$('calc-acct-type').value] || 1;
    const symMult = { EURUSD: 1, XAUUSD: 1.4, GBPUSD: 1.1, USDJPY: 1, BTCUSD: 1.25 }[$('calc-symbol').value] || 1;
    const lots = Math.max(0.01, parseFloat($('calc-lots').value) || 0);
    const bal = Math.max(0, parseFloat($('calc-balance').value) || 0);
    const bonus = Math.max(0, parseFloat($('calc-bonus').value) || 0);
    const equityFactor = bal + bonus > 0 ? bal / (bal + bonus) : 1;
    const xmc = lots * 2.5 * statusMult * acctMult * symMult * Math.max(0.5, equityFactor);
    state.tradersClub.calcResult = {
      xmc,
      bonusUsd: xmc * 10,
      cashUsd: xmc * 3,
    };
    renderClubHowItWorksTab(host);
  });
}

function renderClubRedeemTab(host) {
  const club = state.tradersClub;
  const isBonus = club.redeemType === 'bonus';
  const rate = isBonus ? 10 : 3;

  host.innerHTML = `
    <div class="club-balance-hero-card">
      <div class="club-balance-left">
        <img src="./assets/logo/afx-coin.svg" alt="AFx" class="club-coin-lg" />
        <div class="club-balance-meta">
          <span class="club-muted-label">Available to Redeem</span>
          <strong class="club-balance-val num">${club.xmcAvailable.toFixed(2)} AFx</strong>
        </div>
      </div>
    </div>

    <div class="club-redeem-options">
      <button class="club-redeem-option ${isBonus ? 'active' : ''}" data-redeem-type="bonus" type="button">
        <strong>Trading Bonus</strong>
        <span class="muted" style="font-size:11.5px;">1 AFx = $10 Credit</span>
      </button>
      <button class="club-redeem-option ${!isBonus ? 'active' : ''}" data-redeem-type="cash" type="button">
        <strong>Cash</strong>
        <span class="muted" style="font-size:11.5px;">1 AFx = $3 Balance</span>
      </button>
    </div>

    <form id="club-redeem-form" class="club-calc-card">
      <div class="club-calc-field">
        <label for="club-redeem-amount">AFx Amount to Redeem</label>
        <input id="club-redeem-amount" class="num" type="number" step="0.01" min="0.01" max="${club.xmcAvailable.toFixed(2)}" value="${club.xmcAvailable > 0 ? club.xmcAvailable.toFixed(2) : '0.00'}" required />
      </div>
      <div class="club-redeem-quick-row">
        <button class="club-redeem-quick-btn" data-pct="0.25" type="button">25%</button>
        <button class="club-redeem-quick-btn" data-pct="0.5" type="button">50%</button>
        <button class="club-redeem-quick-btn" data-pct="1" type="button">Max</button>
      </div>
      <div class="club-calc-result">
        <span class="muted" style="font-size:12.5px;">You will receive</span>
        <strong id="club-redeem-preview" class="num" style="font-size:18px;color:var(--xm-emerald);">$${(club.xmcAvailable * rate).toFixed(2)} ${isBonus ? 'Bonus' : 'Cash'}</strong>
      </div>
      <button class="btn-primary-full" type="submit" ${club.xmcAvailable <= 0 ? 'disabled' : ''}>Redeem Now</button>
    </form>
  `;

  host.querySelectorAll('[data-redeem-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradersClub.redeemType = btn.dataset.redeemType;
      renderClubRedeemTab(host);
    });
  });

  const amtInput = $('club-redeem-amount');
  const preview = $('club-redeem-preview');
  const updatePreview = () => {
    const val = Math.max(0, Math.min(club.xmcAvailable, parseFloat(amtInput?.value) || 0));
    if (preview) preview.textContent = `$${(val * rate).toFixed(2)} ${isBonus ? 'Bonus' : 'Cash'}`;
  };
  amtInput?.addEventListener('input', updatePreview);

  host.querySelectorAll('.club-redeem-quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pct = parseFloat(btn.dataset.pct) || 1;
      if (amtInput) amtInput.value = (club.xmcAvailable * pct).toFixed(2);
      updatePreview();
    });
  });

  $('club-redeem-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const amt = parseFloat(amtInput?.value || '0');
    if (!Number.isFinite(amt) || amt <= 0 || amt > club.xmcAvailable + 0.0001) {
      showToast('Enter a valid AFx amount to redeem', 'error');
      return;
    }
    const clamped = Math.min(amt, club.xmcAvailable);
    const usdValue = Number((clamped * rate).toFixed(2));
    club.xmcAvailable = Math.max(0, Number((club.xmcAvailable - clamped).toFixed(2)));
    club.xmcRedeemed = Number((club.xmcRedeemed + clamped).toFixed(2));
    club.transactions.unshift({
      id: `xmc-${Date.now()}`,
      type: 'redeemed',
      title: `Redeemed for $${usdValue.toFixed(2)} ${isBonus ? 'Trading Bonus' : 'Cash'}`,
      date: 'Just now',
      amount: -clamped,
    });

    if (isBonus) {
      state.accountMeta[state.accountMode].credit = Number(((state.accountMeta[state.accountMode].credit || 0) + usdValue).toFixed(2));
    } else {
      const w = state.wallets[state.accountMode];
      w.balance = Number((w.balance + usdValue).toFixed(2));
      w.equity = Number((w.equity + usdValue).toFixed(2));
      w.freeMargin = Number((w.freeMargin + usdValue).toFixed(2));
    }
    updateAccountMetrics();
    syncClubBalanceEverywhere();
    renderClubRedeemTab(host);
    showToast(`Redeemed ${clamped.toFixed(2)} AFx for $${usdValue.toFixed(2)} ${isBonus ? 'Trading Bonus' : 'Cash'}!`, 'success');
  });
}

const SETTINGS_STORAGE_KEY = 'xm_settings_v1';
const DEFAULT_SETTINGS = {
  appearance: 'dark',
  haptics: true,
  language: 'English',
  islamicAccount: false,
  mfa: true,
  biometric: true,
  googleConnected: true,
  notifications: {
    push: true,
    account: true,
    trading: true,
    priceAlerts: true,
    offers: false,
  },
};

function loadSettingsState() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      notifications: { ...DEFAULT_SETTINGS.notifications, ...(parsed.notifications || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

const settingsState = loadSettingsState();
let currentSettingsScreen = 'main';

function saveSettingsState() {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsState));
  } catch {
    // ignore storage quota errors
  }
}

function applyAppearance(mode = settingsState.appearance) {
  const prefersLight = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches;
  const isLight = mode === 'light' || (mode === 'system' && Boolean(prefersLight));
  document.body.classList.toggle('theme-light', isLight);
}

function triggerHaptic(ms = 12) {
  if (settingsState.haptics && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

function settingsChevronHtml() {
  return '<span class="manage-chevron">›</span>';
}

function renderSettingsToggleRow({ id, title, subtitle = '', checked = false, inCard = false, disabled = false }) {
  return `
    <div class="settings-toggle-row${inCard ? ' in-card' : ''}${disabled ? ' is-disabled' : ''}">
      <div class="settings-toggle-label">
        <strong>${title}</strong>
        ${subtitle ? `<span>${subtitle}</span>` : ''}
      </div>
      <label class="xm-switch">
        <input type="checkbox" data-setting-toggle="${id}" ${checked ? 'checked' : ''} />
        <span class="xm-switch-slider"></span>
      </label>
    </div>
  `;
}

function openSettingsModal(screen = 'main') {
  currentSettingsScreen = screen;
  renderSettingsScreen(screen);
  $('settings-modal')?.classList.remove('hidden');
}

function renderSettingsScreen(screen = 'main') {
  currentSettingsScreen = screen;
  const titleEl = $('settings-modal-title');
  const bodyEl = $('settings-modal-body');
  if (!titleEl || !bodyEl) return;

  const titles = {
    main: 'Settings',
    personal: 'Personal Information',
    documents: 'Documents',
    security: 'Security',
    islamic: 'Islamic Account',
    notifications: 'Notifications',
    appearance: 'Appearance',
    haptics: 'Haptics',
    language: 'Language',
  };
  titleEl.textContent = titles[screen] || 'Settings';

  if (screen === 'main') {
    bodyEl.innerHTML = `
      <div class="settings-section-title">Profile</div>
      <div class="manage-settings-card">
        <button class="manage-setting-row" data-settings-nav="personal" type="button">
          <span>Personal Information</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-settings-nav="documents" type="button">
          <span>Documents</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-settings-nav="security" type="button">
          <span>Security</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-settings-nav="islamic" type="button">
          <span>Islamic Account</span>
          <span class="manage-row-right">
            <span class="settings-status-pill ${settingsState.islamicAccount ? '' : 'muted'}">${settingsState.islamicAccount ? 'Enabled' : 'Standard'}</span>
            ${settingsChevronHtml()}
          </span>
        </button>
      </div>

      <div class="settings-section-title">Preferences</div>
      <div class="manage-settings-card">
        <button class="manage-setting-row" data-settings-nav="notifications" type="button">
          <span>Notifications</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-settings-nav="appearance" type="button">
          <span>Appearance</span>
          <span class="manage-row-right">
            <span class="settings-status-pill muted">${settingsState.appearance[0].toUpperCase() + settingsState.appearance.slice(1)}</span>
            ${settingsChevronHtml()}
          </span>
        </button>
        <button class="manage-setting-row" data-settings-nav="haptics" type="button">
          <span>Haptics</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-settings-nav="language" type="button">
          <span>Language</span>
          <span class="manage-row-right">
            <span class="settings-status-pill muted">${settingsState.language}</span>
            ${settingsChevronHtml()}
          </span>
        </button>
      </div>
    `;
  } else if (screen === 'personal') {
    const userName = state.user?.fullName || state.user?.name || 'Aurelia Trader';
    const userEmail = state.user?.email || 'demo@xm360.app';
    bodyEl.innerHTML = `
      <div class="manage-settings-card">
        <button class="manage-setting-row" data-personal-item="Personal Details" type="button">
          <span>Personal Details<span class="settings-row-sub">${userName} · ${userEmail}</span></span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-personal-item="Tax Information" type="button">
          <span>Tax Information<span class="settings-row-sub">TIN verified</span></span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-personal-item="Financial Information" type="button">
          <span>Financial Information<span class="settings-row-sub">Investor profile complete</span></span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-personal-item="Social Profile" type="button">
          <span>Social Profile<span class="settings-row-sub">@${userName.toLowerCase().replace(/\s+/g, '_')}</span></span>
          ${settingsChevronHtml()}
        </button>
      </div>
    `;
  } else if (screen === 'documents') {
    const kycStatus = String(state.user?.kycStatus || 'UNVERIFIED').toUpperCase();
    const isVerified = kycStatus === 'VERIFIED' || kycStatus === 'DEMO';
    bodyEl.innerHTML = `
      <div class="surface-card" style="margin-bottom:12px;">
        <div class="pos-top" style="margin-bottom:8px;">
          <strong style="font-size:13.5px;">Verification Status</strong>
          <span id="kyc-modal-status-pill" class="status-pill ${isVerified ? 'success' : 'pending'}">${kycStatus}</span>
        </div>
        <div class="muted" style="font-size:11.5px;">Submit a government ID or proof of address to verify your account.</div>
      </div>

      <div class="settings-section-title">Upload Documents</div>
      <form id="kyc-upload-form" class="surface-card" style="display:grid;gap:10px;margin-bottom:14px;">
        <label style="display:grid;gap:4px;font-size:12px;">
          <span class="muted">Document Type</span>
          <select id="kyc-doc-type" style="padding:9px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-elevated, #151924);color:inherit;">
            <option value="Passport">Passport</option>
            <option value="National ID">National ID</option>
            <option value="Driver License">Driver's License</option>
            <option value="Proof of Address">Proof of Address</option>
          </select>
        </label>
        <label style="display:grid;gap:4px;font-size:12px;">
          <span class="muted">Document Number / Reference</span>
          <input id="kyc-doc-number" type="text" placeholder="e.g. P12345678" required style="padding:9px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-elevated, #151924);color:inherit;" />
        </label>
        <button id="kyc-upload-submit" class="btn-sm-primary" type="submit">Submit Document</button>
      </form>

      <div class="settings-section-title">Documents History</div>
      <div id="kyc-documents-history" class="card-list" style="margin-bottom:12px;">
        <div class="surface-card muted" style="font-size:12px;">Loading documents...</div>
      </div>

      <div class="settings-info-card">
        <strong>Regulatory &amp; Compliance Note:</strong> All identity and residency documents are encrypted and reviewed under applicable KYC/AML regulations. Keeping your documents up to date ensures uninterrupted deposits, withdrawals, and higher account limits.
      </div>
    `;
    loadKycDocumentsIntoSettings(bodyEl);
  } else if (screen === 'security') {
    bodyEl.innerHTML = `
      <div class="settings-section-title">Account Security</div>
      <div class="manage-settings-card">
        <button class="manage-setting-row" data-security-action="password" type="button">
          <span>Change Profile Password</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-security-action="mfa" type="button">
          <span>Multi-Factor Authentication</span>
          <span class="manage-row-right">
            <span class="settings-status-pill ${settingsState.mfa ? '' : 'muted'}">${settingsState.mfa ? 'Enabled' : 'Off'}</span>
            ${settingsChevronHtml()}
          </span>
        </button>
        <button class="manage-setting-row" data-security-action="biometric" type="button">
          <span>Biometric Login</span>
          <span class="manage-row-right">
            <span class="settings-status-pill ${settingsState.biometric ? '' : 'muted'}">${settingsState.biometric ? 'On' : 'Off'}</span>
            ${settingsChevronHtml()}
          </span>
        </button>
        <button class="manage-setting-row" data-security-action="passcode" type="button">
          <span>Change passcode</span>
          ${settingsChevronHtml()}
        </button>
        <button class="manage-setting-row" data-security-action="devices" type="button">
          <span>Devices</span>
          <span class="manage-row-right">
            <span class="settings-status-pill muted">2 active</span>
            ${settingsChevronHtml()}
          </span>
        </button>
      </div>

      <div class="settings-section-title">Social Accounts</div>
      <div class="manage-settings-card">
        <div class="settings-social-row">
          <div class="settings-social-left">
            <span>Google</span>
            ${settingsState.googleConnected ? '<span class="settings-social-check" aria-label="Connected">✓</span>' : '<span class="settings-status-pill muted">Not linked</span>'}
          </div>
          <button id="settings-google-toggle" class="settings-disconnect-btn${settingsState.googleConnected ? '' : ' connect'}" type="button">
            ${settingsState.googleConnected ? 'Disconnect' : 'Connect'}
          </button>
        </div>
      </div>
    `;
  } else if (screen === 'islamic') {
    bodyEl.innerHTML = `
      ${renderSettingsToggleRow({
        id: 'islamicAccount',
        title: 'Swap-Free Islamic Account',
        subtitle: 'No overnight swap or rollover interest on eligible positions',
        checked: settingsState.islamicAccount,
      })}
      <div class="settings-info-card">
        <strong>Shariah-Compliant Trading:</strong> Enabling Islamic Account mode removes overnight swap charges in accordance with Islamic finance principles across eligible forex, metals, and index instruments.
      </div>
    `;
  } else if (screen === 'notifications') {
    const pushOn = settingsState.notifications.push;
    bodyEl.innerHTML = `
      ${renderSettingsToggleRow({
        id: 'notif-push',
        title: 'Enable push notifications',
        subtitle: 'Receive real-time alerts on your device',
        checked: pushOn,
      })}
      <div class="manage-settings-card">
        ${renderSettingsToggleRow({
          id: 'notif-account',
          title: 'Account',
          subtitle: 'Deposits, withdrawals, and security updates',
          checked: settingsState.notifications.account,
          inCard: true,
          disabled: !pushOn,
        })}
        ${renderSettingsToggleRow({
          id: 'notif-trading',
          title: 'Trading',
          subtitle: 'Order fills, stop-loss/take-profit, and margin alerts',
          checked: settingsState.notifications.trading,
          inCard: true,
          disabled: !pushOn,
        })}
        ${renderSettingsToggleRow({
          id: 'notif-priceAlerts',
          title: 'Price Alerts',
          subtitle: 'Custom watchlist and target price triggers',
          checked: settingsState.notifications.priceAlerts,
          inCard: true,
          disabled: !pushOn,
        })}
        ${renderSettingsToggleRow({
          id: 'notif-offers',
          title: 'Offers & Announcements',
          subtitle: 'Bonuses, competitions, and Aurelia Traders Club promos',
          checked: settingsState.notifications.offers,
          inCard: true,
          disabled: !pushOn,
        })}
      </div>
    `;
  } else if (screen === 'appearance') {
    const modes = [
      { id: 'system', title: 'System', desc: 'Automatically match your device theme' },
      { id: 'dark', title: 'Dark', desc: 'Deep slate interface for low-light trading' },
      { id: 'light', title: 'Light', desc: 'High-contrast daylight appearance' },
    ];
    bodyEl.innerHTML = `
      <div class="appearance-grid">
        ${modes.map((m) => `
          <button class="appearance-radio-card${settingsState.appearance === m.id ? ' active' : ''}" data-appearance-mode="${m.id}" type="button">
            <div class="appearance-radio-meta">
              <strong>${m.title}</strong>
              <span>${m.desc}</span>
            </div>
            <span class="appearance-radio-dot" aria-hidden="true"></span>
          </button>
        `).join('')}
      </div>
    `;
  } else if (screen === 'haptics') {
    bodyEl.innerHTML = `
      ${renderSettingsToggleRow({
        id: 'haptics',
        title: 'Haptic Feedback',
        subtitle: 'Subtle vibration on order execution and controls',
        checked: settingsState.haptics,
      })}
      <div class="settings-info-card">
        <strong>About Haptics:</strong> When enabled, your device provides tactile feedback when placing or closing trades, triggering price alerts, and switching settings.
      </div>
    `;
  } else if (screen === 'language') {
    const langs = ['English', 'Hindi', 'Spanish', 'Arabic'];
    bodyEl.innerHTML = `
      <div class="settings-language-card">
        <label class="settings-language-label" for="settings-language-select">Change Language</label>
        <div class="settings-language-select-wrap">
          <img class="settings-language-flag" src="/assets/flags/GB.svg" alt="Language Flag" />
          <select id="settings-language-select" class="settings-language-select">
            ${langs.map((l) => `<option value="${l}" ${settingsState.language === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
      </div>
    `;
  }

  bindSettingsScreenEvents(bodyEl);
}

async function loadKycDocumentsIntoSettings(bodyEl) {
  const historyEl = bodyEl.querySelector('#kyc-documents-history');
  const statusPill = bodyEl.querySelector('#kyc-modal-status-pill');
  if (!historyEl) return;
  try {
    const res = await api('/api/kyc/documents');
    const kycStatus = String(res.kycStatus || state.user?.kycStatus || 'UNVERIFIED').toUpperCase();
    const isVerified = kycStatus === 'VERIFIED' || kycStatus === 'DEMO';
    if (state.user) {
      state.user.kycStatus = kycStatus;
      updateProfileUi();
    }
    if (statusPill) {
      statusPill.textContent = kycStatus;
      statusPill.className = `status-pill ${isVerified ? 'success' : 'pending'}`;
    }
    const docs = Array.isArray(res.documents) ? res.documents : [];
    if (!docs.length) {
      historyEl.innerHTML = '<div class="surface-card muted" style="font-size:12px;">No documents submitted yet.</div>';
      return;
    }
    historyEl.innerHTML = docs
      .map((d) => {
        const st = String(d.status || 'VERIFIED').toUpperCase();
        const dt = d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '';
        return `
          <div class="surface-card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <strong style="display:block;font-size:13px;">${d.docType}</strong>
              <span class="muted" style="font-size:11.5px;">${d.docNumber}${dt ? ` • ${dt}` : ''}</span>
            </div>
            <span class="status-pill ${st === 'VERIFIED' ? 'success' : st === 'FAILED' ? 'fail' : 'pending'}">${st}</span>
          </div>
        `;
      })
      .join('');
  } catch (err) {
    historyEl.innerHTML = `<div class="surface-card muted" style="font-size:12px;">${err.message || 'Unable to load documents'}</div>`;
  }
}

function bindSettingsScreenEvents(bodyEl) {
  bodyEl.querySelectorAll('[data-settings-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic(10);
      renderSettingsScreen(btn.dataset.settingsNav);
    });
  });

  bodyEl.querySelectorAll('[data-personal-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic(10);
      showToast(`${btn.dataset.personalItem} — Verified`, 'info');
    });
  });

  const kycForm = bodyEl.querySelector('#kyc-upload-form');
  if (kycForm) {
    kycForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const docType = $('kyc-doc-type')?.value?.trim() || 'Passport';
      const docNumber = $('kyc-doc-number')?.value?.trim() || '';
      if (!docNumber) {
        showToast('Please enter a document number', 'error');
        return;
      }
      const submitBtn = $('kyc-upload-submit');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await api('/api/kyc/documents', {
          method: 'POST',
          body: JSON.stringify({ docType, docNumber })
        });
        if (state.user && res.kycStatus) {
          state.user.kycStatus = res.kycStatus;
          updateProfileUi();
        }
        showToast('Document submitted & verified', 'success');
        renderSettingsScreen('documents');
      } catch (err) {
        showToast(err.message || 'Document upload failed', 'error');
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  bodyEl.querySelectorAll('[data-security-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic(10);
      const act = btn.dataset.securityAction;
      if (act === 'mfa') {
        settingsState.mfa = !settingsState.mfa;
        saveSettingsState();
        renderSettingsScreen('security');
        showToast(`Multi-Factor Authentication ${settingsState.mfa ? 'enabled' : 'disabled'}`, 'success');
      } else if (act === 'biometric') {
        settingsState.biometric = !settingsState.biometric;
        saveSettingsState();
        renderSettingsScreen('security');
        showToast(`Biometric Login ${settingsState.biometric ? 'enabled' : 'disabled'}`, 'success');
      } else if (act === 'password') {
        showToast('Password reset link sent to your registered email', 'info');
      } else if (act === 'passcode') {
        showToast('App passcode updated', 'success');
      } else if (act === 'devices') {
        showToast('2 active sessions: Android App & Web Trader', 'info');
      }
    });
  });

  bodyEl.querySelector('#settings-google-toggle')?.addEventListener('click', () => {
    triggerHaptic(12);
    settingsState.googleConnected = !settingsState.googleConnected;
    saveSettingsState();
    renderSettingsScreen('security');
    showToast(
      settingsState.googleConnected ? 'Google account connected' : 'Google account disconnected',
      'info',
    );
  });

  bodyEl.querySelectorAll('[data-setting-toggle]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.settingToggle;
      if (key === 'islamicAccount') {
        settingsState.islamicAccount = input.checked;
        saveSettingsState();
        showToast(`Islamic Account ${input.checked ? 'enabled' : 'disabled'}`, 'success');
      } else if (key === 'haptics') {
        settingsState.haptics = input.checked;
        saveSettingsState();
        if (input.checked) triggerHaptic(18);
        showToast(`Haptic feedback ${input.checked ? 'enabled' : 'disabled'}`, 'info');
      } else if (key.startsWith('notif-')) {
        const subKey = key.replace('notif-', '');
        settingsState.notifications[subKey] = input.checked;
        saveSettingsState();
        if (subKey === 'push') renderSettingsScreen('notifications');
        showToast('Notification preferences saved', 'success');
      }
      if (key !== 'haptics') triggerHaptic(10);
    });
  });

  bodyEl.querySelectorAll('[data-appearance-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.appearanceMode;
      settingsState.appearance = mode;
      saveSettingsState();
      applyAppearance(mode);
      renderSettingsScreen('appearance');
      triggerHaptic(12);
      showToast(`Appearance set to ${mode[0].toUpperCase() + mode.slice(1)}`, 'success');
    });
  });

  bodyEl.querySelector('#settings-language-select')?.addEventListener('change', (e) => {
    settingsState.language = e.target.value;
    saveSettingsState();
    triggerHaptic(10);
    showToast(`Language changed to ${settingsState.language}`, 'success');
  });
}

function closeAllModals() {
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
}

function bindEvents() {
  // Auth
  $('btn-demo-auth').addEventListener('click', loginDemo);
  $('auth-form').addEventListener('submit', submitAuthForm);
  $('btn-forgot-password')?.addEventListener('click', async () => {
    const email = $('auth-email')?.value.trim() || window.prompt('Enter your registered email:');
    if (!email || !email.includes('@')) return showToast('Enter a valid email address', 'error');
    try {
      const res = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showToast(res.message || 'Password reset link sent to your email', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to send reset link', 'error');
    }
  });
  const urlResetToken = new URLSearchParams(window.location.search).get('resetToken');
  if (urlResetToken) {
    setTimeout(async () => {
      const nextPw = window.prompt('Enter your new password (min 6 characters):');
      if (!nextPw || nextPw.length < 6) return;
      try {
        const res = await api('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: urlResetToken, newPassword: nextPw }),
        });
        showToast(res.message || 'Password reset successful!', 'success');
        window.history.replaceState({}, '', window.location.pathname);
      } catch (err) {
        showToast(err.message || 'Reset failed', 'error');
      }
    }, 300);
  }
  document.querySelectorAll('.auth-tab').forEach((btn) => {
    btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
  });
  $('btn-logout').addEventListener('click', logout);

  // Account switch & Balance toggle
  $('hero-account-switch')?.addEventListener('click', openAccountSheetModal);
  $('hero-acct-pill')?.addEventListener('click', openAccountSheetModal);
  document.querySelectorAll('.js-switch-account').forEach((btn) => btn.addEventListener('click', openAccountSheetModal));
function openCreateAccountWizard(defaultType = 'live') {
  const modal = $('create-account-modal');
  const body = $('create-acct-body');
  const footer = $('create-acct-footer');
  const progress = $('create-acct-progress');
  if (!modal || !body || !footer) return;

  let step = 1;
  let selectedType = defaultType === 'demo' ? 'demo' : 'live';

  const renderStep1 = () => {
    if (progress) progress.style.width = '35%';
    body.innerHTML = `
      <h2 class="manage-sub-title" style="margin-top:8px;">Create Trading Account</h2>
      <div class="create-acct-cards">
        <button type="button" class="create-acct-card ${selectedType === 'live' ? 'selected' : ''}" data-ca-type="live">
          <div class="create-acct-card-top">
            <span class="create-acct-type-title real">Real</span>
            <span class="create-acct-pill real">Live Trading</span>
          </div>
          <div class="create-acct-card-desc">Trade with real money and gain full access.</div>
        </button>
        <button type="button" class="create-acct-card ${selectedType === 'demo' ? 'selected' : ''}" data-ca-type="demo">
          <div class="create-acct-card-top">
            <span class="create-acct-type-title demo">Demo</span>
            <span class="create-acct-pill demo">Practice Mode</span>
          </div>
          <div class="create-acct-card-desc">Practice trading with virtual funds and test your trading strategies.</div>
        </button>
      </div>
    `;
    footer.innerHTML = `<button type="button" id="create-acct-continue" class="manage-sub-cta">Continue</button>`;

    body.querySelectorAll('[data-ca-type]').forEach((card) => {
      card.addEventListener('click', () => {
        selectedType = card.dataset.caType;
        renderStep1();
      });
    });
    $('create-acct-continue')?.addEventListener('click', () => {
      step = 2;
      renderStep2();
    });
  };

  const renderStep2 = () => {
    if (progress) progress.style.width = '100%';
    body.innerHTML = `
      <h2 class="manage-sub-title" style="margin-top:8px;">Configure ${selectedType === 'live' ? 'Real' : 'Demo'} MT5 Account</h2>
      <p class="manage-sub-desc">Choose your MetaTrader 5 account specifications. You can create multiple accounts for internal transfers.</p>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Account Type</span>
          <select id="ca-tier" class="xm-field-select">
            <option value="Ultra Low">Ultra Low</option>
            <option value="Standard">Standard</option>
            <option value="Zero">Zero</option>
            <option value="Shares">Shares</option>
          </select>
        </div>
      </div>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Leverage</span>
          <select id="ca-leverage" class="xm-field-select num">
            <option value="500">500:1</option>
            <option value="1000">1000:1</option>
            <option value="200">200:1</option>
            <option value="100">100:1</option>
          </select>
        </div>
      </div>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Currency</span>
          <select id="ca-currency" class="xm-field-select">
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
      </div>
      <div class="xm-field-box">
        <div class="xm-field-col">
          <span class="xm-field-label">Account Nickname (Optional)</span>
          <input id="ca-name" class="xm-field-input" type="text" maxlength="32" placeholder="${selectedType === 'live' ? 'e.g. Scalp Live' : 'e.g. Practice 10k'}" />
        </div>
      </div>
    `;
    footer.innerHTML = `
      <div style="display:flex;gap:10px;">
        <button type="button" id="ca-back-step" class="manage-sub-cta" style="flex:0.45;background:transparent;color:var(--text-primary);">Back</button>
        <button type="button" id="ca-submit-create" class="manage-sub-cta" style="flex:1;">Create Account</button>
      </div>
    `;
    $('ca-back-step')?.addEventListener('click', () => {
      step = 1;
      renderStep1();
    });
    $('ca-submit-create')?.addEventListener('click', async () => {
      const btn = $('ca-submit-create');
      btn.disabled = true;
      try {
        const res = await api('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({
            accountType: selectedType,
            tier: $('ca-tier')?.value || 'Ultra Low',
            leverage: Number($('ca-leverage')?.value) || 500,
            currency: $('ca-currency')?.value || 'USD',
            name: $('ca-name')?.value.trim() || undefined,
          }),
        });
        if (res.account) {
          state.accountsList = [...(state.accountsList || []), res.account];
          modal.classList.add('hidden');
          await activateTradingAccount(res.account.id);
          showToast(`New ${selectedType === 'live' ? 'Real' : 'Demo'} MT5 #${res.account.accountNumber} created!`, 'success');
        }
      } catch (err) {
        showToast(err.message || 'Could not create account', 'error');
        btn.disabled = false;
      }
    });
  };

  renderStep1();
  modal.classList.remove('hidden');
}

  $('btn-switch-acct-modal')?.addEventListener('click', () => {
    $('profile-modal')?.classList.add('hidden');
    openAccountSheetModal();
  });
  $('account-sheet-close')?.addEventListener('click', closeAccountSheetModal);
  $('account-sheet-modal')?.addEventListener('click', (e) => {
    if (e.target === $('account-sheet-modal')) closeAccountSheetModal();
  });
  $('account-sheet-create-btn')?.addEventListener('click', () => {
    closeAccountSheetModal();
    openCreateAccountWizard(state.accountMode);
  });
  $('hero-plus-btn')?.addEventListener('click', () => openCreateAccountWizard(state.accountMode));

  $('btn-toggle-balance').addEventListener('click', () => {
    state.hideBalance = !state.hideBalance;
    $('eye-icon-open').classList.toggle('hidden', state.hideBalance);
    $('eye-icon-closed').classList.toggle('hidden', !state.hideBalance);
    updateAccountMetrics();
  });

  // Home CTA & Quick Actions
  $('home-btn-manage').addEventListener('click', openManageModal);
  $('home-btn-deposit').addEventListener('click', () => {
    if (state.accountMode === 'live') {
      openWalletModal('deposit');
      return;
    }
    openManageModal();
    const form = $('manage-demo-balance-form');
    if (form) {
      form.classList.remove('hidden');
      $('manage-demo-amount')?.focus();
    }
  });
  $('home-portfolio-link').addEventListener('click', () => switchTab('portfolio'));

  document.querySelectorAll('[data-more-jump]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const [cat, item] = el.dataset.moreJump.split(':');
      if (item === 'club') {
        e.stopPropagation();
        openTradersClubModal('home');
        return;
      }
      jumpToMore(cat, item);
    });
  });

  // Aurelia Traders Club modal navigation & tabs
  $('traders-club-back')?.addEventListener('click', () => $('traders-club-modal')?.classList.add('hidden'));
  document.querySelectorAll('#traders-club-tabs .club-tab').forEach((btn) => {
    btn.addEventListener('click', () => openTradersClubModal(btn.dataset.clubTab));
  });

  // My Profile actions
  $('profile-level-card')?.addEventListener('click', () => {
    $('profile-modal')?.classList.add('hidden');
    openTradersClubModal('home');
  });
  $('profile-support-btn')?.addEventListener('click', () => {
    $('profile-modal')?.classList.add('hidden');
    jumpToMore('education', 'ai');
  });
  document.querySelectorAll('[data-profile-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.profileAction;
      if (action === 'settings') {
        $('profile-modal')?.classList.add('hidden');
        openSettingsModal('main');
      } else if (action === 'legal') {
        showToast('Aurelia Fx Terms, Privacy Policy & Risk Disclosure', 'info');
      } else if (action === 'support') {
        $('profile-modal')?.classList.add('hidden');
        jumpToMore('education', 'ai');
      }
    });
  });
  $('profile-feedback-pill')?.addEventListener('click', () => {
    showToast('Thanks! Feedback & feature suggestions are always welcome.', 'success');
  });

  // Topbar icon buttons
  document.querySelectorAll('.js-open-wallet').forEach((btn) => btn.addEventListener('click', () => openWalletModal('funding')));
  document.querySelectorAll('.js-open-profile').forEach((btn) => btn.addEventListener('click', () => {
    updateProfileUi();
    $('profile-modal').classList.remove('hidden');
  }));
  document.querySelectorAll('.js-open-notifs').forEach((btn) => btn.addEventListener('click', openNotificationsModal));

  // Bottom Nav
  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Markets search & category
  $('btn-toggle-market-search').addEventListener('click', () => {
    $('market-search-wrap').classList.toggle('hidden');
    if (!$('market-search-wrap').classList.contains('hidden')) $('market-search').focus();
  });
  $('market-search').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderWatchlist();
  });
  document.querySelectorAll('#market-category-pills .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCat = btn.dataset.cat;
      document.querySelectorAll('#market-category-pills .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      renderWatchlist();
    });
  });

  // Trade controls
  $('btn-open-symbol-picker').addEventListener('click', openSymbolPicker);
  $('btn-toggle-draw-rail')?.addEventListener('click', openSymbolPicker);
  $('btn-fullscreen-chart').addEventListener('click', () => toggleFullscreenChart());
  $('btn-exit-fullscreen-chart')?.addEventListener('click', () => toggleFullscreenChart(false));
  $('fs-btn-sell')?.addEventListener('click', () => placeMarketOrder('SELL'));
  $('fs-btn-buy')?.addEventListener('click', () => placeMarketOrder('BUY'));
  $('btn-trade-ai-sparkle').addEventListener('click', runTradeAiOverview);
  $('ai-overview-card').addEventListener('click', runTradeAiOverview);

  document.querySelectorAll('#trade-detail-tabs .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradeDetailTab = btn.dataset.tradeTab;
      document.querySelectorAll('#trade-detail-tabs .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      renderTradeDetails();
    });
  });

  document.querySelectorAll('#trade-na-tabs .underlined-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradeNaTab = btn.dataset.naTab;
      document.querySelectorAll('#trade-na-tabs .underlined-tab').forEach((t) => t.classList.toggle('active', t === btn));
      renderTradeNewsAnalysis();
    });
  });

  $('btn-trade-back-top')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  window.addEventListener('scroll', updateFloatingTradeBtn, { passive: true });

  document.querySelectorAll('#tf-pills .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTf = btn.dataset.tf;
      document.querySelectorAll('#tf-pills .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      updateTradeHeader();
      loadCandles(state.activeSymbol, state.activeTf);
    });
  });

  $('order-ticket-modal')?.addEventListener('click', (e) => {
    if (e.target === $('order-ticket-modal')) $('order-ticket-modal').classList.add('hidden');
  });

  $('btn-sell').addEventListener('click', () => placeMarketOrder('SELL'));
  $('btn-buy').addEventListener('click', () => placeMarketOrder('BUY'));

  // Portfolio subtabs
  document.querySelectorAll('#positions-subtabs .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.posTab = btn.dataset.posTab;
      document.querySelectorAll('#positions-subtabs .pill-white').forEach((b) => b.classList.toggle('active', b === btn));
      renderPositionsView();
    });
  });

  // More category pills & promos
  document.querySelectorAll('#more-cat-pills .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.moreCat = btn.dataset.moreCat;
      const first = MORE_CATALOG[state.moreCat]?.[0];
      if (first && state.moreCat !== 'funding') state.moreItem = first.key;
      document.querySelectorAll('#more-cat-pills .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      renderMoreGrid();
      renderMoreContent();
    });
  });
  document.querySelectorAll('[data-more-select]').forEach((el) => {
    el.addEventListener('click', () => {
      const [cat, item] = el.dataset.moreSelect.split(':');
      jumpToMore(cat, item);
    });
  });

  // Wallet modal & forms
  document.querySelectorAll('#wallet-subtabs .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.walletTab;
      state.walletScreen = tab === 'transfer' ? 'form' : 'methods';
      setWalletTab(tab);
    });
  });
  $('wallet-back-btn')?.addEventListener('click', () => {
    if (state.walletScreen === 'form' && state.walletTab !== 'transfer') {
      state.walletScreen = 'methods';
      setWalletTab(state.walletTab);
    } else {
      state.walletScreen = 'funding';
      updateWalletScreenVisibility();
    }
  });
  document.querySelectorAll('#wallet-funding-view [data-funding-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.fundingAction;
      if (action === 'deposit' || action === 'withdraw') {
        state.walletScreen = 'methods';
        setWalletTab(action);
      } else if (action === 'transfer') {
        state.walletScreen = 'form';
        setWalletTab('transfer');
      } else if (action === 'history') {
        state.walletScreen = 'form';
        setWalletTab('deposit');
        setTimeout(() => $('wallet-history-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      } else if (action === 'local-depositor') {
        showToast('Local Depositor directory coming soon', 'info');
      }
    });
  });
  $('wallet-selected-method-banner')?.addEventListener('click', () => {
    state.walletScreen = 'methods';
    setWalletTab(state.walletTab);
  });
  $('wallet-action-form').addEventListener('submit', submitWalletAction);
  $('wallet-amount')?.addEventListener('input', updateWithdrawFormState);
  $('withdraw-declaration-check')?.addEventListener('change', updateWithdrawFormState);
  $('wallet-method')?.addEventListener('change', () => {
    if (state.walletTab === 'deposit') {
      state.walletSelectedMethod = $('wallet-method').value;
      updateWalletScreenVisibility();
    } else {
      updateWithdrawFormState();
    }
  });
  $('btn-what-is-ifsc')?.addEventListener('click', () => {
    showToast('IFSC is an 11-character alphanumeric code (e.g. BARB0XXXXXX) identifying your bank branch in India.', 'info');
  });
  $('btn-withdraw-important-info')?.addEventListener('click', () => {
    showToast('Minimum withdrawal is 15 USD. Requests are processed within 1–24 hours with 0% Aurelia fee.', 'info');
  });
  $('btn-refresh-wallet').addEventListener('click', async () => {
    await Promise.all([loadWallet(), loadTransactions()]);
    updateAccountMetrics();
    renderWalletView();
    showToast('Wallet refreshed', 'info');
  });

  // Manage modal controls
  $('manage-modal-close')?.addEventListener('click', () => closeManageModal(false));
  $('manage-acct-switcher')?.addEventListener('click', openAccountSheetModal);
  $('manage-copy-id')?.addEventListener('click', async () => {
    const meta = state.accountMeta[state.accountMode] || state.accountMeta.demo;
    try {
      await navigator.clipboard?.writeText(meta.id);
    } catch {
      // clipboard API may be unavailable in insecure contexts
    }
    showToast(`Copied #${meta.id}`, 'info');
  });
  $('manage-demo-balance-form')?.addEventListener('submit', submitDemoBalance);
  document.querySelectorAll('.js-demo-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('manage-demo-amount').value = btn.dataset.amt;
    });
  });
  document.querySelectorAll('.manage-setting-row').forEach((row) => {
    row.addEventListener('click', () => handleManageSetting(row.dataset.manageSetting));
  });
  $('manage-fab-add')?.addEventListener('click', () => {
    $('manage-modal')?.classList.add('hidden');
    openCreateAccountWizard(state.accountMode);
  });

  // Top Movers & Top Stories / News Drawer
  document.querySelectorAll('#top-movers-pills .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.topMoversTab = btn.dataset.moverTab;
      document.querySelectorAll('#top-movers-pills .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      renderTopMovers();
    });
  });
  $('home-news-see-all').addEventListener('click', () => openNewsDrawer());
  $('home-keep-reading-btn').addEventListener('click', () => openNewsDrawer());
  $('news-drawer-close').addEventListener('click', () => closeNewsDrawer(false));
  document.querySelectorAll('#news-drawer-pills .pill-white').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.newsFilter = btn.dataset.newsCat;
      document.querySelectorAll('#news-drawer-pills .pill-white').forEach((p) => p.classList.toggle('active', p === btn));
      renderNewsDrawer();
    });
  });

  // Modal close buttons & backdrop clicks
  $('create-acct-close')?.addEventListener('click', () => $('create-account-modal')?.classList.add('hidden'));
  $('manage-sub-back')?.addEventListener('click', () => $('manage-sub-modal')?.classList.add('hidden'));
  $('manage-sub-close')?.addEventListener('click', () => {
    $('manage-sub-modal')?.classList.add('hidden');
    $('manage-modal')?.classList.add('hidden');
  });
  $('mt5-creds-close')?.addEventListener('click', () => $('mt5-creds-modal')?.classList.add('hidden'));
  $('wallet-modal-close').addEventListener('click', () => closeWalletModal(false));
  $('symbol-picker-close').addEventListener('click', () => $('symbol-picker-modal').classList.add('hidden'));
  $('sltp-modal-close').addEventListener('click', () => $('sltp-modal').classList.add('hidden'));
  $('sltp-form').addEventListener('submit', saveSltp);
  $('profile-modal-close').addEventListener('click', () => $('profile-modal').classList.add('hidden'));
  $('settings-modal-close')?.addEventListener('click', () => $('settings-modal')?.classList.add('hidden'));
  $('settings-modal-back')?.addEventListener('click', () => {
    triggerHaptic(8);
    if (currentSettingsScreen !== 'main') {
      renderSettingsScreen('main');
    } else {
      $('settings-modal')?.classList.add('hidden');
      $('profile-modal')?.classList.remove('hidden');
    }
  });
  window.matchMedia?.('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (settingsState.appearance === 'system') applyAppearance('system');
  });
  $('notifs-modal-close').addEventListener('click', () => $('notifs-modal').classList.add('hidden'));

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        if (backdrop.id === 'wallet-modal') closeWalletModal(false);
        else if (backdrop.id === 'manage-modal') closeManageModal(false);
        else if (backdrop.id === 'news-drawer-modal') closeNewsDrawer(false);
        else backdrop.classList.add('hidden');
      }
    });
  });
}

async function init() {
  applyAppearance(settingsState.appearance);
  bindEvents();
  const bootModal = getModalFromPath(window.location.pathname);
  const initialTab = getTabFromPath(window.location.pathname);
  state.activeTab = initialTab;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  $(`view-${initialTab}`)?.classList.add('active');
  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === initialTab);
  });
  delete document.documentElement.dataset.bootTab;
  delete document.documentElement.dataset.bootModal;
  document.title = bootModal
    ? `Aurelia Fx — ${bootModal.charAt(0).toUpperCase() + bootModal.slice(1)}`
    : (TAB_TITLES[initialTab] || 'Aurelia Fx');

  if (state.token) {
    showApp();
    showTabSkeleton(initialTab);
    if (bootModal === 'funding') openWalletModal('funding', { skipHistory: true });
    else if (bootModal === 'manage') openManageModal({ skipHistory: true });
    else if (bootModal === 'news') openNewsDrawer({ skipHistory: true });
    try {
      const me = await api('/api/auth/me');
      state.user = me.user || me;
      if (state.user.activeAccount) {
        state.accountMode = state.user.activeAccount;
        localStorage.setItem('xm_account_mode', state.accountMode);
      }
      updateProfileUi();
      await bootstrapData();
      if (initialTab !== 'home') {
        await switchTab(initialTab, { skipHistory: true });
      } else if (!bootModal && (window.location.pathname === '/' || window.location.pathname === '')) {
        window.history.replaceState({ tab: 'home' }, '', '/home');
      }
      connectWebSocket();
      return;
    } catch (err) {
      localStorage.removeItem('xm_token');
      state.token = '';
      showAuth();
      if (err?.message && err.message.toLowerCase().includes('frozen')) {
        if ($('auth-error')) {
          $('auth-error').textContent = err.message;
          $('auth-error').classList.remove('hidden');
        }
        showToast(err.message, 'error');
      }
      return;
    }
  }
  showAuth();
}

init();
