# HTO — Manual Deposit System + History Page + Refresh Button
### Full implementation guide (for the coding agent)

Repo: https://github.com/ZeroM3thod/hto
Branch: `main` (single-page vanilla JS app + Supabase + Vercel serverless API)

---

## 0) READ THIS FIRST — GROUND RULES

1. **DO NOT change any existing design, colors, layout, text or spacing** except in the exact places listed in this guide. New elements must copy the style of the surrounding existing elements (the code below already does this — use it as-is).
2. **Do the steps in the given order (STEP 1 → 5), one by one.** Do not skip or merge them.
3. Do NOT refactor, rename, or "improve" any code outside the marked blocks.
4. Line numbers below refer to the current state of `main` and are only a hint — **always locate code by the quoted anchor text first**, then apply the change.
5. After every step, run `npm run lint` (it runs `node --check public/app.js`) to be sure `public/app.js` still parses. Never leave the build broken.

### Project map (what you are touching)

| File | Role |
|---|---|
| `index.html` | The whole user app (all "pages" are `<section class="dashboard-panel" id="X-panel">` inside `<section id="dashboard-view">`). |
| `public/app.js` | All user-side logic. Backend = Supabase (`window.aloSupabase`). |
| `public/admin.html` + `public/admin-panel.js` | Admin panel at `/admin` (Vercel rewrite). Reads/writes the same Supabase tables. |
| `api/deposit.js` | **Server-side AUTO payment verification endpoint (to be removed in STEP 1).** |
| `api/crypto/[id].js` | HD wallet address generator + on-chain balance check + sweep. The **address** part stays (needed to show the deposit address). The check/sweep calls are removed from the frontend in STEP 1. |

### How deposits work today (context)

- Deposit page = panel `usdt-deposit-panel` in `index.html` (line ~4682).
- `public/app.js` has three AUTO-verification paths that must be removed:
  1. `checkUserUsdtDepositBalance()` (line ~16407) — polls the user's BEP20 child-address balance via `/api/crypto?action=check` and **auto-credits the balance** when new USDT arrives.
  2. `startUsdtBalancePolling()` (line ~16704) — repeats #1 every 10 seconds while the deposit card is open.
  3. `submitDeposit()` (line ~16136) — POSTs a TxHash to `/api/deposit`, the server verifies the tx on-chain and **auto-approves + credits**.
- Deposits are stored in the Supabase **`transactions`** table with `type='deposit'`. Status strings used everywhere:
  - Pending = `'মুলতবি (Pending)'`
  - Approved = `'অনুমোদিত'`
  - Failed/Rejected = `'অসফল (Failed)'`
- **The admin panel already has a full deposit management page** (Admin → *Recharges*, `section-recharges` in `admin.html`, rendered by `renderRechargesTable()` + `handleRechargeAction()` in `admin-panel.js`): *Approve* sets `'অনুমোদিত'` + credits the user balance, *Reject* sets `'অসফল (Failed)'` + no credit, *Pending* sets `'মুলতবি (Pending)'`. STEP 2 simply creates pending rows there — STEP 3 documents/verifies this and adds one small optional improvement.

---

## STEP 1 — Remove auto payment verification (deposit page)

### 1a. `index.html` — delete the "Real-Time On-Chain Balance Check" UI block

**Find** (inside `usdt-deposit-details-card`, right after the *Copy Address* button, line ~4829):

```html
                <!-- Real-Time On-Chain USDT Balance Check (from cPanel BSC Backend) -->
                <div class="p-3 rounded-xl bg-[#03091e] border border-[#143270] flex items-center justify-between text-xs">
                  <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
                    <span class="text-slate-300 font-medium">Balance:</span>
                    <span id="usdt-live-balance-text" class="text-emerald-400 font-mono font-bold">0.00 USDT</span>
                  </div>
                  <button type="button" id="usdt-refresh-balance-btn" onclick="checkUserUsdtDepositBalance({ showToast: true })" class="px-3 py-1.5 rounded-lg bg-[#0e2764] hover:bg-[#153a8a] text-[#38bdf8] text-xs font-semibold flex items-center gap-1 active:scale-95 transition cursor-pointer">
                    <span id="usdt-balance-refresh-spinner" class="w-3 h-3 border-2 border-[#38bdf8]/30 border-t-[#38bdf8] rounded-full animate-spin hidden"></span>
                    <span id="usdt-balance-refresh-text">Check Balance ↺</span>
                  </button>
                </div>

```

**Action:** delete this whole block (from its comment line down to its closing `</div>` and the blank line after it). Keep the `<!-- Return / Change network link -->` block that follows untouched.

### 1b. `public/app.js` — make `checkUserUsdtDepositBalance()` a no-op

**Find this exact start anchor** (line ~16405):

```js
let _isCheckingUsdtBalance = false;
let _lastUsdtSilentCheckAt = 0;
async function checkUserUsdtDepositBalance(options = { showToast: true }) {
```

**Find this exact end anchor** (~290 lines below, line ~16695):

```js
window.checkUserUsdtDepositBalance = checkUserUsdtDepositBalance;
```

**Action:** replace everything from the start anchor through the end anchor (inclusive) with:

```js
/**
 * AUTO ON-CHAIN VERIFICATION DISABLED (manual deposit system).
 * This used to poll the user's BEP20 address via /api/crypto and auto-credit
 * USDT deposits. Deposits are now credited ONLY when an admin approves a
 * manual deposit request in the admin panel.
 */
async function checkUserUsdtDepositBalance(options = { showToast: true }) {
  return;
}
window.checkUserUsdtDepositBalance = checkUserUsdtDepositBalance;
```

(Both `let _isChecking...` variables are only used inside this function, so removing them is safe.)

This single change kills every auto-credit path (page open, background silent checks, history-triggered checks) because all call sites go through this function.

### 1c. `public/app.js` — make `startUsdtBalancePolling()` a no-op

**Find this exact block** (line ~16704) — from `function startUsdtBalancePolling() {` down to the closing `}` on line ~16716 (the line just before `function ensurePendingUsdtDepositOrder() {`):

