# VIP Packages — "Coming Soon" Feature (Level 6 Locked + Admin Toggle)

**Goal:** On the VIP package buying page, **Level 6 (LV6)** now shows a **"Coming Soon"** state — an amber badge on the card, dimmed card, amber disabled button — and it is **impossible to purchase** (even by forcing the button). From the **Admin Panel**, you can turn **any package** (LV0–LV6) into "Coming Soon" (or back to buyable) with one toggle, saved live to the website.

**Design:** same royal-blue/cyan VIP theme; the Coming Soon state uses the app's gold/amber accent (#b45309 → #f7bd3a) so it reads as "temporarily locked", not "broken".

**Files changed:**

| # | File | What |
|---|------|------|
| 1 | `public/app.js` | Website: LV6 Coming Soon by default, cards + detail page + purchase guard |
| 2 | `public/admin-panel.js` | Admin Panel: new **⏳ Coming Soon** toggle per package |
| 3 | `cpanel-admin/admin.js` | Legacy admin panel: same toggle (only if you still use this panel) |

No database change, no HTML/CSS file change — the flag is stored inside the existing package config (`SYSTEM_CONFIG` → `bkash_optional` → `packages.LVx.comingSoon`) and all styles are injected from JS.

> Default state: **LV6 = Coming Soon ON**, LV1–LV5 buyable. If the admin never touches the toggles, LV6 stays locked automatically (works even with your old saved config).

---

## STEP 1 — `public/app.js` (website)

Apply patches 1–14 in order. Use Ctrl+F with the exact FIND text.

### Patch 1 — package data gets a `comingSoon` flag (LV6 = true by default)

**FIND (in `public/app.js`):**

```js
const packageData = {
  LV0: { name: 'LV0', nameBn: 'LV0', nameAr: 'LV0', nameEn: 'LV0', price: 0, priceUsd: 0, count: 5, reward: 0.16, rewardUsd: 0.16, dailyIncome: 0.80, dailyIncomeUsd: 0.80, validityDays: 5, desc: '5 Daily Tasks · $0.16 / task' },
  LV1: { name: 'LV1', nameBn: 'LV1', nameAr: 'LV1', nameEn: 'LV1', price: 27.78, priceUsd: 27.78, count: 6, reward: 0.24, rewardUsd: 0.24, dailyIncome: 1.44, dailyIncomeUsd: 1.44, validityDays: 30, desc: '6 Daily Tasks · $0.24 / task' },
  LV2: { name: 'LV2', nameBn: 'LV2', nameAr: 'LV2', nameEn: 'LV2', price: 59.52, priceUsd: 59.52, count: 12, reward: 0.32, rewardUsd: 0.32, dailyIncome: 3.84, dailyIncomeUsd: 3.84, validityDays: 30, desc: '12 Daily Tasks · $0.32 / task' },
  LV3: { name: 'LV3', nameBn: 'LV3', nameAr: 'LV3', nameEn: 'LV3', price: 285.71, priceUsd: 285.71, count: 15, reward: 0.40, rewardUsd: 0.40, dailyIncome: 6.00, dailyIncomeUsd: 6.00, validityDays: 30, desc: '15 Daily Tasks · $0.40 / task' },
  LV4: { name: 'LV4', nameBn: 'LV4', nameAr: 'LV4', nameEn: 'LV4', price: 666.67, priceUsd: 666.67, count: 25, reward: 0.48, rewardUsd: 0.48, dailyIncome: 12.00, dailyIncomeUsd: 12.00, validityDays: 30, desc: '25 Daily Tasks · $0.48 / task' },
  LV5: { name: 'LV5', nameBn: 'LV5', nameAr: 'LV5', nameEn: 'LV5', price: 1190.48, priceUsd: 1190.48, count: 35, reward: 0.56, rewardUsd: 0.56, dailyIncome: 19.60, dailyIncomeUsd: 19.60, validityDays: 30, desc: '35 Daily Tasks · $0.56 / task' },
  LV6: { name: 'LV6', nameBn: 'LV6', nameAr: 'LV6', nameEn: 'LV6', price: 2380.95, priceUsd: 2380.95, count: 50, reward: 0.79, rewardUsd: 0.79, dailyIncome: 39.50, dailyIncomeUsd: 39.50, validityDays: 30, desc: '50 Daily Tasks · $0.79 / task' }
};
```

**REPLACE WITH:**

```js
const packageData = {
  LV0: { name: 'LV0', nameBn: 'LV0', nameAr: 'LV0', nameEn: 'LV0', price: 0, priceUsd: 0, count: 5, reward: 0.16, rewardUsd: 0.16, dailyIncome: 0.80, dailyIncomeUsd: 0.80, validityDays: 5, comingSoon: false, desc: '5 Daily Tasks · $0.16 / task' },
  LV1: { name: 'LV1', nameBn: 'LV1', nameAr: 'LV1', nameEn: 'LV1', price: 27.78, priceUsd: 27.78, count: 6, reward: 0.24, rewardUsd: 0.24, dailyIncome: 1.44, dailyIncomeUsd: 1.44, validityDays: 30, comingSoon: false, desc: '6 Daily Tasks · $0.24 / task' },
  LV2: { name: 'LV2', nameBn: 'LV2', nameAr: 'LV2', nameEn: 'LV2', price: 59.52, priceUsd: 59.52, count: 12, reward: 0.32, rewardUsd: 0.32, dailyIncome: 3.84, dailyIncomeUsd: 3.84, validityDays: 30, comingSoon: false, desc: '12 Daily Tasks · $0.32 / task' },
  LV3: { name: 'LV3', nameBn: 'LV3', nameAr: 'LV3', nameEn: 'LV3', price: 285.71, priceUsd: 285.71, count: 15, reward: 0.40, rewardUsd: 0.40, dailyIncome: 6.00, dailyIncomeUsd: 6.00, validityDays: 30, comingSoon: false, desc: '15 Daily Tasks · $0.40 / task' },
  LV4: { name: 'LV4', nameBn: 'LV4', nameAr: 'LV4', nameEn: 'LV4', price: 666.67, priceUsd: 666.67, count: 25, reward: 0.48, rewardUsd: 0.48, dailyIncome: 12.00, dailyIncomeUsd: 12.00, validityDays: 30, comingSoon: false, desc: '25 Daily Tasks · $0.48 / task' },
  LV5: { name: 'LV5', nameBn: 'LV5', nameAr: 'LV5', nameEn: 'LV5', price: 1190.48, priceUsd: 1190.48, count: 35, reward: 0.56, rewardUsd: 0.56, dailyIncome: 19.60, dailyIncomeUsd: 19.60, validityDays: 30, comingSoon: false, desc: '35 Daily Tasks · $0.56 / task' },
  LV6: { name: 'LV6', nameBn: 'LV6', nameAr: 'LV6', nameEn: 'LV6', price: 2380.95, priceUsd: 2380.95, count: 50, reward: 0.79, rewardUsd: 0.79, dailyIncome: 39.50, dailyIncomeUsd: 39.50, validityDays: 30, comingSoon: true, desc: '50 Daily Tasks · $0.79 / task' }
};
```

### Patch 2 — new helpers right before `LEVEL_ORDER`

**FIND (in `public/app.js`):**

