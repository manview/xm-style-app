# DESIGN.md — XM-Style Trading Platform Architecture & UI Blueprint

> Designed by analyzing the full module structure, UI tokens, and API patterns of **XM 360** (`host`, `funding`, `socialtrading`, `competitions`, `research`, `ai`, `tap`).

---

## 1. High-Level System Architecture

```text
+-------------------------------------------------------------------+
| 1. CLIENT SHELL (Mobile-First PWA / Hybrid WebView App)           |
|    • Bottom Tab Navigation: Markets | Trade | Wallet | More       |
|    • Secure JWT Auth + Biometric/PIN Lock (Optional)              |
|    • Multi-language i18n & Responsive Layout (360px -> Desktop)   |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| 2. MODULAR FEATURE MODULES (7 Core Modules)                       |
|    • host/          -> App Shell, Auth, Watchlist, Settings       |
|    • trade/         -> Interactive Chart + Buy/Sell Order Ticket  |
|    • tap/           -> Quick 1-Tap Trading Mode                   |
|    • funding/       -> Wallet, Deposit, Withdraw, Transfers       |
|    • socialtrading/ -> Copy Trading & Strategy Leaders            |
|    • competitions/  -> Trading Contests & Live Leaderboards       |
|    • research/      -> Market News, Economic Calendar, Analytics  |
|    • ai/            -> AI Market Assistant & Trade Insights       |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| 3. CHARTING & EXECUTION LAYER                                     |
|    • Canvas Candlestick Chart + Drawing Tools + Indicators        |
|    • Datafeed Adapter: Historical Candles + Live WebSocket Ticks  |
|    • Broker Adapter: Market/Limit Orders, SL/TP, Live P&L         |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| 4. BACKEND SERVER (Node.js / Fastify or Express + SQLite/Postgres)|
|    • REST API: Auth, Markets, Candles, Orders, Wallets/Funds      |
|    • WebSocket Gateway (/ws): Real-time Bid/Ask & Candle Ticks    |
|    • External Feed Connector: Crypto/Forex/Metals Price Stream    |
+-------------------------------------------------------------------+
```

---

## 2. Visual Design System & Tokens

Modeled directly on XM 360's dark trading UI tokens:

### Color Palette
| Token | Hex | Usage |
|---|---|---|
| `--bg-primary` | `#0f172a` | Main app background, topbar, bottom navigation |
| `--bg-surface` | `#161e2e` | Cards, watchlist rows, order panels |
| `--bg-elevated` | `#20252c` | Modals, bottom sheets, dropdowns |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Hairline dividers & card borders |
| `--color-primary` | `#0054e9` | Primary CTA buttons, active tabs, links |
| `--color-tertiary` | `#6030ff` | AI assistant / premium highlights |
| `--color-buy` | `#2dd55b` | Buy buttons, bullish candles, positive P&L |
| `--color-sell` | `#c5000f` | Sell buttons, bearish candles, negative P&L |
| `--color-warning` | `#ffc409` | Margin alerts, pending status badges |
| `--text-primary` | `#f8fafc` | Headings, prices, active labels |
| `--text-muted` | `#94a3b8` | Secondary labels, timestamps, spreads |

### Typography
- **UI Font:** `Inter` (Weights: `400`, `500`, `600`, `700`)
- **Prices & Numbers:** `font-variant-numeric: tabular-nums` (prevents jitter on live tick updates)
- **Border Radii:** `8px` (inputs/buttons), `12px` (cards), `16px` (bottom sheets), `9999px` (pills/badges)

---

## 3. Frontend Module Structure

```text
src/
├── app/
│   ├── shell/                 # Header (Account Balance, Equity, Margin), Bottom Nav
│   ├── auth/                  # Login, Register, Session Guard
│   └── router.ts              # Lazy-loaded routes per module
├── modules/
│   ├── markets/               # Watchlist (Forex, Gold, Crypto, Indices) + Live Spreads
│   ├── trade/                 # Fullscreen Chart + Drawing Tools + Buy/Sell Order Sheet
│   ├── tap/                   # Quick 1-Tap Order Execution (Lot size + Buy/Sell)
│   ├── positions/             # Open Positions, Pending Orders, Closed History, Live P&L
│   ├── funding/               # Deposit, Withdraw, Internal Transfer, Transaction History
│   ├── socialtrading/         # Top Traders List, Win-rate, Copy Allocation
│   ├── competitions/          # Active Contests, Rank, Prize Pool
│   ├── research/              # Live News Feed + Economic Calendar
│   └── ai/                    # AI Chat Assistant for Chart/Market Summary
└── shared/
    ├── ws-client.ts           # Auto-reconnecting WebSocket price subscriber
    ├── api-client.ts          # Typed REST wrapper with JWT refresh
    └── components/            # Pill tabs, Bottom Sheet, Price Ticker, Toast
```

