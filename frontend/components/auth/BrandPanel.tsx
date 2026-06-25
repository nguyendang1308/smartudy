import { PIX } from "@/lib/sprites";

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
  badge: string;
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
        : { ...base, width: 28, height: 28, background: "rgba(255,255,255,.06)", border: "1px solid var(--border-2)", color: "var(--text-faint)", fontSize: badge === "🎁" ? 13 : 12 };
  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <span style={badgeStyle}>{badge}</span>
      <span style={{ fontSize: 10, fontWeight: variant === "active" ? 700 : undefined, color: variant === "active" ? "var(--accent)" : "var(--text-faint)" }}>
        {label}
      </span>
    </div>
  );
}

export function BrandPanel() {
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
          🎮 Học vui mỗi ngày
        </span>
        <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 38, lineHeight: 1.1, letterSpacing: "-.02em", color: "#fff", margin: "18px 0 10px" }}>
          Học tiếng Anh <span className="neon-text">như chơi game.</span>
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "34ch", margin: 0 }}>
          Gom XP, giữ streak và lên cấp cùng Luna — bạn đồng hành AI luyện TOEIC mỗi ngày.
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
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--success)" }}>● đang chờ bạn</span>
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.45 }}>Chào bạn! Cùng vào trận tiếp nha 🌙</div>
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
              <div style={{ fontSize: 18, lineHeight: 1, animation: "sd-flame 1.6s ease-in-out infinite" }}>🔥</div>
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
                <span style={{ color: "var(--xp-500)" }}>◆</span> Level 4
              </span>
              <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)" }}>620 / 1.000 XP</span>
            </div>
            <div style={{ height: 11, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden", boxShadow: "inset 0 1px 2px rgba(0,0,0,.35)" }}>
              <div style={{ height: "100%", width: "62%", borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 14px rgba(255,98,56,.5)" }} />
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-faint)" }}>Còn 380 XP nữa là lên Level 5 🎉</div>
          </div>
        </div>

        {/* journey nodes */}
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 15 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".07em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 12 }}>
            Lộ trình hôm nay
          </div>
          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div aria-hidden="true" style={{ position: "absolute", left: 14, right: 14, top: 14, height: 3, borderRadius: 2, background: "rgba(255,255,255,.1)" }} />
            <div aria-hidden="true" style={{ position: "absolute", left: 14, width: "34%", top: 14, height: 3, borderRadius: 2, background: "var(--neon)" }} />
            <JourneyNode badge="✓" label="Part 1" variant="done" />
            <JourneyNode badge="✓" label="Part 2" variant="done" />
            <JourneyNode badge="★" label="Đang học" variant="active" />
            <JourneyNode badge="🔒" label="Part 5" variant="locked" />
            <JourneyNode badge="🎁" label="Thưởng" variant="locked" />
          </div>
        </div>
      </div>
    </div>
  );
}
