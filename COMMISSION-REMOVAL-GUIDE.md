# PW New Media — Commission Removal Change Guide

**Repo:** https://github.com/ZeroM3thod/hto (commit `2eba1c5` — apply on the latest `main`)

**What you (the coding agent) must do:** Apply the find/replace edits below **exactly**, file by file. Do not refactor, reformat, rename anything else, and **do not change any design, color, layout, or HTML/CSS styling**. Only remove the daily-task commission and the Level 2 / Level 3 commissions.

---

## 1. What changes (behavior summary)

| Feature | Before | After |
|---|---|---|
| Package purchase — Level 1 (direct inviter) | one-time 6% | **one-time 6% (kept)** |
| Package purchase — Level 2 | one-time 2% | **removed (0%)** |
| Package purchase — Level 3 | one-time 1% | **removed (0%)** |
| Daily task earnings — Level 1 / 2 / 3 | 3% / 2% / 1% every day | **removed (0%)** |
| Refer (Invite) page banner | "Team Bonus" showing 3 one-time levels + daily task levels | **same banner design, shows only "One-Time on Package Purchase — Level 1: 6%"** |
| Admin panel — "Team & Rebates" commission ledger | visible section | **removed from both admin panels (Vercel + cPanel)** |
| Team pages (Tier 1/2/3 member lists), registration hierarchy, Lucky Spin, VIP salary | working | **untouched — still working the same** |
| Database / Supabase schema | — | **no changes needed** |
| Backend (`api/*.js`, `cpanel-okexpay`, `cpanel-payment`) | — | **no changes needed (verified: they contain no commission logic)** |

**Design stays exactly the same.** The refer page banner keeps its card, gradient, icons and style — only the removed rows disappear.

---

## 2. Files you will touch

| # | File | Type of change |
|---|---|---|
| 1 | `src/PromoBanner.jsx` | Full file replacement (banner text only) |
| 2 | `public/app.js` | 3 small find/replace edits (logic) |
| 3 | `index.html` | 2 cache-busting version bumps |
| 4 | `public/i18n.js` | 3 find/replace edits (bn / en / ar) + 1 optional cleanup |
| 5 | `public/admin.html` | Remove nav button + commissions section + version bump |
| 6 | `public/admin-panel.js` | Remove commission ledger functions |
| 7 | `cpanel-admin/index.html` | Remove nav button + commissions section |
| 8 | `cpanel-admin/admin.js` | Remove commission ledger functions |
| 9 | `dist/` | Regenerated automatically by `npm run build` (Step 8) |

> **Safety rule for every edit below:** use exact-string find & replace. Each `FIND` block appears **exactly once** in its file (verified against commit `2eba1c5`). If a `FIND` block does not match, stop and report — do not guess.

---

## STEP 1 — `src/PromoBanner.jsx` (refer page "Team Bonus" banner)

Replace the **entire file** with the code below. It keeps the identical banner design (same card, gradient, coin/gift/star icons, "PW NEW MEDIA" badge, "Team Bonus" heading) but shows only the one-time Level 1 6% row and removes the "Bonus on Daily Tasks" row and Levels 2/3.

