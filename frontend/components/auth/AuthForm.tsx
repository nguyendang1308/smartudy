"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ApiError, login as apiLogin, register as apiRegister, saveSession } from "@/lib/api";
import { Icon } from "@/lib/icons";
import { Captcha } from "@/components/Captcha";

type Mode = "login" | "register";
type Errors = { name?: string; email?: string; password?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const labelStyle: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, color: "var(--text)", marginBottom: 7 };

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: 12.5, color: "var(--error)" }}>
      <Icon.Warn size={14} aria-hidden />
      {message}
    </div>
  );
}

export function AuthForm({ startMode = "login" }: { startMode?: Mode }) {
  const router = useRouter();
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const [mode, setMode] = useState<Mode>(startMode);
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const isLogin = mode === "login";
  // Backend requires >= 8 chars for new accounts; logins stay lenient.
  const minPw = isLogin ? 6 : 8;

  function switchTo(next: Mode) {
    setMode(next);
    setErrors({});
    setFormError("");
    setDone(false);
  }

  function handleField(setter: (v: string) => void, key: keyof Errors) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setter(e.target.value);
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setFormError("");
      setDone(false);
    };
  }

  function validate(): Errors {
    const er: Errors = {};
    if (mode === "register" && !name.trim()) er.name = t("errNameRequired");
    if (!email.trim()) er.email = t("errEmailRequired");
    else if (!EMAIL_RE.test(email)) er.email = t("errEmailInvalid");
    if (!password) er.password = t("errPasswordRequired");
    else if (password.length < minPw) er.password = t("errPasswordMin", { min: minPw });
    return er;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const er = validate();
    if (Object.keys(er).length) {
      setErrors(er);
      return;
    }
    setErrors({});
    setFormError("");
    setLoading(true);
    const normEmail = email.trim();
    try {
      if (isLogin) {
        const res = await apiLogin({ email: normEmail, password, turnstileToken: captchaToken ?? undefined });
        saveSession(res.token, res.user);
        setDone(true);
        router.push("/home");
      } else {
        await apiRegister({ email: normEmail, password, name: name.trim(), turnstileToken: captchaToken ?? undefined });
        setDone(true);
        router.push(`/verify?email=${encodeURIComponent(normEmail)}`);
      }
    } catch (err) {
      setLoading(false);
      // Turnstile tokens are single-use — force a fresh one after any failure.
      setCaptchaToken(null);
      setCaptchaReset((k) => k + 1);
      if (err instanceof ApiError) {
        // Unverified login → continue to OTP screen rather than show an error.
        if (err.needVerify) {
          router.push(`/verify?email=${encodeURIComponent(normEmail)}`);
          return;
        }
        if (err.code === "email_taken") {
          setErrors({ email: t("errEmailTaken") });
          return;
        }
        if (err.code === "invalid_input") {
          setErrors({ password: t("errPasswordMin", { min: minPw }) });
          return;
        }
        setFormError(err.message);
        return;
      }
      setFormError(tc("genericError"));
    }
  }

  return (
    <div style={{ padding: "42px 44px", background: "rgba(12,9,26,.45)", display: "flex", flexDirection: "column" }}>
      {/* segmented tabs */}
      <div
        role="tablist"
        aria-label="Chế độ"
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, padding: 5, background: "rgba(255,255,255,.04)", border: "1px solid var(--border)", borderRadius: 14, marginBottom: 26 }}
      >
        <button role="tab" type="button" aria-selected={isLogin} onClick={() => switchTo("login")} className={`sd-tab${isLogin ? " is-active" : ""}`}>
          {t("tabLogin")}
        </button>
        <button role="tab" type="button" aria-selected={!isLogin} onClick={() => switchTo("register")} className={`sd-tab${!isLogin ? " is-active" : ""}`}>
          {t("tabRegister")}
        </button>
      </div>

      <h2 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 26, letterSpacing: "-.02em", color: "#fff", margin: "0 0 6px" }}>
        {isLogin ? t("titleLogin") : t("titleRegister")}
      </h2>
      <p style={{ fontSize: 15, color: "var(--text-muted)", margin: "0 0 22px" }}>
        {isLogin ? t("subtitleLogin") : t("subtitleRegister")}
      </p>

      {done && (
        <div
          role="status"
          style={{ display: "flex", alignItems: "center", gap: 10, background: "rgba(52,214,160,.12)", border: "1px solid rgba(52,214,160,.4)", color: "var(--success)", borderRadius: 12, padding: "12px 14px", marginBottom: 18, fontSize: 14, fontWeight: 600, animation: "sd-fadein .3s ease-out" }}
        >
          <span><Icon.Check size={16} aria-hidden /></span> {isLogin ? t("successLogin") : t("successRegister")}
        </div>
      )}

      {formError && (
        <div
          role="alert"
          style={{ display: "flex", alignItems: "center", gap: 10, background: "rgba(255,107,110,.10)", border: "1px solid rgba(255,107,110,.4)", color: "var(--error)", borderRadius: 12, padding: "12px 14px", marginBottom: 18, fontSize: 14, fontWeight: 600, animation: "sd-fadein .3s ease-out" }}
        >
          <Icon.Warn size={14} aria-hidden /> {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {!isLogin && (
          <div>
            <label htmlFor="sd-name" style={labelStyle}>
              {t("nameLabel")}
            </label>
            <input
              id="sd-name"
              type="text"
              value={name}
              onChange={handleField(setName, "name")}
              placeholder={t("namePlaceholder")}
              autoComplete="name"
              className={`sd-auth-input${errors.name ? " is-error" : ""}`}
            />
            <FieldError message={errors.name} />
          </div>
        )}

        <div>
          <label htmlFor="sd-email" style={labelStyle}>
            {t("emailLabel")}
          </label>
          <input
            id="sd-email"
            type="email"
            value={email}
            onChange={handleField(setEmail, "email")}
            placeholder={t("emailPlaceholder")}
            autoComplete="email"
            className={`sd-auth-input${errors.email ? " is-error" : ""}`}
          />
          <FieldError message={errors.email} />
        </div>

        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7 }}>
            <label htmlFor="sd-pw" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
              {t("passwordLabel")}
            </label>
            {isLogin && (
              <a href="#" className="sd-forgot">
                {t("forgotPassword")}
              </a>
            )}
          </div>
          <div style={{ position: "relative" }}>
            <input
              id="sd-pw"
              type={showPw ? "text" : "password"}
              value={password}
              onChange={handleField(setPassword, "password")}
              placeholder={isLogin ? t("passwordPlaceholderLogin") : t("passwordPlaceholderRegister")}
              autoComplete={isLogin ? "current-password" : "new-password"}
              className={`sd-auth-input has-toggle${errors.password ? " is-error" : ""}`}
            />
            <button type="button" onClick={() => setShowPw((s) => !s)} className="sd-pwtoggle" style={{ display: "grid", placeItems: "center" }}>
              {showPw ? <Icon.Hide size={18} aria-label={t("hidePassword")} /> : <Icon.Show size={18} aria-label={t("showPassword")} />}
            </button>
          </div>
          <FieldError message={errors.password} />
        </div>

        <Captcha onToken={setCaptchaToken} resetKey={captchaReset} />

        <button type="submit" disabled={loading || !captchaToken} className="sd-submit" style={{ opacity: loading || !captchaToken ? 0.6 : 1 }}>
          {loading ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
              <span
                style={{ width: 17, height: 17, borderRadius: "50%", border: "2.5px solid rgba(26,16,48,.35)", borderTopColor: "#1a1030", animation: "sd-spin .7s linear infinite" }}
              />
              {isLogin ? t("submittingLogin") : t("submittingRegister")}
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {isLogin ? t("submitLogin") : t("submitRegister")} <Icon.Next size={18} aria-hidden />
            </span>
          )}
        </button>
      </form>

      <div style={{ display: "flex", alignItems: "center", gap: 14, margin: "22px 0" }}>
        <span style={{ flex: 1, height: 1, background: "var(--border)" }} />
        <span style={{ fontSize: 13, color: "var(--text-faint)" }}>{tc("or")}</span>
        <span style={{ flex: 1, height: 1, background: "var(--border)" }} />
      </div>

      <button type="button" className="sd-google">
        <svg width="19" height="19" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.02-3.7H.96v2.34A9 9 0 0 0 9 18z" />
          <path fill="#FBBC05" d="M3.98 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.02-2.34z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.94l3.02 2.34C4.68 5.16 6.66 3.58 9 3.58z" />
        </svg>
        {tc("continueWithGoogle")}
      </button>

      {!isLogin && (
        <p style={{ margin: "16px 0 0", fontSize: 12, lineHeight: 1.5, color: "var(--text-faint)", textAlign: "center" }}>
          {t.rich("terms", {
            terms: (chunks) => (
              <a href="#" className="sd-link">
                {chunks}
              </a>
            ),
            privacy: (chunks) => (
              <a href="#" className="sd-link">
                {chunks}
              </a>
            ),
          })}
        </p>
      )}

      <p style={{ margin: "18px 0 0", textAlign: "center", fontSize: 14, color: "var(--text-muted)" }}>
        {isLogin ? t("switchPromptLogin") : t("switchPromptRegister")}{" "}
        <button type="button" onClick={() => switchTo(isLogin ? "register" : "login")} className="sd-switch">
          {isLogin ? t("switchActionLogin") : t("switchActionRegister")}
        </button>
      </p>
    </div>
  );
}
