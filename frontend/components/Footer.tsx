import { Logo } from "@/components/Logo";
import { getTranslations } from "next-intl/server";

export async function Footer() {
  const t = await getTranslations("landing");
  const year = new Date().getFullYear();
  return (
    <footer>
      <div className="wrap foot">
        <a className="brand" href="#top" aria-label="Smartudy">
          <Logo idPrefix="footer" animated={false} />
          <span className="wm">Smartudy</span>
        </a>
        <div className="links">
          <a href="#features">{t("footer.linkFeatures")}</a>
          <a href="#characters">{t("footer.linkCharacters")}</a>
          <a href="#faq">{t("footer.linkFaq")}</a>
          <a href="#">{t("footer.linkTerms")}</a>
        </div>
        <div className="copy">
          © <span id="yr">{year}</span> {t("footer.copy")}
        </div>
      </div>
    </footer>
  );
}
