'use strict';

// ============================================================================
// DEFAULT SUPABASE CONFIGURATION (Pre-configured for live project)
// ============================================================================
const DEFAULT_SUPABASE_URL = 'https://scbpjqsxntqdzwnqyjmi.supabase.co';
const DEFAULT_SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNjYnBqcXN4bnRxZHp3bnF5am1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE5OTIyMzQsImV4cCI6MjEwNzU2ODIzNH0.3emtfDdr9SNjRfCb6CVHF0QqfOe_iBvT9rbX_c94ER4';

const STORAGE_KEYS = {
  AUTH_SESSION: 'cpanel_admin_session_v1',
  ADMIN_CREDS: 'cpanel_admin_creds_v1',
  SB_CONFIG: 'cpanel_admin_sb_config_v1'
};

// State store
let supabaseClient = null;
let realtimeChannel = null;
let allUsers = [];
let allTransactions = [];
let allExtraDeposits = [];
let usersByPhone = new Map();
let currentSection = 'overview';
let rechargeFilter = 'all';
let withdrawFilter = 'all';
let autoRefreshTimer = null;

// ============================================================================
// UTILITIES
// ============================================================================
function normalizePhone(raw) {
  if (!raw) return '';
  let s = String(raw).replace(/\D/g, '');
  if (s.startsWith('880') && s.length >= 13) s = '0' + s.slice(3);
  if (s.startsWith('91') && s.length === 12) return s;
  if (s.length === 10 && s.startsWith('1')) s = '0' + s;
  return s;
}

