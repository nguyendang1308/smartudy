"use client";

import { useTranslations } from "next-intl";
import { PIX } from "@/lib/sprites";
import { Icon } from "@/lib/icons";

// Shared bits for the lesson screens (Reading + Listening), ported from the
// Smartudy lesson designs.

export const NEON = "linear-gradient(95deg,#FFD75E,#FF6238 38%,#E0529C 70%,#8C6FEA)";
export const lunaTileBg = "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))";

export function LunaSprite() {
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

// Background + sticky header slot shared by every lesson screen.
export function LessonShell({ children, header }: { children: React.ReactNode; header?: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", backgroundColor: "#120E26", backgroundImage: "radial-gradient(700px 460px at 80% -10%,rgba(111,79,227,.16),transparent 62%)", color: "var(--text-muted)", fontFamily: "var(--font-body)" }}>
      <header style={{ position: "sticky", top: 0, zIndex: 20, width: "100%", display: "flex", justifyContent: "center", background: "rgba(18,12,40,.92)", backdropFilter: "blur(10px)", borderBottom: "1px solid var(--border)" }}>
        {header ?? <div style={{ width: "min(680px,100%)", padding: "13px 20px", height: 53 }} />}
      </header>
      {children}
    </div>
  );
}

export function StatCard({ value, label, color, border = "var(--border)", bg = "var(--surface)", delay = "0s" }: { value: React.ReactNode; label: string; color: string; border?: string; bg?: string; delay?: string }) {
  return (
    <div style={{ border: `1px solid ${border}`, borderRadius: 16, background: bg, padding: "16px 8px", animation: `ls-pop .4s ease-out ${delay} both` }}>
      <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 24, color, display: "flex", justifyContent: "center" }}>{value}</div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 3 }}>{label}</div>
    </div>
  );
}

export const ctaSmall: React.CSSProperties = { height: 44, padding: "0 22px", border: "none", borderRadius: 13, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "#1a1030", background: NEON, transition: "filter .12s,transform .12s" };

// Themed "leave the lesson?" modal — replaces the native window.confirm so the
// exit guard matches the rest of the UI.
export function ExitConfirm({ open, onStay, onLeave }: { open: boolean; onStay: () => void; onLeave: () => void }) {
  const t = useTranslations("lesson");
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("exitTitle")}
      onClick={onStay}
      style={{ position: "fixed", inset: 0, zIndex: 90, display: "grid", placeItems: "center", padding: 20, background: "rgba(8,5,18,.72)", backdropFilter: "blur(6px)", animation: "ls-fadein .2s ease-out" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(380px,100%)", border: "1px solid var(--border-2)", borderRadius: 22, background: "linear-gradient(180deg,rgba(30,22,58,.98),rgba(20,14,40,.98))", boxShadow: "0 28px 70px rgba(0,0,0,.6)", padding: "26px 24px", textAlign: "center", animation: "ls-pop .3s cubic-bezier(.22,1,.36,1) both" }}
      >
        <span style={{ display: "inline-block", width: 60, height: 60, borderRadius: 17, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 6, marginBottom: 14 }}>
          <LunaSprite />
        </span>
        <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 19, color: "#fff", margin: "0 0 8px", letterSpacing: "-.01em" }}>{t("exitTitle")}</h3>
        <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--text-muted)", margin: "0 0 22px" }}>{t("exitBody")}</p>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" onClick={onStay} style={{ flex: 1, height: 46, border: "1px solid var(--border-2)", borderRadius: 13, background: "var(--surface)", color: "var(--text)", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, cursor: "pointer" }}>{t("exitStay")}</button>
          <button type="button" onClick={onLeave} style={{ flex: 1, height: 46, border: "1px solid rgba(255,107,110,.4)", borderRadius: 13, background: "rgba(255,107,110,.12)", color: "var(--error)", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
            <Icon.Back size={15} aria-hidden /> {t("exitLeave")}
          </button>
        </div>
      </div>
    </div>
  );
}
