const TOKEN_KEY = 'xm360_admin_token';
let adminToken = localStorage.getItem(TOKEN_KEY) || '';
let currentView = 'dashboard';

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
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

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const url = path.startsWith('http') ? path : `${getApiBase()}${path}`;
  const res = await fetch(url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      logout();
    }
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function fmtMoney(v) {
  return '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

function tagHtml(status) {
  const s = String(status || '').toUpperCase();
  if (['SUCCESS', 'VERIFIED', 'ACTIVE', 'RESOLVED', 'FILLED'].includes(s)) {
    return `<span class="el-tag tag-success">${s}</span>`;
  }
  if (['PENDING', 'IN_PROGRESS', 'OPEN'].includes(s)) {
    return `<span class="el-tag tag-warning">${s}</span>`;
  }
  if (['REJECTED', 'FROZEN', 'STOP_OUT'].includes(s)) {
    return `<span class="el-tag tag-danger">${s}</span>`;
  }
  return `<span class="el-tag tag-info">${s}</span>`;
}

function showLogin() {
  $('login-view').classList.remove('hidden');
  $('app-shell').classList.add('hidden');
}

function showShell(user) {
  $('login-view').classList.add('hidden');
  $('app-shell').classList.remove('hidden');
  if (user) $('admin-user-label').textContent = user.fullName || user.email;
  renderView();
}

function logout() {
  adminToken = '';
  localStorage.removeItem(TOKEN_KEY);
  showLogin();
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').classList.add('hidden');
  try {
    const email = $('admin-email').value.trim();
    const password = $('admin-pass').value;
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    if ((data.user?.role || '').toUpperCase() !== 'ADMIN') {
      throw new Error('This account does not have ADMIN privileges');
    }
    adminToken = data.token;
    localStorage.setItem(TOKEN_KEY, adminToken);
    showShell(data.user);
  } catch (err) {
    $('login-error').textContent = err.message;
    $('login-error').classList.remove('hidden');
  }
});

$('logout-btn').addEventListener('click', logout);
$('refresh-btn').addEventListener('click', () => renderView());

function closeMobileDrawer() {
  $('sidebar').classList.remove('mobile-open');
  $('sidebar-backdrop')?.classList.add('hidden');
}

$('toggle-sidebar').addEventListener('click', () => {
  if (window.innerWidth <= 900) {
    const open = $('sidebar').classList.toggle('mobile-open');
    $('sidebar-backdrop')?.classList.toggle('hidden', !open);
  } else {
    $('sidebar').classList.toggle('collapsed');
  }
});

$('sidebar-backdrop')?.addEventListener('click', closeMobileDrawer);

document.querySelectorAll('.menu-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.menu-item').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentView = btn.dataset.view;
    $('breadcrumb-page').textContent = btn.textContent.trim();
    closeMobileDrawer();
    renderView();
  });
});

async function renderView() {
  const container = $('view-content');
  container.innerHTML = '<div class="el-card"><div class="el-card-body">Loading...</div></div>';
  try {
    if (currentView === 'dashboard') await renderDashboard(container);
    else if (currentView === 'users') await renderUsers(container);
    else if (currentView === 'transactions') await renderTransactions(container);
    else if (currentView === 'kyc') await renderKyc(container);
    else if (currentView === 'positions') await renderPositions(container);
    else if (currentView === 'tickets') await renderTickets(container);
    else if (currentView === 'analytics') await renderAnalytics(container);
    else if (currentView === 'seo') await renderOpenSeo(container);
    else if (currentView === 'feeds') await renderFeeds(container);
  } catch (err) {
    container.innerHTML = `<div class="el-card"><div class="el-card-body">Error: ${err.message}</div></div>`;
  }
}

