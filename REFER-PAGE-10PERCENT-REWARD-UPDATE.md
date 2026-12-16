# Refer Page — 10% Commission + Professional "REWARD" Chart
### Rate upgrade 6% → 10% + new reward table card (same app colors, 3 languages, RTL)

**Project:** hto  |  **Date:** 2026-12-17  |  **Applies after:** COMMISSION-REMOVAL-GUIDE.md (must already be applied)

---

## What changes

**1. Commission is now 10%** (was 6%) — one-time, paid to the direct inviter
(Tier 1 only) when an invited user purchases a package. Logic + every text in the
app (3 languages) updated to say 10%.

**2. New professional "REWARD" chart on the refer (Invite) page**, directly below
the Team Bonus banner — same design language as the existing card (navy gradient,
cyan accents, rounded cards), styled like a premium reward table:

- Header: **REWARD** with glowing side lines + subtitle "One-time 10% bonus on
  your friends' recharge"
- Column header pill: wallet icon **Recharge Amount** | gift icon **Upline Bonus**
- 6 rounded rows with a blue→light diagonal split showing the app's **real
  quick-recharge amounts** and their **10% bonus**:

  | Recharge Amount | Upline Bonus (10%) |
  |---|---|
  | $10 | $1.00 |
  | $28 | $2.80 |
  | $60 | $6.00 |
  | $100 | $10.00 |
  | $286 | $28.60 |
  | $667 | $66.70 |

- Fully translated (English / Bangla with Bengali numerals / Arabic) and the whole
  card mirrors correctly in Arabic (RTL).

**3. Team Bonus banner** value chip now shows **10%** instead of 6%.

**Files touched:**

| # | File | Change |
|---|---|---|
| 1 | `src/PromoBanner.jsx` | Full file replacement (banner 10% + new REWARD chart) |
| 2 | `public/app.js` | 1 required rate edit + comment cleanups |
| 3 | `public/i18n.js` | 6 string edits (3 languages) + optional legacy map |
| 4 | `index.html` | 2 cache-busting version bumps |

No admin file, no API, no database change. The payout engine reads the rate from
`PACKAGE_COMMISSION_RATES`, so the single rate edit makes real payouts 10%.

---

## STEP 1 — Replace the entire file `src/PromoBanner.jsx`

Open `src/PromoBanner.jsx`, **select all, delete, and paste the code below**
(the file must contain exactly this and nothing else):

