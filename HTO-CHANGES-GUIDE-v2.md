# HTO Site — Changes Guide v2 (Deposit Fixes, Refresh Fix, Admin-Editable Deposit Address)

> **Instructions for AI coding agent:** Follow this guide EXACTLY. Implement tasks in the given order (Task 0 → Task 4). Do NOT start the next task until the current one is complete and tested.

---

## ⚠️ CRITICAL RULES — READ FIRST

1. **DO NOT change any existing design.** Keep all existing layout, colors, fonts, spacing, navigation, and components untouched. New UI elements must visually match the existing theme/style.
2. **Implement tasks ONE BY ONE in order.** Task 0 first, then 1, then 2, etc.
3. **Never break the deposit flow that already works** (manual deposit form → confirmation popup → admin approve/reject). This guide FIXES and EXTENDS it; it does not rebuild it.
4. Match existing code conventions: element ID naming (`kebab-case`), Tailwind utility classes, existing toast/confirm helpers, existing Supabase client usage.
5. Every change to `index.html`, `public/app.js`, `public/admin-panel.js`, `cpanel-admin/admin.js` MUST be mirrored into the deployment copies `dist/index.html`, `dist/app.js`, `dist/admin-panel.js` (Task 4). Forgetting `dist/` means the fix never reaches production.
6. Line numbers in this guide are approximate (the file will shift as you edit). Always locate code by the **element ID / function name** given, not by line number alone.

---

## REPOSITORY FACTS (discovery already done — verify on arrival, then rely on it)

- **Stack:** Vanilla JavaScript SPA. One HTML shell `index.html` containing ALL views; logic in `public/app.js`. No framework, no build step for the main site.
- **Views:** top-level `<section class="page-view" ...>` elements toggled via the `hidden` attribute inside `showView()` (in `public/app.js`, search `function showView`):
  - `#landing-view` — public marketing landing page (shown before login)
  - `#home-view`, `#login-view`, `#register-view`
  - `#dashboard-view` — the logged-in app. All dashboard panels (`<section id="*-panel" hidden>`) live inside it and are toggled by `openDashboardPanel()` (search `function openDashboardPanel`).
  - Because views hide via the `hidden` attribute on the section, **anything placed inside `#dashboard-view` automatically disappears when the landing view is shown — anything placed outside it does not.** This is the root rule behind the landing-page leak.
- **Deposit page:** `#usdt-deposit-panel` (inside `#dashboard-view`). Key elements:
  - `#company-bep20-address-text` — address text
  - `#usdt-deposit-qrcode-img` — QR image
  - `#usdt-address-status-badge` — address status badge
  - `#manual-deposit-amount`, `#manual-deposit-txid`, `#manual-deposit-submit-btn` — manual deposit form
  - `#manual-deposit-confirm-modal` — confirmation popup (must stay hidden by default)
- **Deposit address sources (currently duplicated — this guide collapses them to ONE):**
  - Constant `COMPANY_USDT_BEP20_ADDRESS` in `public/app.js` (search `COMPANY_USDT_BEP20_ADDRESS`)
  - Default `window.aloPlatformConfig.usdtAddress` near the top of `public/app.js`
  - Remote config: `loadPlatformConfigFromSupabase()` reads Supabase table `users`, row `phone = 'SYSTEM_CONFIG'`, JSON column `bkash_optional`; `applyPlatformConfigData()` parses the `usdtAddress` key out of it.
  - The QR `<img>` tag in `index.html` also has the address **hard-coded in its `src` URL** (`...create-qr-code/?size=160x160&data=0x7482...`). This is a fallback that can show a STALE address before JS runs — Task 1 fixes it.
- **Admin panels (two separate apps, BOTH must get the new feature):**
  - `public/admin.html` + `public/admin-panel.js` — the Recharges section is `<section id="section-recharges">`
  - `cpanel-admin/index.html` + `cpanel-admin/admin.js` — find the equivalent recharges section by searching for "Recharges" / `recharge`
  - Both already have: `saveSystemConfigPayload(configObj, successMsg)` (upserts the `users.phone='SYSTEM_CONFIG'` config row) and `broadcastSystemConfigUpdate(configObj)` (localStorage `alo_system_config_updated_at` + BroadcastChannel `alo_system_config_sync`). REUSE them — do not invent a new save path.