```js
const LEVEL_ORDER = ['LV0', 'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6'];
```

**REPLACE WITH:**

```js
// COMING SOON STATE: returns true when a package is marked "Coming Soon" (locked for purchase).
// Source of truth = packageData[lvl].comingSoon, fed by the admin panel config (SYSTEM_CONFIG.packages).
function getPackageComingSoon(level) {
  const lvl = String(level || '').toUpperCase().trim();
  const pkg = packageData[lvl];
  return Boolean(pkg && pkg.comingSoon);
}
window.getPackageComingSoon = getPackageComingSoon;

function getPackageComingSoonLabels(lang) {
  const l = normalizeAppLang(lang || getActiveLang());
  return {
    badge: tLang(l, '⏳ শীঘ্রই আসছে', '⏳ Coming Soon', '⏳ قريباً'),
    notice: tLang(
      l,
      'এই প্যাকেজটি খুব শীঘ্রই চালু হচ্ছে। বর্তমানে ক্রয় সাময়িকভাবে বন্ধ রয়েছে — অপেক্ষায় থাকুন!',
      'This package is launching very soon. Purchases are temporarily unavailable — stay tuned!',
      'هذه الباقة ستُطلق قريباً جداً. الشراء غير متاح حالياً — تابعنا!'
    ),
    toast: tLang(
      l,
      '⏳ এই প্যাকেজটি এখনো চালু হয়নি (Coming Soon)। ক্রয় সাময়িকভাবে বন্ধ রয়েছে।',
      '⏳ This package has not launched yet (Coming Soon). Purchases are temporarily unavailable.',
      '⏳ هذه الباقة لم تُطلق بعد (قريباً). الشراء غير متاح حالياً.'
    )
  };
}
window.getPackageComingSoonLabels = getPackageComingSoonLabels;

const LEVEL_ORDER = ['LV0', 'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6'];
```

### Patch 3 — `applyRemotePackageConfigs` — full function (reads/writes + caches `comingSoon`)

**FIND (in `public/app.js`):**

```js
function applyRemotePackageConfigs(packagesObj, skipCacheWrite) {
  if (!packagesObj || typeof packagesObj !== 'object') return;
  const cachePayload = {};
  let changed = false;

  LEVEL_ORDER.forEach(function(lvl) {
    const src = packagesObj[lvl];
    const targetPkg = packageData[lvl];
    const targetTask = packageTaskSettings[lvl];
    if (!targetPkg || !targetTask) return;

    if (src && typeof src === 'object') {
      const parsedCount = parseInt(src.count, 10);
      const parsedReward = parseFloat(src.reward);
      const parsedPrice = parseFloat(src.price);
      const hasExplicitPriceUsd = src.priceUsd !== undefined && src.priceUsd !== null && src.priceUsd !== '' && Number.isFinite(parseFloat(src.priceUsd));
      const hasExplicitRewardUsd = src.rewardUsd !== undefined && src.rewardUsd !== null && src.rewardUsd !== '' && Number.isFinite(parseFloat(src.rewardUsd));
      const parsedPriceUsd = hasExplicitPriceUsd ? parseFloat(src.priceUsd) : NaN;
      const parsedRewardUsd = hasExplicitRewardUsd ? parseFloat(src.rewardUsd) : NaN;
      const parsedValidity = parseInt(src.validityDays, 10);

      const nextCount = Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : targetPkg.count;
      const nextPriceUsd = (Number.isFinite(parsedPriceUsd) && parsedPriceUsd >= 0)
        ? Number(parsedPriceUsd.toFixed(2))
        : (Number.isFinite(parsedPrice) && parsedPrice >= 0
          ? Number(parsedPrice.toFixed(2))
          : getPackagePriceUsd(lvl));
      const nextRewardUsd = (Number.isFinite(parsedRewardUsd) && parsedRewardUsd >= 0)
        ? Number(parsedRewardUsd.toFixed(2))
        : (Number.isFinite(parsedReward) && parsedReward >= 0
          ? Number(parsedReward.toFixed(2))
          : getPackageRewardUsd(lvl));

      const nextPrice = nextPriceUsd;
      const nextReward = nextRewardUsd;

      const nextValidity = Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : (targetPkg.validityDays || (lvl === 'LV0' ? 5 : 30));
      const nextDaily = Number((nextCount * nextRewardUsd).toFixed(2));
      const nextDailyUsd = nextDaily;
      const rawBn = String(src.nameBn || '').trim();
      const rawEn = String(src.nameEn || '').trim();
      const rawAr = String(src.nameAr || '').trim();
      const nextBn = (rawBn && !LEGACY_PACKAGE_NAME_RE.test(rawBn)) ? rawBn : targetPkg.nameBn;
      const nextEn = (rawEn && !LEGACY_PACKAGE_NAME_RE.test(rawEn)) ? rawEn : targetPkg.nameEn;
      const nextAr = (rawAr && !LEGACY_PACKAGE_NAME_RE.test(rawAr)) ? rawAr : targetPkg.nameAr;

      if (
        targetPkg.count !== nextCount ||
        targetPkg.reward !== nextReward ||
        targetPkg.rewardUsd !== nextRewardUsd ||
        targetPkg.price !== nextPrice ||
        targetPkg.priceUsd !== nextPriceUsd ||
        targetPkg.validityDays !== nextValidity ||
        targetPkg.nameBn !== nextBn ||
        targetPkg.nameEn !== nextEn ||
        targetPkg.nameAr !== nextAr
      ) {
        changed = true;
      }

      targetTask.count = nextCount;
      targetTask.reward = nextReward;
      targetTask.rewardUsd = nextRewardUsd;

      targetPkg.count = nextCount;
      targetPkg.reward = nextReward;
      targetPkg.rewardUsd = nextRewardUsd;
      targetPkg.price = nextPrice;
      targetPkg.priceUsd = nextPriceUsd;
      targetPkg.validityDays = nextValidity;
      targetPkg.dailyIncome = nextDaily;
      targetPkg.dailyIncomeUsd = nextDailyUsd;
      targetPkg.nameBn = nextBn;
      targetPkg.nameEn = nextEn;
      targetPkg.nameAr = nextAr;
      targetPkg.name = nextEn;
      targetPkg.desc = `${nextCount} Daily Tasks · $${nextRewardUsd.toFixed(2)} / task`;
    }

    cachePayload[lvl] = {
      count: targetPkg.count,
      reward: targetPkg.reward,
      rewardUsd: getPackageRewardUsd(lvl),
      price: targetPkg.price,
      priceUsd: getPackagePriceUsd(lvl),
      dailyIncomeUsd: Number((targetPkg.count * getPackageRewardUsd(lvl)).toFixed(2)),
      validityDays: targetPkg.validityDays || (lvl === 'LV0' ? 5 : 30),
      currency: 'USD',
      nameBn: targetPkg.nameBn,
      nameEn: targetPkg.nameEn,
      nameAr: targetPkg.nameAr
    };
  });

  if (!skipCacheWrite) {
    try {
      localStorage.setItem('alo_system_packages_cache', JSON.stringify(cachePayload));
    } catch (e) {}
  }

  if (changed) {
    if (typeof updateVipHallRooms === 'function') updateVipHallRooms();
    if (typeof updateRecordsPanelPackages === 'function') updateRecordsPanelPackages();
    if (typeof updateProfileMetrics === 'function') updateProfileMetrics();
    const taskPanel = document.getElementById('platform-tasks-panel');
    if (taskPanel && !taskPanel.hidden && typeof renderPackageTasks === 'function') {
      renderPackageTasks(activePackageLevel || 'LV0');
    }
    const detailPanel = document.getElementById('package-detail-panel');
    if (detailPanel && !detailPanel.hidden && typeof renderPackageDetailPage === 'function') {
      renderPackageDetailPage(activeDetailPackageLevel || 'LV1');
    }
    if (window.aloI18n && typeof window.aloI18n.translateDOM === 'function') {
      window.aloI18n.translateDOM(getActiveLang(), { silent: true });
    }
  }
}
```