```jsx
import React, { useEffect, useState } from "react";

const BANNER_COPY = {
  bn: {
    headingHighlight: "দলীয়",
    headingRest: " উপহার",
    packageTitle: "অবস্থান ক্রয় করলে এককালীন",
    packageValue: "১০%",
    rewardSubtitle: "বন্ধুদের রিচার্জে এককালীন ১০% বোনাস",
    colRecharge: "রিচার্জ অ্যামাউন্ট",
    colBonus: "আপলাইন বোনাস",
  },
  en: {
    headingHighlight: "Team",
    headingRest: " Bonus",
    packageTitle: "One-Time on Package Purchase",
    packageValue: "10%",
    rewardSubtitle: "One-time 10% bonus on your friends' recharge",
    colRecharge: "Recharge Amount",
    colBonus: "Upline Bonus",
  },
  ar: {
    headingHighlight: "مكافأة",
    headingRest: " الفريق",
    packageTitle: "مكافأة لمرة واحدة عند شراء الباقة",
    packageValue: "10%",
    rewardSubtitle: "مكافأة 10% لمرة واحدة على شحن أصدقائك",
    colRecharge: "مبلغ الشحن",
    colBonus: "مكافأة الإحالة",
  },
};

// Real quick-recharge amounts of the app + the 10% upline bonus for each
const REWARD_ROWS = [
  { amount: "10", bonus: "1.00" },
  { amount: "28", bonus: "2.80" },
  { amount: "60", bonus: "6.00" },
  { amount: "100", bonus: "10.00" },
  { amount: "286", bonus: "28.60" },
  { amount: "667", bonus: "66.70" },
];

const BN_DIGITS = { "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯" };
const localizeNum = (s, lang) => (lang === "bn" ? String(s).replace(/\d/g, (d) => BN_DIGITS[d] || d) : String(s));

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

const Wallet = ({ size = 16, style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={style}>
    <rect x="2.5" y="6" width="19" height="13" rx="3" fill="#ffd66b" />
    <path d="M4 6c-.8-1.9.3-3.4 1.6-3.9l12.9 3.9H4z" fill="#f7bd3a" />
    <circle cx="17.2" cy="12.5" r="1.7" fill="#0b256a" />
  </svg>
);

const GiftInline = ({ size = 16, style }) => (
  <svg width={size} height={size} viewBox="0 0 46 46" style={style}>
    <rect x="5" y="19" width="36" height="24" rx="4" fill="#19b88a" />
    <rect x="3" y="12" width="40" height="10" rx="3" fill="#f7bd3a" />
    <rect x="20" y="12" width="6" height="31" fill="#1264c9" />
    <path d="M23 12c-8-9-14 0-6 0zM23 12c8-9 14 0 6 0z" fill="#35c6e7" />
  </svg>
);

const Section = ({ title, dot, value }) => (
  <div
    style={{
      marginTop: 8,
      padding: "7px 8px 7px 9px",
      borderRadius: 11,
      background: "rgba(7, 27, 80, 0.52)",
      border: "1px solid rgba(53, 198, 231, 0.16)",
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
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
        lineHeight: 1.3,
        flex: 1,
        minWidth: 0,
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
    <div
      style={{
        flexShrink: 0,
        fontSize: 24,
        fontWeight: 800,
        lineHeight: 1,
        color: "#35c6e7",
        textShadow: "0 0 14px rgba(53, 198, 231, 0.55)",
        background:
          "linear-gradient(135deg, rgba(53, 198, 231, 0.16), rgba(18, 100, 201, 0.2))",
        border: "1px solid rgba(53, 198, 231, 0.35)",
        borderRadius: 10,
        padding: "6px 14px",
      }}
    >
      {value}
    </div>
  </div>
);

const CARD_STYLE = {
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
};

const RewardRow = ({ amount, bonus, rtl, lang }) => (
  <div
    style={{
      position: "relative",
      height: 40,
      borderRadius: 999,
      overflow: "hidden",
      marginTop: 8,
      border: "1px solid rgba(53, 198, 231, 0.28)",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(180deg, #eef5ff 0%, #cfe0fa 100%)",
      }}
    />
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(180deg, #1040a8 0%, #0b256a 100%)",
        clipPath: rtl
          ? "polygon(43% 0, 100% 0, 100% 100%, 51% 100%)"
          : "polygon(0 0, 58% 0, 50% 100%, 0 100%)",
      }}
    />
    <div
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: rtl ? "auto" : 0,
        right: rtl ? 0 : "auto",
        width: "47%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <span
        style={{
          fontSize: 15.5,
          fontWeight: 800,
          color: "#ffffff",
          textShadow: "0 1px 3px rgba(3, 12, 42, 0.45)",
        }}
      >
        ${localizeNum(amount, lang)}
      </span>
    </div>
    <div
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: rtl ? 0 : "auto",
        right: rtl ? "auto" : 0,
        width: "45%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <span style={{ fontSize: 15.5, fontWeight: 800, color: "#0b256a" }}>
        ${localizeNum(bonus, lang)}
      </span>
    </div>
  </div>
);

const RewardCard = ({ copy, lang }) => {
  const rtl = lang === "ar";
  return (
    <div data-no-translate="true" dir={rtl ? "rtl" : "ltr"} style={{ ...CARD_STYLE, marginTop: 12, padding: "12px 12px 12px" }}>
      <Star color="#35c6e7" size={12} style={{ left: 40, top: 16, opacity: 0.85 }} />
      <Star color="#f7bd3a" size={11} style={{ right: 42, top: 20, opacity: 0.85 }} />
      <Star color="#168bff" size={14} style={{ right: 6, bottom: 6, opacity: 0.55 }} />

      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          marginTop: 2,
        }}
      >
        <span
          style={{
            width: 44,
            height: 2,
            borderRadius: 2,
            background: rtl
              ? "linear-gradient(90deg, #35c6e7, rgba(53,198,231,0))"
              : "linear-gradient(90deg, rgba(53,198,231,0), #35c6e7)",
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: 17,
            fontWeight: 800,
            letterSpacing: 6,
            color: "#ffffff",
            textShadow: "0 0 12px rgba(53, 198, 231, 0.5)",
            lineHeight: 1,
            paddingLeft: 6,
          }}
        >
          REWARD
        </span>
        <span
          style={{
            width: 44,
            height: 2,
            borderRadius: 2,
            background: rtl
              ? "linear-gradient(90deg, rgba(53,198,231,0), #35c6e7)"
              : "linear-gradient(90deg, #35c6e7, rgba(53,198,231,0))",
            flexShrink: 0,
          }}
        />
      </div>

      <div
        style={{
          position: "relative",
          textAlign: "center",
          fontSize: 10.5,
          fontWeight: 600,
          color: "#9ec5fe",
          marginTop: 5,
          lineHeight: 1.3,
        }}
      >
        {copy.rewardSubtitle}
      </div>

      <div
        style={{
          position: "relative",
          marginTop: 10,
          display: "flex",
          alignItems: "center",
          background: "rgba(7, 27, 80, 0.55)",
          border: "1px solid rgba(53, 198, 231, 0.25)",
          borderRadius: 12,
          padding: "7px 8px",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            minWidth: 0,
          }}
        >
          <Wallet size={16} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#dbeafe" }}>
            {copy.colRecharge}
          </span>
        </div>
        <div
          style={{
            width: 1,
            height: 16,
            background: "rgba(53, 198, 231, 0.35)",
            flexShrink: 0,
            margin: "0 4px",
          }}
        />
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            minWidth: 0,
          }}
        >
          <GiftInline size={15} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#dbeafe" }}>
            {copy.colBonus}
          </span>
        </div>
      </div>

      <div style={{ position: "relative", marginBottom: 2 }}>
        {REWARD_ROWS.map((row, i) => (
          <RewardRow key={i} amount={row.amount} bonus={row.bonus} rtl={rtl} lang={lang} />
        ))}
      </div>
    </div>
  );
};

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
  const rtl = lang === "ar";

  return (
    <>
      <div
        data-no-translate="true"
        dir={rtl ? "rtl" : "ltr"}
        style={CARD_STYLE}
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
        value={copy.packageValue}
      />
      </div>

      <RewardCard copy={copy} lang={lang} />
    </>
  );
}
```