```jsx
import React, { useEffect, useState } from "react";

const BANNER_COPY = {
  bn: {
    headingHighlight: "দলীয়",
    headingRest: " উপহার",
    packageTitle: "অবস্থান ক্রয় করলে এককালীন",
    packageItems: [
      { label: "প্রথম পর্যায়", value: "৬%" },
    ],
  },
  en: {
    headingHighlight: "Team",
    headingRest: " Bonus",
    packageTitle: "One-Time on Package Purchase",
    packageItems: [
      { label: "Level 1", value: "6%" },
    ],
  },
  ar: {
    headingHighlight: "مكافأة",
    headingRest: " الفريق",
    packageTitle: "مكافأة لمرة واحدة عند شراء الباقة",
    packageItems: [
      { label: "المستوى 1", value: "6%" },
    ],
  },
};

function resolveBannerLang() {
  try {
    if (window.aloI18n && typeof window.aloI18n.getLanguage === "function") {
      const l = window.aloI18n.getLanguage();
      if (l === "bn" || l === "ar" || l === "en") return l;
    }
    const isManual = localStorage.getItem("alo_lang_manual") === "1";
    const stored = localStorage.getItem("alo_lang") || localStorage.getItem("lang");
    if (isManual && (stored === "bn" || stored === "ar" || stored === "en")) {
      return stored;
    }
    const docLang = document.documentElement && document.documentElement.lang;
    if (docLang === "bn" || docLang === "ar" || docLang === "en") return docLang;
  } catch (e) {}
  return "en";
}

const Star = ({ color, size, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{
      position: "absolute",
      filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))",
      pointerEvents: "none",
      ...style,
    }}
  >
    <path d="M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill={color} />
  </svg>
);

const Coin = ({ size, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 44 44"
    style={{
      position: "absolute",
      filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.32))",
      pointerEvents: "none",
      ...style,
    }}
  >
    <circle cx="22" cy="22" r="20" fill="#f7bd3a" />
    <circle cx="22" cy="22" r="14" fill="#ffd66b" />
    <text x="22" y="29" textAnchor="middle" fontSize="20" fontWeight="700" fill="#b87a00">
      ৳
    </text>
  </svg>
);

const Gift = ({ size = 32, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 46 46"
    style={{
      position: "absolute",
      filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.32))",
      pointerEvents: "none",
      ...style,
    }}
  >
    <rect x="5" y="19" width="36" height="24" rx="4" fill="#19b88a" />
    <rect x="3" y="12" width="40" height="10" rx="3" fill="#f7bd3a" />
    <rect x="20" y="12" width="6" height="31" fill="#1264c9" />
    <path d="M23 12c-8-9-14 0-6 0zM23 12c8-9 14 0 6 0z" fill="#35c6e7" />
  </svg>
);

const Section = ({ title, dot, items, colors }) => (
  <div
    style={{
      marginTop: 8,
      padding: "6px 8px 5px",
      borderRadius: 11,
      background: "rgba(7, 27, 80, 0.52)",
      border: "1px solid rgba(53, 198, 231, 0.16)",
      position: "relative",
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12,
        fontWeight: 600,
        color: "#dbeafe",
        marginBottom: 4,
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: dot,
          boxShadow: `0 0 7px ${dot}`,
          flexShrink: 0,
        }}
      />
      {title}
    </div>
    <div style={{ display: "flex", gap: 6 }}>
      {items.map((it, i) => (
        <div key={i} style={{ flex: 1, textAlign: "center", padding: "1px 2px" }}>
          <div style={{ fontSize: 10.5, color: "#9ec5fe", lineHeight: 1.2 }}>{it.label}</div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 700,
              lineHeight: 1.15,
              marginTop: 1,
              color: colors[i],
            }}
          >
            {it.value}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export default function PromoBanner() {
  const [lang, setLang] = useState(resolveBannerLang);

  useEffect(() => {
    const syncLang = () => setLang(resolveBannerLang());
    syncLang();

    const handleLangChanged = (e) => {
      const next = e && e.detail && e.detail.lang;
      if (next === "bn" || next === "ar" || next === "en") {
        setLang(next);
      } else {
        syncLang();
      }
    };

    window.addEventListener("alo-language-changed", handleLangChanged);
    window.addEventListener("DOMContentLoaded", syncLang);

    const observer = new MutationObserver(() => syncLang());
    if (document.documentElement) {
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }

    return () => {
      window.removeEventListener("alo-language-changed", handleLangChanged);
      window.removeEventListener("DOMContentLoaded", syncLang);
      observer.disconnect();
    };
  }, []);

  const copy = BANNER_COPY[lang] || BANNER_COPY.en;

  return (
    <div
      data-no-translate="true"
      dir={lang === "ar" ? "rtl" : "ltr"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        borderRadius: 16,
        color: "#e9f2ff",
        padding: "11px 12px 10px",
        fontFamily: "'Hind Siliguri', system-ui, sans-serif",
        border: "1px solid rgba(53, 198, 231, 0.28)",
        boxShadow:
          "0 8px 20px rgba(3, 12, 42, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.14)",
        background:
          "radial-gradient(88% 68% at 90% 0%, rgba(53, 198, 231, 0.24) 0%, transparent 62%), radial-gradient(75% 60% at 8% 100%, rgba(18, 100, 201, 0.32) 0%, transparent 65%), linear-gradient(165deg, #10358c 0%, #0b256a 55%, #071b50 100%)",
      }}
    >
      <Coin size={28} style={{ left: 10, top: 10 }} />
      <Gift size={30} style={{ right: 10, top: 9 }} />
      <Star color="#35c6e7" size={14} style={{ left: 46, top: 38, opacity: 0.9 }} />
      <Star color="#f7bd3a" size={12} style={{ right: 48, top: 39, opacity: 0.9 }} />
      <Star color="#168bff" size={18} style={{ right: 5, bottom: 5, opacity: 0.65 }} />
      <Coin size={18} style={{ left: 6, bottom: 6, opacity: 0.8 }} />

      <div style={{ position: "relative", textAlign: "center" }}>
        <span
          style={{
            display: "inline-block",
            background: "linear-gradient(90deg, #1264c9, #35c6e7)",
            color: "#ffffff",
            padding: "2px 11px",
            borderRadius: 99,
            fontWeight: 700,
            fontSize: 10.5,
            letterSpacing: 1.3,
          }}
        >
          PW NEW MEDIA
        </span>
        <div
          style={{
            fontSize: 20,
            lineHeight: 1.18,
            marginTop: 4,
            fontWeight: 700,
            color: "#ffffff",
          }}
        >
          <span style={{ color: "#ffd166" }}>{copy.headingHighlight}</span>
          {copy.headingRest}
        </div>
      </div>

      <Section
        title={copy.packageTitle}
        dot="#ffd166"
        colors={["#35c6e7", "#60a5fa", "#93c5fd"]}
        items={copy.packageItems}
      />
    </div>
  );
}
```

