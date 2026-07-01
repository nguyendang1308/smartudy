import { getTranslations } from "next-intl/server";

export async function Features() {
  const t = await getTranslations("landing");
  return (
    <section id="features">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">{t("features.eyebrow")}</span>
          <h2>{t("features.title")}</h2>
          <p>{t("features.subtitle")}</p>
        </div>
        <div className="feats">
          <div className="feat r card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 5h16v14H4z" />
                <path d="M8 9h8M8 13h6" />
              </svg>
            </div>
            <h3>{t("features.f1Title")}</h3>
            <p>{t("features.f1Desc")}</p>
          </div>
          <div className="feat l card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v18M8 7v10M16 7v10M4 10v4M20 10v4" />
              </svg>
            </div>
            <h3>{t("features.f2Title")}</h3>
            <p>{t("features.f2Desc")}</p>
          </div>
          <div className="feat g card reveal">
            <div className="ic">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 4h14l-1 7a6 6 0 0 1-12 0z" />
                <path d="M9 20h6M12 17v3" />
              </svg>
            </div>
            <h3>{t("features.f3Title")}</h3>
            <p>{t("features.f3Desc")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
