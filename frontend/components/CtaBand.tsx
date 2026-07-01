import Link from "next/link";
import { getTranslations } from "next-intl/server";

export async function CtaBand() {
  const t = await getTranslations("landing");
  return (
    <section>
      <div className="wrap">
        <div className="cta-band card reveal">
          <h2>{t("cta.title")}</h2>
          <p>{t("cta.subtitle")}</p>
          <Link href="/auth" className="btn btn-neon btn-lg">
            {t("cta.button")}
          </Link>
        </div>
      </div>
    </section>
  );
}
