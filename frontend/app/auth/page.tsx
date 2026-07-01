import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { BrandPanel } from "@/components/auth/BrandPanel";
import { AuthForm } from "@/components/auth/AuthForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("authTitle"), description: t("authDesc") };
}

export default async function AuthPage() {
  const tc = await getTranslations("common");
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#120E26",
        backgroundImage:
          "radial-gradient(1100px 600px at 82% -8%,rgba(111,79,227,.34),transparent 60%),radial-gradient(820px 560px at -5% 108%,rgba(224,82,156,.13),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
        backgroundSize: "auto,auto,42px 42px,42px 42px",
        backgroundAttachment: "fixed",
        color: "var(--text-muted)",
        fontFamily: "var(--font-body)",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 74, padding: "0 36px", maxWidth: 1280, margin: "0 auto" }}>
        <Link
          href="/"
          style={{ display: "inline-flex", alignItems: "center", gap: 11, fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "var(--text)", letterSpacing: "-.03em", lineHeight: 1, textDecoration: "none" }}
        >
          <Logo idPrefix="auth" animated={false} />
          <span style={{ whiteSpace: "nowrap" }}>Smartudy</span>
        </Link>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
          <LanguageSwitcher />
          <Link href="/" className="sd-back">
            <span aria-hidden="true">←</span> {tc("backHome")}
          </Link>
        </div>
      </header>

      <main style={{ display: "grid", placeItems: "center", padding: "8px 24px 64px", minHeight: "calc(100vh - 74px)" }}>
        <section
          aria-label="Đăng nhập hoặc đăng ký Smartudy"
          className="sd-auth-card"
          style={{
            width: "min(1060px,100%)",
            display: "grid",
            gridTemplateColumns: "1.04fr .96fr",
            border: "1px solid var(--border-2)",
            borderRadius: 28,
            overflow: "hidden",
            background: "linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.018))",
            boxShadow: "0 36px 90px rgba(0,0,0,.55),0 2px 0 rgba(255,255,255,.04) inset",
          }}
        >
          <BrandPanel />
          <AuthForm />
        </section>
      </main>
    </div>
  );
}