function extractOrderIdFromTx(tx) {
  if (!tx) return '';
  if (tx.order_id) return String(tx.order_id).trim();
  if (tx.out_trade_no) return String(tx.out_trade_no).trim();
  if (tx.orderId) return String(tx.orderId).trim();
  const m = String(tx.method || '');
  const hashMatch = m.match(/#([A-Za-z0-9_-]{4,}|0x[a-fA-F0-9]{64})/);
  if (hashMatch && hashMatch[1]) return hashMatch[1];
  const tokMatch = m.match(/\b((?:ORD|USDT|WD|VIP|ADM)\d+|onchain_\d+|0x[a-fA-F0-9]{64})\b/);
  return tokMatch ? tokMatch[1] : '';
}

function formatMethodWithOrderId(method, orderId) {
  const base = String(method || 'Deposit').trim();
  const oid = String(orderId || '').trim();
  if (!oid || base.includes(oid)) return base;
  return `${base} · #${oid}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(val) {
  const num = Number(val) || 0;
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getTodayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isSameLocalDay(isoOrDateStr) {
  if (!isoOrDateStr) return false;
  const s = String(isoOrDateStr).trim();
  const todayStr = getTodayDateString();
  if (s.startsWith(todayStr)) return true;
  const parsed = new Date(s);
  if (isNaN(parsed.getTime())) return false;
  const now = new Date();
  return (
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate()
  );
}

function parseRawUserOpt(userRow) {
  let opt = {};
  if (userRow && userRow.bkash_optional) {
    try {
      const parsed = typeof userRow.bkash_optional === 'string'
        ? JSON.parse(userRow.bkash_optional)
        : userRow.bkash_optional;
      if (parsed && typeof parsed === 'object') opt = parsed;
    } catch (e) {
      opt = {};
    }
  }
  return opt;
}

function parseUserMeta(userRow) {
  const opt = parseRawUserOpt(userRow);
  return {
    realName: opt.real_name || userRow?.name || 'Member',
    fundPassword: opt.fund_password || '',
    nagadName: userRow?.nagad_name || opt.nagad_name || '',
    nagadPhone: userRow?.nagad_phone || opt.nagad_phone || '',
    usdtName: userRow?.usdt_name || opt.usdt_name || '',
    usdtAddress: userRow?.usdt_address || opt.usdt_address || '',
    accountStatus: opt.account_status || 'active',
    frozenBalance: Number(opt.frozen_balance) || 0
  };
}

function classifyStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (
    s.includes('অসফল') ||
    s.includes('বাতিল') ||
    s.includes('reject') ||
    s.includes('cancel') ||
    s.includes('fail') ||
    s.includes('declin')
  ) {
    return 'rejected';
  }
  if (
    s.includes('অনুমোদিত') ||
    s.includes('সফল') ||
    s.includes('approv') ||
    s.includes('complet') ||
    s.includes('success') ||
    s.includes('paid') ||
    s === 'স্থানান্তরিত'
  ) {
    return 'approved';
  }
  return 'pending';
}

function isAutoPaymentTx(tx) {
  const m = String(tx?.method || '').toLowerCase();
  const oid = String(tx?.order_id || tx?.out_trade_no || '').toLowerCase();
  return (
    m.includes('[auto]') ||
    m.includes('usdt') ||
    m.includes('gateway') ||
    oid.startsWith('ord')
  );
}

function renderStatusBadge(statusKey, isAuto = false) {
  if (statusKey === 'approved') {
    const label = isAuto ? 'Approved · Auto' : 'Approved';
    return `<span class="text-xs font-semibold text-emerald-700">${label}</span>`;
  }
  if (statusKey === 'rejected') {
    return `<span class="text-xs font-semibold text-rose-600">Rejected</span>`;
  }
  return `<span class="text-xs font-semibold text-amber-600">Pending</span>`;
}

let toastTimer = null;
function showToast(msg, type = 'info') {
  const el = document.getElementById('admin-toast');
  if (!el) return;
  const bgClass = type === 'error'
    ? 'bg-rose-600 text-white'
    : (type === 'success' ? 'bg-slate-900 text-white' : 'bg-slate-800 text-white');
  el.className = `fixed bottom-5 right-5 z-[60] max-w-sm ${bgClass} px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium`;
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3500);
}

function copyToClipboard(text, label = 'Copied') {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(`${label}: ${text}`, 'success')).catch(() => {});
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(`${label}: ${text}`, 'success'); } catch (e) {}
    document.body.removeChild(ta);
  }
}

// ============================================================================
// CRYPTO HASH & ADMIN AUTHENTICATION
// ============================================================================
async function sha256(str) {
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(str);
    const hashBuf = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return str;
}

async function getStoredAdminCreds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ADMIN_CREDS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.username && parsed.passwordHash) return parsed;
    }
  } catch (e) {}
  const fileCfg = window.CPANEL_ADMIN_CONFIG || {};
  return {
    username: fileCfg.ADMIN_USERNAME || 'admin',
    passwordHash: await sha256(fileCfg.ADMIN_PASSWORD || 'Admin@2026')
  };
}

function isAuthenticated() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION) || localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
    if (!raw) return false;
    const sess = JSON.parse(raw);
    return Boolean(sess && sess.loggedIn && sess.username);
  } catch (e) {
    return false;
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const userInp = document.getElementById('login-username');
  const passInp = document.getElementById('login-password');
  const errBox = document.getElementById('login-error-box');

  const u = (userInp?.value || '').trim();
  const p = passInp?.value || '';
  const creds = await getStoredAdminCreds();
  const inputHash = await sha256(p);

  if (u === creds.username && (inputHash === creds.passwordHash || p === creds.passwordHash)) {
    if (errBox) errBox.classList.add('hidden');
    const sess = { loggedIn: true, username: u, loginAt: Date.now() };
    localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(sess));
    sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(sess));
    enterAdminShell(u);
  } else {
    if (errBox) {
      errBox.textContent = 'Invalid administrator username or password.';
      errBox.classList.remove('hidden');
    }
  }
}

function adminSignOut() {
  localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  sessionStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  if (realtimeChannel && supabaseClient) {
    try { supabaseClient.removeChannel(realtimeChannel); } catch (e) {}
  }
  document.getElementById('admin-app-shell')?.classList.add('hidden');
  document.getElementById('admin-login-screen')?.classList.remove('hidden');
}

// ============================================================================
// SUPABASE CONNECTION
// ============================================================================
function getDbConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SB_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.url && parsed.key) return parsed;
    }
  } catch (e) {}
  const fileCfg = window.CPANEL_ADMIN_CONFIG || {};
  return {
    url: fileCfg.SUPABASE_URL || DEFAULT_SUPABASE_URL,
    key: fileCfg.SUPABASE_KEY || DEFAULT_SUPABASE_KEY
  };
}

function initSupabaseClient() {
  const cfg = getDbConfig();
  if (!window.supabase || !window.supabase.createClient) {
    showToast('Supabase SDK failed to load. Check internet connection.', 'error');
    return null;
  }
  supabaseClient = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // Populate settings inputs
  const urlEl = document.getElementById('settings-sb-url');
  const keyEl = document.getElementById('settings-sb-key');
  if (urlEl) urlEl.value = cfg.url;
  if (keyEl) keyEl.value = cfg.key;

  setupRealtimeSubscriptions();
  return supabaseClient;
}

let _isRefreshingData = false;
let _pendingRefreshAfterCurrent = false;
let _realtimeRefreshTimer = null;

function scheduleRealtimeRefresh() {
  if (_realtimeRefreshTimer) clearTimeout(_realtimeRefreshTimer);
  _realtimeRefreshTimer = setTimeout(() => {
    _realtimeRefreshTimer = null;
    if (isAuthenticated()) refreshAllData(false);
  }, 1500);
}

function setupRealtimeSubscriptions() {
  if (!supabaseClient) return;
  if (realtimeChannel) {
    try { supabaseClient.removeChannel(realtimeChannel); } catch (e) {}
  }
  try {
    realtimeChannel = supabaseClient
      .channel('admin-live-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, scheduleRealtimeRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, scheduleRealtimeRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deposits' }, scheduleRealtimeRefresh)
      .subscribe();
  } catch (e) {}
}

// ============================================================================
// DATA FETCHING & KPI CALCULATIONS
// ============================================================================
async function refreshAllData(showFeedback = false) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return;
  if (_isRefreshingData) {
    _pendingRefreshAfterCurrent = true;
    return;
  }

  _isRefreshingData = true;
  const icon = document.getElementById('refresh-icon');
  if (icon) icon.classList.add('animate-spin');

  try {
    const [usersRes, txRes, depRes] = await Promise.all([
      Promise.resolve(supabaseClient.from('users').select('*').order('created_at', { ascending: false }).limit(2000)).catch(err => ({ data: null, error: err })),
      Promise.resolve(supabaseClient.from('transactions').select('*').order('created_at', { ascending: false }).limit(2000)).catch(err => ({ data: null, error: err })),
      Promise.resolve(supabaseClient.from('deposits').select('*').order('created_at', { ascending: false }).limit(500)).catch(() => ({ data: null, error: null }))
    ]);

    if (usersRes.error) {
      console.error('Users fetch error:', usersRes.error);
      showToast('Failed to fetch users: ' + usersRes.error.message, 'error');
    } else {
      const rawUsers = Array.isArray(usersRes.data) ? usersRes.data : [];
      const sysConfigRow = rawUsers.find(u => String(u.phone) === 'SYSTEM_CONFIG');
      hydratePlatformControlsForm(sysConfigRow);

      allUsers = rawUsers.filter(u => String(u.phone) !== 'SYSTEM_CONFIG');
      usersByPhone = new Map();
      allUsers.forEach(u => {
        const p = normalizePhone(u.phone || u.account_number);
        if (p) usersByPhone.set(p, u);
      });
    }

    if (txRes.error) {
      console.error('Transactions fetch error:', txRes.error);
      showToast('Failed to fetch transactions: ' + txRes.error.message, 'error');
    } else {
      allTransactions = Array.isArray(txRes.data) ? txRes.data : [];
    }

    if (depRes && !depRes.error && Array.isArray(depRes.data)) {
      allExtraDeposits = depRes.data;
    }

    // Update sync timestamp
    const syncEl = document.getElementById('last-sync-time');
    if (syncEl) syncEl.textContent = new Date().toTimeString().split(' ')[0];

    renderEverything();
    if (showFeedback) showToast('Database synchronized successfully.', 'success');
  } catch (err) {
    console.error('Refresh error:', err);
    if (showFeedback) showToast('Sync error: ' + (err.message || 'Unknown'), 'error');
  } finally {
    if (icon) icon.classList.remove('animate-spin');
    _isRefreshingData = false;
    if (_pendingRefreshAfterCurrent) {
      _pendingRefreshAfterCurrent = false;
      setTimeout(() => { if (isAuthenticated()) refreshAllData(false); }, 600);
    }
  }
}

function getRechargeStatusPriority(rawStatus) {
  const k = classifyStatus(rawStatus);
  if (k === 'approved') return 3;
  if (k === 'rejected') return 2;
  return 1;
}

function getRechargeList() {
  const txDeposits = allTransactions.filter(t => String(t.type || '').toLowerCase() === 'deposit');
  const dedupMap = new Map();
  txDeposits.forEach(t => {
    const extractedOid = extractOrderIdFromTx(t);
    const key = extractedOid || String(t.id || '');
    if (!key) return;
    const enriched = Object.assign({}, t, extractedOid ? { order_id: extractedOid } : {});
    const prev = dedupMap.get(key);
    if (!prev) {
      dedupMap.set(key, enriched);
      return;
    }
    const curPrio = getRechargeStatusPriority(t.status);
    const prevPrio = getRechargeStatusPriority(prev.status);
    const pickCur = curPrio > prevPrio || (curPrio === prevPrio && (Number(t.amount) || 0) > (Number(prev.amount) || 0));
    const winner = pickCur ? Object.assign({}, prev, enriched) : Object.assign({}, enriched, prev);
    if ((Number(winner.amount) || 0) <= 0) {
      winner.amount = Math.max(Number(t.amount) || 0, Number(prev.amount) || 0);
    }
    dedupMap.set(key, winner);
  });

  const merged = Array.from(dedupMap.values());
  // Merge extra `deposits` rows if any aren't already represented
  if (allExtraDeposits && allExtraDeposits.length > 0) {
    allExtraDeposits.forEach(d => {
      const hash = String(d.tx_hash || '');
      const dup = merged.some(m => String(m.order_id || m.out_trade_no || '') === hash);
      if (!dup) {
        merged.push({
          id: 'dep_' + d.id,
          _sourceTable: 'deposits',
          _rawId: d.id,
          phone: d.user_id ? String(d.user_id).slice(0, 12) : 'USDT User',
          type: 'deposit',
          amount: Number(d.amount_bdt || 0),
          actual: Number(d.amount_bdt || 0),
          ratio: '100%',
          status: d.status || 'approved',
          method: `USDT (BEP20) · ${d.amount_usdt || 0} USDT`,
          order_id: d.tx_hash || '',
          date: (d.created_at || '').split('T')[0],
          time: (d.created_at || '').split('T')[1]?.slice(0, 8) || '',
          created_at: d.created_at
        });
      }
    });
  }
  return merged.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

function getWithdrawalList() {
  return allTransactions
    .filter(t => String(t.type || '').toLowerCase() === 'withdraw')
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

// ============================================================================
// RENDERING
// ============================================================================
function renderEverything() {
  updateKpiMetrics();
  renderOverviewQueues();
  renderRechargesTable();
  renderWithdrawalsTable();
  renderUsersTable();
}

function updateKpiMetrics() {
  const totalUsers = allUsers.length;
  const todayUsers = allUsers.filter(u => isSameLocalDay(u.created_at)).length;
  const paidVips = allUsers.filter(u => u.package_level && u.package_level !== 'LV0').length;
  const freeUsers = Math.max(0, totalUsers - paidVips);

  const recharges = getRechargeList();
  const approvedRecharges = recharges.filter(r => classifyStatus(r.status) === 'approved');
  const pendingRecharges = recharges.filter(r => classifyStatus(r.status) === 'pending');
  const todayApprovedRecharges = approvedRecharges.filter(r => isSameLocalDay(r.created_at || r.date));

  const totalRechargeSum = approvedRecharges.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayRechargeSum = todayApprovedRecharges.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const withdrawals = getWithdrawalList();
  const nonRejectedWithdrawals = withdrawals.filter(w => classifyStatus(w.status) !== 'rejected');
  const pendingWithdrawals = withdrawals.filter(w => classifyStatus(w.status) === 'pending');
  const todayWithdrawals = nonRejectedWithdrawals.filter(w => isSameLocalDay(w.created_at || w.date));

  const totalWithdrawSum = nonRejectedWithdrawals.reduce((s, w) => s + (Number(w.amount) || 0), 0);
  const todayWithdrawSum = todayWithdrawals.reduce((s, w) => s + (Number(w.amount) || 0), 0);

  // Update DOM KPIs
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  setText('kpi-total-users', totalUsers.toLocaleString('en-US'));
  setText('kpi-active-vips', paidVips.toLocaleString('en-US'));
  setText('kpi-free-users', freeUsers.toLocaleString('en-US'));
  setText('kpi-today-users', todayUsers.toLocaleString('en-US'));
  setText('kpi-today-date-label', getTodayDateString());

  setText('kpi-total-recharge', formatMoney(totalRechargeSum));
  setText('kpi-total-recharge-count', approvedRecharges.length.toLocaleString('en-US'));
  setText('kpi-pending-recharge-count', pendingRecharges.length.toLocaleString('en-US'));
  setText('kpi-today-recharge', formatMoney(todayRechargeSum));
  setText('kpi-today-recharge-count', todayApprovedRecharges.length.toLocaleString('en-US'));

  setText('kpi-total-withdraw', formatMoney(totalWithdrawSum));
  setText('kpi-total-withdraw-count', nonRejectedWithdrawals.length.toLocaleString('en-US'));
  setText('kpi-pending-withdraw-count', pendingWithdrawals.length.toLocaleString('en-US'));
  setText('kpi-today-withdraw', formatMoney(todayWithdrawSum));
  setText('kpi-today-withdraw-count', todayWithdrawals.length.toLocaleString('en-US'));

  // Sidebar counters
  setText('nav-pending-recharges', pendingRecharges.length);
  setText('nav-pending-withdrawals', pendingWithdrawals.length);
  setText('nav-total-users', totalUsers);
}

function renderOverviewQueues() {
  const recharges = getRechargeList().filter(r => classifyStatus(r.status) === 'pending').slice(0, 8);
  const rcBox = document.getElementById('overview-pending-recharges');
  if (rcBox) {
    if (recharges.length === 0) {
      rcBox.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">All recharges processed. No pending orders.</div>`;
    } else {
      rcBox.innerHTML = recharges.map(tx => {
        const u = usersByPhone.get(normalizePhone(tx.phone));
        const meta = parseUserMeta(u);
        const isUsdtVerify = (Number(tx.amount) || 0) <= 0 && String(tx.method || '').toLowerCase().includes('usdt');
        const amtLabel = isUsdtVerify ? '<span class="text-xs font-semibold text-amber-600">Verifying USDT...</span>' : `<span class="font-mono text-sm font-bold text-slate-900 tabular-nums">${formatMoney(tx.amount)}</span>`;
        return `
          <div class="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                ${amtLabel}
                <span class="text-xs text-slate-400">·</span>
                <span class="font-mono text-xs text-slate-600">${escapeHtml(tx.phone || '-')}</span>
              </div>
              <div class="text-xs text-slate-500 mt-0.5 truncate">
                ${escapeHtml(meta.realName)} · ${escapeHtml(tx.method || 'Deposit')} · ${escapeHtml(tx.date || '')} ${escapeHtml(tx.time || '')}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="handleRechargeAction('${tx.id}', 'approved')"
                class="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-semibold transition cursor-pointer">
                Approve
              </button>
              <button type="button" onclick="handleRechargeAction('${tx.id}', 'rejected')"
                class="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white text-xs font-semibold transition cursor-pointer">
                Reject
              </button>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  const withdrawals = getWithdrawalList().filter(w => classifyStatus(w.status) === 'pending').slice(0, 8);
  const wdBox = document.getElementById('overview-pending-withdrawals');
  if (wdBox) {
    if (withdrawals.length === 0) {
      wdBox.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">All withdrawal requests processed. Queue empty.</div>`;
    } else {
      wdBox.innerHTML = withdrawals.map(tx => {
        const u = usersByPhone.get(normalizePhone(tx.phone));
        const meta = parseUserMeta(u);
        return `
          <div class="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-sm font-bold text-slate-900 tabular-nums">${formatMoney(tx.amount)}</span>
                <span class="text-xs text-slate-500">Net: <span class="font-mono text-emerald-700 font-semibold">${formatMoney(tx.actual || tx.amount * 0.5)}</span></span>
                <span class="text-xs text-slate-400">·</span>
                <span class="font-mono text-xs text-slate-600">${escapeHtml(tx.phone || '-')}</span>
              </div>
              <div class="text-xs text-slate-500 mt-0.5 truncate">
                ${escapeHtml(meta.realName)} · ${escapeHtml(tx.method || 'bKash')}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="openInspectModal('${tx.id}')"
                class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer">
                Inspect
              </button>
              <button type="button" onclick="handleWithdrawAction('${tx.id}', 'approved')"
                class="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-semibold transition cursor-pointer">
                Approve
              </button>
              <button type="button" onclick="handleWithdrawAction('${tx.id}', 'rejected')"
                class="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white text-xs font-semibold transition cursor-pointer">
                Reject
              </button>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // Recent users table on overview
  const recentUsersBody = document.getElementById('overview-recent-users-body');
  if (recentUsersBody) {
    const topUsers = allUsers.slice(0, 8);
    if (topUsers.length === 0) {
      recentUsersBody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-xs text-slate-400">No users registered yet.</td></tr>`;
    } else {
      recentUsersBody.innerHTML = topUsers.map(u => {
        const meta = parseUserMeta(u);
        const dateLabel = u.created_at ? new Date(u.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
        return `
          <tr class="hover:bg-slate-50 transition">
            <td class="py-3 px-4">
              <div class="font-semibold text-slate-900 text-sm">${escapeHtml(meta.realName)}</div>
              <div class="font-mono text-xs text-slate-500">${escapeHtml(u.phone || u.account_number || '-')}</div>
            </td>
            <td class="py-3 px-4 font-mono text-xs text-slate-600">
              ${escapeHtml(u.member_id || '-')} · <span class="text-slate-900 font-semibold">${escapeHtml(u.package_level || 'LV0')}</span>
            </td>
            <td class="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">${formatMoney(u.balance)}</td>
            <td class="py-3 px-4 text-xs text-slate-500 font-mono">${escapeHtml(dateLabel)}</td>
            <td class="py-3 px-4 text-right">
              <div class="inline-flex items-center gap-1">
                <button type="button" onclick="openManualAdjustModal('${escapeHtml(u.phone)}')"
                  class="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-semibold cursor-pointer" title="Real-time + / - Balance">
                  ± Bal
                </button>
                <button type="button" onclick="openEditUserModal('${escapeHtml(u.phone)}')"
                  class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                  Edit
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }
  }
}

// ============================================================================
// RECHARGES SECTION
// ============================================================================
function setRechargeFilter(filter) {
  rechargeFilter = filter;
  document.querySelectorAll('.rc-filter-btn').forEach(btn => {
    const active = btn.dataset.filter === filter;
    btn.className = active
      ? 'rc-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white cursor-pointer'
      : 'rc-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer';
  });
  renderRechargesTable();
}

function renderRechargesTable() {
  const tbody = document.getElementById('recharges-table-body');
  if (!tbody) return;
  const q = (document.getElementById('recharge-search-input')?.value || '').trim().toLowerCase();

  let list = getRechargeList();
  if (rechargeFilter === 'pending') list = list.filter(r => classifyStatus(r.status) === 'pending');
  else if (rechargeFilter === 'approved') list = list.filter(r => classifyStatus(r.status) === 'approved');
  else if (rechargeFilter === 'rejected') list = list.filter(r => classifyStatus(r.status) === 'rejected');
  else if (rechargeFilter === 'today') list = list.filter(r => isSameLocalDay(r.created_at || r.date));

  if (q) {
    list = list.filter(r => {
      const u = usersByPhone.get(normalizePhone(r.phone));
      const meta = parseUserMeta(u);
      return (
        String(r.phone || '').toLowerCase().includes(q) ||
        String(r.order_id || r.out_trade_no || '').toLowerCase().includes(q) ||
        String(r.method || '').toLowerCase().includes(q) ||
        String(meta.realName || '').toLowerCase().includes(q)
      );
    });
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-400">No recharge records found for this filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(tx => {
    const statusKey = classifyStatus(tx.status);
    const isAuto = isAutoPaymentTx(tx);
    const u = usersByPhone.get(normalizePhone(tx.phone));
    const meta = parseUserMeta(u);
    const orderRef = tx.order_id || tx.out_trade_no || `#${tx.id}`;
    const isExtraDeposit = tx._sourceTable === 'deposits';

    const isUsdtVerify = statusKey === 'pending' && (Number(tx.amount) || 0) <= 0 && String(tx.method || '').toLowerCase().includes('usdt');
    const amountCellHtml = isUsdtVerify
      ? `<span class="text-xs font-semibold text-amber-600">Verifying USDT...</span>`
      : formatMoney(tx.amount);

    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3.5 px-4">
          <div class="font-mono text-xs font-semibold text-slate-900">${escapeHtml(orderRef)}</div>
          <div class="font-mono text-[11px] text-slate-400 mt-0.5">${escapeHtml(tx.date || (tx.created_at || '').split('T')[0])} · ${escapeHtml(tx.time || '')}</div>
        </td>
        <td class="py-3.5 px-4">
          <div class="font-semibold text-slate-900 text-sm">${escapeHtml(meta.realName)}</div>
          <div class="font-mono text-xs text-slate-500">${escapeHtml(tx.phone || '-')} ${u ? `· ${escapeHtml(u.package_level || 'LV0')}` : ''}</div>
        </td>
        <td class="py-3.5 px-4">
          <div class="text-xs font-medium text-slate-700">${escapeHtml(tx.method || 'Deposit')}</div>
          <div class="text-[11px] text-slate-400">${isAuto ? 'Automated Gateway' : 'Manual / Standard'}</div>
        </td>
        <td class="py-3.5 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">${amountCellHtml}</td>
        <td class="py-3.5 px-4">${renderStatusBadge(statusKey, isAuto && statusKey === 'approved')}</td>
        <td class="py-3.5 px-4 text-right">
          ${isExtraDeposit ? `<span class="text-[11px] font-mono text-slate-400">On-Chain Auto</span>` : `
          <div class="inline-flex items-center gap-1">
            <button type="button" onclick="handleRechargeAction('${tx.id}', 'approved')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'approved' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'}">
              Approve
            </button>
            <button type="button" onclick="handleRechargeAction('${tx.id}', 'pending')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'pending' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-700'}">
              Pending
            </button>
            <button type="button" onclick="handleRechargeAction('${tx.id}', 'rejected')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'rejected' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600'}">
              Reject
            </button>
          </div>`}
        </td>
      </tr>
    `;
  }).join('');
}

async function handleRechargeAction(txId, targetState) {
  const tx = getRechargeList().find(t => String(t.id) === String(txId)) || allTransactions.find(t => String(t.id) === String(txId));
  if (!tx) return;

  const prevState = classifyStatus(tx.status);
  if (prevState === targetState) {
    showToast(`Recharge is already marked as ${targetState}.`);
    return;
  }

  const newStatusStr = targetState === 'approved'
    ? 'অনুমোদিত'
    : (targetState === 'rejected' ? 'অসফল (Failed)' : 'মুলতবি (Pending)');

  const amt = Number(tx.amount) || 0;
  const actualAmt = Number(tx.actual) || 0;
  if (targetState === 'approved' && amt <= 0 && actualAmt <= 0) {
    showToast('Cannot approve 0.00 USDT order before USDT is received on-chain.', 'error');
    return;
  }
  const normPhone = normalizePhone(tx.phone);
  const orderKey = extractOrderIdFromTx(tx);
  const txUpdatePayload = {
    status: newStatusStr,
    ratio: targetState === 'approved' ? '100%' : '0%',
    actual: targetState === 'approved' ? amt : 0
  };

  try {
    let txErr = null;
    if (tx.id && !String(tx.id).startsWith('dep_')) {
      const resById = await supabaseClient
        .from('transactions')
        .update(txUpdatePayload)
        .eq('id', tx.id);
      txErr = resById.error;
    } else if (orderKey) {
      const resByOrd = await supabaseClient
        .from('transactions')
        .update(txUpdatePayload)
        .eq('type', 'deposit')
        .ilike('method', `%${orderKey}%`);
      txErr = resByOrd.error;
    }

    if (txErr) {
      showToast('Failed to update recharge status: ' + txErr.message, 'error');
      return;
    }

    let balanceNote = '';
    if (normPhone && amt > 0) {
      const matchedUser = usersByPhone.get(normPhone) || allUsers.find(u => normalizePhone(u.phone || u.account_number) === normPhone);
      const dbPhone = matchedUser ? matchedUser.phone : normPhone;
      const { data: userRow } = await supabaseClient
        .from('users')
        .select('*')
        .eq('phone', dbPhone)
        .maybeSingle();

      if (userRow) {
        const rawOpt = parseRawUserOpt(userRow);
        const curFrozen = Number(rawOpt.frozen_balance) || 0;
        const curRechargeFrozen = Number(rawOpt.recharge_frozen_balance) || 0;
        const curRechargeAmt = Number(rawOpt.recharge_amount) || 0;
        let nextFrozen = curFrozen;
        let nextRechargeFrozen = curRechargeFrozen;
        let nextRechargeAmt = curRechargeAmt;
        if (prevState !== 'approved' && targetState === 'approved') {
          nextFrozen = Number((curFrozen + amt).toFixed(2));
          nextRechargeFrozen = Number((curRechargeFrozen + amt).toFixed(2));
          nextRechargeAmt = Number((curRechargeAmt + amt).toFixed(2));
          balanceNote = ` (+${formatMoney(amt)} credited to Frozen balance)`;
        } else if (prevState === 'approved' && targetState !== 'approved') {
          nextFrozen = Math.max(0, Number((curFrozen - amt).toFixed(2)));
          nextRechargeFrozen = Math.max(0, Number((curRechargeFrozen - amt).toFixed(2)));
          nextRechargeAmt = Math.max(0, Number((curRechargeAmt - amt).toFixed(2)));
          balanceNote = ` (-${formatMoney(amt)} reverted from Frozen balance)`;
        }

        if (nextFrozen !== curFrozen || nextRechargeFrozen !== curRechargeFrozen || nextRechargeAmt !== curRechargeAmt) {
          rawOpt.frozen_balance = nextFrozen;
          rawOpt.recharge_frozen_balance = nextRechargeFrozen;
          rawOpt.recharge_amount = nextRechargeAmt;
          await supabaseClient
            .from('users')
            .update({
              bkash_optional: JSON.stringify(rawOpt),
              updated_at: new Date().toISOString()
            })
            .eq('phone', userRow.phone);
        }
      }
    }

    showToast(`Recharge ${targetState.toUpperCase()}${balanceNote}`, 'success');
    await refreshAllData(false);
  } catch (err) {
    showToast('Error updating recharge: ' + (err.message || 'Unknown'), 'error');
  }
}

// ============================================================================
// WITHDRAWALS SECTION
// ============================================================================
function setWithdrawFilter(filter) {
  withdrawFilter = filter;
  document.querySelectorAll('.wd-filter-btn').forEach(btn => {
    const active = btn.dataset.filter === filter;
    btn.className = active
      ? 'wd-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white cursor-pointer'
      : 'wd-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer';
  });
  renderWithdrawalsTable();
}

function getUserPayoutSummary(tx, u) {
  const meta = parseUserMeta(u);
  const methodStr = String(tx.method || 'bKash');
  let targetWallet = '';
  let holderName = meta.realName;

  if (methodStr.toLowerCase().includes('usdt')) {
    targetWallet = meta.usdtAddress || '';
    holderName = meta.usdtName || meta.realName;
  } else if (methodStr.includes('নগদ') || methodStr.toLowerCase().includes('nagad')) {
    targetWallet = meta.nagadPhone || '';
    holderName = meta.nagadName || meta.realName;
  } else {
    targetWallet = u?.bkash_phone || '';
    holderName = u?.bkash_name || meta.realName;
  }

  // Extract inline account from tx.method if present e.g. "বিকাশ (017...)"
  const parenMatch = methodStr.match(/\(([^)]+)\)/);
  if (!targetWallet && parenMatch && parenMatch[1]) {
    targetWallet = parenMatch[1];
  }

  return { methodStr, targetWallet, holderName, meta };
}

function renderWithdrawalsTable() {
  const tbody = document.getElementById('withdrawals-table-body');
  if (!tbody) return;
  const q = (document.getElementById('withdraw-search-input')?.value || '').trim().toLowerCase();

  let list = getWithdrawalList();
  if (withdrawFilter === 'pending') list = list.filter(w => classifyStatus(w.status) === 'pending');
  else if (withdrawFilter === 'approved') list = list.filter(w => classifyStatus(w.status) === 'approved');
  else if (withdrawFilter === 'rejected') list = list.filter(w => classifyStatus(w.status) === 'rejected');
  else if (withdrawFilter === 'today') list = list.filter(w => isSameLocalDay(w.created_at || w.date));

  if (q) {
    list = list.filter(w => {
      const u = usersByPhone.get(normalizePhone(w.phone));
      const { targetWallet, holderName } = getUserPayoutSummary(w, u);
      return (
        String(w.phone || '').toLowerCase().includes(q) ||
        String(w.method || '').toLowerCase().includes(q) ||
        String(targetWallet || '').toLowerCase().includes(q) ||
        String(holderName || '').toLowerCase().includes(q)
      );
    });
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-400">No withdrawal requests match this filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(tx => {
    const statusKey = classifyStatus(tx.status);
    const u = usersByPhone.get(normalizePhone(tx.phone));
    const { methodStr, targetWallet, holderName } = getUserPayoutSummary(tx, u);
    const netAmount = Number(tx.actual) || (Number(tx.amount) * 0.5);

    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3.5 px-4">
          <div class="font-mono text-xs text-slate-900">${escapeHtml(tx.date || (tx.created_at || '').split('T')[0])}</div>
          <div class="font-mono text-[11px] text-slate-400 mt-0.5">${escapeHtml(tx.time || '')}</div>
        </td>
        <td class="py-3.5 px-4">
          <div class="font-semibold text-slate-900 text-sm">${escapeHtml(holderName)}</div>
          <div class="font-mono text-xs text-slate-500">
            ${escapeHtml(tx.phone || '-')} ${u ? `· ${escapeHtml(u.package_level || 'LV0')} · Bal: ${formatMoney(u.balance)}` : ''}
          </div>
        </td>
        <td class="py-3.5 px-4">
          <div class="text-xs font-semibold text-slate-700">${escapeHtml(methodStr)}</div>
          <div class="flex items-center gap-1.5 mt-0.5">
            <span class="font-mono text-xs text-slate-700">${escapeHtml(targetWallet || 'Not bound')}</span>
            ${targetWallet ? `<button type="button" onclick="copyToClipboard('${escapeHtml(targetWallet)}', 'Wallet')" class="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer">Copy</button>` : ''}
          </div>
        </td>
        <td class="py-3.5 px-4 text-right">
          <div class="font-mono font-semibold text-slate-900 tabular-nums">${formatMoney(tx.amount)}</div>
          <div class="font-mono text-[11px] text-emerald-700 tabular-nums">Net: ${formatMoney(netAmount)} (${escapeHtml(tx.ratio || '50%')})</div>
        </td>
        <td class="py-3.5 px-4">${renderStatusBadge(statusKey)}</td>
        <td class="py-3.5 px-4 text-right">
          <div class="inline-flex items-center gap-1">
            <button type="button" onclick="openInspectModal('${tx.id}')"
              class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              Info
            </button>
            <button type="button" onclick="handleWithdrawAction('${tx.id}', 'approved')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'approved' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'}">
              Approve
            </button>
            <button type="button" onclick="handleWithdrawAction('${tx.id}', 'pending')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'pending' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-700'}">
              Pending
            </button>
            <button type="button" onclick="handleWithdrawAction('${tx.id}', 'rejected')"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${statusKey === 'rejected' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600'}">
              Reject
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleWithdrawAction(txId, targetState) {
  const tx = allTransactions.find(t => String(t.id) === String(txId));
  if (!tx) return;

  const prevState = classifyStatus(tx.status);
  if (prevState === targetState) {
    showToast(`Withdrawal is already marked as ${targetState}.`);
    return;
  }

  const newStatusStr = targetState === 'approved'
    ? 'অনুমোদিত'
    : (targetState === 'rejected' ? 'বাতিল (Rejected)' : 'মুলতবি (Pending)');

  const amt = Number(tx.amount) || 0;
  const normPhone = normalizePhone(tx.phone);

  try {
    const { error: txErr } = await supabaseClient
      .from('transactions')
      .update({ status: newStatusStr })
      .eq('id', tx.id);

    if (txErr) {
      showToast('Failed to update withdrawal: ' + txErr.message, 'error');
      return;
    }

    // Balance refund / re-deduct safety:
    // User balance was deducted upon withdrawal request submission.
    // Transitioning non-rejected -> rejected refunds `amt` back to user balance.
    // Transitioning rejected -> pending/approved re-deducts `amt`.
    let note = '';
    if (normPhone && amt > 0) {
      const { data: userRow } = await supabaseClient
        .from('users')
        .select('*')
        .eq('phone', normPhone)
        .maybeSingle();

      if (userRow) {
        const curBal = Number(userRow.balance) || 0;
        const rawOpt = parseRawUserOpt(userRow);
        const curCashoutAmt = Number(rawOpt.cashout_amount) || 0;
        let nextBal = curBal;
        let nextCashoutAmt = curCashoutAmt;
        if (prevState !== 'rejected' && targetState === 'rejected') {
          nextBal = Number((curBal + amt).toFixed(2));
          nextCashoutAmt = Math.max(0, Number((curCashoutAmt - amt).toFixed(2)));
          note = ` (+${formatMoney(amt)} refunded to user)`;
        } else if (prevState === 'rejected' && targetState !== 'rejected') {
          nextBal = Math.max(0, Number((curBal - amt).toFixed(2)));
          nextCashoutAmt = Number((curCashoutAmt + amt).toFixed(2));
          note = ` (-${formatMoney(amt)} re-deducted)`;
        }
        if (nextBal !== curBal || nextCashoutAmt !== curCashoutAmt) {
          rawOpt.cashout_amount = nextCashoutAmt;
          await supabaseClient
            .from('users')
            .update({
              balance: nextBal,
              bkash_optional: JSON.stringify(rawOpt),
              updated_at: new Date().toISOString()
            })
            .eq('phone', normPhone);
        }
      }
    }

    showToast(`Withdrawal marked ${targetState.toUpperCase()}${note}`, 'success');
    closeInspectModal();
    await refreshAllData(false);
  } catch (err) {
    showToast('Error updating withdrawal: ' + (err.message || 'Unknown'), 'error');
  }
}

function openInspectModal(txId) {
  const tx = allTransactions.find(t => String(t.id) === String(txId));
  if (!tx) return;
  const u = usersByPhone.get(normalizePhone(tx.phone));
  const { methodStr, targetWallet, holderName, meta } = getUserPayoutSummary(tx, u);
  const statusKey = classifyStatus(tx.status);
  const netAmount = Number(tx.actual) || (Number(tx.amount) * 0.5);

  const sub = document.getElementById('inspect-wd-subtitle');
  const body = document.getElementById('inspect-wd-body');
  if (sub) sub.textContent = `Tx #${tx.id} · ${tx.date || ''} ${tx.time || ''}`;
  if (body) {
    body.innerHTML = `
      <div class="grid grid-cols-2 gap-3 bg-slate-50 rounded-lg p-3.5">
        <div>
          <div class="text-[11px] uppercase text-slate-500 font-medium">Requested Amount</div>
          <div class="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5">${formatMoney(tx.amount)}</div>
        </div>
        <div>
          <div class="text-[11px] uppercase text-slate-500 font-medium">Net Payable (${escapeHtml(tx.ratio || '50%')})</div>
          <div class="text-lg font-bold font-mono text-emerald-700 tabular-nums mt-0.5">${formatMoney(netAmount)}</div>
        </div>
      </div>

      <div class="space-y-2.5 rounded-lg p-3.5 bg-slate-50">
        <div class="flex justify-between text-xs"><span class="text-slate-500">Account Phone</span><span class="font-mono text-slate-900 font-semibold">${escapeHtml(tx.phone || '-')}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Full / Real Name</span><span class="text-slate-900 font-semibold">${escapeHtml(holderName)}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Member ID / Level</span><span class="font-mono text-slate-700">${escapeHtml(u?.member_id || '-')} · ${escapeHtml(u?.package_level || 'LV0')}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Current User Balance</span><span class="font-mono text-emerald-700 font-semibold">${u ? formatMoney(u.balance) : '-'}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Payout Channel</span><span class="text-slate-900 font-semibold">${escapeHtml(methodStr)}</span></div>
        <div class="flex justify-between items-center text-xs pt-2 border-t border-slate-200/70">
          <span class="text-slate-500">Destination Wallet</span>
          <span class="flex items-center gap-2 font-mono text-slate-900 font-bold">
            ${escapeHtml(targetWallet || 'Not Set')}
            ${targetWallet ? `<button type="button" onclick="copyToClipboard('${escapeHtml(targetWallet)}', 'Payout Account')" class="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-sans font-semibold cursor-pointer">Copy</button>` : ''}
          </span>
        </div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Bound bKash</span><span class="font-mono text-slate-700">${escapeHtml(u?.bkash_phone || '-')}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Bound Nagad</span><span class="font-mono text-slate-700">${escapeHtml(meta.nagadPhone || '-')}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Bound USDT BEP20</span><span class="font-mono text-slate-700 truncate max-w-[230px]">${escapeHtml(meta.usdtAddress || '-')}</span></div>
        <div class="flex justify-between text-xs"><span class="text-slate-500">Current Status</span><span>${renderStatusBadge(statusKey)}</span></div>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2 pt-2">
        <button type="button" onclick="handleWithdrawAction('${tx.id}', 'rejected')"
          class="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white text-xs font-semibold cursor-pointer">
          Reject &amp; Refund
        </button>
        <button type="button" onclick="handleWithdrawAction('${tx.id}', 'pending')"
          class="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
          Set Pending
        </button>
        <button type="button" onclick="handleWithdrawAction('${tx.id}', 'approved')"
          class="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
          Approve Payout
        </button>
      </div>
    `;
  }

  const modal = document.getElementById('inspect-withdraw-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeInspectModal() {
  const modal = document.getElementById('inspect-withdraw-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

// ============================================================================
// USERS & BALANCES SECTION
// ============================================================================
function renderUsersTable() {
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;

  const q = (document.getElementById('user-search-input')?.value || '').trim().toLowerCase();
  const lvlFilter = document.getElementById('user-level-filter')?.value || 'ALL';

  let list = allUsers.slice();
  if (lvlFilter === 'TODAY') {
    list = list.filter(u => isSameLocalDay(u.created_at));
  } else if (lvlFilter !== 'ALL') {
    list = list.filter(u => String(u.package_level || 'LV0').toUpperCase() === lvlFilter);
  }

  if (q) {
    list = list.filter(u => {
      const meta = parseUserMeta(u);
      return (
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.account_number || '').toLowerCase().includes(q) ||
        String(u.member_id || '').toLowerCase().includes(q) ||
        String(u.invite_code || '').toLowerCase().includes(q) ||
        String(u.superior_id || '').toLowerCase().includes(q) ||
        String(meta.realName || '').toLowerCase().includes(q)
      );
    });
  }

  const countEl = document.getElementById('users-showing-count');
  if (countEl) countEl.textContent = list.length.toLocaleString('en-US');

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-xs text-slate-400">No users matched your search.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(u => {
    const meta = parseUserMeta(u);
    const joinedDate = u.created_at ? new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
    const payouts = [
      u.bkash_phone ? `bKash: ${u.bkash_phone}` : '',
      meta.nagadPhone ? `Nagad: ${meta.nagadPhone}` : '',
      meta.usdtAddress ? `USDT: ${meta.usdtAddress.slice(0, 8)}...` : ''
    ].filter(Boolean).join(' · ') || 'None';

    const isBanned = meta.accountStatus === 'banned';
    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3.5 px-4">
          <div class="flex items-center gap-2">
            <span class="font-semibold text-slate-900 text-sm">${escapeHtml(meta.realName)}</span>
            ${isBanned ? `<span class="text-[11px] font-semibold text-rose-600">Suspended</span>` : ''}
          </div>
          <div class="font-mono text-xs text-slate-500">${escapeHtml(u.phone || u.account_number || '-')}</div>
        </td>
        <td class="py-3.5 px-4 font-mono text-xs text-slate-600">
          <div>ID: <span class="text-slate-900 font-medium">${escapeHtml(u.member_id || '-')}</span></div>
          <div class="text-[11px] text-slate-400">Ref: ${escapeHtml(u.invite_code || '-')} · Sup: ${escapeHtml(u.superior_id || '11')}</div>
        </td>
        <td class="py-3.5 px-4">
          <span class="font-mono text-xs font-semibold ${u.package_level && u.package_level !== 'LV0' ? 'text-slate-900' : 'text-slate-400'}">${escapeHtml(u.package_level || 'LV0')}</span>
        </td>
        <td class="py-3.5 px-4 text-right font-mono tabular-nums">
          <div class="font-semibold text-emerald-700">${formatMoney(u.balance)}</div>
          ${meta.frozenBalance > 0 ? `<div class="text-[11px] font-medium text-sky-700">Frozen: ${formatMoney(meta.frozenBalance)}</div>` : ''}
        </td>
        <td class="py-3.5 px-4 text-xs text-slate-600 font-mono max-w-[220px] truncate" title="${escapeHtml(payouts)}">${escapeHtml(payouts)}</td>
        <td class="py-3.5 px-4 text-xs text-slate-500 font-mono">${escapeHtml(joinedDate)}</td>
        <td class="py-3.5 px-4 text-right">
          <div class="inline-flex items-center justify-end gap-1.5">
            <button type="button" onclick="openManualAdjustModal('${escapeHtml(u.phone)}')"
              class="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-semibold transition cursor-pointer" title="Real-Time + Add / - Minus Balance">
              ± Bal
            </button>
            <button type="button" onclick="openEditUserModal('${escapeHtml(u.phone)}')"
              class="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white text-xs font-semibold transition cursor-pointer">
              Control
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function openEditUserModal(phoneKey) {
  const norm = normalizePhone(phoneKey);
  const u = usersByPhone.get(norm) || allUsers.find(x => String(x.phone) === String(phoneKey));
  if (!u) return;

  const meta = parseUserMeta(u);
  document.getElementById('edit-user-phone-key').value = u.phone;
  document.getElementById('edit-user-subtitle').textContent = `Phone: ${u.phone} · Member ID: ${u.member_id || '-'}`;
  document.getElementById('edit-user-balance').value = Number(u.balance || 0).toFixed(2);
  const frozenInp = document.getElementById('edit-user-frozen-balance');
  if (frozenInp) frozenInp.value = Number(meta.frozenBalance || 0).toFixed(2);
  document.getElementById('edit-user-level').value = u.package_level || 'LV0';
  document.getElementById('edit-user-name').value = meta.realName || u.name || '';
  document.getElementById('edit-user-superior').value = u.superior_id || '';
  document.getElementById('edit-user-status').value = meta.accountStatus || 'active';
  document.getElementById('edit-user-password').value = u.plain_password || '';
  document.getElementById('edit-user-fundpass').value = meta.fundPassword || '';
  document.getElementById('edit-user-bkash-phone').value = u.bkash_phone || '';
  document.getElementById('edit-user-bkash-name').value = u.bkash_name || '';
  document.getElementById('edit-user-nagad-phone').value = meta.nagadPhone || '';
  document.getElementById('edit-user-usdt-address').value = meta.usdtAddress || '';

  resetEditUserDeleteButton();
  const modal = document.getElementById('edit-user-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function resetEditUserDeleteButton() {
  const btn = document.getElementById('edit-user-delete-btn');
  if (!btn) return;
  if (btn._confirmTimer) {
    clearTimeout(btn._confirmTimer);
    btn._confirmTimer = null;
  }
  btn.dataset.confirmPending = '';
  btn.disabled = false;
  btn.textContent = 'Delete Account';
  btn.className = 'px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition cursor-pointer';
}

function closeEditUserModal() {
  resetEditUserDeleteButton();
  const modal = document.getElementById('edit-user-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function applyRealtimeBalanceDelta(phoneKey, rawDelta, walletType = 'available', options = {}) {
  const norm = normalizePhone(phoneKey);
  const cachedUser = usersByPhone.get(norm) || allUsers.find(x => String(x.phone) === String(phoneKey));
  const lookupPhone = cachedUser ? cachedUser.phone : (norm || String(phoneKey || '').trim());
  const delta = Number(rawDelta) || 0;

  if (!lookupPhone || delta === 0 || isNaN(delta)) {
    showToast('Enter a valid non-zero amount.', 'error');
    return false;
  }

  try {
    let { data: userRow, error: findErr } = await supabaseClient
      .from('users')
      .select('*')
      .eq('phone', lookupPhone)
      .maybeSingle();

    if ((!userRow || findErr) && norm && norm !== lookupPhone) {
      const resAlt = await supabaseClient.from('users').select('*').eq('phone', norm).maybeSingle();
      userRow = resAlt.data;
      findErr = resAlt.error;
    }

    if (findErr || !userRow) {
      showToast(`User ${phoneKey} not found in database.`, 'error');
      return false;
    }

    const now = new Date();
    const rawOpt = parseRawUserOpt(userRow);
    let updatePayload = { updated_at: now.toISOString() };
    let prevVal = 0;
    let nextVal = 0;
    let nextAvail = Number(userRow.balance) || 0;
    let nextFrozen = Number(rawOpt.frozen_balance) || 0;

    if (walletType === 'frozen') {
      prevVal = nextFrozen;
      nextFrozen = Math.max(0, Number((prevVal + delta).toFixed(2)));
      nextVal = nextFrozen;
      const actualDiff = Number((nextFrozen - prevVal).toFixed(2));
      const curRechargeFrozen = Number(rawOpt.recharge_frozen_balance) || 0;
      rawOpt.frozen_balance = nextFrozen;
      rawOpt.recharge_frozen_balance = Math.max(0, Number((curRechargeFrozen + actualDiff).toFixed(2)));
      if (options.isRechargeCredit && actualDiff > 0) {
        rawOpt.recharge_amount = Number(((Number(rawOpt.recharge_amount) || 0) + actualDiff).toFixed(2));
      }
      updatePayload.bkash_optional = JSON.stringify(rawOpt);
    } else {
      prevVal = nextAvail;
      nextAvail = Math.max(0, Number((prevVal + delta).toFixed(2)));
      nextVal = nextAvail;
      updatePayload.balance = nextAvail;
    }

    const { error: uErr } = await supabaseClient
      .from('users')
      .update(updatePayload)
      .eq('phone', userRow.phone);

    if (uErr) {
      showToast('Failed to update balance: ' + uErr.message, 'error');
      return false;
    }

    if (options.logRechargeTx && delta > 0) {
      const orderId = 'ADM' + Date.now();
      await supabaseClient.from('transactions').insert({
        phone: userRow.phone,
        type: 'deposit',
        amount: Math.abs(delta),
        actual: Math.abs(delta),
        ratio: '100%',
        status: 'অনুমোদিত',
        method: formatMethodWithOrderId(options.method || 'Admin Real-Time Credit', orderId),
        date: getTodayDateString(),
        time: now.toTimeString().split(' ')[0],
        created_at: now.toISOString()
      });
    }

    const editKey = document.getElementById('edit-user-phone-key')?.value;
    if (editKey && normalizePhone(editKey) === normalizePhone(userRow.phone)) {
      const availInp = document.getElementById('edit-user-balance');
      const frozenInp = document.getElementById('edit-user-frozen-balance');
      if (availInp) availInp.value = nextAvail.toFixed(2);
      if (frozenInp) frozenInp.value = nextFrozen.toFixed(2);
    }

    const label = walletType === 'frozen' ? 'Frozen' : 'Available';
    const signStr = delta >= 0 ? `+${formatMoney(delta)}` : `-${formatMoney(Math.abs(delta))}`;
    showToast(`Live ${label} ${signStr} for ${userRow.phone}: ${formatMoney(prevVal)} → ${formatMoney(nextVal)}`, 'success');
    await refreshAllData(false);
    return true;
  } catch (err) {
    showToast('Real-time balance update error: ' + (err.message || 'Unknown'), 'error');
    return false;
  }
}

async function quickBumpBalance(delta) {
  const phoneKey = document.getElementById('edit-user-phone-key')?.value;
  const walletType = document.getElementById('edit-live-bal-type')?.value || 'available';
  if (!phoneKey) return;
  await applyRealtimeBalanceDelta(phoneKey, delta, walletType);
}

async function applyCustomLiveModalDelta(sign) {
  const phoneKey = document.getElementById('edit-user-phone-key')?.value;
  const amtEl = document.getElementById('edit-live-delta-amount');
  const walletType = document.getElementById('edit-live-bal-type')?.value || 'available';
  const amt = parseFloat(amtEl?.value || '') || 0;
  if (!phoneKey) return;
  if (amt <= 0) {
    showToast('Enter a positive amount to add or minus.', 'error');
    amtEl?.focus();
    return;
  }
  const ok = await applyRealtimeBalanceDelta(phoneKey, (sign >= 0 ? 1 : -1) * amt, walletType);
  if (ok && amtEl) amtEl.value = '';
}

async function handleSaveUserForm(e) {
  e.preventDefault();
  const phoneKey = document.getElementById('edit-user-phone-key').value;
  const existing = usersByPhone.get(normalizePhone(phoneKey)) || allUsers.find(x => x.phone === phoneKey);
  if (!existing) return;

  const existingMeta = parseUserMeta(existing);
  const rawOpt = parseRawUserOpt(existing);
  const newName = document.getElementById('edit-user-name').value.trim() || 'Member';
  const newPlainPass = document.getElementById('edit-user-password').value.trim();

  const prevFrozen = Number(rawOpt.frozen_balance) || 0;
  const frozenInp = document.getElementById('edit-user-frozen-balance');
  const nextFrozen = frozenInp ? Math.max(0, parseFloat(frozenInp.value) || 0) : prevFrozen;
  const frozenReduction = Math.max(0, Number((prevFrozen - nextFrozen).toFixed(2)));
  const nextRechargeFrozen = Math.max(0, Math.min(nextFrozen, Number(rawOpt.recharge_frozen_balance || 0) - frozenReduction));

  const updatedMeta = Object.assign({}, rawOpt, {
    nagad_name: existingMeta.nagadName || newName,
    nagad_phone: document.getElementById('edit-user-nagad-phone').value.trim(),
    usdt_name: existingMeta.usdtName || newName,
    usdt_address: document.getElementById('edit-user-usdt-address').value.trim(),
    real_name: newName,
    fund_password: document.getElementById('edit-user-fundpass').value.trim(),
    account_status: document.getElementById('edit-user-status').value || 'active',
    frozen_balance: Number(nextFrozen.toFixed(2)),
    recharge_frozen_balance: Number(nextRechargeFrozen.toFixed(2))
  });

  const payload = {
    name: newName,
    balance: Math.max(0, parseFloat(document.getElementById('edit-user-balance').value) || 0),
    package_level: document.getElementById('edit-user-level').value || 'LV0',
    superior_id: document.getElementById('edit-user-superior').value.trim() || '11',
    plain_password: newPlainPass,
    bkash_phone: document.getElementById('edit-user-bkash-phone').value.trim(),
    bkash_name: document.getElementById('edit-user-bkash-name').value.trim(),
    bkash_optional: JSON.stringify(updatedMeta),
    updated_at: new Date().toISOString()
  };

  // Update password_hash too if admin changed plain_password
  if (newPlainPass && newPlainPass !== existing.plain_password) {
    payload.password_hash = await sha256(newPlainPass);
  }

  try {
    const { error } = await supabaseClient
      .from('users')
      .update(payload)
      .eq('phone', existing.phone);

    if (error) {
      showToast('Failed to update user: ' + error.message, 'error');
      return;
    }

    showToast(`Updated account ${existing.phone} successfully.`, 'success');
    closeEditUserModal();
    await refreshAllData(false);
  } catch (err) {
    showToast('Error saving user: ' + (err.message || 'Unknown'), 'error');
  }
}

async function deleteEditedUser() {
  const phoneKey = String(document.getElementById('edit-user-phone-key')?.value || '').trim();
  if (!phoneKey) return;
  if (phoneKey === 'SYSTEM_CONFIG') {
    showToast('System configuration record cannot be deleted.', 'error');
    return;
  }

  const delBtn = document.getElementById('edit-user-delete-btn');
  if (delBtn && delBtn.dataset.confirmPending !== '1') {
    delBtn.dataset.confirmPending = '1';
    delBtn.textContent = 'Click Again to Confirm Delete';
    delBtn.className = 'px-3.5 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition cursor-pointer';
    if (delBtn._confirmTimer) clearTimeout(delBtn._confirmTimer);
    delBtn._confirmTimer = setTimeout(function() {
      resetEditUserDeleteButton();
    }, 4500);
    return;
  }

  if (delBtn) {
    if (delBtn._confirmTimer) clearTimeout(delBtn._confirmTimer);
    delBtn.disabled = true;
    delBtn.textContent = 'Deleting...';
  }

  const norm = normalizePhone(phoneKey);
  const existing = usersByPhone.get(norm) || allUsers.find(x => String(x.phone) === phoneKey || String(x.account_number) === phoneKey);
  const keySet = new Set([phoneKey]);
  [phoneKey, norm, existing && existing.phone, existing && existing.account_number].forEach(function(val) {
    const raw = String(val || '').trim();
    if (!raw) return;
    keySet.add(raw);
    const n = normalizePhone(raw);
    if (n) {
      keySet.add(n);
      if (/^1[3-9]\d{8}$/.test(n)) {
        keySet.add('0' + n);
        keySet.add('880' + n);
        keySet.add('+880' + n);
      }
    }
  });
  const phoneVariants = Array.from(keySet).filter(Boolean);

  try {
    // 1. Delete primary user record(s) from Supabase users table
    const { data: deletedUsers, error: delErr } = await supabaseClient
      .from('users')
      .delete()
      .in('phone', phoneVariants)
      .select('phone');

    if (delErr) {
      resetEditUserDeleteButton();
      showToast('Delete failed: ' + delErr.message, 'error');
      return;
    }

    // Fallback: also delete by account_number in case phone column differed
    await supabaseClient
      .from('users')
      .delete()
      .in('account_number', phoneVariants);

    // 2. Remove related transactions and team records from server
    await supabaseClient
      .from('transactions')
      .delete()
      .in('phone', phoneVariants);

    await supabaseClient
      .from('team')
      .delete()
      .in('member_phone', phoneVariants);

    const teamSupKeys = Array.from(new Set(phoneVariants.concat([
      existing && existing.invite_code ? String(existing.invite_code).trim() : '',
      existing && existing.member_id ? String(existing.member_id).trim() : ''
    ].filter(Boolean))));

    await supabaseClient
      .from('team')
      .delete()
      .in('superior_phone', teamSupKeys);

    await supabaseClient
      .from('users')
      .update({ superior_id: '11' })
      .in('superior_id', teamSupKeys);

    if (existing && existing.member_id) {
      await supabaseClient
        .from('team')
        .delete()
        .eq('member_id', String(existing.member_id));
    }

    // 3. Verify deletion on server
    const { data: verifyRemaining } = await supabaseClient
      .from('users')
      .select('phone')
      .in('phone', phoneVariants);

    if (Array.isArray(verifyRemaining) && verifyRemaining.length > 0) {
      resetEditUserDeleteButton();
      showToast('Server blocked deletion of this account (check RLS policy).', 'error');
      return;
    }

    allUsers = allUsers.filter(u => !phoneVariants.includes(String(u.phone)) && !phoneVariants.includes(String(u.account_number)));
    phoneVariants.forEach(k => usersByPhone.delete(k));
    if (norm) usersByPhone.delete(norm);

    const countRemoved = Array.isArray(deletedUsers) ? deletedUsers.length : 1;
    showToast(`Account ${phoneKey} permanently deleted from server (${countRemoved} removed).`, 'success');
    closeEditUserModal();
    await refreshAllData(false);
  } catch (err) {
    resetEditUserDeleteButton();
    showToast('Error deleting user: ' + (err.message || 'Unknown'), 'error');
  }
}

// ============================================================================
// REAL-TIME BALANCE ADJUST MODAL (+ ADD / - MINUS)
// ============================================================================
function setManualAdjustOp(op) {
  const isSub = op === 'subtract';
  const hiddenOp = document.getElementById('manual-operation');
  if (hiddenOp) hiddenOp.value = isSub ? 'subtract' : 'add';

  const addBtn = document.getElementById('manual-op-add-btn');
  const subBtn = document.getElementById('manual-op-sub-btn');
  const submitBtn = document.getElementById('manual-adjust-submit-btn');

  if (addBtn) {
    addBtn.className = !isSub
      ? 'py-2 rounded-lg text-xs font-bold border border-emerald-600 bg-emerald-600 text-white transition cursor-pointer'
      : 'py-2 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition cursor-pointer';
  }
  if (subBtn) {
    subBtn.className = isSub
      ? 'py-2 rounded-lg text-xs font-bold border border-rose-600 bg-rose-600 text-white transition cursor-pointer'
      : 'py-2 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer';
  }
  if (submitBtn) {
    submitBtn.className = isSub
      ? 'px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer'
      : 'px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer';
    submitBtn.textContent = isSub ? '- Minus Balance Live' : '+ Add Balance Live';
  }
}

function updateManualAdjustUserPreview() {
  const rawPhone = document.getElementById('manual-user-phone')?.value || '';
  const preview = document.getElementById('manual-user-preview');
  if (!preview) return;
  const norm = normalizePhone(rawPhone);
  if (!norm) {
    preview.classList.add('hidden');
    preview.innerHTML = '';
    return;
  }
  const u = usersByPhone.get(norm) || allUsers.find(x => normalizePhone(x.phone || x.account_number) === norm);
  if (!u) {
    preview.classList.remove('hidden');
    preview.innerHTML = `<span class="text-slate-400">No user found for ${escapeHtml(norm)}</span>`;
    return;
  }
  const meta = parseUserMeta(u);
  preview.classList.remove('hidden');
  preview.innerHTML = `
    <span class="font-semibold text-slate-800 truncate">${escapeHtml(meta.realName)} (${escapeHtml(u.package_level || 'LV0')})</span>
    <span class="font-mono shrink-0 text-emerald-700 font-bold">Avail: ${formatMoney(u.balance)} <span class="text-sky-700">· Frozen: ${formatMoney(meta.frozenBalance)}</span></span>
  `;
}

function openManualAdjustModal(prefillPhone = '') {
  const modal = document.getElementById('manual-adjust-modal');
  const phoneInp = document.getElementById('manual-user-phone');
  const amtInp = document.getElementById('manual-amount');
  setManualAdjustOp('add');
  if (phoneInp) phoneInp.value = prefillPhone ? String(prefillPhone) : '';
  if (amtInp) amtInp.value = '';
  updateManualAdjustUserPreview();
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeManualAdjustModal() {
  const modal = document.getElementById('manual-adjust-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function handleManualAdjustSubmit(e) {
  e.preventDefault();
  const rawPhone = document.getElementById('manual-user-phone').value.trim();
  const normPhone = normalizePhone(rawPhone);
  const op = document.getElementById('manual-operation')?.value === 'subtract' ? 'subtract' : 'add';
  const walletType = document.getElementById('manual-wallet-type')?.value || 'available';
  const amount = parseFloat(document.getElementById('manual-amount').value) || 0;
  const method = document.getElementById('manual-method')?.value || 'Admin Real-Time Credit';

  if (!normPhone || amount <= 0) {
    showToast('Please enter a valid user phone and positive amount.', 'error');
    return;
  }

  const signedDelta = op === 'subtract' ? -Math.abs(amount) : Math.abs(amount);
  const isRechargeMethod = op === 'add' && (method.includes('bKash') || method.includes('Nagad') || method.includes('USDT'));
  const ok = await applyRealtimeBalanceDelta(normPhone, signedDelta, walletType, {
    logRechargeTx: isRechargeMethod,
    isRechargeCredit: isRechargeMethod,
    method: method
  });

  if (ok) {
    document.getElementById('manual-adjust-form')?.reset();
    setManualAdjustOp('add');
    closeManualAdjustModal();
  }
}

// ============================================================================
// SETTINGS & CSV EXPORTS
// ============================================================================
async function handleCredentialsSave(e) {
  e.preventDefault();
  const username = document.getElementById('settings-admin-username').value.trim();
  const newPass = document.getElementById('settings-admin-password').value;
  if (!username) return;

  const existing = await getStoredAdminCreds();
  const updated = {
    username: username,
    passwordHash: newPass ? await sha256(newPass) : existing.passwordHash
  };
  localStorage.setItem(STORAGE_KEYS.ADMIN_CREDS, JSON.stringify(updated));
  document.getElementById('settings-admin-password').value = '';
  document.getElementById('sidebar-admin-name').textContent = username;
  showToast('Admin credentials updated.', 'success');
}

function handleDbConfigSave(e) {
  e.preventDefault();
  const url = document.getElementById('settings-sb-url').value.trim();
  const key = document.getElementById('settings-sb-key').value.trim();
  if (!url || !key) return;
  localStorage.setItem(STORAGE_KEYS.SB_CONFIG, JSON.stringify({ url, key }));
  initSupabaseClient();
  refreshAllData(true);
}

function resetDatabaseDefaults() {
  localStorage.removeItem(STORAGE_KEYS.SB_CONFIG);
  initSupabaseClient();
  refreshAllData(true);
}

function exportCsv(kind) {
  let rows = [];
  let filename = 'export.csv';

  if (kind === 'users') {
    filename = `users-${getTodayDateString()}.csv`;
    rows.push(['Phone', 'Name', 'MemberID', 'PackageLevel', 'Balance', 'InviteCode', 'SuperiorID', 'bKash', 'Nagad', 'USDT', 'JoinedAt']);
    allUsers.forEach(u => {
      const m = parseUserMeta(u);
      rows.push([u.phone, m.realName, u.member_id, u.package_level, u.balance, u.invite_code, u.superior_id, u.bkash_phone || '', m.nagadPhone || '', m.usdtAddress || '', u.created_at]);
    });
  } else {
    const typeFilter = kind === 'withdraw' ? 'withdraw' : 'deposit';
    filename = `${typeFilter}s-${getTodayDateString()}.csv`;
    rows.push(['ID', 'Phone', 'Type', 'Amount', 'Net', 'Method', 'OrderID', 'Status', 'Date', 'Time']);
    const list = typeFilter === 'withdraw' ? getWithdrawalList() : getRechargeList();
    list.forEach(tx => {
      rows.push([tx.id, tx.phone, tx.type, tx.amount, tx.actual, tx.method, extractOrderIdFromTx(tx), tx.status, tx.date || '', tx.time || '']);
    });
  }

  const csvContent = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

// ============================================================================
// PLATFORM CONTROLS (SYNCED TO LIVE WEBSITE)
// ============================================================================
const DEFAULT_PLATFORM_CONTROLS = {
  withdrawEnabled: true,
  minWithdraw: 700,
  withdrawNetPercent: 50,
  minRecharge: 300,
  usdtRate: 125,
  usdtAddress: '0x74826F93F58Ae127FB6a77bFEFC5841B61bBDb16',
  telegramUrl: 'https://t.me/PW_Official_Manager_BD',
  managerId: '#PW-MANAGER-8802',
  bdRealOtpEnabled: true,
  cpanelOtpUrl: 'https://imcagro.top/send-api/send-otp'
};

const PACKAGE_LEVEL_KEYS = ['LV0', 'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6'];

const DEFAULT_PACKAGE_CONFIGS = {
  LV0: { count: 5, reward: 20, price: 0, validityDays: 5, nameBn: 'LV0', nameEn: 'LV0', nameHi: 'LV0' },
  LV1: { count: 6, reward: 30, price: 3500, validityDays: 30, nameBn: 'LV1', nameEn: 'LV1', nameHi: 'LV1' },
  LV2: { count: 12, reward: 40, price: 7500, validityDays: 30, nameBn: 'LV2', nameEn: 'LV2', nameHi: 'LV2' },
  LV3: { count: 15, reward: 50, price: 36000, validityDays: 30, nameBn: 'LV3', nameEn: 'LV3', nameHi: 'LV3' },
  LV4: { count: 25, reward: 60, price: 84000, validityDays: 30, nameBn: 'LV4', nameEn: 'LV4', nameHi: 'LV4' },
  LV5: { count: 35, reward: 70, price: 150000, validityDays: 30, nameBn: 'LV5', nameEn: 'LV5', nameHi: 'LV5' },
  LV6: { count: 50, reward: 100, price: 300000, validityDays: 30, comingSoon: true, nameBn: 'LV6', nameEn: 'LV6', nameHi: 'LV6' }
};

let latestSystemConfig = Object.assign({}, DEFAULT_PLATFORM_CONTROLS, {
  packages: cloneDefaultPackages()
});

function cloneDefaultPackages() {
  const out = {};
  PACKAGE_LEVEL_KEYS.forEach(lvl => {
    out[lvl] = Object.assign({}, DEFAULT_PACKAGE_CONFIGS[lvl]);
  });
  return out;
}

const LEGACY_ADMIN_PKG_RE = /^(ফ্রি স্তর|বেসিক প্যাকেজ|স্ট্যান্ডার্ড প্যাকেজ|সিলভার প্যাকেজ|গোল্ড প্যাকেজ|প্রিমিয়াম প্যাকেজ|এলিট প্যাকেজ|Free Tier|Basic Package|Standard Package|Silver Package|Gold Package|Premium Package|Elite Package|المستوى المجاني|الباقة الأساسية|الباقة القياسية|الباقة الفضية|الباقة الذهبية|الباقة المميزة|باقة النخبة|(এলিট|Elite|إيليت|एलीट)\s*LV[0-6])$/i;

function normalizePackagesMap(rawPackages) {
  const out = cloneDefaultPackages();
  if (!rawPackages || typeof rawPackages !== 'object') return out;
  PACKAGE_LEVEL_KEYS.forEach(lvl => {
    const src = rawPackages[lvl];
    if (!src || typeof src !== 'object') return;
    const def = DEFAULT_PACKAGE_CONFIGS[lvl];
    const parsedCount = parseInt(src.count, 10);
    const parsedReward = parseFloat(src.reward);
    const parsedPrice = parseFloat(src.price);
    const parsedValidity = parseInt(src.validityDays, 10);
    const rawBn = String(src.nameBn || '').trim();
    const rawEn = String(src.nameEn || '').trim();
    const rawHi = String(src.nameHi || '').trim();
    out[lvl] = {
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : def.count,
      reward: Number.isFinite(parsedReward) && parsedReward >= 0 ? parsedReward : def.reward,
      price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : def.price,
      validityDays: Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : def.validityDays,
      comingSoon: src.comingSoon == null ? Boolean(def.comingSoon) : Boolean(src.comingSoon),
      nameBn: (rawBn && !LEGACY_ADMIN_PKG_RE.test(rawBn)) ? rawBn : def.nameBn,
      nameEn: (rawEn && !LEGACY_ADMIN_PKG_RE.test(rawEn)) ? rawEn : def.nameEn,
      nameHi: (rawHi && !LEGACY_ADMIN_PKG_RE.test(rawHi)) ? rawHi : def.nameHi
    };
  });
  return out;
}

function syncEditUserPackageOptions(packagesObj) {
  const selectEl = document.getElementById('edit-user-level');
  if (!selectEl) return;
  const currentVal = selectEl.value;
  const pkgs = normalizePackagesMap(packagesObj);
  const rate = Number(latestSystemConfig && latestSystemConfig.usdtRate) || 126;
  PACKAGE_LEVEL_KEYS.forEach(lvl => {
    const opt = selectEl.querySelector(`option[value="${lvl}"]`);
    if (!opt) return;
    const pkg = pkgs[lvl];
    const usdPrice = Number(pkg.price) === 0 ? 0 : Number((Number(pkg.price) / rate).toFixed(2));
    const priceLabel = Number(pkg.price) === 0 ? 'Free' : `$${usdPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
    opt.textContent = `${lvl} (${pkg.nameEn} - ${priceLabel})${pkg.comingSoon ? ' · ⏳ Coming Soon' : ''}`;
  });
  if (currentVal) selectEl.value = currentVal;
}

function renderPackageConfigEditor(packagesObj) {
  const container = document.getElementById('package-configs-editor');
  if (!container) return;
  const pkgs = normalizePackagesMap(packagesObj);
  const rate = Number(latestSystemConfig && latestSystemConfig.usdtRate) || 126;

  container.innerHTML = PACKAGE_LEVEL_KEYS.map(lvl => {
    const p = pkgs[lvl];
    const dailyIncome = Number((p.count * p.reward).toFixed(2));
    const dailyUsd = Number((dailyIncome / rate).toFixed(2));
    const priceUsd = Number((Number(p.price || 0) / rate).toFixed(2));
    const badgeColor = lvl === 'LV0'
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : 'bg-slate-100 text-slate-800 border-slate-200';
    const isComingSoonRow = Boolean(p.comingSoon);
    const pricePreviewTxt = isComingSoonRow ? '⏳ Coming Soon' : `$${priceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return `
      <div class="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-3" data-pkg-row="${lvl}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-md border text-xs font-bold font-mono ${badgeColor}">${lvl}</span>
            <span class="text-xs font-semibold text-slate-700">${escapeHtml(p.nameBn)} · ${escapeHtml(p.nameEn)}</span>
            <label data-pkg-soon-wrap="${lvl}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer select-none ${isComingSoonRow ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-500 border border-slate-200'}"><input type="checkbox" data-pkg-level="${lvl}" data-pkg-field="comingSoon" class="pkg-cfg-soon accent-amber-500 cursor-pointer" ${isComingSoonRow ? 'checked' : ''} /><span>⏳ Coming Soon</span></label>
          </div>
          <div class="text-xs font-medium text-slate-500">
            দৈনিক আয় (Daily):
            <span class="font-mono font-bold text-emerald-700" data-pkg-income="${lvl}">$${dailyUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
            <span class="mx-1.5 text-slate-300">|</span>
            দাম: <span class="font-mono font-bold text-slate-800" data-pkg-price-usd="${lvl}">${pricePreviewTxt}</span>
            <span class="mx-1.5 text-slate-300">|</span>
            মেয়াদ: <span class="font-mono font-bold text-sky-700" data-pkg-validity-preview="${lvl}">${p.validityDays} দিন</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">দৈনিক কর্ম (Daily Tasks)</label>
            <input type="number" min="1" step="1" required
              data-pkg-level="${lvl}" data-pkg-field="count" value="${p.count}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">প্রতি কাজের বেস (Base BDT ÷ ${rate} = USD)</label>
            <input type="number" min="0" step="0.01" required
              data-pkg-level="${lvl}" data-pkg-field="reward" value="${p.reward}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">প্যাকেজ দাম বেস (Base BDT ÷ ${rate} = USD)</label>
            <input type="number" min="0" step="1" required
              data-pkg-level="${lvl}" data-pkg-field="price" value="${p.price}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">মেয়াদ / দিন (Validity Days)</label>
            <input type="number" min="1" step="1" required
              data-pkg-level="${lvl}" data-pkg-field="validityDays" value="${p.validityDays}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono font-semibold text-sky-700 focus:outline-none focus:border-slate-400" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">বাংলা নাম (Bangla)</label>
            <input type="text" required
              data-pkg-level="${lvl}" data-pkg-field="nameBn" value="${escapeHtml(p.nameBn)}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">English Name</label>
            <input type="text" required
              data-pkg-level="${lvl}" data-pkg-field="nameEn" value="${escapeHtml(p.nameEn)}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">हिन्दी नाम (Hindi)</label>
            <input type="text" required
              data-pkg-level="${lvl}" data-pkg-field="nameHi" value="${escapeHtml(p.nameHi)}"
              class="pkg-cfg-input w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-400" />
          </div>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.pkg-cfg-input').forEach(inp => {
    inp.addEventListener('input', () => {
      const lvl = inp.dataset.pkgLevel;
      if (!lvl) return;
      const curRate = Number(latestSystemConfig && latestSystemConfig.usdtRate) || 126;
      const countInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="count"]`);
      const rewardInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="reward"]`);
      const priceInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="price"]`);
      const valInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="validityDays"]`);
      const incEl = container.querySelector(`[data-pkg-income="${lvl}"]`);
      const priceUsdEl = container.querySelector(`[data-pkg-price-usd="${lvl}"]`);
      const valPrevEl = container.querySelector(`[data-pkg-validity-preview="${lvl}"]`);
      if (incEl && countInp && rewardInp) {
        const c = Math.max(0, parseInt(countInp.value || '0', 10) || 0);
        const r = Math.max(0, parseFloat(rewardInp.value || '0') || 0);
        const incUsd = Number(((c * r) / curRate).toFixed(2));
        incEl.textContent = `$${incUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
      }
      if (priceUsdEl && priceInp) {
        const prUsd = Number((Math.max(0, parseFloat(priceInp.value || '0') || 0) / curRate).toFixed(2));
        const soon = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="comingSoon"]`)?.checked;
        if (!soon) priceUsdEl.textContent = `$${prUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (valPrevEl && valInp) {
        const v = Math.max(1, parseInt(valInp.value || '1', 10) || 1);
        valPrevEl.textContent = `${v} দিন`;
      }
    });
  });
  container.querySelectorAll('.pkg-cfg-soon').forEach(chk => chk.addEventListener('change', () => {
    const lvl = chk.dataset.pkgLevel;
    const wrap = container.querySelector(`[data-pkg-soon-wrap="${lvl}"]`);
    if (wrap) wrap.className = `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer select-none ${chk.checked ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-500 border border-slate-200'}`;
    const priceEl = container.querySelector(`[data-pkg-price-usd="${lvl}"]`);
    const priceInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="price"]`);
    if (priceEl) { const rate = Number(latestSystemConfig?.usdtRate) || 126; const value = Number(((parseFloat(priceInp?.value || '0') || 0) / rate).toFixed(2)); priceEl.textContent = chk.checked ? '⏳ Coming Soon' : `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
  }));
}

function collectPackagesFromForm() {
  const container = document.getElementById('package-configs-editor');
  if (!container) return latestSystemConfig.packages || cloneDefaultPackages();
  const out = {};
  PACKAGE_LEVEL_KEYS.forEach(lvl => {
    const def = DEFAULT_PACKAGE_CONFIGS[lvl];
    const getVal = field => {
      const el = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="${field}"]`);
      return el ? el.value : '';
    };
    const countVal = parseInt(getVal('count'), 10);
    const rewardVal = parseFloat(getVal('reward'));
    const priceVal = parseFloat(getVal('price'));
    const validityVal = parseInt(getVal('validityDays'), 10);
    const comingSoonEl = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="comingSoon"]`);
    out[lvl] = {
      count: Number.isFinite(countVal) && countVal >= 1 ? countVal : def.count,
      reward: Number.isFinite(rewardVal) && rewardVal >= 0 ? rewardVal : def.reward,
      price: Number.isFinite(priceVal) && priceVal >= 0 ? priceVal : def.price,
      validityDays: Number.isFinite(validityVal) && validityVal >= 1 ? validityVal : def.validityDays,
      comingSoon: Boolean(comingSoonEl && comingSoonEl.checked),
      nameBn: String(getVal('nameBn')).trim() || def.nameBn,
      nameEn: String(getVal('nameEn')).trim() || def.nameEn,
      nameHi: String(getVal('nameHi')).trim() || def.nameHi
    };
  });
  return out;
}

function resetPackageConfigsToDefault() {
  renderPackageConfigEditor(DEFAULT_PACKAGE_CONFIGS);
  showToast('Default package values loaded in form. Click "Save Package & Task Settings" to apply live.', 'success');
}

function hydratePlatformControlsForm(sysRow) {
  let parsed = {};
  if (sysRow && sysRow.bkash_optional) {
    try {
      parsed = typeof sysRow.bkash_optional === 'string'
        ? JSON.parse(sysRow.bkash_optional)
        : sysRow.bkash_optional;
    } catch (e) {}
  }
  const normalizedPkgs = normalizePackagesMap(parsed.packages);
  const cfg = Object.assign({}, DEFAULT_PLATFORM_CONTROLS, parsed, { packages: normalizedPkgs });
  latestSystemConfig = cfg;
  const depositAddressEl = document.getElementById('admin-deposit-address-current');
  if (depositAddressEl) depositAddressEl.textContent = cfg.usdtAddress || '';

  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  setVal('pc-withdraw-enabled', cfg.withdrawEnabled === false ? 'false' : 'true');
  setVal('pc-min-withdraw', cfg.minWithdraw);
  setVal('pc-withdraw-ratio', cfg.withdrawNetPercent);
  setVal('pc-min-recharge', cfg.minRecharge);
  setVal('pc-usdt-rate', cfg.usdtRate);
  setVal('pc-usdt-address', cfg.usdtAddress);
  setVal('pc-telegram-url', cfg.telegramUrl);
  setVal('pc-manager-id', cfg.managerId);
  setVal('pc-bd-real-otp-enabled', cfg.bdRealOtpEnabled === false ? 'false' : 'true');
  setVal('pc-cpanel-otp-url', cfg.cpanelOtpUrl || '');

  renderPackageConfigEditor(normalizedPkgs);
  syncEditUserPackageOptions(normalizedPkgs);
}

async function saveSystemConfigPayload(configObj, successMsg) {
  try {
    const { error } = await supabaseClient.from('users').upsert({
      phone: 'SYSTEM_CONFIG',
      account_number: 'SYSTEM_CONFIG',
      name: 'Platform Configuration',
      member_id: 'SYSCONFIG',
      package_level: 'LV0',
      balance: 0,
      bkash_optional: JSON.stringify(configObj),
      updated_at: new Date().toISOString()
    }, { onConflict: 'phone' });

    if (error) {
      showToast('Failed to save configuration: ' + error.message, 'error');
      return false;
    }

    latestSystemConfig = configObj;
    showToast(successMsg, 'success');
    await refreshAllData(false);
    return true;
  } catch (err) {
    showToast('Error saving configuration: ' + (err.message || 'Unknown'), 'error');
    return false;
  }
}

function broadcastSystemConfigUpdate(configObj) {
  const ts = Date.now();
  try { localStorage.setItem('alo_system_config_updated_at', String(ts)); } catch (e) {}
  try { const ch = new BroadcastChannel('alo_system_config_sync'); ch.postMessage({ type: 'SYSTEM_CONFIG_UPDATED', config: configObj, ts }); ch.close(); } catch (e) {}
}

async function saveDepositAddressFromAdmin() {
  const input = document.getElementById('admin-deposit-address-input');
  const addr = String((input && input.value) || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) return showToast('Invalid BEP20 address: must start with 0x followed by 40 hex characters (42 total).', 'error');
  if (!confirm('Change the deposit address to ' + addr + ' ? All users will see this address immediately.')) return;
  const configObj = Object.assign({}, latestSystemConfig || {}, window.aloPlatformConfig || {}, { usdtAddress: addr });
  if (!await saveSystemConfigPayload(configObj, 'Deposit address updated and synced to the live site.')) return;
  broadcastSystemConfigUpdate(configObj);
  const cur = document.getElementById('admin-deposit-address-current'); if (cur) cur.textContent = addr;
  document.getElementById('admin-deposit-address-editor')?.classList.add('hidden');
}

async function handlePlatformControlsSave(e) {
  e.preventDefault();
  const rawOtpUrl = (document.getElementById('pc-cpanel-otp-url')?.value || '').trim().replace(/\/+$/, '');
  const configObj = Object.assign({}, latestSystemConfig, {
    withdrawEnabled: document.getElementById('pc-withdraw-enabled').value !== 'false',
    minWithdraw: parseFloat(document.getElementById('pc-min-withdraw').value) || 700,
    withdrawNetPercent: parseFloat(document.getElementById('pc-withdraw-ratio').value) || 50,
    minRecharge: parseFloat(document.getElementById('pc-min-recharge').value) || 300,
    usdtRate: parseFloat(document.getElementById('pc-usdt-rate').value) || 125,
    usdtAddress: document.getElementById('pc-usdt-address').value.trim(),
    telegramUrl: document.getElementById('pc-telegram-url').value.trim(),
    managerId: document.getElementById('pc-manager-id').value.trim(),
    bdRealOtpEnabled: (document.getElementById('pc-bd-real-otp-enabled')?.value || 'true') !== 'false',
    cpanelOtpUrl: rawOtpUrl,
    packages: normalizePackagesMap(latestSystemConfig.packages)
  });

  await saveSystemConfigPayload(configObj, 'Platform rules saved and synced to live website.');
}

async function handlePackageControlsSave(e) {
  e.preventDefault();
  const packagesObj = collectPackagesFromForm();
  const configObj = Object.assign({}, DEFAULT_PLATFORM_CONTROLS, latestSystemConfig, {
    packages: packagesObj
  });

  await saveSystemConfigPayload(configObj, 'Packages, daily tasks, amounts & language names saved live!');
}

// ============================================================================
// NAVIGATION & INIT
// ============================================================================
const SECTION_TITLES = {
  overview: 'Overview Dashboard',
  recharges: 'Recharge Control & Auto-Payments',
  withdrawals: 'Withdrawal Requests & Payouts',
  users: 'User Directory & Balance Control',
  platform: 'Platform Rules & Packages',
  settings: 'System & Connection Settings'
};

function switchSection(section) {
  currentSection = section;
  Object.keys(SECTION_TITLES).forEach(key => {
    const el = document.getElementById(`section-${key}`);
    if (el) el.classList.toggle('hidden', key !== section);
  });

  document.querySelectorAll('.nav-item').forEach(btn => {
    const active = btn.dataset.nav === section;
    btn.className = active
      ? 'nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-semibold text-slate-900 bg-slate-100 transition cursor-pointer'
      : 'nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer';
  });

  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = SECTION_TITLES[section] || 'Admin Console';

  toggleMobileSidebar(false);
}

function toggleMobileSidebar(open) {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (!sidebar || !backdrop) return;
  if (open) {
    sidebar.classList.remove('-translate-x-full');
    backdrop.classList.remove('hidden');
  } else {
    sidebar.classList.add('-translate-x-full');
    backdrop.classList.add('hidden');
  }
}

async function enterAdminShell(username) {
  document.getElementById('admin-login-screen')?.classList.add('hidden');
  document.getElementById('admin-app-shell')?.classList.remove('hidden');

  const creds = await getStoredAdminCreds();
  const displayUser = username || creds.username || 'admin';
  const sideName = document.getElementById('sidebar-admin-name');
  if (sideName) sideName.textContent = displayUser;
  const setUserInp = document.getElementById('settings-admin-username');
  if (setUserInp) setUserInp.value = creds.username;

  renderPackageConfigEditor(latestSystemConfig.packages);
  syncEditUserPackageOptions(latestSystemConfig.packages);
  initSupabaseClient();
  await refreshAllData(false);

  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    if (document.hidden || !isAuthenticated()) return;
    const editModalOpen = !document.getElementById('edit-user-modal')?.classList.contains('hidden');
    if (editModalOpen) return;
    refreshAllData(false);
  }, 45000);
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('admin-edit-deposit-address-btn')?.addEventListener('click', function() {
    document.getElementById('admin-deposit-address-input').value = (document.getElementById('admin-deposit-address-current').textContent || '').trim();
    document.getElementById('admin-deposit-address-editor').classList.remove('hidden');
  });
  document.getElementById('admin-cancel-deposit-address-btn')?.addEventListener('click', function() { document.getElementById('admin-deposit-address-editor').classList.add('hidden'); });
  document.getElementById('admin-save-deposit-address-btn')?.addEventListener('click', saveDepositAddressFromAdmin);
  document.getElementById('admin-login-form')?.addEventListener('submit', handleLoginSubmit);
  document.getElementById('edit-user-form')?.addEventListener('submit', handleSaveUserForm);
  document.getElementById('manual-adjust-form')?.addEventListener('submit', handleManualAdjustSubmit);
  document.getElementById('platform-controls-form')?.addEventListener('submit', handlePlatformControlsSave);
  document.getElementById('package-controls-form')?.addEventListener('submit', handlePackageControlsSave);
  document.getElementById('settings-credentials-form')?.addEventListener('submit', handleCredentialsSave);
  document.getElementById('settings-db-form')?.addEventListener('submit', handleDbConfigSave);

  if (isAuthenticated()) {
    try {
      const sess = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION) || localStorage.getItem(STORAGE_KEYS.AUTH_SESSION));
      enterAdminShell(sess.username);
    } catch (e) {
      enterAdminShell('admin');
    }
  }
});

// Expose inline handlers on window cleanly
window.switchSection = switchSection;
window.toggleMobileSidebar = toggleMobileSidebar;
window.refreshAllData = refreshAllData;
window.adminSignOut = adminSignOut;
window.setRechargeFilter = setRechargeFilter;
window.renderRechargesTable = renderRechargesTable;
window.handleRechargeAction = handleRechargeAction;
window.setWithdrawFilter = setWithdrawFilter;
window.renderWithdrawalsTable = renderWithdrawalsTable;
window.handleWithdrawAction = handleWithdrawAction;
window.openInspectModal = openInspectModal;
window.closeInspectModal = closeInspectModal;
window.renderUsersTable = renderUsersTable;
window.openEditUserModal = openEditUserModal;
window.closeEditUserModal = closeEditUserModal;
window.quickBumpBalance = quickBumpBalance;
window.applyCustomLiveModalDelta = applyCustomLiveModalDelta;
window.setManualAdjustOp = setManualAdjustOp;
window.updateManualAdjustUserPreview = updateManualAdjustUserPreview;
window.deleteEditedUser = deleteEditedUser;
window.openManualAdjustModal = openManualAdjustModal;
window.closeManualAdjustModal = closeManualAdjustModal;
window.resetPackageConfigsToDefault = resetPackageConfigsToDefault;
window.resetDatabaseDefaults = resetDatabaseDefaults;
window.exportCsv = exportCsv;
window.copyToClipboard = copyToClipboard;
