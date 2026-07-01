import { getTranslations } from "next-intl/server";

export async function HowItWorks() {
  const t = await getTranslations("landing");
  return (
    <section id="how">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">{t("how.eyebrow")}</span>
          <h2>{t("how.title")}</h2>
          <p>{t("how.subtitle")}</p>
        </div>
        <div className="steps">
          <div className="step card reveal">
            <div className="n">1</div>
            <h3>{t("how.step1Title")}</h3>
            <p>{t("how.step1Desc")}</p>
          </div>
          <div className="step card reveal">
            <div className="n">2</div>
            <h3>{t("how.step2Title")}</h3>
            <p>{t("how.step2Desc")}</p>
          </div>
          <div className="step card reveal">
            <div className="n">3</div>
            <h3>{t("how.step3Title")}</h3>
            <p>{t("how.step3Desc")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