---

## STEP 2 — `public/app.js` — make the real payout 10%

### 2-A. REQUIRED — the rate itself

**FIND** (1 line, appears once):

```js
const PACKAGE_COMMISSION_RATES = { 1: 0.06, 2: 0, 3: 0 };
```

**REPLACE WITH:**

```js
const PACKAGE_COMMISSION_RATES = { 1: 0.10, 2: 0, 3: 0 };
```

> If your file still has the old 3-tier line `const PACKAGE_COMMISSION_RATES = { 1: 0.06, 2: 0.02, 3: 0.01 };`
> (commission-removal guide not applied to this file yet), replace it with the same
> `{ 1: 0.10, 2: 0, 3: 0 }` line above — it disables Tier 2/3 and daily-task rates as well.

### 2-B. Comment cleanups (optional but recommended — comments only, zero logic)

**FIND:** `// - Package Purchase: Tier 1 (direct inviter) = 6% one-time ONLY. Tier 2 & Tier 3 are disabled (0).`
**REPLACE WITH:** `// - Package Purchase: Tier 1 (direct inviter) = 10% one-time ONLY. Tier 2 & Tier 3 are disabled (0).`

**FIND:** `// Distribute Package Purchase Referral Commission — Tier 1 (direct inviter) 6% one-time only (Tiers 2 & 3 disabled)`
**REPLACE WITH:** `// Distribute Package Purchase Referral Commission — Tier 1 (direct inviter) 10% one-time only (Tiers 2 & 3 disabled)`

**FIND:** `// - kind = 'package': 6% (L1), 2% (L2), 1% (L3)`
**REPLACE WITH:** `// - kind = 'package': 10% (Tier 1 only)`

**FIND:** `// Populate dynamic Top Commission summary card from real commission transactions + 6%/2%/1% package & 3%/2%/1% daily task rates`
**REPLACE WITH:** `// Populate dynamic Top Commission summary card from real commission transactions + 10% package (Tier 1 only) rate`

**FIND:** `// 1. Expected / team-derived commission breakdown (Package: 6%/2%/1%, Daily Task: 3%/2%/1%)`
**REPLACE WITH:** `// 1. Expected / team-derived commission breakdown (Package: 10% Tier 1 only, Daily Task: removed)`

---

## STEP 3 — `public/i18n.js` — all texts say 10%

### 3-A. Bengali block

**FIND** (1 line, appears once):

```js
      'rebate_10': 'শুধু ৬% প্যাকেজ',
```

**REPLACE WITH:**

```js
      'rebate_10': 'শুধু ১০% প্যাকেজ',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'আপনার রেফারেল লিঙ্ক বা কোড শেয়ার করে বন্ধুদের যুক্ত করুন। আপনার টিম প্যাকেজ ক্রয় করলে স্তর ১-এ এককালীন ৬% কমিশন সরাসরি আপনার ব্যালেন্সে যোগ হবে!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'আপনার রেফারেল লিঙ্ক বা কোড শেয়ার করে বন্ধুদের যুক্ত করুন। আপনার টিম প্যাকেজ ক্রয় করলে স্তর ১-এ এককালীন ১০% কমিশন সরাসরি আপনার ব্যালেন্সে যোগ হবে!',
```

### 3-B. English block

**FIND** (1 line, appears once):

```js
      'rebate_10': '6% Pkg Only',
```

**REPLACE WITH:**