---

## STEP 2 — `public/app.js` (commission engine — 3 edits)

### 2-A. Disable Level 2/3 and all daily-task commission rates

**FIND** (exactly 5 lines, appears once):

```js
// Referral Commission Rates:
// - Package Purchase: Level 1 = 6%, Level 2 = 2%, Level 3 = 1%
// - Daily Task Earnings: Level 1 = 3%, Level 2 = 2%, Level 3 = 1%
const PACKAGE_COMMISSION_RATES = { 1: 0.06, 2: 0.02, 3: 0.01 };
const DAILY_TASK_COMMISSION_RATES = { 1: 0.03, 2: 0.02, 3: 0.01 };
```

**REPLACE WITH:**

```js
// Referral Commission Rates (UPDATED):
// - Package Purchase: Tier 1 (direct inviter) = 6% one-time ONLY. Tier 2 & Tier 3 are disabled (0).
// - Daily Task Earnings: NO team commission anymore (0) — the daily task commission feature is removed.
const PACKAGE_COMMISSION_RATES = { 1: 0.06, 2: 0, 3: 0 };
const DAILY_TASK_COMMISSION_RATES = { 1: 0, 2: 0, 3: 0 };
```

> This one change already makes the payout engine pay Tier 1 only on packages and nothing on tasks (the engine skips any tier whose rate is `0`). The next two edits remove the dead code paths.

### 2-B. Delete the daily-task commission payout call

**FIND** (exactly 13 lines, appears once — inside the task-completion flow):

