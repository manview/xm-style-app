# XM-Style Multi-Asset Trading Terminal (`xm-style-app`)

A mobile-first multi-asset trading web application modeled on the XM 360 architecture (`host`, `markets`, `trade`, `portfolio`, `funding`, `socialtrading`, `competitions`, `research`, `ai`, `tap`).

## Architecture
- **`server.mjs`**: Node.js HTTP + WebSocket (`/ws`) backend on `127.0.0.1:5173` with JSON persistence (`data/db.json`), `scrypt` password hashing, HMAC tokens, Binance live WebSocket (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `PAXGUSDT` -> `XAUUSD`, `EURUSDT` -> `EURUSD`), margin/PnL engine, and `/api/funds/v1/*` wallet APIs.
- **`public/chart.js`**: `lightweight-charts` v5 candlestick + volume engine with SVG drawing overlay (`trend`, `hline`, `fib`, `rect`) and open-position / SL / TP price lines.
- **`public/index.html`, `public/styles.css`, `public/app.js`**: Mobile-first 5-tab UI (`Home`, `Markets`, `Trade`, `Portfolio`, `More`) with real XM assets (`public/assets/`), skeleton loading, Traders Club, Top Movers, Insights/Events/News, and Fullscreen Chart mode.
- **`public/manifest.webmanifest`**: Installable PWA manifest.

## Run
```bash
npm install
node server.mjs
# Open http://127.0.0.1:5173
```
