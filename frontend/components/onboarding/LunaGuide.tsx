"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PIX } from "@/lib/sprites";
import { Icon } from "@/lib/icons";

/* ── Luna Guide ───────────────────────────────────────────────────────────
   A contextual coach-mark overlay (ported from Smartudy Luna Guide.dc.html)
   that walks the user through onboarding. It is a *passive* tip: it follows
   OnboardingFlow's current `step` (1–6) and re-writes itself whenever the user
   advances via the flow's own "Continue" button — so it carries NO next button
   of its own. Controls are just ✕ (stow to a FAB; pops back on the next step)
   and "Bỏ qua hướng dẫn" (stop the tour for good, persisted). A "Hỏi Luna" FAB
   and a header "Hướng dẫn" button bring it back. */

const GUIDE_KEY = "smartudy_luna_guide_done"; // localStorage: "1" once skipped
const TOTAL = 6;

type GuideCtx = { open: boolean; dismissed: boolean; reopen: () => void };
const Ctx = createContext<GuideCtx | null>(null);

export function useGuide(): GuideCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useGuide must be used inside <LunaGuideProvider>");
  return c;
}

/* Luna pixel sprite, fills its tile (same art as the onboarding card). */
function LunaSprite() {
  const { map, pal } = PIX.luna;
  const w = map[0].length;
  const h = map.length;
  const rects: JSX.Element[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = map[y].charAt(x);
      const col = pal[c];
      if (c !== "." && col) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill={col} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet" style={{ width: "100%", height: "100%", display: "block" }}>
      {rects}
    </svg>
  );
}

const lunaTileBg = "linear-gradient(160deg,rgba(140,111,234,.5),rgba(224,82,156,.3))";