```js
        // Distribute 3-level Daily Task Commission on paid package task earnings: Level 1 (3%), Level 2 (2%), Level 3 (1%)
        if (paidReward > 0 && typeof distributeTeamCommission === 'function') {
          const taskCurr = getUserCurrency(user);
          savePromise.then(function() {
            return distributeTeamCommission(curPhone, paidReward, {
              kind: 'task',
              taskCount: paidCompletedInBatch,
              currency: taskCurr
            });
          }).catch(function(commErr) {
            console.warn('[Commission] Task commission warning:', commErr);
          });
        }
```

**REPLACE WITH** (one comment line only):

```js
        // Daily Task Referral Commission: REMOVED — task earnings no longer pay any team commission.
```

> Do NOT touch the `}` on the line after it — that closing brace belongs to the outer block and must stay.

### 2-C. Update the package-purchase commission comment (payout call stays, now pays Tier 1 only)

**FIND** (1 line, appears once):

```js
      // Distribute 3-level Package Purchase Referral Commission: Level 1 (6%), Level 2 (2%), Level 3 (1%)
```

**REPLACE WITH:**

```js
      // Distribute Package Purchase Referral Commission — Tier 1 (direct inviter) 6% one-time only (Tiers 2 & 3 disabled)
```

---

## STEP 3 — `public/i18n.js` (UI strings, 3 languages)

### 3-A. Bengali block

**FIND** (3 lines, appears once):

```js
      'rebate_10': '৬% প্যাকেজ · ৩% কাজ',
      'rebate_5': '২% প্যাকেজ · ২% কাজ',
      'rebate_2': '১% প্যাকেজ · ১% কাজ',
```

**REPLACE WITH:**

```js
      'rebate_10': 'শুধু ৬% প্যাকেজ',
      'rebate_5': 'কমিশন নেই',
      'rebate_2': 'কমিশন নেই',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'আপনার রেফারেল লিঙ্ক বা কোড শেয়ার করে বন্ধুদের যুক্ত করুন। আপনার টিম প্যাকেজ ক্রয় করলে স্তর ১-এ ৬%, স্তর ২-এ ২% ও স্তর ৩-এ ১% এবং কাজের উপর দৈনিক ৩%, ২% ও ১% কমিশন আপনার ব্যালেন্সে যোগ হবে!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'আপনার রেফারেল লিঙ্ক বা কোড শেয়ার করে বন্ধুদের যুক্ত করুন। আপনার টিম প্যাকেজ ক্রয় করলে স্তর ১-এ এককালীন ৬% কমিশন সরাসরি আপনার ব্যালেন্সে যোগ হবে!',
```

### 3-B. English block

**FIND** (3 lines, appears once):

```js
      'rebate_10': '6% Pkg · 3% Task',
      'rebate_5': '2% Pkg · 2% Task',
      'rebate_2': '1% Pkg · 1% Task',
```

**REPLACE WITH:**

```js
      'rebate_10': '6% Pkg Only',
      'rebate_5': 'No Commission',
      'rebate_2': 'No Commission',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'Share your referral link or code with friends. Earn 6% (Tier 1), 2% (Tier 2), 1% (Tier 3) on package purchases and 3%, 2%, 1% daily on task earnings directly to your balance!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'Share your referral link or code with friends. Earn a 6% one-time commission (Tier 1, direct inviter) when they purchase a package — credited directly to your balance!',
```

### 3-C. Arabic block

**FIND** (3 lines, appears once):

```js
      'rebate_10': '6% باقة · 3% مهام',
      'rebate_5': '2% باقة · 2% مهام',
      'rebate_2': '1% باقة · 1% مهام',
```

**REPLACE WITH:**

```js
      'rebate_10': '6% باقة فقط',
      'rebate_5': 'لا عمولة',
      'rebate_2': 'لا عمولة',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'شارك رابط أو رمز الدعوة مع أصدقائك. اربح 6% (المستوى 1) و2% (المستوى 2) و1% (المستوى 3) عند شراء الباقات و3% و2% و1% يومياً من أرباح المهام مباشرة إلى رصيدك!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'شارك رابط أو رمز الدعوة مع أصدقائك. اربح عمولة 6% لمرة واحدة (المستوى 1، الدعوة المباشرة) عند شراء الباقات — تُضاف مباشرة إلى رصيدك!',
```

