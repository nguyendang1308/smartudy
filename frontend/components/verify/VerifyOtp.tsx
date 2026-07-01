"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PIX } from "@/lib/sprites";
import { ApiError, resendOtp, saveSession, verifyOtp } from "@/lib/api";
import { Icon } from "@/lib/icons";
import { Captcha } from "@/components/Captcha";

type Status = "idle" | "loading" | "error" | "expired" | "success";

// Matches the backend OTP_RESEND_COOLDOWN (60s).
const COOLDOWN_SECONDS = 60;

function LunaSprite() {
  const { map, pal } = PIX.luna;
  const rects: JSX.Element[] = [];
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) {
      const c = map[y].charAt(x);
      const col = pal[c];
      if (c !== "." && col) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill={col} />);
    }
  }
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet" style={{ width: "100%", height: "100%", display: "block" }}>
      {rects}
    </svg>
  );
}

type Confetto = { left: number; bg: string; delay: string; dur: string; w: number; h: number; rot: number };
function makeConfetti(): Confetto[] {
  const cols = ["#FFD75E", "#FF6238", "#E0529C", "#8C6FEA", "#34D6E0"];
  const out: Confetto[] = [];
  for (let i = 0; i < 26; i++) {
    const sz = 6 + Math.round(Math.random() * 5);
    out.push({ left: Math.round(Math.random() * 100), bg: cols[i % cols.length], delay: (Math.random() * 1.6).toFixed(2), dur: (2.4 + Math.random() * 1.6).toFixed(2), w: sz, h: Math.round(sz * 1.5), rot: Math.round(Math.random() * 360) });
  }
  return out;
}