```js
      'rebate_10': '10% Pkg Only',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'Share your referral link or code with friends. Earn a 6% one-time commission (Tier 1, direct inviter) when they purchase a package — credited directly to your balance!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'Share your referral link or code with friends. Earn a 10% one-time commission (Tier 1, direct inviter) when they purchase a package — credited directly to your balance!',
```

### 3-C. Arabic block

**FIND** (1 line, appears once):

```js
      'rebate_10': '6% باقة فقط',
```

**REPLACE WITH:**

```js
      'rebate_10': '10% باقة فقط',
```

**FIND** (1 line, appears once):

```js
      'invite_hint': 'شارك رابط أو رمز الدعوة مع أصدقائك. اربح عمولة 6% لمرة واحدة (المستوى 1، الدعوة المباشرة) عند شراء الباقات — تُضاف مباشرة إلى رصيدك!',
```

**REPLACE WITH:**

```js
      'invite_hint': 'شارك رابط أو رمز الدعوة مع أصدقائك. اربح عمولة 10% لمرة واحدة (المستوى 1، الدعوة المباشرة) عند شراء الباقات — تُضاف مباشرة إلى رصيدك!',
```

### 3-D. OPTIONAL cleanup — legacy auto-translation map (dead strings, comments-level risk)

**FIND** (3 lines, appears once):

```js
    "১০% রিবেট": { en: "6% Pkg Only", ar: "6% باقة فقط" },
    "প্যাকেজ কমিশন (৬%·২%·১%)": { en: "Package Comm. (6% Tier 1 only)", ar: "عمولة الباقات (6% المستوى 1 فقط)" },
    "স্তর ১: ৬% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Tier 1: 6% (one-time, direct)", ar: "المستوى 1: 6% (لمرة واحدة، مباشر)" },
```

**REPLACE WITH:**

```js
    "১০% রিবেট": { en: "10% Pkg Only", ar: "10% باقة فقط" },
    "প্যাকেজ কমিশন (৬%·২%·১%)": { en: "Package Comm. (10% Tier 1 only)", ar: "عمولة الباقات (10% المستوى 1 فقط)" },
    "স্তর ১: ৬% · স্তর ২: ২% · স্তর ৩: ১%": { en: "Tier 1: 10% (one-time, direct)", ar: "المستوى 1: 10% (لمرة واحدة، مباشر)" },
```

---

## STEP 4 — `index.html` — bump cache versions so users get the new files

**FIND** (2 lines, near the end of the file):

```html
  <script src="/i18n.js?v=20261217a" defer></script>
  <script src="/app.js?v=20261217a" defer></script>
```

**REPLACE WITH** (any new version value works — the point is that it differs):

```html
  <script src="/i18n.js?v=20261217b" defer></script>
  <script src="/app.js?v=20261217b" defer></script>
```

> If your versions differ from `20261217a`, just bump whatever value is there
> (e.g. old `20261121zc` / `20261121zj` → `20261217b`).

---

## STEP 5 — Rebuild and deploy

```bash
npm install
npm run build
```

- **Vercel:** commit all changes and push — Vercel builds automatically.
- **cPanel / static hosting:** upload the contents of the freshly built `dist/`
  folder over the site root, then hard-refresh (Ctrl+Shift+R).

> The build step is **required** for the refer-page banner and REWARD chart: they
> are compiled from `src/PromoBanner.jsx` into the bundled `assets/index-*.js`.

---

## STEP 6 — Final verification checklist

1. **Syntax check (all silent):**

   ```bash
   node --check public/app.js
   node --check public/i18n.js
   ```

2. **Refer (Invite) page shows, in this order:**
   - "Team Bonus" card with "One-Time on Package Purchase — **10%**"
   - New **REWARD** card: header, subtitle, "Recharge Amount | Upline Bonus"
     column pill, and 6 rows ($10→$1.00, $28→$2.80, $60→$6.00, $100→$10.00,
     $286→$28.60, $667→$66.70)
3. **Language switch:** Bangla shows Bengali numerals (১০, ২৮, ৬০, ১০০, ২৮৬, ৬৬৭);
   Arabic mirrors the whole card (blue side on the right, bonus column on the left).
4. **No leftover "6%":** grep `6%` in `public/i18n.js` → only the optional legacy
   map entries (if kept); the banner and reward chart show 10% everywhere.
5. **Payout test:** with an inviter on a test account, buy any package → the
   inviter receives **10% of the package price, once**. Tier 2/3 receive nothing,
   daily tasks still pay no commission.
6. **Admin:** unchanged from the previous update (no Team & Rebates section).

---

## Rollback

Revert the two rate files (`public/app.js` rate line → `0.06`, i18n strings → 6%)
and restore the previous `src/PromoBanner.jsx`, then rebuild. Nothing else changed.