**REPLACE WITH:**

```js
function applyRemotePackageConfigs(packagesObj, skipCacheWrite) {
  if (!packagesObj || typeof packagesObj !== 'object') return;
  const cachePayload = {};
  let changed = false;

  LEVEL_ORDER.forEach(function(lvl) {
    const src = packagesObj[lvl];
    const targetPkg = packageData[lvl];
    const targetTask = packageTaskSettings[lvl];
    if (!targetPkg || !targetTask) return;

    if (src && typeof src === 'object') {
      const parsedCount = parseInt(src.count, 10);
      const parsedReward = parseFloat(src.reward);
      const parsedPrice = parseFloat(src.price);
      const hasExplicitPriceUsd = src.priceUsd !== undefined && src.priceUsd !== null && src.priceUsd !== '' && Number.isFinite(parseFloat(src.priceUsd));
      const hasExplicitRewardUsd = src.rewardUsd !== undefined && src.rewardUsd !== null && src.rewardUsd !== '' && Number.isFinite(parseFloat(src.rewardUsd));
      const parsedPriceUsd = hasExplicitPriceUsd ? parseFloat(src.priceUsd) : NaN;
      const parsedRewardUsd = hasExplicitRewardUsd ? parseFloat(src.rewardUsd) : NaN;
      const parsedValidity = parseInt(src.validityDays, 10);
      // COMING SOON: when the saved remote config has no comingSoon key (old config),
      // keep the built-in default (LV6 = true) instead of forcing false.
      const nextComingSoon = (src.comingSoon === undefined || src.comingSoon === null)
        ? Boolean(targetPkg.comingSoon)
        : Boolean(src.comingSoon);

      const nextCount = Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : targetPkg.count;
      const nextPriceUsd = (Number.isFinite(parsedPriceUsd) && parsedPriceUsd >= 0)
        ? Number(parsedPriceUsd.toFixed(2))
        : (Number.isFinite(parsedPrice) && parsedPrice >= 0
          ? Number(parsedPrice.toFixed(2))
          : getPackagePriceUsd(lvl));
      const nextRewardUsd = (Number.isFinite(parsedRewardUsd) && parsedRewardUsd >= 0)
        ? Number(parsedRewardUsd.toFixed(2))
        : (Number.isFinite(parsedReward) && parsedReward >= 0
          ? Number(parsedReward.toFixed(2))
          : getPackageRewardUsd(lvl));

      const nextPrice = nextPriceUsd;
      const nextReward = nextRewardUsd;

      const nextValidity = Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : (targetPkg.validityDays || (lvl === 'LV0' ? 5 : 30));
      const nextDaily = Number((nextCount * nextRewardUsd).toFixed(2));
      const nextDailyUsd = nextDaily;
      const rawBn = String(src.nameBn || '').trim();
      const rawEn = String(src.nameEn || '').trim();
      const rawAr = String(src.nameAr || '').trim();
      const nextBn = (rawBn && !LEGACY_PACKAGE_NAME_RE.test(rawBn)) ? rawBn : targetPkg.nameBn;
      const nextEn = (rawEn && !LEGACY_PACKAGE_NAME_RE.test(rawEn)) ? rawEn : targetPkg.nameEn;
      const nextAr = (rawAr && !LEGACY_PACKAGE_NAME_RE.test(rawAr)) ? rawAr : targetPkg.nameAr;

      if (
        targetPkg.count !== nextCount ||
        targetPkg.reward !== nextReward ||
        targetPkg.rewardUsd !== nextRewardUsd ||
        targetPkg.price !== nextPrice ||
        targetPkg.priceUsd !== nextPriceUsd ||
        targetPkg.validityDays !== nextValidity ||
        targetPkg.nameBn !== nextBn ||
        targetPkg.nameEn !== nextEn ||
        targetPkg.nameAr !== nextAr ||
        Boolean(targetPkg.comingSoon) !== nextComingSoon
      ) {
        changed = true;
      }

      targetTask.count = nextCount;
      targetTask.reward = nextReward;
      targetTask.rewardUsd = nextRewardUsd;

      targetPkg.count = nextCount;
      targetPkg.reward = nextReward;
      targetPkg.rewardUsd = nextRewardUsd;
      targetPkg.price = nextPrice;
      targetPkg.priceUsd = nextPriceUsd;
      targetPkg.validityDays = nextValidity;
      targetPkg.dailyIncome = nextDaily;
      targetPkg.dailyIncomeUsd = nextDailyUsd;
      targetPkg.nameBn = nextBn;
      targetPkg.nameEn = nextEn;
      targetPkg.nameAr = nextAr;
      targetPkg.name = nextEn;
      targetPkg.comingSoon = nextComingSoon;
      targetPkg.desc = `${nextCount} Daily Tasks · $${nextRewardUsd.toFixed(2)} / task`;
    }

    cachePayload[lvl] = {
      count: targetPkg.count,
      reward: targetPkg.reward,
      rewardUsd: getPackageRewardUsd(lvl),
      price: targetPkg.price,
      priceUsd: getPackagePriceUsd(lvl),
      dailyIncomeUsd: Number((targetPkg.count * getPackageRewardUsd(lvl)).toFixed(2)),
      validityDays: targetPkg.validityDays || (lvl === 'LV0' ? 5 : 30),
      currency: 'USD',
      nameBn: targetPkg.nameBn,
      nameEn: targetPkg.nameEn,
      nameAr: targetPkg.nameAr,
      comingSoon: Boolean(targetPkg.comingSoon)
    };
  });

  if (!skipCacheWrite) {
    try {
      localStorage.setItem('alo_system_packages_cache', JSON.stringify(cachePayload));
    } catch (e) {}
  }

  if (changed) {
    if (typeof updateVipHallRooms === 'function') updateVipHallRooms();
    if (typeof updateRecordsPanelPackages === 'function') updateRecordsPanelPackages();
    if (typeof updateProfileMetrics === 'function') updateProfileMetrics();
    const taskPanel = document.getElementById('platform-tasks-panel');
    if (taskPanel && !taskPanel.hidden && typeof renderPackageTasks === 'function') {
      renderPackageTasks(activePackageLevel || 'LV0');
    }
    const detailPanel = document.getElementById('package-detail-panel');
    if (detailPanel && !detailPanel.hidden && typeof renderPackageDetailPage === 'function') {
      renderPackageDetailPage(activeDetailPackageLevel || 'LV1');
    }
    if (window.aloI18n && typeof window.aloI18n.translateDOM === 'function') {
      window.aloI18n.translateDOM(getActiveLang(), { silent: true });
    }
  }
}
```