async function renderDashboard(container) {
  const data = await api('/api/admin/dashboard');
  const k = data.kpis;
  container.innerHTML = `
    <div class="panel-group">
      <div class="card-panel">
        <div class="card-panel-icon icon-blue">👥</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">Total Users (Verified: ${k.verifiedUsers})</div>
          <div class="card-panel-num">${k.totalUsers}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-green">💰</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">Net Live Deposits</div>
          <div class="card-panel-num">${fmtMoney(k.netDeposits)}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-red">📈</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">Open Positions (PnL: ${fmtMoney(k.totalFloatingPnl)})</div>
          <div class="card-panel-num">${k.openPositionsCount}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-gold">⏳</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">Pending Tx / KYC / Tickets</div>
          <div class="card-panel-num">${k.pendingTxCount} / ${k.pendingKyc} / ${k.openTicketsCount}</div>
        </div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Recent Platform Transactions</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead>
            <tr>
              <th>Ref ID</th><th>User</th><th>Account</th><th>Type</th><th>Method</th><th>Amount</th><th>Status</th><th>Time</th>
            </tr>
          </thead>
          <tbody>
            ${data.recentTransactions.length ? data.recentTransactions.map((t) => `
              <tr>
                <td><code>${t.reference_id}</code></td>
                <td>${t.user_email || t.user_id}</td>
                <td>${t.account_type.toUpperCase()}</td>
                <td>${t.type}</td>
                <td>${t.method}</td>
                <td><strong>${fmtMoney(t.amount)}</strong></td>
                <td>${tagHtml(t.status)}</td>
                <td>${fmtDate(t.created_at)}</td>
              </tr>
            `).join('') : '<tr><td colspan="8">No transactions yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderUsers(container, query = '') {
  const data = await api(`/api/admin/users?q=${encodeURIComponent(query)}`);
  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header">
        <h3>Users & Wallets (${data.users.length})</h3>
        <div style="display:flex;gap:8px;">
          <input id="user-search" class="el-input" placeholder="Search email or name..." value="${query}" />
          <button id="user-search-btn" class="el-btn el-btn-primary el-btn-small">Search</button>
        </div>
      </div>
      <div class="el-card-body">
        <table class="el-table">
          <thead>
            <tr>
              <th>User</th><th>Role</th><th>KYC</th><th>Status</th><th>Demo Bal</th><th>Live Bal</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${data.users.map((u) => `
              <tr>
                <td><strong>${u.fullName}</strong><br><small style="color:#909399">${u.email}</small></td>
                <td><span class="el-tag ${u.role === 'ADMIN' ? 'tag-primary' : 'tag-info'}">${u.role}</span></td>
                <td>${tagHtml(u.kycStatus)}</td>
                <td>${tagHtml(u.status)}</td>
                <td>${fmtMoney(u.demoBalance)}</td>
                <td>${fmtMoney(u.liveBalance)}</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="el-btn el-btn-small" data-act="toggle-freeze" data-id="${u.id}" data-status="${u.status}">
                    ${u.status === 'FROZEN' ? 'Unfreeze' : 'Freeze'}
                  </button>
                  <button class="el-btn el-btn-small el-btn-success" data-act="verify-user" data-id="${u.id}">Verify KYC</button>
                  <button class="el-btn el-btn-small el-btn-primary" data-act="credit-live" data-id="${u.id}">+$100 Live</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  $('user-search-btn').onclick = () => renderUsers(container, $('user-search').value.trim());
  container.querySelectorAll('[data-act]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      if (act === 'toggle-freeze') {
        const next = btn.dataset.status === 'FROZEN' ? 'ACTIVE' : 'FROZEN';
        await api(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
        showToast(`User ${next}`);
      } else if (act === 'verify-user') {
        await api(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ kycStatus: 'VERIFIED' }) });
        showToast('User KYC Verified');
      } else if (act === 'credit-live') {
        await api(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ adjustLiveBalance: 100 }) });
        showToast('Credited +$100 to Live wallet');
      }
      renderUsers(container, $('user-search').value.trim());
    };
  });
}

async function renderTransactions(container, filter = '') {
  const data = await api(`/api/admin/transactions?status=${encodeURIComponent(filter)}`);
  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header">
        <h3>Deposits & Withdrawals</h3>
        <div style="display:flex;gap:6px;">
          <button class="el-btn el-btn-small ${!filter ? 'el-btn-primary' : ''}" data-filter="">All</button>
          <button class="el-btn el-btn-small ${filter === 'PENDING' ? 'el-btn-primary' : ''}" data-filter="PENDING">Pending Only</button>
        </div>
      </div>
      <div class="el-card-body">
        <table class="el-table">
          <thead>
            <tr><th>Ref</th><th>User</th><th>Type</th><th>Method</th><th>Amount</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${data.transactions.map((t) => `
              <tr>
                <td><code>${t.reference_id}</code></td>
                <td>${t.user_email || t.user_id}</td>
                <td>${t.type} (${t.account_type})</td>
                <td>${t.method}</td>
                <td><strong>${fmtMoney(t.amount)}</strong></td>
                <td>${tagHtml(t.status)}</td>
                <td>
                  ${t.status === 'PENDING' ? `
                    <button class="el-btn el-btn-small el-btn-success" data-tx="${t.id}" data-act="approve">Approve</button>
                    <button class="el-btn el-btn-small el-btn-danger" data-tx="${t.id}" data-act="reject">Reject</button>
                  ` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-filter]').forEach((b) => {
    b.onclick = () => renderTransactions(container, b.dataset.filter);
  });
  container.querySelectorAll('[data-tx]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/transactions/${b.dataset.tx}/${b.dataset.act}`, { method: 'POST', body: '{}' });
      showToast(`Transaction ${b.dataset.act}d`);
      renderTransactions(container, filter);
    };
  });
}

