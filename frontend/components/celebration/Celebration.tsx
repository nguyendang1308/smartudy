"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";
import { PixelSprite } from "@/components/PixelSprite";
import { playSound, type SoundName } from "@/lib/sfx";

// A single celebration to show. Callers enqueue an ordered list; the provider
// shows them ONE AT A TIME (queued, never overlapping).
export type CelebrationEvent =
  | { kind: "levelup"; level: number }
  | { kind: "badge"; code: string; title: string; icon?: string }
  | { kind: "quest"; title: string; rewardXp: number };

type CelebrationCtx = { celebrate: (events: CelebrationEvent[]) => void };

const Ctx = createContext<CelebrationCtx | null>(null);

// useCelebration returns the enqueue fn (no-op if the provider isn't mounted, so
// screens can call it unconditionally).
export function useCelebration(): CelebrationCtx {
  return useContext(Ctx) ?? { celebrate: () => {} };
}

const DURATION: Record<CelebrationEvent["kind"], number> = { levelup: 4200, badge: 3500, quest: 2500 };
const SOUND: Record<CelebrationEvent["kind"], SoundName> = { levelup: "levelup", badge: "achievement", quest: "quest" };

export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<CelebrationEvent[]>([]);
  const [exiting, setExiting] = useState(false);
  const head = queue[0] ?? null;

  const celebrate = useCallback((events: CelebrationEvent[]) => {
    if (events.length) setQueue((q) => [...q, ...events]);
  }, []);

  const dismiss = useCallback(() => {
    setExiting(false);
    setQueue((q) => q.slice(1));
  }, []);

  // Drive the current celebration: play its sound, then auto-dismiss (with a
  // short exit animation) after its duration.
  useEffect(() => {
    if (!head) return;
    setExiting(false);
    playSound(SOUND[head.kind]);
    const dur = DURATION[head.kind];
    const tExit = setTimeout(() => setExiting(true), Math.max(0, dur - 320));
    const tDone = setTimeout(dismiss, dur);
    return () => {
      clearTimeout(tExit);
      clearTimeout(tDone);
    };
  }, [head, dismiss]);

  return (
    <Ctx.Provider value={{ celebrate }}>
      {children}
      {head && <CelebrationView event={head} exiting={exiting} onClose={dismiss} />}
    </Ctx.Provider>
  );
}

// Deterministic-enough confetti (client-only). Frozen by prefers-reduced-motion.
function useConfetti(active: boolean, count: number) {
  return useMemo(() => {
    if (!active) return [];
    const cols = ["#FFD75E", "#FF6238", "#E0529C", "#8C6FEA", "#34D6E0", "#34D6A0"];
    return Array.from({ length: count }, (_, i) => ({
      left: Math.round(Math.random() * 100),
      bg: cols[i % cols.length],
      delay: (Math.random() * 0.9).toFixed(2),
      dur: (2.2 + Math.random() * 1.6).toFixed(2),
      w: 6 + Math.round(Math.random() * 6),
      rot: Math.round(Math.random() * 360),
    }));
  }, [active, count]);
}

function Confetti({ pieces }: { pieces: ReturnType<typeof useConfetti> }) {
  if (!pieces.length) return null;
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 1 }}>
      {pieces.map((p, i) => (
        <span key={i} style={{ position: "absolute", top: -30, left: `${p.left}%`, width: p.w, height: Math.round(p.w * 1.5), background: p.bg, borderRadius: 2, transform: `rotate(${p.rot}deg)`, animation: `ob-fall ${p.dur}s linear ${p.delay}s infinite` }} />
      ))}
    </div>
  );
}