### Patch 4 — injected CSS + stamp helper (paste right before `updateVipHallRooms`)

**FIND (in `public/app.js`):**

```js
function updateVipHallRooms() {
```

**REPLACE WITH:**

```js
// ==========================================
// COMING SOON PACKAGE STATE (admin-controlled)
// Injected once from JS so no CSS file edit is required.
// ==========================================
(function injectComingSoonPackageStyles() {
  if (typeof document === 'undefined') return;
  const STYLE_ID = 'alo-coming-soon-package-styles';
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = [
    '#records-panel .vip-card-cta--soon{background:linear-gradient(90deg,#b45309 0%,#d97706 48%,#f7bd3a 100%);color:#231000;border:1px solid rgba(255,209,102,.62);box-shadow:0 6px 16px rgba(180,83,9,.35);cursor:default;text-shadow:none}',
    '#records-panel .vip-soon-stamp{position:absolute;top:10px;right:10px;z-index:6;display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:9999px;background:linear-gradient(90deg,#b45309 0%,#d97706 48%,#f7bd3a 100%);color:#231000;font-size:11px;font-weight:900;letter-spacing:.05em;box-shadow:0 4px 12px rgba(4,16,52,.45);pointer-events:none;white-space:nowrap}',
    '#records-panel .vip-soon-dim{position:absolute;inset:0;z-index:4;background:rgba(3,13,36,.42);pointer-events:none;border-radius:16px}',
    '[dir="rtl"] #records-panel .vip-soon-stamp{right:auto;left:10px}',
    '#package-detail-panel .pkg-hero-soon-pill{position:absolute;top:12px;right:12px;z-index:30;padding:5px 13px;border-radius:9999px;background:linear-gradient(90deg,#b45309 0%,#d97706 48%,#f7bd3a 100%);color:#231000;font-size:11px;font-weight:900;letter-spacing:.05em;box-shadow:0 4px 12px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap}',
    '[dir="rtl"] #package-detail-panel .pkg-hero-soon-pill{right:auto;left:12px}'
  ].join('\n');
  document.head.appendChild(st);
})();

// Adds / removes the amber "Coming Soon" stamp (+ optional dim veil) on a VIP card.
function syncPackageComingSoonStamp(cardEl, shouldShow, opts) {
  if (!cardEl) return;
  const label = (opts && opts.label) || '⏳ Coming Soon';
  const dimmed = Boolean(opts && opts.dimmed);
  let stamp = cardEl.querySelector('.vip-soon-stamp');
  let dim = cardEl.querySelector('.vip-soon-dim');
  if (shouldShow) {
    if (!stamp) {
      stamp = document.createElement('span');
      stamp.className = 'vip-soon-stamp';
      stamp.setAttribute('aria-hidden', 'true');
      cardEl.appendChild(stamp);
    }
    stamp.textContent = label;
    if (dimmed) {
      if (!dim) {
        dim = document.createElement('div');
        dim.className = 'vip-soon-dim';
        dim.setAttribute('aria-hidden', 'true');
        cardEl.insertBefore(dim, cardEl.firstChild);
      }
    } else if (dim) {
      dim.remove();
    }
  } else {
    if (stamp) stamp.remove();
    if (dim) dim.remove();
  }
}

function updateVipHallRooms() {
```

### Patch 5 — VIP Hall rooms get the amber Coming Soon tag

**FIND (in `public/app.js`):**

```js
    syncLv0ExpiredStamp(room, isRoomExpired);
```

**REPLACE WITH:**

```js
    // COMING SOON tag on hall rooms (amber pill, localized)
    const isSoonRoom = getPackageComingSoon(lvl);
    const soonLabelsRoom = isSoonRoom ? getPackageComingSoonLabels(lang) : null;
    let soonTag = room.querySelector('.hall-soon-tag');
    if (isSoonRoom && !isCurrent) {
      if (getComputedStyle(room).position === 'static') room.style.position = 'relative';
      if (!soonTag) {
        soonTag = document.createElement('span');
        room.appendChild(soonTag);
      }
      soonTag.className = 'hall-soon-tag';
      soonTag.setAttribute('aria-hidden', 'true');
      soonTag.textContent = soonLabelsRoom.badge;
      soonTag.style.cssText = 'position:absolute;top:8px;right:8px;z-index:5;display:inline-flex;align-items:center;padding:4px 11px;border-radius:9999px;background:linear-gradient(90deg,#b45309 0%,#d97706 48%,#f7bd3a 100%);color:#231000;font-size:10.5px;font-weight:900;letter-spacing:.04em;box-shadow:0 4px 12px rgba(4,16,52,.45);pointer-events:none;white-space:nowrap;';
      if (document.documentElement.dir === 'rtl') {
        soonTag.style.right = 'auto';
        soonTag.style.left = '8px';
      }
    } else if (soonTag) {
      soonTag.remove();
    }

    syncLv0ExpiredStamp(room, isRoomExpired);
```

### Patch 6 — records panel — add the localized "Coming Soon" button label

**FIND (in `public/app.js`):**

```js
    btnBuy: tLang(lang, 'আনলক করুন', 'Unlock now', 'فتح الآن'),
```

**REPLACE WITH:**

```js
    btnBuy: tLang(lang, 'আনলক করুন', 'Unlock now', 'فتح الآن'),
    btnSoon: tLang(lang, '⏳ শীঘ্রই আসছে', '⏳ Coming Soon', '⏳ قريباً'),
```

### Patch 7 — records panel — read the flag per card

**FIND (in `public/app.js`):**

```js
    const pkgStatus = getPackageValidityStatus(level, user);
    const isExpiredCard = Boolean(pkgStatus.isOwned && pkgStatus.isExpired);

    // 1. Update Card Title (LV0 - LV6)
```

**REPLACE WITH:**

```js
    const pkgStatus = getPackageValidityStatus(level, user);
    const isExpiredCard = Boolean(pkgStatus.isOwned && pkgStatus.isExpired);
    const isComingSoon = getPackageComingSoon(level);

    // 1. Update Card Title (LV0 - LV6)
```

### Patch 8 — records panel — Coming Soon CTA branch (button state)

**FIND (in `public/app.js`):**

```js
    const isCurrent = (level === userLevel);
    const isPurchased = Boolean(user && user.purchasedPackages && user.purchasedPackages.includes(level));
    const btn = card.querySelector('[data-buy-package]');
    if (btn) {
      if (isExpiredCard && level === 'LV0') {
        btn.textContent = 'EXPIRED';
        btn.disabled = true;
        btn.className = 'package-card-btn vip-card-cta vip-card-cta--current';
      } else if (isExpiredCard) {
```

**REPLACE WITH:**