```js
function startUsdtBalancePolling() {
  if (usdtBalancePollInterval) clearInterval(usdtBalancePollInterval);
  usdtBalancePollInterval = setInterval(function() {
    const card = document.getElementById('usdt-deposit-details-card');
    const panel = document.getElementById('usdt-deposit-panel');
    if (!panel || panel.hidden || !card || card.classList.contains('hidden')) {
      clearInterval(usdtBalancePollInterval);
      usdtBalancePollInterval = null;
      return;
    }
    checkUserUsdtDepositBalance({ showToast: false });
  }, 10000);
}
```

**Action:** replace it with:

```js
function startUsdtBalancePolling() {
  // Auto verification removed (manual deposit system): no polling.
  if (usdtBalancePollInterval) clearInterval(usdtBalancePollInterval);
  usdtBalancePollInterval = null;
}
```

IMPORTANT: keep the existing `let usdtBalancePollInterval = null;` line (line ~16702) above it as-is — `showUsdtSelectionView()` still reads it.

### 1d. `public/app.js` — stop auto-creating the "verifying" placeholder order

`ensurePendingUsdtDepositOrder()` (lines ~16718–16772, i.e. the whole block from `function ensurePendingUsdtDepositOrder() {` to the closing `}` just before `function toggleUsdtDepositDrawer() {`) inserts a 0-amount `মুলতবি (Pending)` USDT row the moment the deposit card opens (that's what showed as "Verifying USDT..." in the admin). With manual deposits each submission creates its own request, so this must stop.

**Action:** replace that entire function with:

```js
function ensurePendingUsdtDepositOrder() {
  // Removed (manual deposit system): pending rows are now created only when
  // the user submits a real deposit request (amount + TxID).
}
```

### 1e. `public/app.js` — remove the old TxHash auto-approve submit

The old submit handler lives inside `initUsdtDeposit()` (function starts at line ~16843) under the comment:

```js
  // 5. Submit & Auto-Approve Button
```

and runs until (but not including) the line near the end of the function:

```js
  // Render recent records on load
```

(so everything from line ~16918 through line ~17192 gets replaced — the two closing lines `renderRecentUsdtDeposits(); }` and `window.initUsdtDeposit = initUsdtDeposit;` stay untouched).

**Action for STEP 1e:** you will replace this whole block in **STEP 2** with the manual-submit wiring (the replacement code is given there). Do STEP 1e together with STEP 2 — do not leave the old handler in place.

Additionally, delete the now-dead auto-verify API caller:

**Find** (line ~16132):

```js
/**
 * Global submitDeposit function
 * Sends POST request to /api/deposit with Authorization: Bearer <access_token>
 * Note: userId and amount are NOT sent to prevent client tampering.
 */
async function submitDeposit(depositData) {
```

…through:

```js
window.submitDeposit = submitDeposit;
```

**Action:** delete this entire function + its `window.` export. (`getSupabaseAuthBearerToken()` at line ~16088 was only used by `submitDeposit`; you may delete it too, or leave it — it is harmless dead code. Prefer deleting both.)

### 1f. Delete the server auto-verification endpoint (recommended)

Delete the file **`api/deposit.js`** entirely. This is the endpoint that verified a TxHash on-chain (15 confirmations) and auto-credited deposits. Nothing else references it after 1e.

**Do NOT touch `api/crypto/[id].js`** — the `address` action is what gives each user their unique BEP20 deposit address on the deposit page, and it must keep working.

### STEP 1 — Verification

- `npm run lint` passes.
- Open the deposit page: address + QR + Copy button still render exactly as before; the "Balance / Check Balance" row is gone.
- Nothing in the app auto-credits a deposit anymore (no network calls to `/api/deposit`, no `/api/crypto?action=check` calls).

---

## STEP 2 — Manual deposit system (amount + TxID → popup → pending request)

Flow to implement: user sees the BEP20/USDT address (already on the page) → enters deposit amount + transaction ID → presses submit → a popup says the deposit will be added after verification → on confirm, a **pending** deposit request is written to the `transactions` table → it appears on the admin deposit management page.

### 2a. `index.html` — add the manual deposit form

**Locate:** inside `usdt-deposit-details-card`, directly **after** the Copy Address `</button>` (the button whose span has `id="copy-btn-text"`), and before the `<!-- Return / Change network link -->` block (which is now the first thing after the copy button after STEP 1a).

**Insert** this markup (styles copied from the existing card so the design stays identical):

```html
                <!-- MANUAL DEPOSIT FORM (amount + transaction ID, admin approval required) -->
                <div class="p-3.5 rounded-xl bg-[#092055] border border-[#1b3e85] space-y-3 text-left">
                  <div>
                    <label for="usdt-manual-amount" class="block text-[11px] font-bold text-slate-300 mb-1.5">Deposit Amount (USDT)</label>
                    <input id="usdt-manual-amount" type="number" min="1" step="0.01" inputmode="decimal" placeholder="Enter amount in USDT"
                      class="w-full px-3 py-2.5 rounded-lg bg-[#03091e] border border-[#122e6b] text-white text-sm font-mono placeholder-slate-500 focus:outline-none focus:border-[#38bdf8]" />
                  </div>
                  <div>
                    <label for="usdt-manual-txid" class="block text-[11px] font-bold text-slate-300 mb-1.5">Transaction ID (TxID)</label>
                    <div class="relative">
                      <input id="usdt-manual-txid" type="text" spellcheck="false" autocomplete="off" placeholder="0x… (BEP20 transaction hash)"
                        class="w-full px-3 py-2.5 pr-16 rounded-lg bg-[#03091e] border border-[#122e6b] text-white text-xs font-mono placeholder-slate-500 focus:outline-none focus:border-[#38bdf8]" />
                      <button type="button" id="usdt-manual-paste-btn" class="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded-md bg-[#0e2764] text-[#38bdf8] text-[10px] font-bold active:scale-95 transition cursor-pointer">Paste</button>
                    </div>
                    <p class="text-[10.5px] text-[#8da0be] mt-1.5 leading-relaxed">Send USDT via <span class="text-[#f3ba2f] font-semibold">BEP20 network only</span> to the address above, then enter your transaction ID here.</p>
                  </div>
                  <button type="button" id="usdt-manual-submit-btn" class="w-full py-3 rounded-xl bg-gradient-to-r from-[#e05638] via-[#e24a2c] to-[#d4381b] hover:from-[#eb6042] hover:to-[#db4024] text-white text-sm font-bold shadow-md active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer">
                    <span id="usdt-manual-btn-text">Submit Deposit Request</span>
                  </button>
                  <p id="usdt-manual-message" class="hidden text-xs text-center font-semibold py-2 px-3 rounded-xl"></p>
                </div>
```

### 2b. `index.html` — add the confirmation popup

**Locate:** the end of `usdt-deposit-details-card` (`</div>` that closes the card, right before the `<!-- Return / Change network link -->` block ends the card… precise anchor: the card closes just before `</div>` + `</section>` of the `usdt-deposit-panel`). Insert the popup **inside the `<section id="usdt-deposit-panel">`, after the closing `</div>` of `usdt-deposit-details-card`** (i.e. just before the outer `<div class="p-4 space-y-4 max-w-md mx-auto w-full">` closes).

**Insert:**

```html
              <!-- MANUAL DEPOSIT CONFIRMATION POPUP -->
              <div id="usdt-manual-confirm-modal" class="fixed inset-0 z-[10060] hidden items-center justify-center bg-black/70 backdrop-blur-xs p-4" role="dialog" aria-modal="true" aria-label="Deposit request confirmation">
                <div class="relative bg-[#071638] border border-[#1e429f] rounded-2xl px-6 py-6 flex flex-col items-center justify-center shadow-[0_10px_35px_rgba(0,0,0,0.85)] text-center max-w-[320px] w-full animate-in zoom-in-95">
                  <div class="w-14 h-14 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mb-3.5 shadow-md">
                    <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/>
                    </svg>
                  </div>
                  <h3 class="text-[15.5px] font-bold text-white leading-relaxed">After we verify your deposit, it will be added to your account.</h3>
                  <p id="usdt-manual-confirm-summary" class="text-[11px] text-[#8da0be] font-mono mt-2 break-all"></p>
                  <div class="flex items-center gap-2.5 mt-5 w-full">
                    <button type="button" id="usdt-manual-cancel-btn" class="flex-1 py-2.5 rounded-xl bg-[#0e2764] border border-[#1a3875] text-slate-200 text-sm font-bold active:scale-95 transition cursor-pointer">Cancel</button>
                    <button type="button" id="usdt-manual-confirm-btn" class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold active:scale-95 transition cursor-pointer">Yes, Submit</button>
                  </div>
                </div>
              </div>
```

(The popup style is copied from the existing `fund-password-success-modal` card in `index.html`, so it matches the site.)

### 2c. `public/app.js` — replace the old submit block with the manual submit wiring

**Find** inside `initUsdtDeposit()`: the comment line

```js
  // 5. Submit & Auto-Approve Button
```

and the end anchor (a few lines below the old handler's end):

```js
  // Render recent records on load
```

**Action:** replace **everything between those two anchors** (not including the `// Render recent records on load` line) with the code below. This both removes the old auto-approve handler (STEP 1e) and installs the manual flow:

```js
  // 5. Manual Deposit Submission (popup -> pending request -> admin approval)
  const manualAmountInput = document.getElementById('usdt-manual-amount');
  const manualTxInput = document.getElementById('usdt-manual-txid');
  const manualPasteBtn = document.getElementById('usdt-manual-paste-btn');
  const manualSubmitBtn = document.getElementById('usdt-manual-submit-btn');
  const manualMsgEl = document.getElementById('usdt-manual-message');
  const manualBtnText = document.getElementById('usdt-manual-btn-text');
  const manualConfirmModal = document.getElementById('usdt-manual-confirm-modal');
  const manualConfirmSummary = document.getElementById('usdt-manual-confirm-summary');
  const manualConfirmYesBtn = document.getElementById('usdt-manual-confirm-btn');
  const manualConfirmNoBtn = document.getElementById('usdt-manual-cancel-btn');

  function showManualMessage(text, kind) {
    if (!manualMsgEl) return;
    manualMsgEl.className = 'text-xs text-center font-semibold py-2 px-3 rounded-xl ' + (
      kind === 'error'
        ? 'text-rose-400 bg-rose-500/15 border border-rose-500/40'
        : (kind === 'success'
          ? 'text-emerald-400 bg-emerald-500/15 border border-emerald-500/40'
          : 'text-sky-400 bg-sky-500/10 border border-sky-500/30')
    );
    manualMsgEl.textContent = text;
    manualMsgEl.classList.remove('hidden');
  }

  function openManualConfirmModal(amount, txId) {
    if (manualConfirmSummary) {
      manualConfirmSummary.textContent = amount.toFixed(2) + ' USDT · TxID: ' + txId;
    }
    if (manualConfirmModal) {
      manualConfirmModal.classList.remove('hidden');
      manualConfirmModal.classList.add('flex');
    }
  }

  function closeManualConfirmModal() {
    if (manualConfirmModal) {
      manualConfirmModal.classList.add('hidden');
      manualConfirmModal.classList.remove('flex');
    }
  }

  async function recordManualUsdtDeposit(amount, txId) {
    const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
    if (!user || (!user.phone && !user.accountNumber)) return;
    const phone = user.phone || user.accountNumber;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().split(' ')[0].slice(0, 5);

    // PENDING request row. NO balance credit here — the admin approval credits it.
    if (typeof dbRecordTransaction === 'function') {
      await dbRecordTransaction({
        phone: phone,
        type: 'deposit',
        amount: amount,
        actual: 0,
        ratio: '0%',
        status: 'মুলতবি (Pending)',
        method: 'USDT (BEP20)',
        order_id: txId,
        date: dateStr,
        time: timeStr
      });
    }

    // Mirror locally so history/list shows the pending row instantly.
    if (typeof upsertLocalDepositOrder === 'function') {
      upsertLocalDepositOrder(phone, {
        orderId: txId,
        type: 'deposit',
        amount: amount,
        actual: 0,
        ratio: '0%',
        status: 'মুলতবি (Pending)',
        method: 'USDT (BEP20)',
        date: dateStr,
        time: timeStr,
        createdAt: now.toISOString()
      });
    }

    if (typeof renderRecentUsdtDeposits === 'function') renderRecentUsdtDeposits();
    if (typeof renderAccountChangeHistory === 'function') renderAccountChangeHistory();
    if (typeof renderSubHistory === 'function') renderSubHistory();
  }

  if (manualPasteBtn && manualTxInput) {
    manualPasteBtn.onclick = async function(e) {
      e.preventDefault();
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt) {
            manualTxInput.value = txt.trim();
            if (typeof showToastNotification === 'function') {
              showToastNotification(tLang(getActiveLang(), 'TxID পেস্ট করা হয়েছে', 'TxID pasted', 'تم لصق TxID'));
            }
          }
        } else {
          manualTxInput.focus();
        }
      } catch (err) {
        manualTxInput.focus();
      }
    };
  }

  if (manualSubmitBtn) {
    manualSubmitBtn.onclick = function(e) {
      e.preventDefault();
      const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
      const lang = getActiveLang(user);
      const amount = manualAmountInput ? parseFloat(manualAmountInput.value) : 0;
      const txId = manualTxInput ? manualTxInput.value.trim() : '';
      const minDep = (typeof getPlatformMinRechargeUsd === 'function') ? getPlatformMinRechargeUsd() : 1;

      if (!user) {
        showManualMessage(tLang(lang, 'অনুগ্রহ করে প্রথমে লগইন করুন।', 'Please log in first.', 'يرجى تسجيل الدخول أولاً.'), 'error');
        return;
      }
      if (!amount || amount <= 0) {
        showManualMessage(tLang(lang, 'সঠিক ডিপোজিট পরিমাণ (USDT) লিখুন।', 'Please enter a valid deposit amount in USDT.', 'يرجى إدخال مبلغ إيداع صحيح بالـ USDT.'), 'error');
        if (manualAmountInput) manualAmountInput.focus();
        return;
      }
      if (amount < minDep) {
        showManualMessage(tLang(lang, 'সর্বনিম্ন ডিপোজিট ' + minDep.toFixed(2) + ' USDT।', 'Minimum deposit is ' + minDep.toFixed(2) + ' USDT.', 'الحد الأدنى للإيداع ' + minDep.toFixed(2) + ' USDT.'), 'error');
        return;
      }
      if (!txId) {
        showManualMessage(tLang(lang, 'ট্রানজেকশন আইডি (TxID) লিখুন।', 'Please enter your transaction ID (TxID).', 'يرجى إدخال معرّف المعاملة (TxID).'), 'error');
        if (manualTxInput) manualTxInput.focus();
        return;
      }
      if (!/^0x[a-fA-F0-9]{64}$/.test(txId)) {
        showManualMessage(tLang(lang, 'ভুল TxID ফরম্যাট! 0x দিয়ে শুরু হওয়া ৬৬ অক্ষরের হেক্স কোড হতে হবে।', 'Invalid TxID format! It must be a 66-character hex hash starting with 0x.', 'صيغة TxID غير صحيحة! يجب أن يبدأ بـ 0x ويتكون من 66 حرفاً.'), 'error');
        return;
      }

      openManualConfirmModal(amount, txId);
    };
  }

  if (manualConfirmYesBtn) {
    manualConfirmYesBtn.onclick = async function(e) {
      e.preventDefault();
      const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
      const lang = getActiveLang(user);
      const amount = manualAmountInput ? parseFloat(manualAmountInput.value) : 0;
      const txId = manualTxInput ? manualTxInput.value.trim() : '';
      closeManualConfirmModal();
      if (!user || !amount || !txId) return;

      if (manualSubmitBtn) manualSubmitBtn.disabled = true;
      if (manualBtnText) manualBtnText.textContent = tLang(lang, 'জমা হচ্ছে...', 'Submitting...', 'جاري الإرسال...');
      try {
        await recordManualUsdtDeposit(amount, txId);
        showManualMessage(tLang(lang, 'ডিপোজিট রিকোয়েস্ট জমা হয়েছে! ভেরিফিকেশনের পর ব্যালেন্সে যোগ হবে।', 'Deposit request submitted! It will be added to your balance after verification.', 'تم إرسال طلب الإيداع! سيتم إضافته إلى رصيدك بعد التحقق.'), 'success');
        if (typeof showToastNotification === 'function') {
          showToastNotification(tLang(lang, '✅ ডিপোজিট রিকোয়েস্ট জমা হয়েছে', '✅ Deposit request submitted', '✅ تم إرسال طلب الإيداع'));
        }
        if (manualAmountInput) manualAmountInput.value = '';
        if (manualTxInput) manualTxInput.value = '';
      } catch (err) {
        showManualMessage(tLang(lang, 'জমা দিতে সমস্যা হয়েছে, আবার চেষ্টা করুন।', 'Submission failed, please try again.', 'فشل الإرسال، يرجى المحاولة مرة أخرى.'), 'error');
      } finally {
        if (manualSubmitBtn) manualSubmitBtn.disabled = false;
        if (manualBtnText) manualBtnText.textContent = tLang(lang, 'জমা দিন', 'Submit Deposit Request', 'إرسال');
      }
    };
  }

  if (manualConfirmNoBtn) {
    manualConfirmNoBtn.onclick = function(e) {
      e.preventDefault();
      closeManualConfirmModal();
    };
  }

```

### 2d. `public/app.js` — give admin time to approve (CRITICAL)

The client auto-expires pending deposits after **10 minutes** and marks them `'অসফল (Failed)'` in Supabase (`normalizeAndDedupeDeposits()` → `expireTimedOutDepositsInSupabase()`). With manual admin approval this would wrongly fail requests while the admin has not looked yet.

**Find** (line ~8423):

```js
const RECHARGE_PENDING_TIMEOUT_MS = 10 * 60 * 1000;
```

**Replace with:**

```js
const RECHARGE_PENDING_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24h — manual deposits stay Pending until admin approves/rejects
```

**Also update** the countdown formatter so a 24-hour countdown displays correctly.

**Find** (line ~8496):

```js
function formatMmSs(ms) {
  const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}
```

**Replace with:**

```js
function formatMmSs(ms) {
  const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  if (h > 0) return `${String(h).padStart(2, '0')}:${m}:${s}`;
  return `${m}:${s}`;
}
```

### STEP 2 — Verification

- Deposit page still looks the same; under the Copy Address button there is now the manual form (amount + TxID + orange submit button).
- Enter a bad TxID → inline red error; enter amount below minimum → inline error.
- Enter a valid amount + `0x`-hash → popup appears: **"After we verify your deposit, it will be added to your account."** with Cancel / Yes, Submit.
- Confirm → a row is inserted into Supabase `transactions` (`type='deposit'`, `status='মুলতবি (Pending)'`, `actual=0`, `ratio='0%'`, `method='USDT (BEP20) · #<TxID>'`, `order_id=<TxID>`), balance unchanged, green toast shown, inputs cleared.
- Pending row is visible in "Account Record" / recent USDT deposits list with Pending status.

---

## STEP 3 — Admin deposit management (approve / reject)

**Good news: the admin panel already has exactly this** — no structural changes needed. The manual requests from STEP 2 land in the `transactions` table and automatically appear in **Admin → Recharges** (`admin.html` section `section-recharges`, rendered by `renderRechargesTable()` in `admin-panel.js`).

Existing behavior (verify it works, do not rewrite):

- Each row shows order/TxID (`extractDepositOrderToken()` picks up the `0x…` hash), user, method `USDT (BEP20) · #<TxID>`, amount, status badge, and three buttons: **Approve / Pending / Reject** (`handleRechargeAction()`).
- **Approve** → status `'অনুমোদিত'`, `ratio='100%'`, `actual=amount`, and **credits the user** (`users.balance` + `bkash_optional.recharge_amount`). If it was already approved, it does not double-credit (it re-checks the live DB row first).
- **Reject** → status `'অসফল (Failed)'`, `ratio='0%'`, `actual=0` → **money is NOT added** and the user sees it as **Failed**. If it had been approved before, the credit is reverted.
- Filters: All / Pending / Approved / Rejected / Today, plus a search box (searches phone, TxID/order, name).
- There is a manual **refresh button** in the admin header (`refreshAllData(true)`) and a realtime channel for live updates.

### 3a. Required check

1. Log into `/admin`, open **Recharges** → the STEP 2 test request is listed as **Pending** with the TxID.
2. Press **Approve** → toast "Recharge APPROVED (+… credited)" → user balance in `users` increased by the amount → user's "Account Record" shows the row as `অনুমোদিত`.
3. Submit another test request and press **Reject** → status becomes `অসফল (Failed)`, balance unchanged → user's list shows **Failed**.

### 3b. Optional (recommended) admin improvement — TxID link to BSCScan

Only if you want it; it adds a small "TxID" link inside the method cell without changing any other design. In `public/admin-panel.js`, **find** in `renderRechargesTable()`:

```js
        <td class="py-3.5 px-4">
          <div class="text-xs font-medium text-slate-700">${escapeHtml(tx.method || 'Deposit')}</div>
          <div class="text-[11px] text-slate-400">${isAuto ? 'Automated Gateway' : 'Manual / Standard'}</div>
        </td>
```

**Replace with:**

```js
        <td class="py-3.5 px-4">
          <div class="text-xs font-medium text-slate-700">${escapeHtml(tx.method || 'Deposit')}</div>
          <div class="text-[11px] text-slate-400">${isAuto ? 'Automated Gateway' : 'Manual / Standard'}</div>
          ${(tx._sourceTable !== 'deposits' && /^0x[a-fA-F0-9]{64}$/i.test(String(tx.order_id || ''))) ? `<a href="https://bscscan.com/tx/${String(tx.order_id)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-medium text-sky-600 hover:text-sky-800 underline">View TxID ↗</a>` : ''}
        </td>
```

---

## STEP 4 — Sub history page (deposits + withdrawals with status)

A new user-facing page listing **all deposits and withdrawals with status**. Design copies the existing deposit-card / panel styles.

### 4a. `index.html` — add the new panel

**Locate:** the `account-change-panel` section ends with `</section>` at line ~2805, immediately followed by:

```html
          <!-- PROFIT HISTORY (প্রফিট হিস্ট্রি - A to Z Earnings Ledger) SCREEN -->
          <section id="profit-history-panel" ...
```

**Action:** insert the following new panel **between** the `account-change-panel`'s closing `</section>` and the `<!-- PROFIT HISTORY ... -->` comment:

```html
          <!-- SUB HISTORY SCREEN (deposit + withdrawal full list with status) -->
          <section id="sub-history-panel" class="dashboard-panel -mx-4 -mt-4 min-h-screen text-white relative flex flex-col overflow-y-auto pb-28" style="background: radial-gradient(circle at 50% 90%, #061952 0%, #040e2d 45%, #02071d 100%); font-family: 'Hind Siliguri', sans-serif;" aria-label="Sub History" hidden>

            <!-- Top Navigation Header -->
            <header class="flex items-center justify-between px-3 py-3 border-b border-[#0d2156]/60 bg-[#051133] sticky top-0 z-20 shadow-md">
              <button type="button" class="p-1 text-white hover:text-[#35c6e7] active:scale-90 transition cursor-pointer flex items-center" data-panel="profile" aria-label="Back">
                <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m15 18-6-6 6-6"></path>
                </svg>
              </button>
              <h1 class="text-base font-bold text-white tracking-wide">History</h1>
              <div class="w-7" aria-hidden="true"></div>
            </header>

            <!-- Filter tabs -->
            <div class="grid grid-cols-3 gap-1.5 px-4 pt-3 pb-1">
              <button type="button" onclick="setSubHistoryFilter('all')" class="sub-history-tab py-2 rounded-xl text-xs font-bold bg-[#0e2764] text-white border border-[#1d4ed8]/50 cursor-pointer transition">All</button>
              <button type="button" onclick="setSubHistoryFilter('deposit')" class="sub-history-tab py-2 rounded-xl text-xs font-bold bg-[#051133] text-[#8da0be] border border-[#122e6b] cursor-pointer transition">Deposits</button>
              <button type="button" onclick="setSubHistoryFilter('withdraw')" class="sub-history-tab py-2 rounded-xl text-xs font-bold bg-[#051133] text-[#8da0be] border border-[#122e6b] cursor-pointer transition">Withdrawals</button>
            </div>

            <!-- Records list -->
            <div id="sub-history-list" class="p-4 pt-2 space-y-2.5 max-w-md mx-auto w-full"></div>

            <!-- Empty state -->
            <div id="sub-history-empty" class="hidden flex-col items-center justify-center py-12 px-4 text-center">
              <div class="w-32 h-24 flex items-center justify-center opacity-85">
                <svg class="w-24 h-24" viewBox="0 0 100 100" fill="none">
                  <rect x="25" y="44" width="18" height="38" rx="2" fill="#1d3568" opacity="0.8"/>
                  <rect x="40" y="28" width="28" height="54" rx="2" fill="#2d529a" opacity="0.9"/>
                  <rect x="46" y="36" width="16" height="3.5" rx="1" fill="#60a5fa" opacity="0.6"/>
                  <rect x="46" y="43" width="16" height="3.5" rx="1" fill="#60a5fa" opacity="0.6"/>
                  <rect x="65" y="34" width="16" height="48" rx="2" fill="#1d3568" opacity="0.8"/>
                </svg>
              </div>
              <p class="text-xs text-slate-400 font-medium mt-1">কোন রেকর্ড নেই</p>
            </div>

          </section>
```

### 4b. `index.html` — add the menu entry on the Profile page

**Locate:** in the profile menu list, the "Account Record" entry ends with its closing `</button>` (line ~1668), immediately followed by the comment:

```html
                      <!-- ৩. প্রফিট হিস্ট্রি -->
```

**Action:** insert this new entry **between** them (identical styling):

```html
                      <!-- সাব হিস্ট্রি -->
                      <button type="button" id="profile-sub-history-btn" class="w-full flex items-center justify-between min-h-[44px] py-2 px-2 -mx-2 rounded-xl hover:bg-white/[0.04] active:opacity-75 transition-colors text-left cursor-pointer bg-transparent border-0 shadow-none" data-panel="sub-history">
                        <div class="flex items-center gap-3.5 min-w-0">
                          <svg viewBox="0 0 24 24" class="w-[21px] h-[21px] shrink-0 text-[#38bdf8]" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M8 6h13M8 12h13M8 18h13"/>
                            <path d="M3 6h.01M3 12h.01M3 18h.01"/>
                          </svg>
                          <span class="text-[15px] font-medium tracking-[-0.015em] text-[#eef2fb] leading-snug truncate">সাব হিস্ট্রি</span>
                        </div>
                        <svg viewBox="0 0 24 24" class="w-[17px] h-[17px] shrink-0 text-[#5c6e94]" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="m9 18 6-6-6-6"/>
                        </svg>
                      </button>
```

### 4c. `public/app.js` — register the panel name (3 small edits)

**Edit 1 — `dashboardTitles`** (line ~2456). Find:

```js
  'account-change': 'Account Record',
```

(the first occurrence, inside `const dashboardTitles = {`). Add after it:

```js
  'sub-history': 'History',
```

**Edit 2 — localized titles.** In `updateDashboardTitleForLang()` (line ~2571) there are three sets:

- In the `bn: { … }` set find `'account-change': 'অ্যাকাউন্ট রেকর্ড',` and add after it: `'sub-history': 'হিস্ট্রি',`
- In the `en: { … }` set find `'account-change': 'Account Record',` and add after it: `'sub-history': 'History',`
- In the `ar: { … }` set find `'account-change': 'سجل الحساب',` and add after it: `'sub-history': 'السجل',`

**Edit 3 — nav highlight map.** In `openDashboardPanel()` find:

```js
    'account-change': 'profile',
```

and add after it:

```js
    'sub-history': 'profile',
```

**Edit 4 — render hook.** In `openDashboardPanel()` find the existing block:

```js
  if (nextPanel === 'profile') {
```

and add this new block **right before** it:

```js
  if (nextPanel === 'sub-history') {
    if (typeof renderSubHistory === 'function') renderSubHistory();
  }
```

### 4d. `public/app.js` — add the render functions

**Locate:** the block starting with the comment (line ~8418):

```js
// ==========================================
// ACCOUNT CHANGE RECORD / RECHARGE HISTORY (অ্যাকাউন্ট পরিবর্তন রেকর্ড)
```

**Action:** insert the following code block **immediately before** that comment:

```js
// ==========================================
// SUB HISTORY PAGE (all deposits + withdrawals with status)
// ==========================================
let subHistoryFilter = 'all';

function subHistoryStatusInfo(statusStr) {
  const stLower = String(statusStr || '').toLowerCase();
  const isFailed = stLower.includes('অসফল') || stLower.includes('বাতিল') || stLower.includes('fail') || stLower.includes('reject') || stLower.includes('expir');
  const isApproved = !isFailed && (stLower.includes('অনুমোদিত') || stLower.includes('সফল') || stLower.includes('approv') || stLower.includes('complet') || stLower.includes('success') || stLower.includes('গৃহীত') || stLower.includes('স্থানান্তরিত'));
  return { isFailed: isFailed, isApproved: isApproved };
}

function setSubHistoryFilter(filter) {
  subHistoryFilter = (filter === 'deposit' || filter === 'withdraw') ? filter : 'all';
  document.querySelectorAll('.sub-history-tab').forEach(function(btn) {
    const isActive = String(btn.getAttribute('onclick') || '').indexOf("'" + subHistoryFilter + "'") !== -1;
    btn.classList.remove('bg-[#0e2764]', 'text-white', 'border-[#1d4ed8]/50', 'bg-[#051133]', 'text-[#8da0be]', 'border-[#122e6b]');
    if (isActive) {
      btn.classList.add('bg-[#0e2764]', 'text-white', 'border-[#1d4ed8]/50');
    } else {
      btn.classList.add('bg-[#051133]', 'text-[#8da0be]', 'border-[#122e6b]');
    }
  });
  renderSubHistory();
}
window.setSubHistoryFilter = setSubHistoryFilter;

function renderSubHistoryRows(items) {
  const container = document.getElementById('sub-history-list');
  const emptyState = document.getElementById('sub-history-empty');
  if (!container) return;
  const lang = getActiveLang();

  let list = Array.isArray(items) ? items.slice() : [];
  if (subHistoryFilter === 'deposit') list = list.filter(function(it) { return it.type === 'deposit'; });
  if (subHistoryFilter === 'withdraw') list = list.filter(function(it) { return it.type === 'withdraw'; });
  list.sort(function(a, b) { return (b.createdMs || 0) - (a.createdMs || 0); });

  if (list.length === 0) {
    container.innerHTML = '';
    if (emptyState) {
      emptyState.classList.remove('hidden');
      emptyState.classList.add('flex');
    }
    return;
  }
  if (emptyState) {
    emptyState.classList.add('hidden');
    emptyState.classList.remove('flex');
  }

  container.innerHTML = list.map(function(item) {
    const st = subHistoryStatusInfo(item.status);
    const stLabel = st.isFailed
      ? tLang(lang, 'অসফল', 'Failed', 'فشل')
      : (st.isApproved ? tLang(lang, 'সফল', 'Success', 'ناجح') : tLang(lang, 'মুলতবি', 'Pending', 'قيد الانتظار'));
    const stCls = st.isFailed ? 'text-rose-400' : (st.isApproved ? 'text-emerald-400' : 'text-amber-400');
    const isWithdraw = item.type === 'withdraw';
    const typeLabel = isWithdraw
      ? tLang(lang, 'উত্তোলন', 'Withdraw', 'سحب')
      : tLang(lang, 'ডিপোজিট', 'Deposit', 'إيداع');
    const amtPrefix = isWithdraw ? '-' : '+';
    const iconCls = isWithdraw ? 'text-rose-400' : 'text-emerald-400';
    const iconPath = isWithdraw
      ? '<path d="M12 5v14M19 12l-7 7-7-7"/>'
      : '<path d="M12 19V5M5 12l7-7 7 7"/>';
    const rawRef = String(item.orderId || '');
    const shortRef = rawRef.startsWith('0x')
      ? rawRef.slice(0, 6) + '...' + rawRef.slice(-4)
      : rawRef;
    const metaLine = [item.date || '', item.time || '', shortRef ? '· ' + shortRef : ''].filter(Boolean).join(' ');

    return `
      <div class="p-3.5 rounded-2xl bg-[#071a48] border border-[#143270] flex items-center justify-between shadow-md">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-full bg-[#102758] border border-[#1d4ed8]/30 flex items-center justify-center text-slate-300 shrink-0">
            <svg viewBox="0 0 24 24" class="w-5 h-5 ${iconCls}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconPath}</svg>
          </div>
          <div class="min-w-0">
            <p class="text-sm font-bold text-white leading-tight">${typeLabel}</p>
            <p class="text-xs text-[#8da0be] mt-0.5 font-normal">${metaLine}</p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="text-sm font-bold text-white font-mono">${amtPrefix}${Number(item.amount || 0).toFixed(2)}</p>
          <p class="text-xs font-semibold ${stCls} mt-0.5">${stLabel}</p>
        </div>
      </div>
    `;
  }).join('');
}

function renderSubHistory() {
  const container = document.getElementById('sub-history-list');
  if (!container) return;
  const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
  if (!user || (!user.phone && !user.accountNumber)) {
    renderSubHistoryRows([]);
    return;
  }
  const phone = user.phone || user.accountNumber;

  // Instantly paint whatever is cached locally (never an empty page)
  const localDeposits = (typeof getLocalDepositOrders === 'function')
    ? getLocalDepositOrders(typeof normalizeBdPhone === 'function' ? normalizeBdPhone(phone) : phone).map(function(o) {
        return {
          type: 'deposit',
          amount: Number(o.amount || 0),
          status: o.status || 'মুলতবি (Pending)',
          orderId: o.orderId || o.order_id || '',
          date: o.date || '',
          time: o.time || '',
          createdMs: (typeof parseDepositCreatedMs === 'function') ? parseDepositCreatedMs(o) : 0
        };
      })
    : [];
  const localWithdrawals = (typeof getWithdrawalHistory === 'function')
    ? getWithdrawalHistory().map(function(w) {
        const parsedMs = Date.parse(String(w.date || '') + 'T' + (String(w.time || '00:00').slice(0, 5)) + ':00');
        return {
          type: 'withdraw',
          amount: Number(w.amount || 0),
          status: w.status || 'মুলতবি (Pending)',
          orderId: '',
          date: w.date || '',
          time: w.time || '',
          createdMs: isNaN(parsedMs) ? 0 : parsedMs
        };
      })
    : [];
  renderSubHistoryRows(localDeposits.concat(localWithdrawals));

  // Then pull the authoritative list from Supabase (deposits + withdrawals)
  Promise.all([
    (typeof dbGetTransactions === 'function') ? dbGetTransactions(phone, 'deposit').catch(function() { return []; }) : Promise.resolve([]),
    (typeof dbGetTransactions === 'function') ? dbGetTransactions(phone, 'withdraw').catch(function() { return []; }) : Promise.resolve([])
  ]).then(function(results) {
    const dep = (results[0] || []).map(function(tx) {
      return {
        type: 'deposit',
        amount: Number(tx.amount || 0),
        status: tx.status || 'মুলতবি (Pending)',
        orderId: tx.orderId || ((typeof extractOrderIdFromTx === 'function') ? extractOrderIdFromTx(tx) : ''),
        date: tx.date || (tx.createdAt ? String(tx.createdAt).split('T')[0] : ''),
        time: tx.time || '',
        createdMs: Date.parse(tx.createdAt || tx.created_at || '') || 0
      };
    });
    const wd = (results[1] || []).map(function(tx) {
      return {
        type: 'withdraw',
        amount: Number(tx.amount || 0),
        status: tx.status || 'মুলতবি (Pending)',
        orderId: tx.orderId || ((typeof extractOrderIdFromTx === 'function') ? extractOrderIdFromTx(tx) : ''),
        date: tx.date || (tx.createdAt ? String(tx.createdAt).split('T')[0] : ''),
        time: tx.time || '',
        createdMs: Date.parse(tx.createdAt || tx.created_at || '') || 0
      };
    });
    renderSubHistoryRows(dep.concat(wd));
  }).catch(function() {});
}
window.renderSubHistory = renderSubHistory;

```

**Edit 5 (language switch refresh).** In the session-hydration block, find:

```js
      if (typeof renderRecentUsdtDeposits === 'function') renderRecentUsdtDeposits();
```

(line ~15091) and add right after it:

```js
      if (typeof renderSubHistory === 'function') renderSubHistory();
```

### STEP 4 — Verification

- Profile → **সাব হিস্ট্রি** opens the new page; header back button returns to Profile; bottom-nav "Mine" item is highlighted.
- The page shows every deposit (green ↑, `+amount`) and withdrawal (red ↓, `-amount`), with **Pending / Success / Failed** in amber/emerald/rose, newest first.
- The **All / Deposits / Withdrawals** tabs filter correctly (active tab highlighted).
- After STEP 2's test approve/reject, statuses here match the admin's decisions.

---

## STEP 5 — Refresh button on every page

### 5a. `index.html` — add one global floating button

**Locate:** inside `<section id="dashboard-view">`, the bottom navigation begins with:

```html
        <nav id="dashboard-bottom-nav" aria-label="প্রধান মেনু" ...
```

(line ~5603). Because it sits directly in `dashboard-view` (not inside any single panel), it is visible on **every** page of the site.

**Action:** insert this block **immediately before** the `<nav id="dashboard-bottom-nav" ...>` line:

```html
        <!-- GLOBAL REFRESH BUTTON (visible on every page) -->
        <div id="global-refresh-wrap" class="fixed inset-x-0 bottom-[96px] z-[9998] mx-auto max-w-[430px] pointer-events-none select-none">
          <div class="flex justify-end px-4">
            <button type="button" id="global-refresh-btn" onclick="refreshSiteNow()" aria-label="Refresh"
              class="pointer-events-auto w-12 h-12 rounded-full bg-[#0e2764]/95 border border-[#1d4ed8]/60 text-[#38bdf8] shadow-[0_6px_20px_rgba(2,6,20,0.65)] flex items-center justify-center active:scale-90 transition cursor-pointer">
              <svg id="global-refresh-icon" viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
                <polyline points="21 3 21 9 15 9"/>
              </svg>
            </button>
          </div>
        </div>
```

Notes: the button floats bottom-right just above the bottom navigation bar (`bottom-[96px]`), it does not overlap the nav, and the site is mobile-width (`max-w-[430px]`) so the wrapper keeps it aligned on desktop.

### 5b. `public/app.js` — add the handler

**Locate:** the very end of `public/app.js`, which currently ends with:

```js
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
```

**Action:** insert this block **before** those final lines:

```js
// ==========================================
// GLOBAL REFRESH BUTTON (every page)
// ==========================================
function refreshSiteNow() {
  const icon = document.getElementById('global-refresh-icon');
  if (icon && !icon.classList.contains('animate-spin')) {
    icon.classList.add('animate-spin');
    setTimeout(function() { window.location.reload(); }, 350);
  } else {
    window.location.reload();
  }
}
window.refreshSiteNow = refreshSiteNow;
```

Why `location.reload()` is enough: `openDashboardPanel()` already saves the current page in `sessionStorage` (`alo_last_panel`) and the app restores it on load — so pressing refresh reloads all data and the user stays on the same page.

### STEP 5 — Verification

- The round refresh button floats bottom-right on Home, Deposit, History, Team Report, Profile, VIP, Tasks… every page.
- Tapping it spins the icon and reloads; after reload you are back on the same page.

---

## Final checklist (do all of these before finishing)

1. `npm run lint` → no errors.
2. Deposit page: address + QR + Copy unchanged; balance-check row gone; manual form present.
3. Manual deposit submit → popup text **"After we verify your deposit, it will be added to your account."** → confirm → pending request in Supabase `transactions` (`type=deposit`, `status='মুলতবি (Pending)'`), balance NOT changed.
4. Admin → Recharges: request visible as Pending with TxID → **Approve** adds exactly that amount to the user balance and shows `অনুমোদিত`; **Reject** (test with a 2nd request) leaves balance unchanged and shows `অসফল (Failed)` to the user.
5. Sub history page reachable from Profile; shows deposits + withdrawals with correct status colors; tabs filter.
6. Refresh button visible on every page; page restores after reload.
7. No auto-verification anywhere: no calls to `/api/deposit` (file deleted), no `/api/crypto?action=check` or `?action=sweep` calls, no 10-second polling.

## Deploy notes

- Normal deploy = push to `main` (Vercel builds with `npm run build`). The Vercel rewrite keeps `/admin` → `admin.html` and `/api/*` → serverless functions; deleting `api/deposit.js` removes the auto-verify endpoint cleanly.
- Browsers cache `index.html`/`app.js` aggressively — after deploy, hard-refresh (or bump the URL) when testing.
- Do not change `api/crypto/[id].js` — the unique deposit-address generation for each user depends on it.
