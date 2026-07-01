import { getTranslations } from "next-intl/server";

export async function Faq() {
  const t = await getTranslations("landing");
  return (
    <section id="faq">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">{t("faq.eyebrow")}</span>
          <h2>{t("faq.title")}</h2>
        </div>
        <div className="faq">
          <details className="qa card reveal" open>
            <summary>
              {t("faq.q1")}<span className="pm">+</span>
            </summary>
            <div className="ans">{t("faq.a1")}</div>
          </details>
          <details className="qa card reveal">
            <summary>
              {t("faq.q2")}<span className="pm">+</span>
            </summary>
            <div className="ans">{t("faq.a2")}</div>
          </details>
          <details className="qa card reveal">
            <summary>
              {t("faq.q3")}<span className="pm">+</span>
            </summary>
            <div className="ans">{t("faq.a3")}</div>
          </details>
          <details className="qa card reveal">
            <summary>
              {t("faq.q4")}<span className="pm">+</span>
            </summary>
            <div className="ans">{t("faq.a4")}</div>
          </details>
        </div>
      </div>
    </section>
  );
}