```js
    const isCurrent = (level === userLevel);
    const isPurchased = Boolean(user && user.purchasedPackages && user.purchasedPackages.includes(level));
    const isSoonBlocked = isComingSoon && !isCurrent && !isPurchased;
    const btn = card.querySelector('[data-buy-package]');
    if (btn) {
      if (isExpiredCard && level === 'LV0') {
        btn.textContent = 'EXPIRED';
        btn.disabled = true;
        btn.className = 'package-card-btn vip-card-cta vip-card-cta--current';
      } else if (isSoonBlocked) {
        // COMING SOON: package locked for purchase by admin config
        btn.textContent = labels.btnSoon;
        btn.disabled = true;
        btn.className = 'package-card-btn vip-card-cta vip-card-cta--soon';
      } else if (isExpiredCard) {
```

### Patch 9 — records panel — draw the amber stamp + dim veil on the card

**FIND (in `public/app.js`):**

```js
    // 6. Overlay diagonal CONGRATULATIONS corner seal on the user's active/owned package (hidden when expired)
    syncVipOwnedSeal(card, (isCurrent || isPurchased) && !isExpiredCard);
```

**REPLACE WITH:**

```js
    // 5b. Overlay amber COMING SOON stamp (+ dim veil for non-owners) on admin-locked packages
    syncPackageComingSoonStamp(card, isComingSoon, {
      label: labels.btnSoon,
      dimmed: isSoonBlocked
    });

    // 6. Overlay diagonal CONGRATULATIONS corner seal on the user's active/owned package (hidden when expired)
    syncVipOwnedSeal(card, (isCurrent || isPurchased) && !isExpiredCard);
```

### Patch 10 — detail page — Coming Soon constants

**FIND (in `public/app.js`):**

```js
  // 1. Dynamic Professional Hero Banner per Package
  const bannerConfig = packageBanners[level] || packageBanners.LV1;
```

**REPLACE WITH:**

```js
  // COMING SOON state (admin-controlled)
  const isSoon = getPackageComingSoon(level);
  const soonLabels = isSoon ? getPackageComingSoonLabels(lang) : null;
  const isCurrentOwner = (level === userLevel);
  const isPurchasedOwner = Boolean(user && user.purchasedPackages && user.purchasedPackages.includes(level));
  const isSoonBlockedDetail = isSoon && !isCurrentOwner && !isPurchasedOwner;

  // 1. Dynamic Professional Hero Banner per Package
  const bannerConfig = packageBanners[level] || packageBanners.LV1;
```

### Patch 11 — detail page — amber pill on the hero banner

**FIND (in `public/app.js`):**

```js
  // 2. Price Display & Dynamic Validity
```

**REPLACE WITH:**

```js
  // 1b. COMING SOON pill on the hero banner
  if (heroBanner) {
    let heroSoonPill = heroBanner.querySelector('.pkg-hero-soon-pill');
    if (isSoon) {
      if (!heroSoonPill) {
        heroSoonPill = document.createElement('span');
        heroSoonPill.className = 'pkg-hero-soon-pill';
        heroSoonPill.setAttribute('aria-hidden', 'true');
        heroBanner.appendChild(heroSoonPill);
      }
      heroSoonPill.textContent = soonLabels.badge;
    } else if (heroSoonPill) {
      heroSoonPill.remove();
    }
  }

  // 2. Price Display & Dynamic Validity
```

### Patch 12 — detail page — amber notice strip under the price

**FIND (in `public/app.js`):**

```js
  // 3. Rate and Metrics Calculation (Dynamic Validity Days)
```

**REPLACE WITH:**

```js
  // 2b. COMING SOON notice strip right below the price block
  const oldSoonNotice = document.getElementById('page-pkg-soon-notice');
  if (oldSoonNotice) oldSoonNotice.remove();
  if (isSoon && priceEl && priceEl.parentElement && priceEl.parentElement.parentElement) {
    const soonNotice = document.createElement('div');
    soonNotice.id = 'page-pkg-soon-notice';
    soonNotice.style.cssText = 'margin-top:14px;display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:14px;border:1px solid rgba(247,189,58,.45);background:linear-gradient(135deg,rgba(180,83,9,.22),rgba(247,189,58,.10));box-shadow:0 4px 14px rgba(4,16,52,.35);';
    soonNotice.innerHTML = '<span style="font-size:16px;line-height:1.2" aria-hidden="true">⏳</span><span style="color:#ffd166;font-size:12.5px;font-weight:700;line-height:1.5;"></span>';
    soonNotice.lastElementChild.textContent = soonLabels.notice;
    priceEl.parentElement.parentElement.insertAdjacentElement('afterend', soonNotice);
  }

  // 3. Rate and Metrics Calculation (Dynamic Validity Days)
```

### Patch 13 — detail page — disabled amber buy button

**FIND (in `public/app.js`):**

```js
    if (isExpiredPkg && level === 'LV0') {
      buyBtn.textContent = 'EXPIRED';
      buyBtn.disabled = true;
      buyBtn.className = 'px-6 py-3 rounded-xl bg-rose-900/60 text-rose-200 font-bold text-sm cursor-default';
    } else if (isExpiredPkg) {
```

**REPLACE WITH:**

```js
    if (isExpiredPkg && level === 'LV0') {
      buyBtn.textContent = 'EXPIRED';
      buyBtn.disabled = true;
      buyBtn.className = 'px-6 py-3 rounded-xl bg-rose-900/60 text-rose-200 font-bold text-sm cursor-default';
    } else if (isSoonBlockedDetail) {
      // COMING SOON: purchase locked by admin config
      buyBtn.textContent = soonLabels.badge;
      buyBtn.disabled = true;
      buyBtn.className = 'px-6 py-3 rounded-xl border border-amber-300/50 bg-amber-500/15 text-amber-200 font-bold text-sm cursor-default';
    } else if (isExpiredPkg) {
```

### Patch 14 — hard purchase guard — Coming Soon packages can never be bought

**FIND (in `public/app.js`):**

```js
function handlePackagePurchase(level, triggerBtn) {
  if (!packageData[level] || level === 'LV0') return;
  if (window.isProcessingPackagePurchase) return;
```

**REPLACE WITH:**

```js
function handlePackagePurchase(level, triggerBtn) {
  if (!packageData[level] || level === 'LV0') return;
  // COMING SOON hard guard: admin-locked packages can never be purchased
  if (getPackageComingSoon(level)) {
    const guardUser = getCurrentUser();
    const guardLabels = getPackageComingSoonLabels(getActiveLang(guardUser));
    showToastNotification(guardLabels.toast);
    return;
  }
  if (window.isProcessingPackagePurchase) return;
```

---

## STEP 2 — `public/admin-panel.js` (Admin Panel)

Patches 15–22. The toggle lives inside the existing "Package & Task Settings" editor — every package card gets an **⏳ Coming Soon** chip with a checkbox; the dark live-preview pill switches to "⏳ Coming Soon" instantly.

### Patch 15 — default config — LV6 starts as Coming Soon

**FIND (in `public/admin-panel.js`):**

```js
  LV6: { count: 50, rewardUsd: 0.79, priceUsd: 2380.95, reward: 0.79, price: 2380.95, validityDays: 30, currency: 'USD', nameBn: 'LV6', nameEn: 'LV6', nameAr: 'LV6' }
```

**REPLACE WITH:**

```js
  LV6: { count: 50, rewardUsd: 0.79, priceUsd: 2380.95, reward: 0.79, price: 2380.95, validityDays: 30, currency: 'USD', comingSoon: true, nameBn: 'LV6', nameEn: 'LV6', nameAr: 'LV6' }
```