async function renderKyc(container) {
  const data = await api('/api/admin/kyc');
  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header"><h3>KYC Documents Queue</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>User</th><th>Doc Type</th><th>Doc Number</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
          <tbody>
            ${data.documents.length ? data.documents.map((d) => `
              <tr>
                <td>${d.user_email || d.user_id}</td>
                <td>${d.doc_type}</td>
                <td><code>${d.doc_number}</code></td>
                <td>${tagHtml(d.status)}</td>
                <td>${fmtDate(d.created_at)}</td>
                <td>
                  <button class="el-btn el-btn-small el-btn-success" data-kyc="${d.id}" data-act="verify">Verify</button>
                  <button class="el-btn el-btn-small el-btn-danger" data-kyc="${d.id}" data-act="reject">Reject</button>
                </td>
              </tr>
            `).join('') : '<tr><td colspan="6">No KYC submissions yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-kyc]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/kyc/${b.dataset.kyc}/${b.dataset.act}`, { method: 'POST', body: '{}' });
      showToast(`KYC ${b.dataset.act}ed`);
      renderKyc(container);
    };
  });
}

async function renderPositions(container) {
  const data = await api('/api/admin/positions');
  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header"><h3>Open Positions (Risk Monitor)</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>User</th><th>Account</th><th>Symbol</th><th>Side</th><th>Lots</th><th>Open</th><th>Current</th><th>Floating PnL</th><th>Action</th></tr></thead>
          <tbody>
            ${data.positions.length ? data.positions.map((p) => `
              <tr>
                <td>${p.userEmail || p.userId}</td>
                <td>${p.accountType.toUpperCase()}</td>
                <td><strong>${p.symbol}</strong></td>
                <td><span class="el-tag ${p.side === 'BUY' ? 'tag-success' : 'tag-danger'}">${p.side}</span></td>
                <td>${p.lots}</td>
                <td>${p.openPrice}</td>
                <td>${p.currentPrice}</td>
                <td style="color:${p.unrealizedPnl >= 0 ? '#67c23a' : '#f56c6c'};font-weight:700">${fmtMoney(p.unrealizedPnl)}</td>
                <td><button class="el-btn el-btn-small el-btn-danger" data-close-pos="${p.id}">Force Close</button></td>
              </tr>
            `).join('') : '<tr><td colspan="9">No open positions</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-close-pos]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/positions/${b.dataset.closePos}/close`, { method: 'POST', body: '{}' });
      showToast('Position force-closed');
      renderPositions(container);
    };
  });
}

async function renderTickets(container) {
  const data = await api('/api/admin/tickets');
  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header"><h3>Support Tickets</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>ID</th><th>User</th><th>Category</th><th>Subject</th><th>Message</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${data.tickets.length ? data.tickets.map((t) => `
              <tr>
                <td><code>${t.id}</code></td>
                <td>${t.user_email || t.user_id}</td>
                <td>${t.category}</td>
                <td><strong>${t.subject}</strong></td>
                <td>${t.message}</td>
                <td>${tagHtml(t.status)}</td>
                <td>
                  ${t.status !== 'RESOLVED' ? `<button class="el-btn el-btn-small el-btn-success" data-tkt="${t.id}">Resolve</button>` : 'Done'}
                </td>
              </tr>
            `).join('') : '<tr><td colspan="7">No support tickets</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-tkt]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/tickets/${b.dataset.tkt}`, { method: 'PATCH', body: JSON.stringify({ status: 'RESOLVED' }) });
      showToast('Ticket resolved');
      renderTickets(container);
    };
  });
}