### 3-D. OPTIONAL cleanup — legacy auto-translation map (dead strings, safe to update)

**FIND** (5 lines, appears once):

```js
    "১০% রিবেট": { en: "6% Pkg · 3% Task", ar: "6% باقة · 3% مهام" },
    "৫% রিবেট": { en: "2% Pkg · 2% Task", ar: "2% باقة · 2% مهام" },
    "২% রিবেট": { en: "1% Pkg · 1% Task", ar: "1% باقة · 1% مهام" },
    "প্যাকেজ কমিশন (৬%·২%·১%)": { en: "Package Comm. (6%·2%·1%)", ar: "عمولة الباقات (6%·2%·1%)" },
    "দৈনিক কাজের কমিশন (৩%·২%·১%)": { en: "Daily Task Comm. (3%·2%·1%)", ar: "عمولة المهام (3%·2%·1%)" },
```

**REPLACE WITH:**

```js
    "১০% রিবেট": { en: "6% Pkg Only", ar: "6% باقة فقط" },
    "৫% রিবেট": { en: "No Commission", ar: "لا عمولة" },
    "২% রিবেট": { en: "No Commission", ar: "لا عمولة" },
    "প্যাকেজ কমিশন (৬%·২%·১%)": { en: "Package Comm. (6% Tier 1 only)", ar: "عمولة الباقات (6% المستوى 1 فقط)" },
    "দৈনিক কাজের কমিশন (৩%·২%·১%)": { en: "Daily Task Comm. (Removed)", ar: "عمولة المهام (ملغاة)" },
```

**FIND** (2 lines, appears once):

```js
    "স্তর ১: ৬% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Tier 1: 6% · Tier 2: 2% · Tier 3: 1%", ar: "المستوى 1: 6% · المستوى 2: 2% · المستوى 3: 1%" },
    "স্তর ১: ৩% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Tier 1: 3% · Tier 2: 2% · Tier 3: 1%", ar: "المستوى 1: 3% · المستوى 2: 2% · المستوى 3: 1%" },
```

**REPLACE WITH:**

```js
    "স্তর ১: ৬% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Tier 1: 6% (one-time, direct)", ar: "المستوى 1: 6% (لمرة واحدة، مباشر)" },
    "স্তর ১: ৩% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Daily task commission: removed", ar: "عمولة المهام اليومية: ملغاة" },
```

---

## STEP 4 — Admin HTML (both admin panels: identical 2 edits per file)

Apply the **same two edits** to **BOTH** files:
- `public/admin.html`
- `cpanel-admin/index.html`

### 4-A. Remove the "Team & Rebates" sidebar button

**FIND** (4 lines + trailing blank line, appears once):

```html
          <button type="button" data-nav="commissions" onclick="switchSection('commissions')"
            class="nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer">
            <span>Team &amp; Rebates</span>
          </button>

```

**REPLACE WITH:** *(nothing — delete the block entirely)*

### 4-B. Remove the commissions ledger section

**FIND** (the whole block below, comment header through `</section>` + trailing blank line, appears once):

```html
        <!-- =================================================
             SECTION: COMMISSIONS
        ================================================== -->
        <section id="section-commissions" class="hidden space-y-4">
          <div class="bg-white rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Team Rebates &amp; Commissions</h3>
              <p class="text-xs text-slate-500">Referral commission ledger</p>
            </div>
            <input id="commission-search-input" type="text" oninput="renderCommissionsTable()" placeholder="Filter by phone..."
              class="w-full sm:w-64 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-slate-400" />
          </div>

          <div class="bg-white rounded-xl shadow-xs overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th class="py-3 px-4">Date</th>
                    <th class="py-3 px-4">Phone</th>
                    <th class="py-3 px-4">Details</th>
                    <th class="py-3 px-4 text-right">Amount</th>
                    <th class="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody id="commissions-table-body" class="divide-y divide-slate-100 text-sm"></tbody>
              </table>
            </div>
          </div>
        </section>

```