### Patch 16 — `normalizePackagesMap` — keep the flag when loading/saving config

**FIND (in `public/admin-panel.js`):**

```js
    out[lvl] = {
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : def.count,
      rewardUsd: rewardUsd,
      priceUsd: priceUsd,
      reward: rewardUsd,
      price: priceUsd,
      validityDays: Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : def.validityDays,
      currency: 'USD',
      nameBn: (rawBn && !LEGACY_ADMIN_PKG_RE.test(rawBn)) ? rawBn : def.nameBn,
      nameEn: (rawEn && !LEGACY_ADMIN_PKG_RE.test(rawEn)) ? rawEn : def.nameEn,
      nameAr: (rawAr && !LEGACY_ADMIN_PKG_RE.test(rawAr)) ? rawAr : def.nameAr
    };
```

**REPLACE WITH:**

```js
    out[lvl] = {
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : def.count,
      rewardUsd: rewardUsd,
      priceUsd: priceUsd,
      reward: rewardUsd,
      price: priceUsd,
      validityDays: Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : def.validityDays,
      currency: 'USD',
      comingSoon: (src.comingSoon === undefined || src.comingSoon === null) ? Boolean(def.comingSoon) : Boolean(src.comingSoon),
      nameBn: (rawBn && !LEGACY_ADMIN_PKG_RE.test(rawBn)) ? rawBn : def.nameBn,
      nameEn: (rawEn && !LEGACY_ADMIN_PKG_RE.test(rawEn)) ? rawEn : def.nameEn,
      nameAr: (rawAr && !LEGACY_ADMIN_PKG_RE.test(rawAr)) ? rawAr : def.nameAr
    };
```

### Patch 17 — edit-user dropdown shows "(⏳ Coming Soon)" suffix

**FIND (in `public/admin-panel.js`):**

```js
    opt.textContent = `${lvl} (${pkg.nameEn} - ${priceLabel})`;
```

**REPLACE WITH:**

```js
    const soonSuffix = pkg.comingSoon ? ' · ⏳ Coming Soon' : '';
    opt.textContent = `${lvl} (${pkg.nameEn} - ${priceLabel})${soonSuffix}`;
```

### Patch 18 — editor — preview pill text/style variables

**FIND (in `public/admin-panel.js`):**

```js
    const ctaPreview = priceUsd === 0 ? `$0.00 Free` : `$${priceFmt} USD · Unlock now`;
    const isFreeTier = lvl === 'LV0';
```

**REPLACE WITH:**

```js
    const ctaPreviewBase = priceUsd === 0 ? `$0.00 Free` : `$${priceFmt} USD · Unlock now`;
    const isFreeTier = lvl === 'LV0';
    const isComingSoonRow = Boolean(p.comingSoon);
    const ctaPreview = isComingSoonRow ? '\u23F3 Coming Soon' : ctaPreviewBase;
    const ctaPreviewStyle = isComingSoonRow
      ? 'background: linear-gradient(90deg, #b45309 0%, #d97706 48%, #f7bd3a 100%); color: #231000;'
      : 'background: linear-gradient(90deg, #1264c9 0%, #168bff 55%, #35c6e7 100%);';
```

### Patch 19 — editor — add the ⏳ Coming Soon toggle chip (after the Free Trial badge line)

**FIND (in `public/admin-panel.js`):**

```js
              ${isFreeTier ? '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">Free Trial</span>' : ''}
```

**REPLACE WITH:**

```js
              ${isFreeTier ? '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">Free Trial</span>' : ''}
              <label data-pkg-soon-wrap="${lvl}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer select-none ${isComingSoonRow ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50' : 'bg-white/10 text-sky-100/80 border border-white/25'}" title="Mark this package as Coming Soon — it becomes locked for purchase on the website">
                <input type="checkbox" data-pkg-level="${lvl}" data-pkg-field="comingSoon" class="pkg-cfg-soon accent-amber-400 cursor-pointer" ${isComingSoonRow ? 'checked' : ''} />
                <span>⏳ Coming Soon</span>
              </label>
```

### Patch 20 — editor — preview pill uses the dynamic style

**FIND (in `public/admin-panel.js`):**

```js
            <span class="px-3 py-1 rounded-full text-[11px] font-bold font-mono text-white shadow-sm" style="background: linear-gradient(90deg, #1264c9 0%, #168bff 55%, #35c6e7 100%);" data-pkg-cta-preview="${lvl}">
```

**REPLACE WITH:**

```js
            <span class="px-3 py-1 rounded-full text-[11px] font-bold font-mono text-white shadow-sm" style="${ctaPreviewStyle}" data-pkg-cta-preview="${lvl}">
```

### Patch 21 — editor — live preview when the toggle is clicked

**FIND (in `public/admin-panel.js`):**

```js
    inp.addEventListener('input', onPkgInput);
    inp.addEventListener('change', () => { packageEditorDirty = true; });
  });
}
```

**REPLACE WITH:**

```js
    inp.addEventListener('input', onPkgInput);
    inp.addEventListener('change', () => { packageEditorDirty = true; });
  });

  // COMING SOON toggle per package row (live preview swap)
  container.querySelectorAll('.pkg-cfg-soon').forEach(chk => {
    chk.addEventListener('change', () => {
      packageEditorDirty = true;
      const lvl = chk.dataset.pkgLevel;
      if (!lvl) return;
      const wrap = container.querySelector(`[data-pkg-soon-wrap="${lvl}"]`);
      if (wrap) {
        wrap.className = chk.checked
          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer select-none bg-amber-500/25 text-amber-200 border border-amber-400/50'
          : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer select-none bg-white/10 text-sky-100/80 border border-white/25';
      }
      const ctaEl = container.querySelector(`[data-pkg-cta-preview="${lvl}"]`);
      if (ctaEl) {
        if (chk.checked) {
          ctaEl.textContent = '⏳ Coming Soon';
          ctaEl.style.background = 'linear-gradient(90deg, #b45309 0%, #d97706 48%, #f7bd3a 100%)';
          ctaEl.style.color = '#231000';
        } else {
          const priceInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="priceUsd"]`);
          const pr = Math.max(0, parseFloat(priceInp?.value || '0') || 0);
          ctaEl.textContent = pr === 0
            ? '$0.00 Free'
            : `$${pr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD · Unlock now`;
          ctaEl.style.background = 'linear-gradient(90deg, #1264c9 0%, #168bff 55%, #35c6e7 100%)';
          ctaEl.style.color = '#ffffff';
        }
      }
    });
  });
}
```

### Patch 22 — `collectPackagesFromForm` — save the flag

**FIND (in `public/admin-panel.js`):**

```js
    const cleanName = String(getVal('nameEn')).trim() || def.nameEn;

    const finalCount = Number.isFinite(countVal) && countVal >= 1 ? countVal : def.count;
    const finalRewardUsd = Number.isFinite(rewardUsdVal) && rewardUsdVal >= 0 ? Number(rewardUsdVal.toFixed(2)) : def.rewardUsd;
    const finalPriceUsd = Number.isFinite(priceUsdVal) && priceUsdVal >= 0 ? Number(priceUsdVal.toFixed(2)) : def.priceUsd;
    const finalValidity = Number.isFinite(validityVal) && validityVal >= 1 ? validityVal : def.validityDays;

    out[lvl] = {
      count: finalCount,
      rewardUsd: finalRewardUsd,
      priceUsd: finalPriceUsd,
      dailyIncomeUsd: Number((finalCount * finalRewardUsd).toFixed(2)),
      reward: finalRewardUsd,
      price: finalPriceUsd,
      validityDays: finalValidity,
      currency: 'USD',
      nameBn: cleanName,
```

**REPLACE WITH:**

```js
    const cleanName = String(getVal('nameEn')).trim() || def.nameEn;
    const soonEl = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="comingSoon"]`);

    const finalCount = Number.isFinite(countVal) && countVal >= 1 ? countVal : def.count;
    const finalRewardUsd = Number.isFinite(rewardUsdVal) && rewardUsdVal >= 0 ? Number(rewardUsdVal.toFixed(2)) : def.rewardUsd;
    const finalPriceUsd = Number.isFinite(priceUsdVal) && priceUsdVal >= 0 ? Number(priceUsdVal.toFixed(2)) : def.priceUsd;
    const finalValidity = Number.isFinite(validityVal) && validityVal >= 1 ? validityVal : def.validityDays;

    out[lvl] = {
      count: finalCount,
      rewardUsd: finalRewardUsd,
      priceUsd: finalPriceUsd,
      dailyIncomeUsd: Number((finalCount * finalRewardUsd).toFixed(2)),
      reward: finalRewardUsd,
      price: finalPriceUsd,
      validityDays: finalValidity,
      currency: 'USD',
      comingSoon: Boolean(soonEl && soonEl.checked),
      nameBn: cleanName,
```