function CelebrationView({ event, exiting, onClose }: { event: CelebrationEvent; exiting: boolean; onClose: () => void }) {
  const t = useTranslations("celebration");
  const tc = useTranslations("common");

  // Hooks must run unconditionally (event.kind varies between renders): compute
  // confetti once, sized by the kind (0 pieces for the quest toast).
  const confettiCount = event.kind === "levelup" ? 34 : event.kind === "badge" ? 22 : 0;
  const confetti = useConfetti(confettiCount > 0, confettiCount);

  const dropAnim = exiting ? "cb-out .3s ease-in forwards" : "cb-drop .5s cubic-bezier(.22,1.35,.4,1) both";

  // ----- level up: centered overlay -----
  if (event.kind === "levelup") {
    return (
      <div role="status" aria-live="polite" style={{ position: "fixed", inset: 0, zIndex: 95, display: "grid", placeItems: "center", padding: 20, background: "rgba(8,5,18,.6)", backdropFilter: "blur(4px)", animation: exiting ? "ls-fadein .25s reverse forwards" : "ls-fadein .25s ease-out" }} onClick={onClose}>
        <Confetti pieces={confetti} />
        <div onClick={(e) => e.stopPropagation()} style={{ position: "relative", zIndex: 2, width: "min(360px,100%)", textAlign: "center", border: "1px solid var(--border-2)", borderRadius: 24, background: "linear-gradient(180deg,rgba(30,22,58,.98),rgba(20,14,40,.98))", boxShadow: "0 28px 70px rgba(0,0,0,.6)", padding: "30px 26px", animation: exiting ? "cb-out .3s ease-in forwards" : "cb-pop .45s cubic-bezier(.22,1.4,.4,1) both" }}>
          <span style={{ display: "inline-block", width: 84, height: 84, borderRadius: 22, background: "linear-gradient(160deg,rgba(140,111,234,.45),rgba(224,82,156,.28))", border: "1px solid var(--border-2)", padding: 9, marginBottom: 12, animation: "ls-bob 4s ease-in-out infinite" }}>
            <PixelSprite name="luna" ariaLabel="Luna" />
          </span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--gold)", marginBottom: 6 }}>
            <Icon.Rocket size={15} aria-hidden /> XP
          </div>
          <h2 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 26, color: "#fff", margin: "0 0 6px", letterSpacing: "-.02em" }}>{t("levelTitle", { level: event.level })}</h2>
          <p style={{ fontSize: 14.5, color: "var(--text-muted)", margin: 0 }}>{t("levelSub")}</p>
        </div>
      </div>
    );
  }

  // ----- badge: prominent banner, top-center -----
  if (event.kind === "badge") {
    return (
      <>
        <Confetti pieces={confetti} />
        <div role="status" aria-live="polite" style={{ position: "fixed", top: 20, left: "50%", zIndex: 96, width: "min(380px,calc(100% - 32px))", animation: dropAnim, pointerEvents: "auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 13, padding: "14px 16px", borderRadius: 18, border: "1px solid rgba(255,215,94,.5)", background: "linear-gradient(180deg,rgba(45,33,20,.98),rgba(30,22,14,.98))", boxShadow: "0 18px 44px rgba(0,0,0,.5)" }}>
            <span style={{ flex: "none", width: 46, height: 46, borderRadius: 14, display: "grid", placeItems: "center", background: "radial-gradient(circle at 38% 30%,#FFE9A8,#FFB020 60%,#E07A12)", border: "2px solid #FFD75E", color: "#5A3B00" }}>
              <Icon.Trophy size={24} aria-hidden />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".04em", textTransform: "uppercase", color: "var(--gold)" }}>{t("badgeTitle")}</div>
              <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 16, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{event.title}</div>
            </div>
            <button type="button" onClick={onClose} aria-label={tc("close")} className="cb-close" style={{ flex: "none", width: 26, height: 26, border: "none", borderRadius: 8, background: "rgba(255,255,255,.06)", color: "var(--text-faint)", cursor: "pointer", display: "grid", placeItems: "center" }}>
              <Icon.Close size={15} aria-hidden />
            </button>
          </div>
        </div>
      </>
    );
  }

  // ----- quest: small toast, top-center -----
  return (
    <div role="status" aria-live="polite" style={{ position: "fixed", top: 20, left: "50%", zIndex: 96, width: "min(340px,calc(100% - 32px))", animation: dropAnim, pointerEvents: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "12px 14px", borderRadius: 15, border: "1px solid rgba(52,214,160,.4)", background: "linear-gradient(180deg,rgba(20,38,32,.98),rgba(16,30,26,.98))", boxShadow: "0 14px 36px rgba(0,0,0,.45)" }}>
        <span style={{ flex: "none", width: 38, height: 38, borderRadius: 11, display: "grid", placeItems: "center", background: "rgba(52,214,160,.16)", border: "1px solid rgba(52,214,160,.3)", color: "var(--success)" }}>
          <Icon.Done size={19} aria-hidden />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--success)" }}>{t("questTitle")}</div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{event.title}</div>
        </div>
        {event.rewardXp > 0 && (
          <span style={{ flex: "none", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--gold)" }}>{t("xp", { xp: event.rewardXp })}</span>
        )}
      </div>
    </div>
  );
}
