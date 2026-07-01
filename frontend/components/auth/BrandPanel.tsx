import { getTranslations } from "next-intl/server";
import { PIX } from "@/lib/sprites";
import { Icon, type LucideIcon } from "@/lib/icons";

// Luna avatar for the HUD — same sprite data as the landing page (PIX.luna),
// rendered to fill its square tile.
function LunaHudAvatar() {
  const { map, pal } = PIX.luna;
  const w = map[0].length;
  const h = map.length;
  const rects: JSX.Element[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = map[y].charAt(x);
      const col = pal[c];
      if (c !== "." && col) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill={col} />);
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid meet"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      {rects}
    </svg>
  );
}

function JourneyNode({
  badge,
  label,
  variant,
}: {
  badge: string | LucideIcon;
  label: string;
  variant: "done" | "active" | "locked";
}) {
  const base: React.CSSProperties = {
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
  };
  const badgeStyle: React.CSSProperties =
    variant === "done"
      ? { ...base, width: 28, height: 28, background: "var(--primary-500)", color: "#fff", fontSize: 14, boxShadow: "0 4px 10px rgba(111,79,227,.5)" }
      : variant === "active"
        ? { ...base, width: 32, height: 32, background: "var(--neon)", color: "#1a1030", fontWeight: 800, fontSize: 13, animation: "sd-pulse 2.2s ease-in-out infinite" }
        : { ...base, width: 28, height: 28, background: "rgba(255,255,255,.06)", border: "1px solid var(--border-2)", color: "var(--text-faint)", fontSize: badge === Icon.Reward ? 13 : 12 };
  let badgeContent: React.ReactNode;
  if (typeof badge === "string") {
    badgeContent = badge;
  } else {
    const BadgeGlyph = badge;
    badgeContent = <BadgeGlyph size={14} aria-hidden />;
  }
  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <span style={badgeStyle}>{badgeContent}</span>
      <span style={{ fontSize: 10, fontWeight: variant === "active" ? 700 : undefined, color: variant === "active" ? "var(--accent)" : "var(--text-faint)" }}>
        {label}
      </span>
    </div>
  );
}

export async function BrandPanel() {
  const t = await getTranslations("brand");
  return (
    <div
      className="sd-brand-panel"
      style={{
        position: "relative",
        padding: "42px 40px",
        background: "linear-gradient(168deg,rgba(140,111,234,.20),rgba(224,82,156,.07) 60%,transparent)",
        display: "flex",
        flexDirection: "column",
        gap: 26,
        overflow: "hidden",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
          backgroundSize: "30px 30px",
          opacity: 0.6,
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: 260,
          height: 260,
          right: -90,
          top: -70,
          borderRadius: "50%",
          background: "radial-gradient(circle,rgba(255,98,56,.22),transparent 70%)",
          pointerEvents: "none",
        }}
      />

      {/* intro */}
      <div style={{ position: "relative" }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: ".08em",
            textTransform: "uppercase",
            color: "var(--text)",
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            padding: "7px 13px",
            borderRadius: 999,
          }}
        >
          <Icon.Game size={14} aria-hidden /> {t("badge")}
        </span>
        <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 38, lineHeight: 1.1, letterSpacing: "-.02em", color: "#fff", margin: "18px 0 10px" }}>
          {t("headingLead")} <span className="neon-text">{t("headingHighlight")}</span>
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "34ch", margin: 0 }}>
          {t("subtitle")}
        </p>
      </div>

      {/* HUD */}
      <div
        style={{
          position: "relative",
          border: "1px solid var(--border-2)",
          borderRadius: 20,
          background: "linear-gradient(180deg,rgba(18,12,40,.66),rgba(18,12,40,.42))",
          boxShadow: "0 18px 40px rgba(0,0,0,.4)",
          padding: 18,
          display: "flex",
          flexDirection: "column",
          gap: 18,
          backdropFilter: "blur(6px)",
        }}
      >
        {/* Luna avatar + greeting */}
        <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <div
            style={{
              position: "relative",
              flex: "none",
              width: 52,
              height: 52,
              borderRadius: 14,
              background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))",
              border: "1px solid var(--border-2)",
              padding: 5,
              animation: "sd-bob 5.5s ease-in-out infinite",
            }}
          >
            <div style={{ width: "100%", height: "100%" }}>
              <LunaHudAvatar />
            </div>
            <span style={{ position: "absolute", right: -3, bottom: -3, width: 14, height: 14, borderRadius: "50%", background: "var(--success)", border: "2.5px solid #181030" }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>Luna</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--success)" }}>● {t("lunaStatus")}</span>
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.45 }}>{t("lunaGreeting")}</div>
          </div>
        </div>

        {/* streak ring + xp */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              flex: "none",
              width: 80,
              height: 80,
              borderRadius: "50%",
              background: "conic-gradient(from -90deg,#FFB020 0deg,#FF7A1A 223deg,rgba(255,255,255,.07) 223deg)",
              display: "grid",
              placeItems: "center",
              boxShadow: "0 8px 22px rgba(255,122,26,.4)",
            }}
          >
            <div style={{ width: 62, height: 62, borderRadius: "50%", background: "#15102e", display: "grid", placeItems: "center", textAlign: "center" }}>
              <div style={{ lineHeight: 1, animation: "sd-flame 1.6s ease-in-out infinite" }}>
                <Icon.Streak size={18} aria-hidden />
              </div>
              <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 18, color: "#fff", lineHeight: 1.1 }}>5</div>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontFamily: "var(--font-heading)",
                  fontWeight: 700,
                  fontSize: 13,
                  color: "var(--text)",
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  padding: "4px 10px",
                  borderRadius: 999,
                }}
              >
                <span style={{ color: "var(--xp-500)", display: "inline-flex" }}>
                  <Icon.Level size={13} aria-hidden />
                </span>{" "}
                {t("level")}
              </span>
              <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)" }}>{t("xpProgress")}</span>
            </div>
            <div style={{ height: 11, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden", boxShadow: "inset 0 1px 2px rgba(0,0,0,.35)" }}>
              <div style={{ height: "100%", width: "62%", borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 14px rgba(255,98,56,.5)" }} />
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-faint)" }}>{t("levelUpHint")}</div>
          </div>
        </div>

        {/* journey nodes */}
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 15 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".07em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 12 }}>
            {t("journeyTitle")}
          </div>
          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div aria-hidden="true" style={{ position: "absolute", left: 14, right: 14, top: 14, height: 3, borderRadius: 2, background: "rgba(255,255,255,.1)" }} />
            <div aria-hidden="true" style={{ position: "absolute", left: 14, width: "34%", top: 14, height: 3, borderRadius: 2, background: "var(--neon)" }} />
            <JourneyNode badge={Icon.Check} label={t("nodePart1")} variant="done" />
            <JourneyNode badge={Icon.Check} label={t("nodePart2")} variant="done" />
            <JourneyNode badge={Icon.Star} label={t("nodeLearning")} variant="active" />
            <JourneyNode badge={Icon.Lock} label={t("nodePart5")} variant="locked" />
            <JourneyNode badge={Icon.Reward} label={t("nodeReward")} variant="locked" />
          </div>
        </div>
      </div>
    </div>
  );
}
