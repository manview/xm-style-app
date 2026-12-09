const TOKEN_KEY = 'xm360_admin_token';
let adminToken = localStorage.getItem(TOKEN_KEY) || '';
let currentView = 'dashboard';

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    else if (currentView === 'payments') await renderPaymentConfigs(container);
    else if (currentView === 'mt5') await renderMt5Config(container);
    else if (currentView === 'email') await renderEmailConfig(container);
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
                <td><strong>${fmtMoney(u.demoBalance)}</strong></td>
                <td><strong>${fmtMoney(u.liveBalance)}</strong></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="el-btn el-btn-small el-btn-primary" data-act="open-user" data-id="${u.id}">Open / Edit</button>
                  <button class="el-btn el-btn-small" data-act="toggle-freeze" data-id="${u.id}" data-status="${u.status}">
                    ${u.status === 'FROZEN' ? 'Unfreeze' : 'Freeze'}
                  </button>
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
      if (act === 'open-user') {
        return openUserDetail(container, id);
      }
      if (act === 'toggle-freeze') {
        try {
          const next = btn.dataset.status === 'FROZEN' ? 'ACTIVE' : 'FROZEN';
          let freezeReason = '';
          if (next === 'FROZEN') {
            const entered = window.prompt('Enter Freeze Reason (shown to user):', 'Account under security review');
            if (entered === null) return;
            freezeReason = entered.trim();
          }
          await api(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next, freezeReason }) });
          showToast(`User ${next}`);
        } catch (err) {
          showToast(err.message);
        }
      }
      renderUsers(container, $('user-search').value.trim());
    };
  });
}

