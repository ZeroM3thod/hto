import React, { useEffect, useState } from "react";

const BANNER_COPY = {
  bn: {
    headingHighlight: "দলীয়",
    headingRest: " উপহার",
    packageTitle: "অবস্থান ক্রয় করলে এককালীন",
    packageValue: "১০%",
  },
  en: {
    headingHighlight: "Team",
    headingRest: " Bonus",
    packageTitle: "One-Time on Package Purchase",
    packageValue: "10%",
  },
  ar: {
    headingHighlight: "مكافأة",
    headingRest: " الفريق",
    packageTitle: "مكافأة لمرة واحدة عند شراء الباقة",
    packageValue: "10%",
  },
};

const BN_DIGITS = { "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯" };
const localizeNum = (s, lang) => lang === "bn" ? String(s).replace(/\d/g, d => BN_DIGITS[d]) : String(s);
const getRewardRows = () => typeof window.getPackagePrices === "function"
  ? Object.entries(window.getPackagePrices()).filter(([level, price]) => level !== "LV0" && price > 0).map(([level, price]) => [level, price.toFixed(2), (price * 0.1).toFixed(2)])
  : [];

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

const Wallet = ({ size = 16 }) => <svg width={size} height={size} viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="13" rx="3" fill="#ffd66b"/><path d="M4 6c-.8-1.9.3-3.4 1.6-3.9l12.9 3.9H4z" fill="#f7bd3a"/><circle cx="17.2" cy="12.5" r="1.7" fill="#0b256a"/></svg>;
const GiftInline = ({ size = 16 }) => <svg width={size} height={size} viewBox="0 0 46 46"><rect x="5" y="19" width="36" height="24" rx="4" fill="#19b88a"/><rect x="3" y="12" width="40" height="10" rx="3" fill="#f7bd3a"/><rect x="20" y="12" width="6" height="31" fill="#1264c9"/><path d="M23 12c-8-9-14 0-6 0zM23 12c8-9 14 0 6 0z" fill="#35c6e7"/></svg>;

const RewardCard = ({ copy, lang, rows }) => {
  const rtl = lang === "ar";
  return <div data-no-translate="true" dir={rtl ? "rtl" : "ltr"} style={{ marginTop: 12, padding: 12, borderRadius: 16, color: "#e9f2ff", border: "1px solid rgba(53,198,231,.28)", boxShadow: "0 8px 20px rgba(3,12,42,.34), inset 0 1px 0 rgba(255,255,255,.14)", background: "radial-gradient(88% 68% at 90% 0%, rgba(53,198,231,.24) 0%, transparent 62%), radial-gradient(75% 60% at 8% 100%, rgba(18,100,201,.32) 0%, transparent 65%), linear-gradient(165deg,#10358c 0%,#0b256a 55%,#071b50 100%)" }}>
    <div style={{ textAlign: "center", fontSize: 17, fontWeight: 800, letterSpacing: 6, color: "white", textShadow: "0 0 12px rgba(53,198,231,.5)" }}>✦　REWARD　✦</div>
    <div style={{ textAlign: "center", fontSize: 10.5, fontWeight: 600, color: "#9ec5fe", marginTop: 5 }}>{copy.rewardSubtitle}</div>
    <div style={{ marginTop: 10, display: "flex", alignItems: "center", background: "rgba(7,27,80,.55)", border: "1px solid rgba(53,198,231,.25)", borderRadius: 12, padding: "7px 8px" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontSize: 11.5, fontWeight: 700, color: "#dbeafe" }}><Wallet />{copy.colRecharge}</div>
      <div style={{ width: 1, height: 16, background: "rgba(53,198,231,.35)" }} />
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontSize: 11.5, fontWeight: 700, color: "#dbeafe" }}><GiftInline size={15} />{copy.colBonus}</div>
    </div>
    {rows.map(([level, amount, bonus]) => <div key={level} style={{ position: "relative", height: 40, borderRadius: 999, overflow: "hidden", marginTop: 8, border: "1px solid rgba(53,198,231,.28)", display: "flex", alignItems: "center", direction: rtl ? "rtl" : "ltr", background: rtl ? "linear-gradient(90deg,#cfe0fa 0%,#eef5ff 50%,#0b256a 50%,#1040a8 100%)" : "linear-gradient(90deg,#1040a8 0%,#0b256a 50%,#cfe0fa 50%,#eef5ff 100%)" }}><span style={{ width: "52%", textAlign: "center", fontSize: 15.5, fontWeight: 800, color: "white" }}>${localizeNum(amount, lang)} <small>{level}</small></span><span style={{ width: "48%", textAlign: "center", fontSize: 15.5, fontWeight: 800, color: "#0b256a" }}>${localizeNum(bonus, lang)}</span></div>)}
  </div>;
};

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

export default function PromoBanner() {
  const [lang, setLang] = useState(resolveBannerLang);
  const [rows, setRows] = useState(getRewardRows);

  useEffect(() => {
    const syncLang = () => setLang(resolveBannerLang());
    const syncPrices = () => setRows(getRewardRows());
    syncLang();
    syncPrices();

    const handleLangChanged = (e) => {
      const next = e && e.detail && e.detail.lang;
      if (next === "bn" || next === "ar" || next === "en") {
        setLang(next);
      } else {
        syncLang();
      }
    };

    window.addEventListener("alo-language-changed", handleLangChanged);
    window.addEventListener("alo-package-prices-changed", syncPrices);
    window.addEventListener("DOMContentLoaded", syncLang);

    const observer = new MutationObserver(() => syncLang());
    if (document.documentElement) {
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }

    return () => {
      window.removeEventListener("alo-language-changed", handleLangChanged);
      window.removeEventListener("alo-package-prices-changed", syncPrices);
      window.removeEventListener("DOMContentLoaded", syncLang);
      observer.disconnect();
    };
  }, []);

  const copy = BANNER_COPY[lang] || BANNER_COPY.en;

  return (
    <>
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
        value={copy.packageValue}
      />

    </div>
    {rows.length > 0 && <RewardCard copy={copy} lang={lang} rows={rows} />}
    </>
  );
}