export function VerifyOtp({ email = "ban@email.com" }: { email?: string }) {
  const router = useRouter();
  const t = useTranslations("otp");
  const tc = useTranslations("common");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [status, setStatus] = useState<Status>("idle");
  const [errMsg, setErrMsg] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [confetti] = useState<Confetto[]>(makeConfetti);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const inputs = useRef<Array<HTMLInputElement | null>>([null, null, null, null, null, null]);
  const successTimer = useRef<ReturnType<typeof setTimeout>>();

  const loading = status === "loading";
  const isSuccess = status === "success";
  const errorState = status === "error" || status === "expired";
  const locked = loading || isSuccess;
  const complete = digits.join("").length === 6;

  const focusBox = (i: number) => inputs.current[i]?.focus();

  // autofocus first box on mount
  useEffect(() => {
    const t = setTimeout(() => focusBox(0), 120);
    return () => clearTimeout(t);
  }, []);

  // resend cooldown countdown (re-schedules each second)
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // on success → head to onboarding (personalization)
  useEffect(() => {
    if (status !== "success") return;
    successTimer.current = setTimeout(() => router.push("/onboarding"), 1800);
    return () => clearTimeout(successTimer.current);
  }, [status, router]);

  useEffect(() => () => clearTimeout(successTimer.current), []);

  const submit = async (code: string) => {
    if (status === "loading" || code.length < 6) return;
    setStatus("loading");
    setErrMsg("");
    try {
      const res = await verifyOtp({ email, code });
      saveSession(res.token, res.user);
      setStatus("success");
    } catch (err) {
      if (err instanceof ApiError && err.code === "code_expired") {
        setStatus("expired");
      } else if (err instanceof ApiError && err.code === "too_many_attempts") {
        setStatus("error");
        setErrMsg(t("errTooMany"));
      } else if (err instanceof ApiError && err.code === "no_active_code") {
        setStatus("expired");
        setErrMsg(t("errNoActive"));
      } else {
        setStatus("error");
        setErrMsg(err instanceof ApiError ? err.message : t("errWrong"));
      }
      focusBox(5);
    }
  };

  const handleInput = (i: number, raw: string) => {
    const v = raw.replace(/\D/g, "").slice(-1);
    const d = [...digits];
    d[i] = v;
    setDigits(d);
    if (errorState) setStatus("idle");
    if (v && i < 5) focusBox(i + 1);
    const code = d.join("");
    if (code.length === 6 && /^\d{6}$/.test(code) && status !== "loading") submit(code);
  };

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!digits[i] && i > 0) {
        e.preventDefault();
        focusBox(i - 1);
        setDigits((prev) => { const d = [...prev]; d[i - 1] = ""; return d; });
      } else {
        setDigits((prev) => { const d = [...prev]; d[i] = ""; return d; });
        if (errorState) setStatus("idle");
      }
    } else if (e.key === "ArrowLeft" && i > 0) focusBox(i - 1);
    else if (e.key === "ArrowRight" && i < 5) focusBox(i + 1);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const nums = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!nums) return;
    e.preventDefault();
    const d = ["", "", "", "", "", ""];
    for (let i = 0; i < nums.length; i++) d[i] = nums.charAt(i);
    setDigits(d);
    setStatus("idle");
    focusBox(Math.min(nums.length, 5));
    if (nums.length === 6) submit(nums);
  };

  const resend = async () => {
    if (cooldown > 0 || !captchaToken) return;
    setDigits(["", "", "", "", "", ""]);
    setStatus("idle");
    setErrMsg("");
    setCooldown(COOLDOWN_SECONDS);
    setTimeout(() => focusBox(0), 0);
    const token = captchaToken;
    setCaptchaToken(null);
    setCaptchaReset((k) => k + 1); // single-use token → refresh for next time
    try {
      await resendOtp({ email, turnstileToken: token });
    } catch (err) {
      if (err instanceof ApiError && err.retryAfter > 0) {
        setCooldown(err.retryAfter); // server says wait longer
      } else if (err instanceof ApiError && err.code === "resend_limit") {
        setErrMsg(t("errResendLimit"));
      } else if (err instanceof ApiError) {
        setErrMsg(err.message);
      }
    }
  };

  const lunaLine = isSuccess
    ? t("lunaSuccess")
    : status === "error"
      ? t("lunaError")
      : status === "expired"
        ? t("lunaExpired")
        : t("lunaIdle");

  const message = errMsg || (status === "error" ? t("errWrong") : status === "expired" ? t("errExpired") : "");
  const mm = Math.floor(cooldown / 60);
  const ss = cooldown % 60;
  const cooldownLabel = `${mm}:${ss < 10 ? "0" : ""}${ss}`;

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#120E26",
        backgroundImage:
          "radial-gradient(1100px 600px at 82% -8%,rgba(111,79,227,.32),transparent 60%),radial-gradient(820px 560px at -5% 108%,rgba(224,82,156,.12),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
        backgroundSize: "auto,auto,42px 42px,42px 42px",
        backgroundAttachment: "fixed",
        color: "var(--text-muted)",
        fontFamily: "var(--font-body)",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 70, padding: "0 30px", maxWidth: 560, width: "100%", margin: "0 auto" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 19, color: "var(--text)", letterSpacing: "-.03em", lineHeight: 1 }}>
          <span style={{ width: 32, height: 32, display: "block", filter: "drop-shadow(0 4px 14px rgba(140,111,234,.5))" }}><VerifyLogo /></span>
          <span style={{ whiteSpace: "nowrap" }}>Smartudy</span>
        </span>
        <button type="button" onClick={() => router.push("/auth")} className="sd-back" style={{ height: 38, padding: "0 14px", border: "1px solid var(--border-2)", borderRadius: 11, background: "var(--surface)", cursor: "pointer" }}>
          <span aria-hidden="true">←</span> {tc("back")}
        </button>
      </header>

      <main style={{ flex: 1, display: "grid", placeItems: "center", padding: "6px 24px 60px" }}>
        <section aria-label="Xác nhận email" style={{ position: "relative", width: "min(460px,100%)", border: "1px solid var(--border-2)", borderRadius: 26, background: "linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.018))", boxShadow: "0 30px 80px rgba(0,0,0,.5)", padding: "36px 38px 34px", overflow: "hidden" }}>

          {isSuccess && (
            <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
              {confetti.map((p, i) => (
                <span key={i} style={{ position: "absolute", top: -30, left: `${p.left}%`, width: p.w, height: p.h, background: p.bg, borderRadius: 2, transform: `rotate(${p.rot}deg)`, animation: `otp-fall ${p.dur}s linear ${p.delay}s infinite` }} />
              ))}
            </div>
          )}

          {/* Luna */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
            <span style={{ position: "relative", flex: "none", width: 48, height: 48, borderRadius: 14, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 5, animation: "otp-bob 5s ease-in-out infinite" }}>
              <LunaSprite />
              <span style={{ position: "absolute", right: -3, bottom: -3, width: 13, height: 13, borderRadius: "50%", background: "var(--success)", border: "2.5px solid #181030" }} />
            </span>
            <div style={{ fontSize: 13.5, color: "var(--text-muted)", lineHeight: 1.45 }}>{lunaLine}</div>
          </div>

          {isSuccess ? (
            <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14, padding: "14px 0 6px", animation: "otp-pop .5s cubic-bezier(.22,1,.36,1) both" }}>
              <span style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(52,214,160,.14)", border: "1.5px solid var(--success)", display: "grid", placeItems: "center", fontSize: 34, color: "var(--success)", animation: "otp-ring 1.4s ease-out infinite" }}><Icon.Check size={34} aria-hidden /></span>
              <div>
                <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 24, color: "#fff", letterSpacing: "-.02em", margin: "0 0 6px" }}>{t("successTitle")}</h1>
                <p style={{ fontSize: 15, color: "var(--text-muted)", margin: 0, maxWidth: "34ch" }}>{t("successBody")}</p>
              </div>
              <button type="button" onClick={() => router.push("/onboarding")} className="otp-cta" style={{ marginTop: 8, height: 52, padding: "0 28px", border: "none", borderRadius: 14, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#1a1030", background: "var(--neon)", display: "inline-flex", alignItems: "center", gap: 9, boxShadow: "0 7px 22px rgba(255,98,56,.34),0 6px 0 rgba(0,0,0,.28)", transition: "transform .12s,box-shadow .12s" }}>
                {t("continue")} <Icon.Next size={18} aria-hidden />
              </button>
            </div>
          ) : (
            <div>
              <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 25, color: "#fff", letterSpacing: "-.02em", margin: "0 0 8px" }}>{t("title")}</h1>
              <p style={{ fontSize: 14.5, lineHeight: 1.55, color: "var(--text-muted)", margin: "0 0 4px" }}>
                {t.rich("sentTo", {
                  email,
                  strong: (chunks) => <strong style={{ color: "var(--text)" }}>{chunks}</strong>,
                })}
              </p>
              <button type="button" onClick={() => router.push("/auth")} style={{ border: "none", background: "none", padding: 0, margin: "0 0 24px", fontFamily: "var(--font-body)", fontSize: 13, fontWeight: 600, color: "var(--brand)", cursor: "pointer" }}>{t("changeEmail")}</button>

              <div role="group" aria-label={t("digitsGroupLabel")} onPaste={handlePaste} style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 10, marginBottom: 6 }}>
                {digits.map((v, i) => {
                  const filled = !!v;
                  const border = errorState ? "var(--error)" : filled ? "var(--brand)" : "var(--border-2)";
                  const bg = errorState ? "rgba(255,107,110,.07)" : filled ? "rgba(140,111,234,.08)" : "rgba(255,255,255,.04)";
                  return (
                    <input
                      key={i}
                      ref={(el) => { inputs.current[i] = el; }}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={1}
                      aria-label={t("digitLabel", { n: i + 1 })}
                      value={v}
                      disabled={locked}
                      onChange={(e) => handleInput(i, e.target.value)}
                      onKeyDown={(e) => handleKey(i, e)}
                      onFocus={(e) => e.target.select()}
                      style={{ width: "100%", aspectRatio: "1 / 1.18", minHeight: 52, textAlign: "center", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 26, color: "var(--text)", background: bg, border: "2px solid", borderColor: border, borderRadius: 14, outline: "none", transition: "border-color .15s,background .15s", caretColor: "var(--brand)" }}
                    />
                  );
                })}
              </div>

              {message && (
                <div role="alert" style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 12, fontSize: 13, fontWeight: 600, color: "var(--error)" }}>
                  <Icon.Warn size={14} aria-hidden />{message}
                </div>
              )}

              <button type="button" onClick={() => submit(digits.join(""))} disabled={!complete || loading} className="otp-cta" style={{ width: "100%", marginTop: 22, height: 54, border: "none", borderRadius: 14, cursor: !complete || loading ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#1a1030", background: "var(--neon)", display: "flex", alignItems: "center", justifyContent: "center", gap: 9, opacity: !complete || loading ? 0.5 : 1, boxShadow: "0 7px 22px rgba(255,98,56,.32),0 6px 0 rgba(0,0,0,.28)", transition: "transform .12s,box-shadow .12s,filter .12s" }}>
                {loading ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                    <span style={{ width: 17, height: 17, borderRadius: "50%", border: "2.5px solid rgba(26,16,48,.35)", borderTopColor: "#1a1030", animation: "otp-spin .7s linear infinite" }} />
                    {t("verifying")}
                  </span>
                ) : (
                  t("verify")
                )}
              </button>

              <div style={{ marginTop: 20, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
                {cooldown <= 0 && <Captcha onToken={setCaptchaToken} resetKey={captchaReset} />}
                <div style={{ textAlign: "center", fontSize: 13.5, color: "var(--text-muted)" }}>
                  <span>{t("noCodePrompt")}</span>
                  {cooldown <= 0 ? (
                    <button type="button" onClick={resend} disabled={!captchaToken} style={{ border: "none", background: "none", padding: 0, fontFamily: "var(--font-body)", fontSize: 13.5, fontWeight: 700, color: captchaToken ? "var(--brand)" : "var(--text-faint)", cursor: captchaToken ? "pointer" : "not-allowed" }}>{t("resend")}</button>
                  ) : (
                    <span style={{ fontWeight: 600, color: "var(--text-faint)" }}>{t("resendIn", { time: cooldownLabel })}</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function VerifyLogo() {
  const S: [string, string][] = [
    ["12.6", "7.05"], ["16.3", "7.05"], ["20", "7.05"], ["23.7", "7.05"],
    ["8.9", "10.75"], ["12.6", "10.75"], ["8.9", "14.45"], ["12.6", "14.45"],
    ["12.6", "18.15"], ["16.3", "18.15"], ["20", "18.15"], ["23.7", "18.15"],
    ["23.7", "21.85"], ["27.4", "21.85"], ["23.7", "25.55"], ["27.4", "25.55"],
    ["12.6", "29.25"], ["16.3", "29.25"], ["20", "29.25"], ["23.7", "29.25"],
  ];
  return (
    <svg width="32" height="32" viewBox="0 0 40 40" aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <linearGradient id="ot-lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#AB97F0" />
          <stop offset=".55" stopColor="#6F4FE3" />
          <stop offset="1" stopColor="#5A3BD0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="12" fill="url(#ot-lg)" />
      <g shapeRendering="crispEdges">
        {S.map(([x, y], i) => (<rect key={i} x={x} y={y} width="4" height="4" rx=".5" fill="#fff" />))}
      </g>
      <rect x="29.4" y="7.6" width="3.6" height="3.6" rx=".6" fill="#FFD75E" />
    </svg>
  );
}