---

## 4. Backend API & WebSocket Specification

### A. Auth & Profile
- `POST /api/auth/register` — Create user + initialize default demo/live wallet
- `POST /api/auth/login` — Verify credentials, issue JWT access + refresh token
- `GET /api/auth/me` — Current user profile & account summary

### B. Market Data & Charting
- `GET /api/markets` — List instruments (`XAUUSD`, `EURUSD`, `BTCUSDT`, etc.) with spread, digits, min/max lot
- `GET /api/candles?symbol=XAUUSD&tf=15m&from=...&to=...` — Historical OHLCV bars
- `WS /ws` — Real-time stream:
  - Subscribe: `{ "type": "subscribe", "symbols": ["XAUUSD", "EURUSD"] }`
  - Tick push: `{ "type": "tick", "symbol": "XAUUSD", "bid": 2685.40, "ask": 2685.65, "ts": 1733472000 }`

### C. Trading & Positions (Broker API)
- `POST /api/orders` — Place Market or Limit/Stop order (`symbol`, `side`, `lots`, `sl`, `tp`)
- `PATCH /api/orders/:id` — Modify SL/TP or pending price
- `DELETE /api/orders/:id` — Cancel pending order
- `GET /api/positions` — Open positions with real-time unrealized P&L
- `POST /api/positions/:id/close` — Close position at market price

### D. Funding & Wallets (Modeled on `/pubapi/funds`)
- `GET /api/funds/v1/wallets` — Balance, Equity, Free Margin, Margin Level
- `POST /api/funds/v1/deposits` — Create deposit request (`method`, `amount`, `currency`) + callback status (`Success` / `Fail` / `Pending`)
- `POST /api/funds/v1/withdrawals` — Submit withdrawal request with balance lock
- `POST /api/funds/v1/transfer` — Internal transfer between Wallet <-> Trading Account
- `GET /api/funds/v1/history` — Unified deposit/withdrawal/transfer ledger

---

## 5. Database Schema (SQLite / PostgreSQL)

- **`users`**: `id`, `email`, `password_hash`, `full_name`, `kyc_status`, `created_at`
- **`wallets`**: `id`, `user_id`, `currency`, `balance`, `locked_margin`, `account_type` (`demo` | `live`)
- **`orders`**: `id`, `user_id`, `symbol`, `side` (`BUY` | `SELL`), `order_type`, `lots`, `entry_price`, `sl`, `tp`, `status`, `created_at`
- **`positions`**: `id`, `user_id`, `order_id`, `symbol`, `side`, `lots`, `open_price`, `close_price`, `sl`, `tp`, `realized_pnl`, `status` (`OPEN` | `CLOSED`), `opened_at`, `closed_at`
- **`transactions`**: `id`, `user_id`, `wallet_id`, `type` (`DEPOSIT` | `WITHDRAWAL` | `TRANSFER`), `method`, `amount`, `status`, `reference_id`, `created_at`

---

## 6. Build & Rollout Plan

- **Phase 1 (Core Foundation):** Backend server + SQLite DB + Auth + Wallets + Live WebSocket price feed
- **Phase 2 (Trading Terminal):** Watchlist (`markets/`) + Chart (`trade/`) + Buy/Sell Order Ticket + Live P&L Positions
- **Phase 3 (Funding & History):** Deposit / Withdraw / Internal Transfer + Transaction Ledger
- **Phase 4 (Extended Modules):** 1-Tap Trade (`tap/`), Social Copy Trading (`socialtrading/`), Competitions (`competitions/`), Research (`research/`), AI Assistant (`ai/`)
