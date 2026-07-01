import Link from "next/link";
import { PixelSprite } from "@/components/PixelSprite";
import { Icon } from "@/lib/icons";
import { getTranslations } from "next-intl/server";

export async function Hero() {
  const t = await getTranslations("landing");
  return (
    <section className="hero">
      <div className="deco" aria-hidden="true">
        <svg className="s s1" style={{ top: "8%", left: "46%" }} width="70" height="70">
          <defs>
            <linearGradient id="deco-lg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#AB97F0" />
              <stop offset=".55" stopColor="#6F4FE3" />
              <stop offset="1" stopColor="#5A3BD0" />
            </linearGradient>
          </defs>
          <circle cx="35" cy="35" r="30" fill="none" stroke="url(#deco-lg)" strokeWidth="5" />
        </svg>
        <svg className="s s2" style={{ top: "64%", left: "40%" }} width="44" height="44">
          <path d="M8 8 L36 36 M36 8 L8 36" stroke="#E0529C" strokeWidth="6" strokeLinecap="round" />
        </svg>
        <svg className="s s3" style={{ top: "30%", left: "53%" }} width="38" height="38">
          <path d="M8 6 L32 19 L8 32 Z" fill="none" stroke="#34D6E0" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        <span className="dots s2" style={{ top: "24%", left: "50%" }}>
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <svg className="s s1" style={{ bottom: "8%", right: "2%" }} width="20" height="20">
          <rect x="3" y="3" width="14" height="14" rx="3" fill="none" stroke="#FFB020" strokeWidth="4" />
        </svg>
      </div>

      <div className="wrap hero-grid">
        <div>
          <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon.Game size={16} aria-hidden /> {t("hero.eyebrow")}
          </span>
          <h1>
            {t.rich("hero.title", { neon: (c) => <span className="neon-text">{c}</span> })}
          </h1>
          <div className="tag-neon">
            <span>{t("hero.tag")}</span>
          </div>
          <p className="lead">{t("hero.lead")}</p>
          <div className="hero-actions">
            <Link href="/auth" className="btn btn-neon btn-lg">
              {t("hero.ctaPrimary")}
            </Link>
            <a href="#how" className="btn btn-ghost btn-lg">
              {t("hero.ctaSecondary")}
            </a>
          </div>
          <div className="trust">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon.Check size={16} aria-hidden /> {t("hero.trust1")}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon.Check size={16} aria-hidden /> {t("hero.trust2")}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon.Check size={16} aria-hidden /> {t("hero.trust3")}
            </span>
          </div>
        </div>

        <div className="screen reveal">
          <div className="bar t">
            <i />
          </div>
          <div className="stage">
            <PixelSprite name="luna" className="luna-hero" ariaLabel={t("hero.lunaAlt")} />
            <div className="speech">
              {t.rich("hero.speechLine1", { b: (c) => <b>{c}</b> })}
              <br />
              {t("hero.speechLine2")}
            </div>
            <span className="hchip streak" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon.Streak size={18} aria-hidden /> <span className="num">5</span>
            </span>
            <span className="hchip xp" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon.Xp size={18} aria-hidden /> +12 XP
            </span>
            <span className="hchip lv">
              Lv <span className="num">4</span>
            </span>
          </div>
          <div className="bar b">
            <i />
          </div>
        </div>
      </div>
    </section>
  );
}