async function renderAnalytics(container) {
  const data = await api('/api/admin/analytics');
  const f = data.funnel || {};
  const pct = (n) => (f.totalUsers ? Math.round((n / f.totalUsers) * 100) : 0);

  container.innerHTML = `
    <div class="panel-group">
      <div class="card-panel">
        <div class="card-panel-icon icon-blue">👤</div>
        <div class="card-panel-desc"><div class="card-panel-text">Registered</div><div class="card-panel-num">${f.totalUsers || 0}</div></div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-green">✅</div>
        <div class="card-panel-desc"><div class="card-panel-text">KYC Verified (${pct(f.verifiedUsers)}%)</div><div class="card-panel-num">${f.verifiedUsers || 0}</div></div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-gold">💳</div>
        <div class="card-panel-desc"><div class="card-panel-text">Funded (${pct(f.fundedUsers)}%)</div><div class="card-panel-num">${f.fundedUsers || 0}</div></div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-red">📈</div>
        <div class="card-panel-desc"><div class="card-panel-text">Active Traders (${pct(f.activeTraders)}%)</div><div class="card-panel-num">${f.activeTraders || 0}</div></div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>7-Day Deposits vs Withdrawals & Trade Volume</h3></div>
      <div class="el-card-body">
        <canvas id="analytics-chart" width="760" height="220" style="width:100%;max-height:220px;"></canvas>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Top Traded Instruments</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Symbol</th><th>Trades</th><th>Total Lots</th><th>Realized PnL</th></tr></thead>
          <tbody>
            ${data.topSymbols.length ? data.topSymbols.map((s) => `
              <tr>
                <td><strong>${s.symbol}</strong></td>
                <td>${s.trades}</td>
                <td>${Number(s.totalLots || 0).toFixed(2)}</td>
                <td style="color:${s.totalPnl >= 0 ? '#67c23a' : '#f56c6c'};font-weight:700">${fmtMoney(s.totalPnl)}</td>
              </tr>
            `).join('') : '<tr><td colspan="4">No trades recorded yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Live User Event Stream (${data.recentEvents.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Event</th><th>User</th><th>Details</th><th>Time</th></tr></thead>
          <tbody>
            ${data.recentEvents.length ? data.recentEvents.map((e) => `
              <tr>
                <td><span class="el-tag tag-primary">${e.event_name}</span></td>
                <td>${e.user_email || e.user_id || 'Guest'}</td>
                <td><code>${e.meta_json || '—'}</code></td>
                <td>${fmtDate(e.created_at)}</td>
              </tr>
            `).join('') : '<tr><td colspan="4">No analytics events yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Draw lightweight 7-day bar chart
  const canvas = document.getElementById('analytics-chart');
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const series = data.dailySeries || [];
    const maxVal = Math.max(100, ...series.map((d) => Math.max(d.deposits, d.withdrawals)));
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const padL = 50, padB = 28, padT = 16;
    const plotH = h - padB - padT;
    const step = (w - padL - 20) / Math.max(1, series.length);
    series.forEach((d, idx) => {
      const x = padL + idx * step + 12;
      const depH = (d.deposits / maxVal) * plotH;
      const wdH = (d.withdrawals / maxVal) * plotH;
      ctx.fillStyle = '#409EFF';
      ctx.fillRect(x, padT + plotH - depH, 16, depH);
      ctx.fillStyle = '#f56c6c';
      ctx.fillRect(x + 20, padT + plotH - wdH, 16, wdH);
      ctx.fillStyle = '#606266';
      ctx.font = '11px sans-serif';
      ctx.fillText(d.day, x + 2, h - 8);
    });
  }
}

async function renderOpenSeo(container) {
  const [auditsRes, kwRes, aiRes] = await Promise.all([
    api('/api/admin/seo/audits'),
    api('/api/admin/seo/keywords'),
    api('/api/admin/seo/ai-visibility')
  ]);
  const r = aiRes.readiness || {};

  container.innerHTML = `
    <div class="panel-group">
      <div class="card-panel">
        <div class="card-panel-icon icon-blue">🤖</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">AI Visibility Engine</div>
          <div class="card-panel-num" style="font-size:15px">${aiRes.provider}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-green">📄</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">robots.txt / sitemap.xml</div>
          <div class="card-panel-num">${r.robotsTxt ? '✅' : '❌'} / ${r.sitemapXml ? '✅' : '❌'}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-gold">🏷️</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">JSON-LD / OpenGraph</div>
          <div class="card-panel-num">${r.jsonLdSchema ? '✅' : '❌'} / ${r.openGraph ? '✅' : '❌'}</div>
        </div>
      </div>
      <div class="card-panel">
        <div class="card-panel-icon icon-red">🔑</div>
        <div class="card-panel-desc">
          <div class="card-panel-text">Tracked Keywords</div>
          <div class="card-panel-num">${(kwRes.keywords || []).length}</div>
        </div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header">
        <h3>Site Audit (Semrush / OpenSEO Style)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="seo-audit-url" class="el-input" style="min-width:240px;" value="${window.location.origin}/" placeholder="https://..." />
          <button id="seo-run-audit-btn" class="el-btn el-btn-primary el-btn-small">Run Site Audit</button>
        </div>
      </div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>URL</th><th>Score</th><th>Title</th><th>Load</th><th>Issues</th><th>Time</th></tr></thead>
          <tbody>
            ${auditsRes.audits.length ? auditsRes.audits.map((a) => `
              <tr>
                <td><code>${a.url}</code></td>
                <td><span class="el-tag ${a.score >= 80 ? 'tag-success' : a.score >= 50 ? 'tag-warning' : 'tag-danger'}">${a.score}/100</span></td>
                <td>${a.title || '—'}</td>
                <td>${a.load_ms || a.loadMs || 0} ms</td>
                <td>${(a.issues || []).map((i) => i.check).join('; ') || 'No issues'}</td>
                <td>${fmtDate(a.created_at || a.createdAt)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6">Click "Run Site Audit" to inspect your site SEO health.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header">
        <h3>Keyword Research & Rank Tracker</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="seo-kw-input" class="el-input" placeholder="e.g. forex trading app" />
          <button id="seo-kw-btn" class="el-btn el-btn-success el-btn-small">Research & Track</button>
        </div>
      </div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Keyword</th><th>Volume</th><th>KD %</th><th>Rank</th><th>Action</th></tr></thead>
          <tbody>
            ${kwRes.keywords.length ? kwRes.keywords.map((k) => `
              <tr>
                <td><strong>${k.keyword}</strong></td>
                <td>${Number(k.search_volume || 0).toLocaleString()}</td>
                <td><span class="el-tag ${k.difficulty < 40 ? 'tag-success' : 'tag-warning'}">${k.difficulty}%</span></td>
                <td>#${k.current_rank || '—'}</td>
                <td><button class="el-btn el-btn-small el-btn-danger" data-del-kw="${k.id}">Remove</button></td>
              </tr>
            `).join('') : '<tr><td colspan="5">Enter a seed keyword above to generate & track keywords.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  $('seo-run-audit-btn').onclick = async () => {
    const url = $('seo-audit-url').value.trim();
    const res = await api('/api/admin/seo/audit', { method: 'POST', body: JSON.stringify({ url }) });
    showToast(`Site Audit Score: ${res.audit.score}/100`);
    renderOpenSeo(container);
  };

  $('seo-kw-btn').onclick = async () => {
    const keyword = $('seo-kw-input').value.trim();
    if (!keyword) return showToast('Enter a keyword first');
    await api('/api/admin/seo/keywords', { method: 'POST', body: JSON.stringify({ keyword }) });
    showToast(`Researched & tracked "${keyword}"`);
    renderOpenSeo(container);
  };

  container.querySelectorAll('[data-del-kw]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/seo/keywords/${b.dataset.delKw}`, { method: 'DELETE' });
      showToast('Keyword removed');
      renderOpenSeo(container);
    };
  });
}