**REPLACE WITH:** *(nothing — delete the block entirely)*

### 4-C. `public/admin.html` only — bump the script cache version

**FIND** (1 line):

```html
  <script src="/admin-panel.js?v=20261121z"></script>
```

**REPLACE WITH:**

```html
  <script src="/admin-panel.js?v=20261217a"></script>
```

---

## STEP 5 — Admin JS (both admin panels: identical 5 edits per file)

Apply the **same five edits** to **BOTH** files:
- `public/admin-panel.js`
- `cpanel-admin/admin.js`

### 5-A. Delete `getCommissionList()`

**FIND** (6 lines + trailing blank line, appears once):

```js
function getCommissionList() {
  return allTransactions
    .filter(t => String(t.type || '').toLowerCase() === 'commission')
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

```

**REPLACE WITH:** *(nothing)*

### 5-B. Remove the render call

**FIND** (3 lines, appears once):

```js
  renderUsersTable();
  renderCommissionsTable();
}
```

**REPLACE WITH:**

```js
  renderUsersTable();
}
```

### 5-C. Delete the whole `renderCommissionsTable()` section

**FIND** (the whole block below, appears once):

```js
// ============================================================================
// COMMISSIONS / REBATES SECTION
// ============================================================================
function renderCommissionsTable() {
  const tbody = document.getElementById('commissions-table-body');
  if (!tbody) return;
  const q = (document.getElementById('commission-search-input')?.value || '').trim().toLowerCase();

  let list = getCommissionList();
  if (q) {
    list = list.filter(c =>
      String(c.phone || '').toLowerCase().includes(q) ||
      String(c.method || '').toLowerCase().includes(q)
    );
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-10 text-center text-xs text-slate-400">No commission records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(tx => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-3 px-4 font-mono text-xs text-slate-500">${escapeHtml(tx.date || '')} · ${escapeHtml(tx.time || '')}</td>
      <td class="py-3 px-4 font-mono text-xs font-semibold text-slate-900">${escapeHtml(tx.phone || '-')}</td>
      <td class="py-3 px-4 text-xs text-slate-600">${escapeHtml(tx.method || 'Team Commission')}</td>
      <td class="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">${formatMoney(tx.amount)}</td>
      <td class="py-3 px-4">${renderStatusBadge(classifyStatus(tx.status))}</td>
    </tr>
  `).join('');
}

```

**REPLACE WITH:** *(nothing — keep the `// SETTINGS & CSV EXPORTS` header that follows it intact)*

### 5-D. Delete the global export line

**FIND** (1 line, appears once):

```js
window.renderCommissionsTable = renderCommissionsTable;
```

**REPLACE WITH:** *(nothing — delete the line)*

### 5-E. Remove the section title entry

**FIND** (2 lines, appears once):

```js
  users: 'User Directory & Balance Control',
  commissions: 'Team Rebates & Commissions',
```

**REPLACE WITH:**

```js
  users: 'User Directory & Balance Control',
```

---

## STEP 6 — `index.html` — bump cache versions so users get the new files

**FIND** (2 lines, near the end of the file):

```html
  <script src="/i18n.js?v=20261121zc" defer></script>
  <script src="/app.js?v=20261121zj" defer></script>
```

**REPLACE WITH:**

```html
  <script src="/i18n.js?v=20261217a" defer></script>
  <script src="/app.js?v=20261217a" defer></script>
```

---

## STEP 7 — Syntax checks (run all, all must pass silently)

```bash
node --check public/app.js
node --check public/admin-panel.js
node --check cpanel-admin/admin.js
node --check public/i18n.js
```

Then verify the removals with grep — **every command below must return NOTHING**:

```bash
grep -n "3: 0.01" public/app.js
grep -n "kind: 'task'" public/app.js
grep -n "Daily Task Commission on paid" public/app.js
grep -n "renderCommissionsTable" public/admin-panel.js public/admin.html cpanel-admin/admin.js cpanel-admin/index.html
grep -n "section-commissions" public/admin.html cpanel-admin/index.html
grep -n "dailyItems\|dailyTitle" src/PromoBanner.jsx
grep -n "3% Task\|2% Pkg" public/i18n.js
```

And these must each return exactly **one** match:

```bash
grep -c "const PACKAGE_COMMISSION_RATES = { 1: 0.06, 2: 0, 3: 0 };" public/app.js   # expect 1
grep -c "const DAILY_TASK_COMMISSION_RATES = { 1: 0, 2: 0, 3: 0 };" public/app.js   # expect 1
grep -c "packageItems" src/PromoBanner.jsx                                          # expect 4 (bn, en, ar + render usage)
```

---

## STEP 8 — Rebuild and deploy

```bash
npm install
npm run build
```

This regenerates the `dist/` folder (new `dist/assets/index-<hash>.js` containing the updated banner, plus fresh copies of `app.js`, `i18n.js`, `admin.html`, `index.html`).

- **Vercel (hto-indol.vercel.app):** commit all changes (source + `dist/`) and push — Vercel runs `npm run build` automatically.
- **cPanel / static hosting (pwmedia.trade):** upload the contents of the freshly built `dist/` folder over the site root, then hard-refresh (Ctrl+Shift+R).

> The build step is **required** for the refer-page banner: the banner is compiled from `src/PromoBanner.jsx` into the bundled `assets/index-*.js`. Editing `public/` files alone will not update it.

---

## STEP 9 — Final verification checklist (do this in the live app)

1. **Refer (Invite) page:** banner shows "Team Bonus" + one row "One-Time on Package Purchase — Level 1: 6%". No "Bonus on Daily Tasks" row, no Level 2/3 values. Design/colors unchanged.
2. **Package purchase test:** with an inviter (Tier 1) and an upper-line (Tier 2) account, buy a package on a test account → **only the direct inviter receives 6% once**. Tier 2 and Tier 3 receive nothing.
3. **Task test:** complete paid tasks on the test account → the inviter's balance **does not** change, no "Daily Task Commission" transaction is created.
4. **Team pages:** Team Report / My Team tier tabs (Tier 1/2/3 lists) still show members as before (team hierarchy is built at registration and is untouched).
5. **Admin:** both admin panels (`/admin` and the cPanel admin) no longer show "Team & Rebates" in the sidebar; all other sections work.
6. **Lucky Spin / VIP salary / deposits / withdrawals:** unchanged.

---

## Notes & FAQ

- **No database changes.** Commission crediting is done 100% in `public/app.js` (client-side via Supabase). The backend (`api/*.js`, `cpanel-okexpay`, `cpanel-payment`, `cpanel-otp`) contains no commission logic — verified, do not touch.
- **Team structure is safe.** Tier 1/2/3 team rows are created at **registration** (`dbAddTeamMember` in the signup flow), independent of commissions. Removing commissions does not affect team lists.
- **Old commission history is kept.** Previously paid commissions remain in the `transactions` table and in users' Records → Commission history. This change only stops **new** commissions. (Hiding old history would be a separate change — not included here.)
- **Lucky Spin is untouched.** Lucky Spin prizes are stored as `type: 'commission'` rows with method "Lucky Wheel" — they are a separate feature and keep working.
- **If a FIND block doesn't match:** the repo may have moved past commit `2eba1c5`. Re-read the surrounding code and adapt the edit to the same intent — do not force-replace unrelated code.
- **Expected totals on the refer page:** the "Total Commission" figure includes real historical commission transactions (by design). New task commissions will no longer be generated, and new package commissions will only pay Tier 1 at 6%.