- **User-side config freshness (already built):** the user app re-loads the config on `window.focus`, on `visibilitychange`, on the `alo_system_config_updated_at` storage event, and via the `alo_system_config_sync` BroadcastChannel. So once the admin saves a new address, logged-in users pick it up within seconds — **no redeploy, no cache clear needed**.
- **Global refresh button:** `#global-refresh-btn` in `index.html` (inside `#dashboard-view`, right after `#dashboard-bottom-nav`), handler `handleGlobalRefreshClick()` in `public/app.js`, plus a `DOMContentLoaded` block that force-sets `display:flex !important` / `visibility:visible !important` on the button. That force-show block is the main suspect for landing-page artifacts — Task 3 removes it.
- **Panel restore after refresh:** `sessionStorage` keys `alo_last_panel` and `alo_refreshing` (search for them) restore the same panel after `location.reload()`. Keep this behavior intact.

---

## TASK 0 — Find and remove whatever is leaking onto the landing page

**Goal:** The public landing page (`#landing-view`) must show ONLY its own marketing content. No floating buttons, no deposit UI, no modals, no debug text from the app.

**Steps:**

1. Open the site **logged out** (landing view) in a browser. Open DevTools → Elements. Use this console snippet to list every element that is VISIBLE on screen but does NOT belong to the landing view:

```js
[...document.querySelectorAll('body *')].filter(el => {
  if (el.closest('#landing-view')) return false;
  const cs = getComputedStyle(el);
  const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
  return visible && (cs.position === 'fixed' || cs.position === 'sticky' || cs.position === 'absolute');
}).map(el => ({ tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 60), z: getComputedStyle(el).zIndex }))
```

   Every element this prints is a leak candidate. For each one, find its markup in `index.html` and move or remove it per the rules in step 3.

2. Also audit the landing markup itself: in `index.html`, open the `#landing-view` section and check nothing was added inside it by previous work (a deposit address line, QR image, "Sub History" link, refresh button, or modal). The landing section must contain only its original marketing content.