---

## STEP 3 — `cpanel-admin/admin.js` (legacy cPanel admin — *only if you use this panel*)

Patches 23–31. Identical feature for the older BDT-based admin panel.

### Patch 23 — default config — LV6 starts as Coming Soon

**FIND (in `cpanel-admin/admin.js`):**

```js
  LV6: { count: 50, reward: 100, price: 300000, validityDays: 30, nameBn: 'LV6', nameEn: 'LV6', nameHi: 'LV6' }
```

**REPLACE WITH:**

```js
  LV6: { count: 50, reward: 100, price: 300000, validityDays: 30, comingSoon: true, nameBn: 'LV6', nameEn: 'LV6', nameHi: 'LV6' }
```

### Patch 24 — `normalizePackagesMap` — keep the flag

**FIND (in `cpanel-admin/admin.js`):**

```js
    out[lvl] = {
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : def.count,
      reward: Number.isFinite(parsedReward) && parsedReward >= 0 ? parsedReward : def.reward,
      price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : def.price,
      validityDays: Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : def.validityDays,
      nameBn: (rawBn && !LEGACY_ADMIN_PKG_RE.test(rawBn)) ? rawBn : def.nameBn,
      nameEn: (rawEn && !LEGACY_ADMIN_PKG_RE.test(rawEn)) ? rawEn : def.nameEn,
      nameHi: (rawHi && !LEGACY_ADMIN_PKG_RE.test(rawHi)) ? rawHi : def.nameHi
    };
```

**REPLACE WITH:**

```js
    out[lvl] = {
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? parsedCount : def.count,
      reward: Number.isFinite(parsedReward) && parsedReward >= 0 ? parsedReward : def.reward,
      price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : def.price,
      validityDays: Number.isFinite(parsedValidity) && parsedValidity >= 1 ? parsedValidity : def.validityDays,
      comingSoon: (src.comingSoon === undefined || src.comingSoon === null) ? Boolean(def.comingSoon) : Boolean(src.comingSoon),
      nameBn: (rawBn && !LEGACY_ADMIN_PKG_RE.test(rawBn)) ? rawBn : def.nameBn,
      nameEn: (rawEn && !LEGACY_ADMIN_PKG_RE.test(rawEn)) ? rawEn : def.nameEn,
      nameHi: (rawHi && !LEGACY_ADMIN_PKG_RE.test(rawHi)) ? rawHi : def.nameHi
    };
```

### Patch 25 — edit-user dropdown suffix

**FIND (in `cpanel-admin/admin.js`):**

```js
    opt.textContent = `${lvl} (${pkg.nameEn} - ${priceLabel})`;
```

**REPLACE WITH:**

```js
    const soonSuffix = pkg.comingSoon ? ' · ⏳ Coming Soon' : '';
    opt.textContent = `${lvl} (${pkg.nameEn} - ${priceLabel})${soonSuffix}`;
```

### Patch 26 — editor — Coming Soon preview variables

**FIND (in `cpanel-admin/admin.js`):**

```js
    const badgeColor = lvl === 'LV0'
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : 'bg-slate-100 text-slate-800 border-slate-200';
```

**REPLACE WITH:**

