import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export async function Nav() {
  const t = await getTranslations("nav");
  return (
    <header className="nav">
      <div className="wrap nav-in">
        <a className="brand" href="#top" aria-label="Smartudy">
          <Logo idPrefix="nav" />
          <span className="wm">Smartudy</span>
        </a>
        <nav className="nav-links" aria-label="Smartudy">
          <a href="#how">{t("howItWorks")}</a>
          <a href="#features">{t("features")}</a>
          <a href="#characters">{t("characters")}</a>
          <a href="#faq">{t("faq")}</a>
        </nav>
        <div className="nav-cta">
          <LanguageSwitcher />
          <Link href="/auth" className="btn btn-ghost" style={{ padding: "11px 18px" }}>
            {t("login")}
          </Link>
          <Link href="/auth" className="btn btn-neon" style={{ padding: "11px 22px" }}>
            {t("getStarted")}
          </Link>
        </div>
      </div>
    </header>
  );
}