3. Placement rules (apply to ALL elements added by this project):
   - **Everything app-related lives inside `#dashboard-view`.** Then it inherits the view hiding automatically.
   - **Nothing app-related goes directly under `<body>`, inside `#landing-view`, or inside `#home-view` / `#login-view` / `#register-view`.**
   - The only exception: globally shared modals that are already hidden by default (`style="display:none"` + `hidden`) may sit at body level — but the manual deposit confirm modal must stay inside the deposit panel area, as it is now.
   - If the leaked element was pasted into the wrong section (for example the refresh button or the deposit card accidentally placed AFTER `#dashboard-view`'s closing tag, or inside the landing section), move it back inside `#dashboard-view`, right after `#dashboard-bottom-nav`.

**Acceptance criteria:**
- [ ] Logged-out landing page shows zero leaked elements (snippet above prints an empty/expected-only list).
- [ ] Logged-in app still shows everything it should (bottom nav, refresh button, panels).
- [ ] No design change on the landing page.

---

## TASK 1 — Deposit fixes (single source of truth for the address)

**Goal:** The deposit address shown to users — text, copy button, and QR code — must all come from ONE dynamic source (the admin-set config address), with no stale hard-coded copies anywhere.

**Steps:**

1. **Add one getter** in `public/app.js`, next to `COMPANY_USDT_BEP20_ADDRESS`:

```js
function getDepositAddress() {
  return (window.aloPlatformConfig && window.aloPlatformConfig.usdtAddress)
    || COMPANY_USDT_BEP20_ADDRESS; // last-resort fallback only
}
window.getDepositAddress = getDepositAddress;
```

2. **Use it everywhere the address is rendered.** In the deposit panel render code (search `currentUserBep20Address`, around the `company-bep20-address-text` / `usdt-deposit-qrcode-img` handlers):
   - Replace every `COMPANY_USDT_BEP20_ADDRESS` read that feeds UI with `getDepositAddress()`.
   - Keep `currentUserBep20Address` as the cached live value, updated from `getDepositAddress()` after each config load and each time the deposit panel opens (`openDashboardPanel('usdt-deposit')` already calls a render hook — keep it).
   - Every place that sets the address TEXT must also set the QR in the same pass:

```js
const addr = getDepositAddress();
if (addressEl) addressEl.textContent = addr;
if (qrImg) qrImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=' + encodeURIComponent(addr);
```

3. **De-hardcode the QR `<img>` in `index.html`:** find the `usdt-deposit-qrcode-img` tag and remove the hard-coded `data=0x7482...` URL from its `src`. Use a tiny transparent placeholder instead, e.g. `src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="`, and let JS set the real QR (it already does when the panel opens). This kills the stale-address flash and the stale QR.

4. **Copy button must copy the LIVE address.** In the copy handler, read `getDepositAddress()` at click time (never a constant, never the text snapshot from page load). Keep the existing "Copied!" feedback.

5. **No auto-verify regressions:** confirm the deposit panel still has zero auto-verification (no balance polling, no on-chain auto-check UI, no timers). Search `public/app.js` for leftover references to the removed auto-verify and clean any dead code.

**Acceptance criteria:**
- [ ] Address text, copy button, and QR all show the SAME address, taken from the platform config.
- [ ] No hard-coded address remains in the QR `<img>` tag in `index.html` or `dist/index.html`.
- [ ] Changing the config address (Task 2) updates text + QR + copy on the user side within seconds (focus/visibility sync) or on next deposit-page open.
- [ ] Deposit form → popup → pending request flow still works exactly as before.

---

## TASK 2 — Admin can change the deposit address from the Admin Deposit Management page

**Goal:** On the Recharges (deposit management) page of BOTH admin panels, the admin sees the current USDT BEP20 deposit address and can change it. Saving updates the live site for all users without redeploy.

### 2.1 Storage — REUSE the existing platform config (do NOT create a new table)

- Address lives in Supabase table `users`, row `phone = 'SYSTEM_CONFIG'`, JSON column `bkash_optional`, key `usdtAddress`.
- The user app already reads this row (`loadPlatformConfigFromSupabase` → `applyPlatformConfigData` parses `usdtAddress`) and re-syncs on focus / visibilitychange / storage event / BroadcastChannel. Nothing new to build on the read side.
- One-time check: if the `SYSTEM_CONFIG` row does not exist yet (the admin panel's user list already filters it out — search `SYSTEM_CONFIG` in `cpanel-admin/admin.js`), create it once with SQL:

```sql
INSERT INTO public.users (phone, account_number, bkash_optional)
VALUES ('SYSTEM_CONFIG', 'SYSTEM_CONFIG', '{"usdtAddress":"0xPUT_REAL_BEP20_USDT_ADDRESS_HERE"}'::jsonb)
ON CONFLICT (phone) DO NOTHING;
```

  (Match the exact column types used by `saveSystemConfigPayload` — read its payload before writing the SQL.)

### 2.2 Admin UI — "Deposit Address" card at the top of the Recharges section (BOTH panels)

Add a card as the FIRST element inside `<section id="section-recharges">` in `public/admin.html`, and at the top of the equivalent recharges section in `cpanel-admin/index.html`. Style it with each panel's existing card classes (border, rounded corners, same font sizes) — do not invent a new look:

```html
<div class="rounded-xl border p-4 mb-4" id="deposit-address-card">
  <div class="flex items-center justify-between gap-3 flex-wrap">
    <div>
      <p class="text-sm font-bold">USDT Deposit Address (BEP20)</p>
      <p class="text-xs break-all font-mono mt-1" id="admin-deposit-address-current">Loading…</p>
      <p class="text-xs mt-1 opacity-70">Users see the new address within seconds after save — no redeploy needed.</p>
    </div>
    <button type="button" id="admin-edit-deposit-address-btn" class="text-xs font-bold px-3 py-2 rounded-lg cursor-pointer">Change Address</button>
  </div>
  <div id="admin-deposit-address-editor" class="hidden mt-3 flex gap-2 flex-wrap">
    <input type="text" id="admin-deposit-address-input" class="flex-1 min-w-[240px] text-xs font-mono rounded-lg px-3 py-2 border" placeholder="0x… (42-character BEP20 address)" maxlength="42" autocomplete="off">
    <button type="button" id="admin-save-deposit-address-btn" class="text-xs font-bold px-3 py-2 rounded-lg cursor-pointer">Save</button>
    <button type="button" id="admin-cancel-deposit-address-btn" class="text-xs font-bold px-3 py-2 rounded-lg cursor-pointer">Cancel</button>
  </div>
</div>
```

Behavior:
- On panel load, fill `#admin-deposit-address-current` from the config the panel already loads (search how each admin panel loads the SYSTEM_CONFIG row; reuse that data).
- "Change Address" toggles the editor and prefills the input with the current address.
- "Cancel" hides the editor without saving.

### 2.3 Save logic (BOTH `public/admin-panel.js` AND `cpanel-admin/admin.js`)

```js
async function saveDepositAddressFromAdmin() {
  const input = document.getElementById('admin-deposit-address-input');
  const addr = String((input && input.value) || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    showToast('Invalid BEP20 address: must start with 0x followed by 40 hex characters (42 total).', 'error');
    return;
  }
  if (!confirm('Change the deposit address to ' + addr + ' ? All users will see this address immediately.')) return;

  // MERGE with the latest config so packages, salary, min-withdraw, telegram, tawk etc. are NOT wiped.
  const configObj = Object.assign(
    {},
    (typeof latestSystemConfig !== 'undefined' && latestSystemConfig) || {},
    (window.aloPlatformConfig || {}),
    { usdtAddress: addr }
  );
  await saveSystemConfigPayload(configObj, 'Deposit address updated and synced to the live site.');
  if (typeof broadcastSystemConfigUpdate === 'function') broadcastSystemConfigUpdate(configObj);

  const cur = document.getElementById('admin-deposit-address-current');
  if (cur) cur.textContent = addr;
  const ed = document.getElementById('admin-deposit-address-editor');
  if (ed) ed.classList.add('hidden');
}
```

Wire the buttons (use the same event pattern the panel already uses — inline `onclick` or a delegated listener):

```js
document.getElementById('admin-edit-deposit-address-btn').onclick = function() {
  document.getElementById('admin-deposit-address-input').value =
    (document.getElementById('admin-deposit-address-current').textContent || '').trim();
  document.getElementById('admin-deposit-address-editor').classList.remove('hidden');
};
document.getElementById('admin-cancel-deposit-address-btn').onclick = function() {
  document.getElementById('admin-deposit-address-editor').classList.add('hidden');
};
document.getElementById('admin-save-deposit-address-btn').onclick = saveDepositAddressFromAdmin;
```

**CRITICAL — the merge rule:** `saveSystemConfigPayload` overwrites the WHOLE `bkash_optional` JSON. The object passed to it MUST be the latest config merged with `{ usdtAddress: addr }` — never a fresh object containing only the address, or you will wipe the platform's other saved settings. If the panel caches the config in a variable, use that variable; if it may be stale, re-fetch the row before saving.

Use each panel's OWN existing helpers (`saveSystemConfigPayload` / `broadcastSystemConfigUpdate` / `showToast` — names may differ slightly in `cpanel-admin/admin.js`; use its equivalents).

### 2.4 User side — nothing new to build

Verify (do not change unless broken):
- `applyPlatformConfigData` keeps parsing `usdtAddress` from the saved JSON.
- The deposit panel re-renders address + QR from `getDepositAddress()` every time it opens, and the config re-loads on window focus / visibilitychange (existing behavior).

**Acceptance criteria:**
- [ ] Address card visible at the top of the Recharges page in BOTH admin panels, showing the current address.
- [ ] Save with an invalid address (wrong length, no 0x) → rejected with an error, nothing saved.
- [ ] Save with a valid address → row `users.phone='SYSTEM_CONFIG'` updated, other config keys in `bkash_optional` still intact (verify packages/salary/min-withdraw survive).
- [ ] User site: deposit page shows the NEW address, QR matches it, Copy copies it — within seconds after refocus or on next panel open, without redeploy.
- [ ] Reject/approve of deposits untouched.

---

## TASK 3 — Refresh button fixes

**Goal:** The refresh button appears on EVERY page of the logged-in app, works everywhere, and NEVER appears on the public landing page. Style unchanged.

**Problems to fix:**

1. In `public/app.js`, at the bottom (search `global-refresh-btn`), there is a `DOMContentLoaded` block that force-sets `display:flex !important` and `visibility:visible !important` on the button. This fights the view-hiding system and is the prime suspect for the button (or its ghost) showing where it must not. **REMOVE that whole block.**

2. Belt-and-suspenders CSS so the button can never render over the landing view. Add to the main `<style>` block in `index.html` (and mirror in `dist/index.html`):

```css
html.landing-active #global-refresh-btn{ display:none !important; visibility:hidden !important; }
```

   (`html.landing-active` is already toggled by `showView()` when the landing view is active — reuse it.)

**Steps:**

1. Keep the button markup exactly where it is: inside `#dashboard-view`, right after `#dashboard-bottom-nav` (search `global-refresh-btn` in `index.html`). Being inside the view means it hides automatically on landing/login/register/home views.
2. Remove the force-show `DOMContentLoaded` block described above.
3. Add the CSS rule above.
4. Keep `handleGlobalRefreshClick()` as is: disable button → spin the icon → set `sessionStorage.alo_refreshing = '1'` → `location.reload()` after ~120ms. Verify the post-reload panel restore (`alo_last_panel` / `alo_refreshing`, search around `Restore the page the user was on`) still works: after refresh the user lands back on the same panel, and the spinner state does not stick.
5. Layering & spacing check: button is `z-[9998]`, fixed, `bottom:72px`, `right:12px` — it must sit above page content and BELOW modals (`z-[10000]+`), and must not overlap `#dashboard-bottom-nav` or any panel's own floating buttons on a 375px-wide screen.
6. (Optional, only if the owner asks) The admin panels are separate apps; a matching refresh button can be added to `public/admin.html` and `cpanel-admin/index.html` with a plain `location.reload()` handler styled to each admin theme. Do not touch the admin design otherwise.

**Acceptance criteria:**
- [ ] Logged-out landing page: NO refresh button (visible neither on load nor after any interaction).
- [ ] Login / register views: no refresh button.
- [ ] Logged-in app: refresh button visible on EVERY panel — home, tasks, profile, USDT deposit, Sub History, withdraw, customer service, etc. — and reloads back to the same panel.
- [ ] No overlap with the bottom nav, and it never covers a modal.
- [ ] Button styling identical to the current one (no visual redesign).

---

## TASK 4 — Mirror everything into `dist/` and verify syntax

1. Apply the SAME changes to the deployment copies:
   - `dist/index.html` — landing CSS rule, QR de-hardcode, any markup moves.
   - `dist/app.js` — `getDepositAddress()`, address render changes, removed force-show block.
   - `dist/admin-panel.js` — deposit address card logic (if the deployed admin uses this file).
   - If `dist/` also contains copies of `cpanel-admin` files or `admin.html`, mirror there too.
   - First check `vercel.json` to confirm which files production actually serves; the goal is that the deployed site gets every fix.
2. Syntax check every edited JS file: `node --check <file>` must pass for `public/app.js`, `dist/app.js`, `public/admin-panel.js`, `dist/admin-panel.js`, `cpanel-admin/admin.js`.
3. Commit on a branch with a single clear message, e.g. `fix: landing-page leak, dynamic deposit address (admin-editable), refresh button scope`.

---

## FINAL TESTING CHECKLIST (run after ALL tasks)

**Landing page (logged out):**
- [ ] Landing page shows ONLY its own content — the console audit snippet from Task 0 prints nothing unexpected.
- [ ] No refresh button, no deposit UI, no modals, no stray text on the landing page.

**Deposit (logged in, user side):**
- [ ] Deposit page opens with the address from the platform config; QR image matches that address (not an old hard-coded one).
- [ ] Copy button copies the current config address.
- [ ] Manual deposit still works: amount + TxID → confirmation popup with the exact same message as now → confirm → request saved as pending.
- [ ] No auto-verification has come back (no polling, no auto status UI).

**Admin (both panels):**
- [ ] Recharges page shows the "USDT Deposit Address (BEP20)" card with the current address.
- [ ] Invalid address is rejected; valid address saves with confirmation dialog.
- [ ] After save, other platform settings (packages, salary page, min withdraw, telegram/tawk) are still present in the config JSON.
- [ ] Approve/reject of deposit requests still behaves exactly as before (approve credits balance, reject marks failed).

**Address propagation:**
- [ ] Change the address in admin → refocus the user tab (or reopen the deposit page) → new address + QR + copy, no redeploy, no hard refresh needed.

**Refresh button:**
- [ ] Visible on every logged-in panel, hidden on landing/login/register.
- [ ] Click → spin → reload → same panel restored.
- [ ] No overlap with bottom nav or modals; design unchanged.

**Integrity:**
- [ ] `node --check` passes on all edited JS files.
- [ ] `dist/` copies contain every fix (production serves them).
- [ ] No existing page design or unrelated functionality changed or broken.

---

## ROLLBACK SAFETY

- Do all work on a new git branch; one commit per task at minimum.
- Each task is independent: if Task 2 misbehaves, revert it without touching Tasks 0/1/3 — the old hard-coded address keeps working as the fallback constant, so the deposit page never breaks even if the config row is missing.
- If the admin saves a wrong address, saving a correct one through the same card fixes it immediately for all users; the SQL in 2.1 is the last-resort manual fix.

