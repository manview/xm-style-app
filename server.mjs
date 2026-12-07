import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, getDb } from './server/db.mjs';
import { authenticateRequest, handleAuthRoutes } from './server/auth.mjs';
import { setupWebSocket, handleMarketRoutes, loadCustomFeedsFromDb } from './server/markets.mjs';
import { evaluatePositionTriggers, handleTradingRoutes } from './server/routes/trading.mjs';
import { handleFundsRoutes } from './server/routes/funds.mjs';
import { handleModuleRoutes } from './server/routes/modules.mjs';
import { handleAccountRoutes } from './server/routes/accounts.mjs';
import { handleAdminRoutes } from './server/routes/admin.mjs';
import { handleSeoRoutes } from './server/routes/seo.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnv(path.join(__dirname, '.env'));
initDb();
loadCustomFeedsFromDb();

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 5173);
const PUBLIC_DIR = path.join(__dirname, 'public');
const CHARTS_DIST_DIR = path.join(__dirname, 'node_modules', 'lightweight-charts', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.resolve(baseDir, relPath.replace(/^\/+/, ''));
  if (!safePath.startsWith(baseDir + path.sep) && safePath !== baseDir) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    return false;
  }
  const ext = path.extname(safePath).toLowerCase();
  const isImmutableAsset = ['.woff', '.woff2', '.webp', '.png', '.svg', '.jpg', '.jpeg'].includes(ext);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': isImmutableAsset ? 'public, max-age=604800' : 'no-cache'
  });
  fs.createReadStream(safePath).pipe(res);
  return true;
}

const routeHandlers = [
  handleAuthRoutes,
  handleSeoRoutes,
  handleAdminRoutes,
  handleAccountRoutes,
  handleMarketRoutes,
  handleTradingRoutes,
  handleFundsRoutes,
  handleModuleRoutes
];

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  try {
    if (method === 'GET' && pathname === '/api/health') {
      const dbOk = Boolean(getDb().prepare('SELECT 1 AS ok').get()?.ok);
      sendJson(res, 200, {
        status: 'ok',
        service: 'xm360-backend',
        db: dbOk ? 'connected' : 'error',
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString()
      });
      return;
    }

    if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/') && !pathname.startsWith('/pubapi/')) {
      if (pathname === '/admin') {
        res.writeHead(302, { Location: `/admin/${urlObj.search || ''}` });
        res.end();
        return;
      }
      if (pathname.startsWith('/node_modules/lightweight-charts/dist/')) {
        const sub = pathname.slice('/node_modules/lightweight-charts/dist/'.length);
        if (serveStaticFile(res, CHARTS_DIST_DIR, sub)) return;
      }
      if (pathname === '/admin/') {
        if (serveStaticFile(res, PUBLIC_DIR, 'admin/index.html')) return;
      }
      const target = pathname === '/' ? 'index.html' : pathname;
      if (serveStaticFile(res, PUBLIC_DIR, target)) return;
      if (!path.extname(pathname) && serveStaticFile(res, PUBLIC_DIR, 'index.html')) return;
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ctx = { pathname, method, urlObj, sendJson, readJsonBody, authenticateRequest };
    for (const handler of routeHandlers) {
      if (await handler(req, res, ctx)) return;
    }

    sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
  } catch (err) {
    console.error(`[http] Error on ${method} ${pathname}:`, err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

setupWebSocket(server, evaluatePositionTriggers);

server.listen(PORT, HOST, () => {
  console.log(`Aurelia Fx Backend listening at http://${HOST}:${PORT}`);
});