async function openUserDetail(container, userId) {
  const data = await api(`/api/admin/users/${userId}`);
  const u = data.user;
  const demo = data.wallets.demo;
  const live = data.wallets.live;

  container.innerHTML = `
    <div style="margin-bottom:12px;">
      <button id="back-to-users" class="el-btn el-btn-small">← Back to Users</button>
    </div>

    <div class="el-card">
      <div class="el-card-header">
        <h3>${u.fullName} <small style="color:#909399">(${u.email})</small></h3>
        ${tagHtml(u.status)}
      </div>
      <div class="el-card-body">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px;">
          <div>
            <label style="font-size:12px;color:#606266;">Email / Gmail *</label>
            <input id="edit-email" class="el-input" style="width:100%" type="email" value="${u.email}" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Set New Password (leave blank to keep)</label>
            <input id="edit-password" class="el-input" style="width:100%" type="text" placeholder="Enter new password" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Live Wallet Balance ($)</label>
            <input id="edit-live-bal" class="el-input" style="width:100%;font-weight:700;" type="number" step="0.01" value="${live.balance}" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Demo Wallet Balance ($)</label>
            <input id="edit-demo-bal" class="el-input" style="width:100%;font-weight:700;" type="number" step="0.01" value="${demo.balance}" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Full Name</label>
            <input id="edit-fullname" class="el-input" style="width:100%" value="${u.fullName}" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Phone / Country</label>
            <div style="display:flex;gap:6px;">
              <input id="edit-phone" class="el-input" style="width:68%" value="${u.phone || ''}" placeholder="Phone" />
              <input id="edit-country" class="el-input" style="width:32%" value="${u.country || 'IN'}" placeholder="IN" />
            </div>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">KYC Status</label>
            <select id="edit-kyc" class="el-input" style="width:100%">
              <option value="VERIFIED" ${u.kycStatus === 'VERIFIED' ? 'selected' : ''}>VERIFIED</option>
              <option value="PENDING" ${u.kycStatus === 'PENDING' ? 'selected' : ''}>PENDING</option>
              <option value="UNVERIFIED" ${u.kycStatus === 'UNVERIFIED' ? 'selected' : ''}>UNVERIFIED</option>
              <option value="REJECTED" ${u.kycStatus === 'REJECTED' ? 'selected' : ''}>REJECTED</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Status / Role</label>
            <div style="display:flex;gap:6px;">
              <select id="edit-status" class="el-input" style="width:55%">
                <option value="ACTIVE" ${u.status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
                <option value="FROZEN" ${u.status === 'FROZEN' ? 'selected' : ''}>FROZEN</option>
              </select>
              <select id="edit-role" class="el-input" style="width:45%">
                <option value="USER" ${u.role === 'USER' ? 'selected' : ''}>USER</option>
                <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
              </select>
            </div>
          </div>
          <div style="grid-column:1 / -1;">
            <label style="font-size:12px;color:#606266;">Freeze Reason (shown to user when FROZEN)</label>
            <input id="edit-freeze-reason" class="el-input" style="width:100%" value="${u.freezeReason || ''}" placeholder="e.g. Suspicious activity / KYC verification required" />
          </div>
          ${(data.tradingAccounts && data.tradingAccounts.length) ? `
            <div style="grid-column:1 / -1;border-top:1px solid #ebeef5;padding-top:12px;margin-top:4px;">
              <label style="font-size:12px;color:#606266;font-weight:600;display:block;margin-bottom:8px;">Trading Account Names (e.g. Ultra Low, Standard, VIP)</label>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
                ${data.tradingAccounts.map((a) => `
                  <div style="background:#f8fafc;border:1px solid #e4e7ed;border-radius:8px;padding:8px 10px;">
                    <div style="font-size:11px;color:#606266;margin-bottom:4px;display:flex;justify-content:space-between;">
                      <strong>${String(a.accountType || '').toUpperCase()} #${a.accountNumber}</strong>
                      <span>${a.isActive ? 'Active' : ''}</span>
                    </div>
                    <input class="el-input edit-acc-tier" data-acc-id="${a.id}" style="width:100%" value="${a.tier || ''}" placeholder="Ultra Low" />
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button id="save-user-edit" class="el-btn el-btn-primary">Save All User Changes</button>
          <button id="copy-user-creds" class="el-btn">Copy Email + Password</button>
        </div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>User Positions (${data.positions.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Account</th><th>Symbol</th><th>Side</th><th>Lots</th><th>Open</th><th>PnL</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${data.positions.length ? data.positions.map((p) => `
              <tr>
                <td>${p.accountType.toUpperCase()}</td>
                <td><strong>${p.symbol}</strong></td>
                <td><span class="el-tag ${p.side === 'BUY' ? 'tag-success' : 'tag-danger'}">${p.side}</span></td>
                <td>${p.lots}</td>
                <td>${p.openPrice}</td>
                <td style="color:${(p.unrealizedPnl || 0) >= 0 ? '#67c23a' : '#f56c6c'};font-weight:700">${fmtMoney(p.unrealizedPnl)}</td>
                <td>${tagHtml(p.status)}</td>
                <td>${p.status === 'OPEN' ? `<button class="el-btn el-btn-small el-btn-danger" data-u-close="${p.id}">Force Close</button>` : '—'}</td>
              </tr>
            `).join('') : '<tr><td colspan="8">No positions yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>User Transactions (${data.transactions.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Ref</th><th>Type</th><th>Method</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${data.transactions.length ? data.transactions.map((t) => `
              <tr>
                <td><code>${t.reference_id}</code></td>
                <td>${t.type} (${t.account_type})</td>
                <td>${t.method}</td>
                <td><strong>${fmtMoney(t.amount)}</strong></td>
                <td>${tagHtml(t.status)}</td>
                <td>
                  ${t.status === 'PENDING' ? `
                    <button class="el-btn el-btn-small el-btn-success" data-u-tx="${t.id}" data-act="approve">Approve</button>
                    <button class="el-btn el-btn-small el-btn-danger" data-u-tx="${t.id}" data-act="reject">Reject</button>
                  ` : '—'}
                </td>
              </tr>
            `).join('') : '<tr><td colspan="6">No transactions yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  $('back-to-users').onclick = () => renderUsers(container);
  $('copy-user-creds').onclick = async () => {
    const email = $('edit-email').value.trim();
    const pw = $('edit-password').value.trim() || '(unchanged)';
    const txt = `Login Email: ${email}\nPassword: ${pw}`;
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      // ignore
    }
    showToast(`Copied: ${email}`);
  };
  $('save-user-edit').onclick = async () => {
    const payload = {
      email: $('edit-email').value.trim(),
      setLiveBalance: Number($('edit-live-bal').value),
      setDemoBalance: Number($('edit-demo-bal').value),
      fullName: $('edit-fullname').value.trim(),
      phone: $('edit-phone').value.trim(),
      country: $('edit-country').value.trim(),
      kycStatus: $('edit-kyc').value,
      status: $('edit-status').value,
      freezeReason: $('edit-freeze-reason').value.trim(),
      role: $('edit-role').value
    };
    const newPw = $('edit-password').value.trim();
    if (newPw) payload.newPassword = newPw;
    const accUpdates = Array.from(container.querySelectorAll('.edit-acc-tier')).map((inp) => ({
      id: inp.dataset.accId,
      tier: inp.value.trim(),
    })).filter((x) => x.id && x.tier);
    if (accUpdates.length) payload.tradingAccountUpdates = accUpdates;
    await api(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    showToast('User Email, Password, Account Names & Balances saved!');
    openUserDetail(container, u.id);
  };
  container.querySelectorAll('[data-u-close]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/positions/${b.dataset.uClose}/close`, { method: 'POST', body: '{}' });
      showToast('Position closed');
      openUserDetail(container, u.id);
    };
  });
  container.querySelectorAll('[data-u-tx]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/transactions/${b.dataset.uTx}/${b.dataset.act}`, { method: 'POST', body: '{}' });
      showToast(`Transaction ${b.dataset.act}d`);
      openUserDetail(container, u.id);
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

async function renderPaymentConfigs(container) {
  const data = await api('/api/admin/payment-configs');
  const configs = data.configs || [];

  container.innerHTML = `
    <div class="el-card">
      <div class="el-card-header"><h3>Add / Edit Deposit Wallet Address or Payment Gateway</h3></div>
      <div class="el-card-body">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px;">
          <div>
            <label style="font-size:12px;color:#606266;">Method Key *</label>
            <input id="pay-key" class="el-input" style="width:100%" placeholder="USDT / UPI / IMPS / Binance Pay" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Display Title</label>
            <input id="pay-title" class="el-input" style="width:100%" placeholder="USDT Deposit Wallet" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Type</label>
            <select id="pay-type" class="el-input" style="width:100%">
              <option value="CRYPTO">CRYPTO</option>
              <option value="UPI">UPI</option>
              <option value="BANK">BANK</option>
              <option value="GATEWAY">GATEWAY (Razorpay/Stripe)</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Network / Channel</label>
            <input id="pay-network" class="el-input" style="width:100%" placeholder="TRC20 (Tron) / UPI" />
          </div>
          <div style="grid-column:span 2;">
            <label style="font-size:12px;color:#606266;">Wallet Address / UPI ID / Bank Account *</label>
            <input id="pay-address" class="el-input" style="width:100%" placeholder="Your TRC20 address, UPI ID, or Account Number" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Account / Payee Name</label>
            <input id="pay-accname" class="el-input" style="width:100%" placeholder="Optional" />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">IFSC / Min Deposit ($)</label>
            <div style="display:flex;gap:6px;">
              <input id="pay-ifsc" class="el-input" style="width:55%" placeholder="IFSC" />
              <input id="pay-min" class="el-input" style="width:45%" type="number" value="10" />
            </div>
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Gateway API Key (Optional)</label>
            <input id="pay-gw-key" class="el-input" style="width:100%" placeholder="rzp_live_... / pk_live_..." />
          </div>
          <div>
            <label style="font-size:12px;color:#606266;">Gateway Secret (Optional)</label>
            <input id="pay-gw-secret" class="el-input" style="width:100%" type="password" placeholder="Optional" />
          </div>
          <div style="grid-column:span 2;">
            <label style="font-size:12px;color:#606266;">Deposit Instructions / Note</label>
            <input id="pay-note" class="el-input" style="width:100%" placeholder="Instructions shown to user during deposit" />
          </div>
        </div>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;">
            <input id="pay-enabled" type="checkbox" checked /> Enabled for Users
          </label>
          <button id="pay-save-btn" class="el-btn el-btn-primary">Save Payment Method</button>
        </div>
      </div>
    </div>

    <div class="el-card">
      <div class="el-card-header"><h3>Active Deposit Wallets & Gateways (${configs.length})</h3></div>
      <div class="el-card-body">
        <table class="el-table">
          <thead><tr><th>Method</th><th>Type</th><th>Address / UPI / Account</th><th>Gateway</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${configs.map((c) => `
              <tr>
                <td><strong>${c.method_key}</strong><br><small style="color:#909399">${c.title}</small></td>
                <td><span class="el-tag tag-primary">${c.type}</span></td>
                <td><code>${c.address}</code>${c.ifsc ? `<br><small>IFSC: ${c.ifsc}</small>` : ''}</td>
                <td>${c.gateway_key ? '<span class="el-tag tag-success">Connected</span>' : '<span class="el-tag tag-info">Manual</span>'}</td>
                <td>${c.enabled ? '<span class="el-tag tag-success">ENABLED</span>' : '<span class="el-tag tag-danger">DISABLED</span>'}</td>
                <td style="display:flex;gap:6px;">
                  <button class="el-btn el-btn-small el-btn-primary" data-edit-pay="${c.method_key}">Edit</button>
                  <button class="el-btn el-btn-small el-btn-danger" data-del-pay="${c.id}">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  $('pay-save-btn').onclick = async () => {
    const payload = {
      methodKey: $('pay-key').value.trim(),
      title: $('pay-title').value.trim(),
      type: $('pay-type').value,
      network: $('pay-network').value.trim(),
      address: $('pay-address').value.trim(),
      accountName: $('pay-accname').value.trim(),
      ifsc: $('pay-ifsc').value.trim(),
      minDeposit: Number($('pay-min').value) || 10,
      gatewayKey: $('pay-gw-key').value.trim() || undefined,
      gatewaySecret: $('pay-gw-secret').value.trim() || undefined,
      note: $('pay-note').value.trim(),
      enabled: $('pay-enabled').checked
    };
    if (!payload.methodKey || !payload.address) {
      return showToast('Method Key and Wallet Address/UPI are required');
    }
    await api('/api/admin/payment-configs', { method: 'POST', body: JSON.stringify(payload) });
    showToast(`Saved ${payload.methodKey} wallet/gateway!`);
    renderPaymentConfigs(container);
  };

  container.querySelectorAll('[data-edit-pay]').forEach((b) => {
    b.onclick = () => {
      const c = configs.find((x) => x.method_key === b.dataset.editPay);
      if (!c) return;
      $('pay-key').value = c.method_key;
      $('pay-title').value = c.title || '';
      $('pay-type').value = c.type || 'CRYPTO';
      $('pay-network').value = c.network || '';
      $('pay-address').value = c.address || '';
      $('pay-accname').value = c.account_name || '';
      $('pay-ifsc').value = c.ifsc || '';
      $('pay-min').value = c.min_deposit || 10;
      $('pay-gw-key').value = c.gateway_key || '';
      $('pay-gw-secret').value = c.gateway_secret || '';
      $('pay-note').value = c.note || '';
      $('pay-enabled').checked = Boolean(c.enabled);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`Loaded ${c.method_key} into editor`);
    };
  });

  container.querySelectorAll('[data-del-pay]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/admin/payment-configs/${b.dataset.delPay}`, { method: 'DELETE' });
      showToast('Payment method deleted');
      renderPaymentConfigs(container);
    };
  });
}