async function renderFeeds(container) {
  const data = await api('/api/admin/feeds');
  const custom = data.customFeeds || [];
  const builtin = data.builtinFeeds || [];

  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header"><h3>Add / Integrate Custom Live Data Feed</h3></div>
      <div class="el-card-body">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px;">
          <div>
            <label style="font-size:12px;color:#606266;">Symbol *</label>
            <input id="feed-symbol" class="el-input" style="width:100%" placeholder="e.g. XRPUSDT or USDJPY" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Display Name</label>
            <input id="feed-name" class="el-input" style="width:100%" placeholder="Ripple / Tether" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Category</label>
            <select id="feed-category" class="el-input" style="width:100%">
              <option value="Crypto">Crypto</option>
              <option value="Forex">Forex</option>
              <option value="Metals">Metals</option>
              <option value="Indices">Indices</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Provider Type</label>
            <select id="feed-provider" class="el-input" style="width:100%">
              <option value="rest_poll">REST JSON Poll (Any API)</option>
              <option value="binance_symbol">Binance Pair (Auto URL)</option>
              <option value="custom_ws">Custom WebSocket (WSS)</option>
              <option value="sim">Simulated Feed</option>
            </select>
          </div>
          <div style="grid-column:span 2;">
            <label style="font-size:12px;color:#606266;">Endpoint URL (REST or WSS)</label>
            <input id="feed-url" class="el-input" style="width:100%" placeholder="https://api.binance.com/api/v3/ticker/price?symbol=XRPUSDT" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">JSON Price Path</label>
            <input id="feed-path" class="el-input" style="width:100%" value="price" placeholder="price or rates.JPY" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Digits / Spread</label>
            <div style="display:flex;gap:6px;">
              <input id="feed-digits" class="el-input" style="width:50%" type="number" value="4" />
              <input id="feed-spread" class="el-input" style="width:50%" type="number" step="0.0001" value="0.001" />
            </div>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Poll Interval (ms)</label>
            <input id="feed-interval" class="el-input" style="width:100%" type="number" value="3000" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">API Key (Optional Bearer)</label>
            <input id="feed-apikey" class="el-input" style="width:100%" placeholder="Optional" />
          </div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button id="feed-test-btn" class="el-btn el-btn-warning">Test Connection</button>
          <button id="feed-save-btn" class="el-btn el-btn-primary">Save & Activate Live Feed</button>
          <span id="feed-test-result" style="font-size:13px;font-weight:600;"></span>
        </div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Custom Live Feeds (${custom.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Symbol</th><th>Provider</th><th>Last Price</th><th>Status / Error</th><th>Last Sync</th><th>Action</th></tr></thead>
          <tbody>
            ${custom.length ? custom.map((f) => `
              <tr>
                <td><strong>${f.symbol}</strong><br><small style="color:#909399">${f.name} (${f.category})</small></td>
                <td><span class="el-tag tag-primary">${f.provider}</span></td>
                <td><strong>${f.last_price != null ? f.last_price : 'Pending'}</strong></td>
                <td>${f.last_error ? `<span class="el-tag tag-danger">${f.last_error}</span>` : '<span class="el-tag tag-success">ACTIVE</span>'}</td>
                <td>${fmtDate(f.last_sync_at)}</td>
                <td><button class="el-btn el-btn-small el-btn-danger" data-del-feed="${f.id}">Remove</button></td>
              </tr>
            `).join('') : '<tr><td colspan="6">No custom feeds added yet. Add any REST/WS/Binance feed above!</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Built-in Default Feeds (${builtin.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Symbol</th><th>Name</th><th>Category</th><th>Source</th><th>Live Bid / Ask</th></tr></thead>
          <tbody>
            ${builtin.map((b) => `
              <tr>
                <td><strong>${b.symbol}</strong></td>
                <td>${b.name}</td>
                <td>${b.category}</td>
                <td><span class="el-tag tag-info">${b.provider}</span></td>
                <td>${b.bid ?? '—'} / ${b.ask ?? '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const readForm = () => ({
    symbol: $('feed-symbol').value.trim().toUpperCase(),
    name: $('feed-name').value.trim(),
    category: $('feed-category').value,
    provider: $('feed-provider').value,
    endpointUrl: $('feed-url').value.trim(),
    jsonPath: $('feed-path').value.trim() || 'price',
    digits: Number($('feed-digits').value) || 2,
    spread: Number($('feed-spread').value) || 0.01,
    pollIntervalMs: Number($('feed-interval').value) || 3000,
    apiKey: $('feed-apikey').value.trim() || undefined
  });

  $('feed-test-btn').onclick = async () => {
    const out = $('feed-test-result');
    out.textContent = 'Testing...';
    try {
      const res = await api('/api/admin/feeds/test', { method: 'POST', body: JSON.stringify(readForm()) });
      out.style.color = '#67c23a';
      out.textContent = `Connected! Live Price: ${res.price}`;
    } catch (err) {
      out.style.color = '#f56c6c';
      out.textContent = `Failed: ${err.message}`;
    }
  };

  $('feed-save-btn').onclick = async () => {
    const payload = readForm();
    if (!payload.symbol) return showToast('Symbol is required');
    await api('/api/admin/feeds', { method: 'POST', body: JSON.stringify(payload) });
    showToast(`Live feed ${payload.symbol} activated!`);
    renderFeeds(container);
  };

  container.querySelectorAll('[data-del-feed]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/feeds/${b.dataset.delFeed}`, { method: 'DELETE' });
      showToast('Feed removed');
      renderFeeds(container);
    };
  });
}

// Boot
(async () => {
  if (!adminToken) return showLogin();
  try {
    const me = await api('/api/auth/me');
    if ((me.user?.role || '').toUpperCase() !== 'ADMIN') return showLogin();
    showShell(me.user);
  } catch {
    showLogin();
  }
})();