```js
    const badgeColor = lvl === 'LV0'
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : 'bg-slate-100 text-slate-800 border-slate-200';
    const isComingSoonRow = Boolean(p.comingSoon);
    const pricePreviewTxt = isComingSoonRow
      ? '⏳ Coming Soon'
      : `$${priceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
```

### Patch 27 — editor — add the toggle chip after the package name

**FIND (in `cpanel-admin/admin.js`):**

```js
            <span class="text-xs font-semibold text-slate-700">${escapeHtml(p.nameBn)} · ${escapeHtml(p.nameEn)}</span>
          </div>
```

**REPLACE WITH:**

```js
            <span class="text-xs font-semibold text-slate-700">${escapeHtml(p.nameBn)} · ${escapeHtml(p.nameEn)}</span>
            <label data-pkg-soon-wrap="${lvl}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer select-none ${isComingSoonRow ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-500 border border-slate-200'}" title="Mark this package as Coming Soon — it becomes locked for purchase on the website">
              <input type="checkbox" data-pkg-level="${lvl}" data-pkg-field="comingSoon" class="pkg-cfg-soon accent-amber-500 cursor-pointer" ${isComingSoonRow ? 'checked' : ''} />
              <span>⏳ Coming Soon</span>
            </label>
          </div>
```

### Patch 28 — editor — price preview shows "⏳ Coming Soon" when locked

**FIND (in `cpanel-admin/admin.js`):**

```js
            দাম: <span class="font-mono font-bold text-slate-800" data-pkg-price-usd="${lvl}">$${priceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
```

**REPLACE WITH:**

```js
            দাম: <span class="font-mono font-bold text-slate-800" data-pkg-price-usd="${lvl}">${pricePreviewTxt}</span>
```

### Patch 29 — editor — do not overwrite the preview while locked

**FIND (in `cpanel-admin/admin.js`):**

```js
      if (priceUsdEl && priceInp) {
        const prUsd = Number((Math.max(0, parseFloat(priceInp.value || '0') || 0) / curRate).toFixed(2));
        priceUsdEl.textContent = `$${prUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
```

**REPLACE WITH:**

```js
      if (priceUsdEl && priceInp) {
        const soonChk = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="comingSoon"]`);
        if (!soonChk || !soonChk.checked) {
          const prUsd = Number((Math.max(0, parseFloat(priceInp.value || '0') || 0) / curRate).toFixed(2));
          priceUsdEl.textContent = `$${prUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }
      }
```

### Patch 30 — editor — toggle click handler (paste before end of `renderPackageConfigEditor`)

**FIND (in `cpanel-admin/admin.js`):**

```js
  });
}

function collectPackagesFromForm() {
```

**REPLACE WITH:**

```js
  });

  // COMING SOON toggle per package row (live preview swap)
  container.querySelectorAll('.pkg-cfg-soon').forEach(chk => {
    chk.addEventListener('change', () => {
      const lvl = chk.dataset.pkgLevel;
      if (!lvl) return;
      const wrap = container.querySelector(`[data-pkg-soon-wrap="${lvl}"]`);
      if (wrap) {
        wrap.className = chk.checked
          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer select-none bg-amber-100 text-amber-800 border border-amber-300'
          : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer select-none bg-slate-100 text-slate-500 border border-slate-200';
      }
      const priceUsdEl = container.querySelector(`[data-pkg-price-usd="${lvl}"]`);
      if (priceUsdEl) {
        if (chk.checked) {
          priceUsdEl.textContent = '⏳ Coming Soon';
        } else {
          const priceInp = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="price"]`);
          const curRate = Number(latestSystemConfig && latestSystemConfig.usdtRate) || 126;
          const prUsd = Number((Math.max(0, parseFloat(priceInp?.value || '0') || 0) / curRate).toFixed(2));
          priceUsdEl.textContent = `$${prUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }
      }
    });
  });
}

function collectPackagesFromForm() {
```

### Patch 31 — `collectPackagesFromForm` — save the flag

**FIND (in `cpanel-admin/admin.js`):**

```js
    const countVal = parseInt(getVal('count'), 10);
    const rewardVal = parseFloat(getVal('reward'));
    const priceVal = parseFloat(getVal('price'));
    const validityVal = parseInt(getVal('validityDays'), 10);
    out[lvl] = {
      count: Number.isFinite(countVal) && countVal >= 1 ? countVal : def.count,
      reward: Number.isFinite(rewardVal) && rewardVal >= 0 ? rewardVal : def.reward,
      price: Number.isFinite(priceVal) && priceVal >= 0 ? priceVal : def.price,
      validityDays: Number.isFinite(validityVal) && validityVal >= 1 ? validityVal : def.validityDays,
      nameBn: String(getVal('nameBn')).trim() || def.nameBn,
      nameEn: String(getVal('nameEn')).trim() || def.nameEn,
      nameHi: String(getVal('nameHi')).trim() || def.nameHi
    };
  });
  return out;
```

**REPLACE WITH:**

```js
    const countVal = parseInt(getVal('count'), 10);
    const rewardVal = parseFloat(getVal('reward'));
    const priceVal = parseFloat(getVal('price'));
    const validityVal = parseInt(getVal('validityDays'), 10);
    const soonEl = container.querySelector(`[data-pkg-level="${lvl}"][data-pkg-field="comingSoon"]`);
    out[lvl] = {
      count: Number.isFinite(countVal) && countVal >= 1 ? countVal : def.count,
      reward: Number.isFinite(rewardVal) && rewardVal >= 0 ? rewardVal : def.reward,
      price: Number.isFinite(priceVal) && priceVal >= 0 ? priceVal : def.price,
      validityDays: Number.isFinite(validityVal) && validityVal >= 1 ? validityVal : def.validityDays,
      comingSoon: Boolean(soonEl && soonEl.checked),
      nameBn: String(getVal('nameBn')).trim() || def.nameBn,
      nameEn: String(getVal('nameEn')).trim() || def.nameEn,
      nameHi: String(getVal('nameHi')).trim() || def.nameHi
    };
  });
  return out;
```

---

## STEP 4 — Cache-bust the script versions (important!)

The HTML loads the scripts with a `?v=...` cache key. Bump it so every user gets the new code immediately:

**`index.html`** (near the bottom):

```html
<!-- FIND -->
<script src="/app.js?v=20261121zj" defer></script>
<!-- REPLACE WITH -->
<script src="/app.js?v=20261217a" defer></script>
```

**`public/admin.html`** (bottom):

```html
<!-- FIND -->
<script src="/admin-panel.js?v=20261121z"></script>
<!-- REPLACE WITH -->
<script src="/admin-panel.js?v=20261217a"></script>
```

**`cpanel-admin/index.html`** (only if you did STEP 3): find the `<script src="...admin.js?v=...">` tag at the bottom and bump its `?v=` value the same way.

---

## STEP 5 — Build & deploy

```bash
npm install
npm run build
```

- **Vercel:** commit + push → automatic build & deploy.
- **cPanel:** upload the fresh `dist/` folder contents (replace old files).

Then hard-refresh the site: **Ctrl + Shift + R** (desktop) / clear PWA cache (mobile).

---

## STEP 6 — How to use it from the Admin Panel

1. Open the Admin Panel → **Platform Rules & Packages** → **Package & Task Settings**.
2. Every package card (LV0–LV6) now has an **⏳ Coming Soon** chip in its dark header — **LV6 ships with it ON**.
3. Tick/untick the chip for any package. The price pill in the live preview instantly swaps to `⏳ Coming Soon` (amber).
4. Click **Save Package & Task Settings** — it syncs live to the website (stored in `SYSTEM_CONFIG` → `packages.LVx.comingSoon`).
5. On the website the change appears on next page load / refresh (cached config also updates automatically).

**Website behavior while a package is Coming Soon:**

| Place | What the user sees |
|---|---|
| VIP buy page card | Amber "⏳ Coming Soon" stamp top-right, card dimmed, amber disabled button |
| Package detail page | Amber pill on the hero banner + amber notice strip under the price + disabled amber "Buy" button |
| VIP Hall room | Small amber "⏳ Coming Soon" tag |
| Trying to purchase anyway (forced click / API path) | Hard guard in `handlePackagePurchase` → toast "This package has not launched yet (Coming Soon)." |
| User who already owns that package | Keeps seeing "Current Tier / Purchased ✓" (no dim) — ownership is never hidden |

**All three languages are supported:** bn `শীঘ্রই আসছে` / en `Coming Soon` / ar `قريباً` (Arabic RTL flips the badges to the left automatically).

---

## STEP 7 — Verification checklist

- [ ] VIP buy page: LV6 card shows amber stamp + dim + disabled amber button; LV1–LV5 unchanged (blue "Unlock now").
- [ ] Tap LV6 card → detail page opens with hero pill + amber notice + disabled buy button.
- [ ] Hall page: LV6 room shows the amber tag.
- [ ] Admin Panel → Package & Task Settings: LV6 chip is ON; untick it → Save → refresh website → LV6 becomes buyable again. Re-tick + Save to re-lock.
- [ ] Toggle any other level (e.g. LV3) → Save → that card shows Coming Soon on the site. Untick to restore.
- [ ] Language switch (বাংলা / English / العربية): badge text + RTL position correct.
- [ ] LV0–LV5 purchases still work end-to-end.

## Rollback

Revert is a pure admin action: in the Admin Panel untick **⏳ Coming Soon** for the affected packages and **Save** — no code redeploy needed. To fully remove the feature, restore the three JS files from git (`git checkout -- public/app.js public/admin-panel.js cpanel-admin/admin.js`) and rebuild.