async function renderMt5Config(container) {
  const data = await api('/api/admin/mt5-config');
  const cfg = data.config || {};
  container.innerHTML = `
    <div class="el-card" style="max-width:740px;">
      <div class="el-card-header">
        <span>🔌 MT5 Server & Bridge Configuration</span>
      </div>
      <div class="el-card-body">
        <p style="font-size:13px;color:#606266;margin-top:0;">
          Configure the MT5 server names shown to users in MetaTrader Login Details.
          If you have a licensed MetaQuotes MT5 Manager API / MetaApi bridge URL, enter it below to automatically provision real MT5 accounts on your broker server.
        </p>
        <form id="mt5-cfg-form" style="display:grid;gap:14px;">
          <div>
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Live MT5 Server Name</label>
            <input id="mt5-srv-live" class="el-input" type="text" value="${escapeHtml(cfg.serverLive || 'AureliaFx-MT5 4')}" required />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Demo MT5 Server Name</label>
            <input id="mt5-srv-demo" class="el-input" type="text" value="${escapeHtml(cfg.serverDemo || 'AureliaFx-MT5 Demo')}" required />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">External MT5 Bridge URL (Optional)</label>
            <input id="mt5-bridge-url" class="el-input" type="url" placeholder="https://mt5-bridge.yourdomain.com/api" value="${escapeHtml(cfg.bridgeUrl || '')}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Bridge API Token (Optional)</label>
            <input id="mt5-bridge-token" class="el-input" type="password" placeholder="Bearer token for MT5 Manager / MetaApi bridge" value="${escapeHtml(cfg.bridgeToken || '')}" />
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <button type="submit" class="el-btn el-btn-primary">Save MT5 Settings</button>
            <span id="mt5-cfg-status" style="font-size:12px;color:#67c23a;"></span>
          </div>
        </form>
      </div>
    </div>
  `;

  $('mt5-cfg-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/mt5-config', {
        method: 'POST',
        body: JSON.stringify({
          serverLive: $('mt5-srv-live').value.trim(),
          serverDemo: $('mt5-srv-demo').value.trim(),
          bridgeUrl: $('mt5-bridge-url').value.trim(),
          bridgeToken: $('mt5-bridge-token').value.trim()
        })
      });
      $('mt5-cfg-status').textContent = '✓ Saved';
      showToast('MT5 Bridge settings saved');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function renderEmailConfig(container) {
  const data = await api('/api/admin/email-config');
  const cfg = data.config || {};
  const logs = data.logs || [];
  container.innerHTML = `
    <div style="display:grid;gap:18px;max-width:960px;">
      <div class="el-card">
        <div class="el-card-header">
          <span>📧 Email &amp; Transactional Notifications (Resend / Brevo)</span>
        </div>
        <div class="el-card-body">
          <p style="font-size:13px;color:#606266;margin-top:0;">
            Automatically sends branded emails for: Account Creation, Account Frozen/Active, MT5 Login Details, Password Reset Links, KYC Verified/Rejected, and Deposit / Withdrawal / Internal Transfer Bills.
          </p>
          <form id="email-cfg-form" style="display:grid;gap:12px;max-width:620px;">
            <div>
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Email Provider</label>
              <select id="eml-provider" class="el-input">
                <option value="resend" ${cfg.provider === 'resend' ? 'selected' : ''}>Resend (api.resend.com — 3,000 free/mo)</option>
                <option value="brevo" ${cfg.provider === 'brevo' ? 'selected' : ''}>Brevo (api.brevo.com — 300 free/day)</option>
              </select>
            </div>
            <div>
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">API Key</label>
              <input id="eml-api-key" class="el-input" type="password" placeholder="re_... or xkeysib-..." value="${escapeHtml(cfg.apiKey || '')}" />
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">From Email</label>
                <input id="eml-from-email" class="el-input" type="email" value="${escapeHtml(cfg.fromEmail || 'noreply@aureliafx.com')}" required />
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">From Name</label>
                <input id="eml-from-name" class="el-input" type="text" value="${escapeHtml(cfg.fromName || 'Aurelia Fx')}" required />
              </div>
            </div>
            <div>
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">App Portal URL (for Reset Links)</label>
              <input id="eml-app-url" class="el-input" type="url" value="${escapeHtml(cfg.appUrl || 'https://aureliafx.up.railway.app')}" required />
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
              <button type="submit" class="el-btn el-btn-primary">Save Email Settings</button>
              <input id="eml-test-to" class="el-input" type="email" placeholder="test@example.com" style="max-width:220px;" />
              <button type="button" id="eml-test-btn" class="el-btn el-btn-small">Send Test Email</button>
            </div>
          </form>
        </div>
      </div>

      <div class="el-card">
        <div class="el-card-header"><span>Recent Email Logs (${logs.length})</span></div>
        <div class="el-card-body" style="overflow-x:auto;">
          <table class="el-table">
            <thead>
              <tr><th>Time</th><th>To</th><th>Template</th><th>Subject</th><th>Status</th><th>Provider / Error</th></tr>
            </thead>
            <tbody>
              ${logs.length === 0
                ? '<tr><td colspan="6" style="text-align:center;color:#909399;">No emails logged yet</td></tr>'
                : logs.map((l) => `
                  <tr>
                    <td style="white-space:nowrap;font-size:12px;">${new Date(l.created_at).toLocaleString()}</td>
                    <td>${escapeHtml(l.to_email)}</td>
                    <td><span class="el-tag">${escapeHtml(l.template)}</span></td>
                    <td>${escapeHtml(l.subject)}</td>
                    <td><span class="el-tag ${l.status === 'SENT' ? 'el-tag-success' : l.status === 'FAILED' ? 'el-tag-danger' : 'el-tag-warning'}">${escapeHtml(l.status)}</span></td>
                    <td style="font-size:12px;max-width:240px;word-break:break-word;">${escapeHtml(l.error || l.provider || '')}</td>
                  </tr>
                `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  $('email-cfg-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/email-config', {
        method: 'POST',
        body: JSON.stringify({
          provider: $('eml-provider').value,
          apiKey: $('eml-api-key').value.trim(),
          fromEmail: $('eml-from-email').value.trim(),
          fromName: $('eml-from-name').value.trim(),
          appUrl: $('eml-app-url').value.trim()
        })
      });
      showToast('Email settings saved');
      renderEmailConfig(container);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  $('eml-test-btn').onclick = async () => {
    const to = $('eml-test-to').value.trim();
    try {
      const res = await api('/api/admin/email-test', {
        method: 'POST',
        body: JSON.stringify({ to })
      });
      showToast(`Test email status: ${res.status || (res.ok ? 'SENT' : 'QUEUED')}`);
      renderEmailConfig(container);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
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