export function LunaGuideProvider({ step, children }: { step: number; children: React.ReactNode }) {
  const t = useTranslations("onboarding");

  const [ready, setReady] = useState(false); // gate render until localStorage is read (no SSR flash)
  const [open, setOpen] = useState(false); // bubble visible?
  const [active, setActive] = useState(false); // following the flow (auto-pop on step change)?
  const [dismissed, setDismissed] = useState(false); // explicitly skipped (highlights the header button)
  const [toast, setToast] = useState(false);
  const [animKey, setAnimKey] = useState(0);

  const prevStep = useRef(step);
  const everSkipped = useRef(false); // show the "find it in Profile" hint only once
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bump = useCallback(() => setAnimKey((k) => k + 1), []);
  const persistDone = () => {
    try {
      localStorage.setItem(GUIDE_KEY, "1");
    } catch {
      /* ignore (private mode etc.) */
    }
  };

  // First mount: show the tour for fresh visitors, stay collapsed once skipped.
  useEffect(() => {
    let done = false;
    try {
      done = localStorage.getItem(GUIDE_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (!done) {
      setActive(true);
      setOpen(true);
    }
    setReady(true);
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  // When the flow advances to a new step, pop the matching tip back up — but
  // only while we're actively following.
  useEffect(() => {
    if (prevStep.current === step) return;
    prevStep.current = step;
    if (active) {
      setOpen(true);
      bump();
    }
  }, [step, active, bump]);

  // ✕ — stow the tip for this step; it returns on the next step (still active).
  const onHide = useCallback(() => setOpen(false), []);

  // "Bỏ qua hướng dẫn" — stop the tour entirely; surface a one-time hint.
  const onSkip = useCallback(() => {
    setOpen(false);
    setActive(false);
    setDismissed(true);
    persistDone();
    if (!everSkipped.current) {
      everSkipped.current = true;
      setToast(true);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(false), 4200);
    }
  }, []);

  const reopen = useCallback(() => {
    setOpen(true);
    setActive(true);
    setDismissed(false);
    setToast(false);
    bump();
  }, [bump]);

  const ctx = useMemo<GuideCtx>(() => ({ open, dismissed, reopen }), [open, dismissed, reopen]);

  /* ── derived view data ─────────────────────────────────────────────────── */
  const safeStep = Math.min(Math.max(step, 1), TOTAL);
  const guideText = t(`guide.steps.${safeStep}`);
  const counterLabel = t("guide.stepCounter", { step: safeStep });

  if (!ready) return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;

  return (
    <Ctx.Provider value={ctx}>
      {children}

      {/* ===== tip bubble ===== */}
      {open && (
        <div
          role="dialog"
          aria-label={t("guide.dialogAria")}
          aria-live="polite"
          style={{ position: "fixed", left: 24, bottom: 28, zIndex: 60, display: "flex", alignItems: "flex-end", gap: 12, maxWidth: "min(420px,calc(100% - 48px))", pointerEvents: "none" }}
        >
          {/* Luna avatar */}
          <div style={{ flex: "none", width: 60, height: 60, pointerEvents: "auto", animation: "lg-slidein .42s cubic-bezier(.22,1,.36,1) both" }}>
            <div style={{ position: "relative", width: 60, height: 60, borderRadius: 17, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 6, boxShadow: "0 10px 26px rgba(111,79,227,.4)", animation: "sd-bob 5s ease-in-out infinite" }}>
              <LunaSprite />
              <span style={{ position: "absolute", right: -3, bottom: -3, width: 15, height: 15, borderRadius: "50%", background: "var(--success)", border: "2.5px solid #181030" }} />
            </div>
          </div>

          {/* bubble */}
          <div
            key={animKey}
            style={{ position: "relative", pointerEvents: "auto", flex: 1, minWidth: 0, background: "linear-gradient(180deg,rgba(30,22,58,.97),rgba(24,17,48,.97))", border: "1px solid var(--border-2)", borderRadius: 18, borderBottomLeftRadius: 6, padding: "15px 16px 14px", boxShadow: "0 18px 44px rgba(0,0,0,.5),0 0 0 1px rgba(140,111,234,.12) inset", backdropFilter: "blur(8px)", animation: "lg-pop .4s cubic-bezier(.22,1,.36,1) .08s both", transformOrigin: "bottom left" }}
          >
            <span aria-hidden="true" style={{ position: "absolute", left: -7, bottom: 14, width: 14, height: 14, background: "linear-gradient(135deg,rgba(30,22,58,.97),rgba(24,17,48,.97))", borderLeft: "1px solid var(--border-2)", borderBottom: "1px solid var(--border-2)", transform: "rotate(45deg)", borderBottomLeftRadius: 3 }} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 13.5, color: "var(--text)", letterSpacing: "-.01em" }}>{t("guide.name")}</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--brand)", background: "rgba(140,111,234,.15)", padding: "2px 8px", borderRadius: 999 }}>{t("guide.counter", { label: counterLabel })}</span>
              <span style={{ flex: 1 }} />
              <button type="button" onClick={onHide} aria-label={t("guide.closeAria")} className="lg-x" style={{ flex: "none", width: 24, height: 24, border: "none", borderRadius: 7, background: "rgba(255,255,255,.06)", color: "var(--text-faint)", cursor: "pointer", display: "grid", placeItems: "center", transition: "background .15s,color .15s" }}>
                <Icon.Close size={14} aria-hidden />
              </button>
            </div>
            <p style={{ fontSize: 14.5, lineHeight: 1.55, color: "var(--text)", margin: "0 0 13px" }}>{guideText}</p>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="button" onClick={onSkip} className="lg-skip" style={{ flex: "none", height: 32, padding: "0 4px", border: "none", background: "none", fontFamily: "var(--font-body)", fontSize: 13, fontWeight: 600, color: "var(--text-faint)", cursor: "pointer", transition: "color .15s" }}>
                {t("guide.skip")}
              </button>
              <span style={{ flex: 1 }} />
              <div style={{ display: "flex", gap: 4 }} aria-hidden="true">
                {Array.from({ length: TOTAL }, (_, i) => (
                  <span key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: i === safeStep - 1 ? "var(--brand)" : i < safeStep - 1 ? "rgba(140,111,234,.45)" : "rgba(255,255,255,.16)", transition: "background .2s" }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== collapsed FAB (guide hidden) ===== */}
      {!open && (
        <button
          type="button"
          onClick={reopen}
          aria-label={t("guide.reopenAria")}
          style={{ position: "fixed", left: 24, bottom: 28, zIndex: 60, display: "flex", alignItems: "center", gap: 10, height: 56, padding: "6px 16px 6px 6px", border: "1px solid var(--border-2)", borderRadius: 16, background: "linear-gradient(180deg,rgba(30,22,58,.95),rgba(24,17,48,.95))", cursor: "pointer", boxShadow: "0 12px 30px rgba(0,0,0,.45)", animation: "lg-pulse 2.6s ease-in-out infinite" }}
        >
          <span style={{ flex: "none", width: 44, height: 44, borderRadius: 13, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 4 }}>
            <LunaSprite />
          </span>
          <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 13.5, color: "var(--text)" }}>{t("guide.fab")}</span>
        </button>
      )}

      {/* ===== skip toast ===== */}
      {toast && (
        <div role="status" style={{ position: "fixed", left: "50%", bottom: 88, transform: "translateX(-50%)", zIndex: 70, display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", border: "1px solid var(--border-2)", borderRadius: 13, background: "rgba(24,17,48,.97)", boxShadow: "0 14px 34px rgba(0,0,0,.5)", animation: "lg-slidein .3s ease-out" }}>
          <Icon.Help size={17} aria-hidden style={{ color: "var(--brand)" }} />
          <span style={{ fontSize: 13.5, color: "var(--text-muted)" }}>{t.rich("guide.toast", { b: (c) => <strong style={{ color: "var(--text)" }}>{c}</strong> })}</span>
        </div>
      )}
    </Ctx.Provider>
  );
}

/* Header pill that re-opens the guide (highlighted after it's been skipped). */
export function GuideReopenButton() {
  const t = useTranslations("onboarding");
  const { dismissed, reopen } = useGuide();
  return (
    <button
      type="button"
      onClick={reopen}
      title={t("guide.reopenTitle")}
      className="lg-reopen"
      style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 36, padding: "0 13px", border: `1px solid ${dismissed ? "rgba(140,111,234,.4)" : "var(--border)"}`, borderRadius: 999, background: dismissed ? "rgba(140,111,234,.16)" : "var(--surface-2)", color: dismissed ? "var(--brand)" : "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer", transition: "all .15s" }}
    >
      <Icon.Help size={15} aria-hidden />
      {t("guide.reopen")}
    </button>
  );
}
