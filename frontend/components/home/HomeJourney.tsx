"use client";

import { CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PixelSprite } from "@/components/PixelSprite";
import { buildJourney, type NodeOverride } from "@/lib/journey";
import { ApiError, getHome, getJourney, type HomePayload, type JourneyMap } from "@/lib/api";

// ----- nav icons (ported from navIcon()) -----
type NavId = "learn" | "progress" | "character" | "profile";

function NavIcon({ name }: { name: NavId }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (name === "learn") {
    return (
      <svg {...common}>
        <path d="M12 3l9 5-9 5-9-5 9-5z" />
        <path d="M21 8v6" />
        <path d="M6 11v5c0 1 2.5 3 6 3s6-2 6-3v-5" />
      </svg>
    );
  }
  if (name === "progress") {
    return (
      <svg {...common}>
        <path d="M4 19V5" />
        <path d="M4 19h16" />
        <rect x={7} y={11} width={3} height={5} rx={1} />
        <rect x={13} y={7} width={3} height={9} rx={1} />
      </svg>
    );
  }
  if (name === "character") {
    return (
      <svg {...common}>
        <path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7L12 3z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx={12} cy={8} r={3.5} />
      <path d="M5.5 20a6.5 6.5 0 0113 0" />
    </svg>
  );
}

const NAV: { id: NavId; label: string }[] = [
  { id: "learn", label: "Học" },
  { id: "progress", label: "Tiến độ" },
  { id: "character", label: "Nhân vật" },
  { id: "profile", label: "Hồ sơ" },
];

function Luna() {
  return <PixelSprite name="luna" ariaLabel="Luna" />;
}

// ===== Sidebar =====
function Sidebar({ tab, setTab, companionName }: { tab: NavId; setTab: (t: NavId) => void; companionName: string }) {
  return (
    <aside
      style={{
        position: "sticky",
        top: 0,
        height: "100vh",
        flex: "none",
        width: 248,
        display: "flex",
        flexDirection: "column",
        padding: "22px 18px",
        borderRight: "1px solid var(--border)",
        background: "rgba(18,12,40,.55)",
        backdropFilter: "blur(8px)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "4px 8px 22px" }}>
        <svg
          width={36}
          height={36}
          viewBox="0 0 40 40"
          aria-hidden="true"
          style={{ display: "block", filter: "drop-shadow(0 4px 14px rgba(140,111,234,.5))" }}
        >
          <defs>
            <linearGradient id="wlg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#AB97F0" />
              <stop offset=".55" stopColor="#6F4FE3" />
              <stop offset="1" stopColor="#5A3BD0" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="url(#wlg)" />
          <g shapeRendering="crispEdges">
            {[
              [12.6, 7.05], [16.3, 7.05], [20, 7.05], [23.7, 7.05],
              [8.9, 10.75], [12.6, 10.75], [8.9, 14.45], [12.6, 14.45],
              [12.6, 18.15], [16.3, 18.15], [20, 18.15], [23.7, 18.15],
              [23.7, 21.85], [27.4, 21.85], [23.7, 25.55], [27.4, 25.55],
              [12.6, 29.25], [16.3, 29.25], [20, 29.25], [23.7, 29.25],
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="4" height="4" rx=".5" fill="#fff" />
            ))}
          </g>
          <rect x="29.4" y="7.6" width="3.6" height="3.6" rx=".6" fill="#FFD75E" />
        </svg>
        <span
          style={{
            fontFamily: "var(--font-heading)",
            fontWeight: 800,
            fontSize: 20,
            color: "#fff",
            letterSpacing: "-.03em",
            whiteSpace: "nowrap",
          }}
        >
          Smartudy
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {NAV.map((nv) => {
          const on = tab === nv.id;
          return (
            <button
              key={nv.id}
              type="button"
              className="hm-nav"
              aria-current={on ? "page" : "false"}
              onClick={() => setTab(nv.id)}
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 12,
                height: 48,
                padding: "0 14px",
                border: "none",
                borderRadius: 13,
                background: on ? "rgba(140,111,234,.16)" : "transparent",
                color: on ? "#fff" : "var(--text-faint)",
                cursor: "pointer",
                fontFamily: "var(--font-body)",
                fontSize: 14.5,
                fontWeight: on ? 700 : 500,
                whiteSpace: "nowrap",
                transition: "background .15s,color .15s",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 3,
                  height: 22,
                  borderRadius: 3,
                  background: "var(--neon)",
                  opacity: on ? 1 : 0,
                }}
              />
              <span style={{ display: "grid", placeItems: "center", width: 24, height: 24 }}>
                <NavIcon name={nv.id} />
              </span>
              {nv.label}
            </button>
          );
        })}
      </div>

      <div style={{ flex: 1 }} />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 11,
          padding: 12,
          border: "1px solid var(--border)",
          borderRadius: 15,
          background: "var(--surface)",
        }}
      >
        <span
          style={{
            position: "relative",
            flex: "none",
            width: 40,
            height: 40,
            borderRadius: 12,
            background: "linear-gradient(160deg,rgba(140,111,234,.42),rgba(224,82,156,.26))",
            border: "1px solid var(--border-2)",
            padding: 4,
            animation: "hm-bob 5s ease-in-out infinite",
          }}
        >
          <Luna />
          <span
            style={{
              position: "absolute",
              right: -2,
              bottom: -2,
              width: 11,
              height: 11,
              borderRadius: "50%",
              background: "var(--success)",
              border: "2.5px solid #181030",
            }}
          />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14, color: "var(--text)" }}>
            {companionName}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Bạn đồng hành AI</div>
        </div>
      </div>
    </aside>
  );
}

// ===== Center: the journey map =====
function JourneyMap({ data, currentRef }: { data: ReturnType<typeof buildJourney>; currentRef: React.RefObject<HTMLDivElement> }) {
  const { mapH, tiles, nodes, labels, donePath, lockedPath, glowCy, crack1, crack2 } = data;
  return (
    <div style={{ padding: "30px 24px 70px" }}>
      {/* z-index:0 makes this a stacking context so the high z-index nodes
          inside stay below the sticky header (z-index:10) when scrolling. */}
      <div style={{ position: "relative", zIndex: 0, width: 620, margin: "0 auto", height: mapH }}>
        <svg
          width={620}
          height={mapH}
          viewBox={`0 0 620 ${mapH}`}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="wtopA" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#46B398" />
              <stop offset="1" stopColor="#2C7D68" />
            </linearGradient>
            <linearGradient id="wtopB" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#866BE4" />
              <stop offset="1" stopColor="#6A4FD0" />
            </linearGradient>
            <linearGradient id="wtopC" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#352C5C" />
              <stop offset="1" stopColor="#262044" />
            </linearGradient>
            <radialGradient id="wglowWarm">
              <stop offset="0" stopColor="rgba(255,98,56,.32)" />
              <stop offset="1" stopColor="rgba(255,98,56,0)" />
            </radialGradient>
            <radialGradient id="wglowTeal">
              <stop offset="0" stopColor="rgba(52,214,160,.2)" />
              <stop offset="1" stopColor="rgba(52,214,160,0)" />
            </radialGradient>
            <radialGradient id="wglowMag">
              <stop offset="0" stopColor="rgba(224,82,156,.18)" />
              <stop offset="1" stopColor="rgba(224,82,156,0)" />
            </radialGradient>
          </defs>
          <ellipse cx="310" cy={glowCy.c} rx="240" ry="120" fill="url(#wglowMag)" />
          <ellipse cx="310" cy={glowCy.b} rx="270" ry="150" fill="url(#wglowWarm)" />
          <ellipse cx="310" cy={glowCy.a} rx="270" ry="140" fill="url(#wglowTeal)" />
          <path d={crack1} fill="none" stroke="rgba(224,82,156,.5)" strokeWidth="2" strokeLinecap="round" style={{ animation: "hm-crack 3s ease-in-out infinite" }} />
          <path d={crack2} fill="none" stroke="rgba(255,98,56,.45)" strokeWidth="2" strokeLinecap="round" style={{ animation: "hm-crack 3.6s ease-in-out infinite" }} />
          {tiles.map((t, i) => (
            <g key={i}>
              <polygon points={t.side} fill={t.sideFill} />
              <polygon points={t.top} fill={t.topFill} stroke={t.edge} strokeWidth="1" />
            </g>
          ))}
          <path d={lockedPath} fill="none" stroke="rgba(255,255,255,.13)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 12" />
          <path d={donePath} fill="none" stroke="rgba(255,215,94,.65)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>

        {labels.map((lb, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: lb.left,
              top: lb.top,
              transform: "translate(-50%,-50%)",
              textAlign: lb.align,
              pointerEvents: "none",
            }}
          >
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: lb.kickerColor }}>
              {lb.kicker}
            </div>
            <div
              style={{
                fontFamily: "var(--font-heading)",
                fontWeight: 800,
                fontSize: lb.size,
                color: lb.nameColor,
                lineHeight: 1.15,
                whiteSpace: "nowrap",
              }}
            >
              {lb.name}
            </div>
          </div>
        ))}

        {nodes.map((n, i) => (
          <div
            key={i}
            ref={n.isCurrent ? currentRef : undefined}
            data-cur={n.curAttr}
            style={{
              position: "absolute",
              left: n.left,
              top: n.top,
              transform: "translate(-50%,-50%)",
              width: n.size,
              height: n.size,
              zIndex: n.z,
            }}
          >
            {n.showStars && (
              <div
                style={{
                  position: "absolute",
                  bottom: "calc(100% + 6px)",
                  left: "50%",
                  transform: "translateX(-50%)",
                  display: "flex",
                  gap: 2,
                }}
              >
                {n.stars.map((st, k) => (
                  <span key={k} style={{ fontSize: 15, lineHeight: 1, color: st.color, filter: st.glow, animation: "hm-starpop .4s ease-out both" }}>
                    ★
                  </span>
                ))}
              </div>
            )}

            {n.isCurrent ? (
              <>
                <div
                  style={{
                    position: "absolute",
                    bottom: "calc(100% + 15px)",
                    left: "50%",
                    transform: "translateX(-50%)",
                    whiteSpace: "nowrap",
                    fontFamily: "var(--font-heading)",
                    fontWeight: 700,
                    fontSize: 12,
                    color: "#1a1030",
                    background: "var(--neon)",
                    padding: "6px 13px",
                    borderRadius: 999,
                    boxShadow: "0 5px 14px rgba(255,98,56,.5)",
                    animation: "hm-bubble 2.4s ease-in-out infinite",
                  }}
                >
                  Bạn ở đây ✦
                </div>
                <div
                  style={{
                    position: "relative",
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    background: "var(--neon)",
                    border: "3px solid #fff",
                    display: "grid",
                    placeItems: "center",
                    padding: 6,
                    animation: "hm-pinpulse 2.2s ease-in-out infinite",
                  }}
                >
                  <span style={{ width: "100%", height: "100%" }}>
                    <Luna />
                  </span>
                  <span
                    style={{
                      position: "absolute",
                      top: "100%",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: 0,
                      height: 0,
                      borderLeft: "9px solid transparent",
                      borderRight: "9px solid transparent",
                      borderTop: "13px solid #fff",
                      marginTop: -2,
                    }}
                  />
                </div>
              </>
            ) : (
              <button
                type="button"
                className="hm-node"
                aria-label={n.aria}
                disabled={n.locked}
                style={{
                  width: n.size,
                  height: n.size,
                  borderRadius: n.radius,
                  background: n.bg,
                  border: n.borderCss,
                  display: "grid",
                  placeItems: "center",
                  fontSize: n.iconSize,
                  color: n.iconColor,
                  cursor: n.cursor,
                  boxShadow: n.shadow,
                  padding: 0,
                  transition: "transform .12s",
                }}
              >
                {n.icon}
              </button>
            )}

            <div
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: "50%",
                transform: "translateX(-50%)",
                whiteSpace: "nowrap",
                fontSize: 11.5,
                fontWeight: 600,
                color: n.labelColor,
                textShadow: "0 1px 4px rgba(0,0,0,.7)",
              }}
            >
              {n.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ===== Right rail (driven by GET /home) =====
function RightRail({ home }: { home: HomePayload }) {
  const card: CSSProperties = {
    border: "1px solid var(--border)",
    borderRadius: 18,
    background: "var(--surface)",
    padding: "16px 18px",
  };
  const { stats, daily_goal, quests_today, next_lesson, companion, profile } = home;
  const xpDenom = stats.xp_into_level + stats.xp_to_next;
  const xpPct = xpDenom > 0 ? Math.round((stats.xp_into_level / xpDenom) * 100) : 0;
  const goalPct = daily_goal.target_min > 0 ? Math.min(100, Math.round((daily_goal.progress_min / daily_goal.target_min) * 100)) : 0;
  const questsDone = quests_today.filter((q) => q.completed).length;

  return (
    <aside
      style={{
        position: "sticky",
        top: 0,
        maxHeight: "100vh",
        overflow: "auto",
        flex: "none",
        width: 360,
        padding: "24px 22px",
        borderLeft: "1px solid var(--border)",
        background: "rgba(18,12,40,.55)",
        backdropFilter: "blur(8px)",
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <span
          style={{
            position: "relative",
            flex: "none",
            width: 46,
            height: 46,
            borderRadius: 13,
            background: "linear-gradient(160deg,rgba(140,111,234,.42),rgba(224,82,156,.26))",
            border: "1px solid var(--border-2)",
            padding: 5,
            animation: "hm-bob 5s ease-in-out infinite",
          }}
        >
          <Luna />
        </span>
        <div>
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>Chào mừng trở lại,</div>
          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>
            {companion.greeting}
          </div>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 4 }}>
          Điểm TOEIC dự kiến
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 14 }}>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 34, color: "#fff", letterSpacing: "-.01em" }}>{profile.current_band || "—"}</span>
          {profile.level_label && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>{profile.level_label}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "var(--text)" }}>
            <span style={{ color: "var(--brand)" }}>◆</span>Level {stats.level}
          </span>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text-faint)" }}>{stats.xp_into_level} / {xpDenom} XP</span>
        </div>
        <div style={{ height: 9, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${xpPct}%`, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.4)" }} />
        </div>
      </div>

      {next_lesson && (
        <button
          type="button"
          className="hm-cta"
          style={{
            height: 60,
            border: "none",
            borderRadius: 18,
            cursor: "pointer",
            background: "var(--neon)",
            display: "flex",
            alignItems: "center",
            gap: 13,
            padding: "0 16px 0 8px",
            textAlign: "left",
            boxShadow: "0 9px 26px rgba(255,98,56,.32),0 6px 0 rgba(0,0,0,.28)",
          }}
        >
          <span style={{ flex: "none", width: 44, height: 44, borderRadius: 13, background: "rgba(26,16,48,.18)", display: "grid", placeItems: "center", fontSize: 22 }}>
            ▶️
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 17, color: "#1a1030", lineHeight: 1.15 }}>
              Học tiếp
            </span>
            <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "rgba(26,16,48,.7)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {next_lesson.chapter} · {next_lesson.title}
            </span>
          </span>
          <span style={{ flex: "none", fontSize: 20, color: "#1a1030" }}>→</span>
        </button>
      )}

      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>
            <span style={{ fontSize: 16 }}>⚔️</span>Nhiệm vụ hôm nay
          </span>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text-faint)" }}>{questsDone}/{quests_today.length}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {quests_today.map((q, i) => {
            const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <span style={{ flex: "none", width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", fontSize: 16, background: q.completed ? "rgba(52,214,160,.14)" : "var(--surface-2)", border: "1px solid var(--border)" }}>
                  {q.completed ? "✅" : "🎯"}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: q.completed ? "var(--text-faint)" : "var(--text)" }}>{q.title}</span>
                    <span style={{ fontFamily: "var(--font-numeric)", fontSize: 11, fontWeight: 600, color: "var(--gold)" }}>+{q.reward_xp}</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, borderRadius: 999, background: q.completed ? "var(--success)" : "var(--neon)" }} />
                  </div>
                </div>
                {q.completed ? (
                  <span style={{ flex: "none", width: 22, height: 22, borderRadius: "50%", background: "var(--success)", color: "#0c1f18", fontWeight: 800, fontSize: 12, display: "grid", placeItems: "center" }}>
                    ✓
                  </span>
                ) : (
                  <span style={{ flex: "none", fontFamily: "var(--font-numeric)", fontSize: 11, fontWeight: 600, color: "var(--text-faint)" }}>{q.progress}/{q.target}</span>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 14, paddingTop: 13, borderTop: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>🎯 Mục tiêu ngày</span>
            <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text)" }}>{daily_goal.progress_min}/{daily_goal.target_min} phút</span>
          </div>
          <div style={{ height: 9, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${goalPct}%`, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.4)" }} />
          </div>
        </div>
      </div>
    </aside>
  );
}

// Flatten the journey's chapters → nodes (in order) into per-slot overrides
// for the hand-authored map layout.
function overridesFrom(journey: JourneyMap | null): NodeOverride[] | undefined {
  if (!journey) return undefined;
  const flat: NodeOverride[] = [];
  for (const ch of journey.chapters) {
    for (const n of ch.nodes) flat.push({ status: n.status, stars: n.stars });
  }
  return flat;
}

// The chapter containing the current node (for the header subtitle + progress).
function currentChapter(journey: JourneyMap | null) {
  if (!journey) return null;
  return (
    journey.chapters.find((ch) => ch.nodes.some((n) => n.is_current)) ?? journey.chapters[0] ?? null
  );
}

export function HomeJourney() {
  const router = useRouter();
  const [tab, setTab] = useState<NavId>("learn");
  const [home, setHome] = useState<HomePayload | null>(null);
  const [journey, setJourney] = useState<JourneyMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const currentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [h, j] = await Promise.all([getHome(), getJourney()]);
        if (!alive) return;
        setHome(h);
        setJourney(j);
      } catch (e) {
        if (!alive) return;
        // Not onboarded yet → send them through setup.
        if (e instanceof ApiError && e.code === "onboarding_required") {
          router.replace("/onboarding");
          return;
        }
        setError(e instanceof ApiError ? e.message : "Không tải được trang chủ.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [router]);

  const data = useMemo(() => buildJourney(overridesFrom(journey)), [journey]);

  // Center the "you are here" node in the viewport once data is rendered.
  useEffect(() => {
    if (!home) return;
    const t = setTimeout(() => {
      const el = currentRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const target = window.scrollY + r.top - window.innerHeight * 0.55 + r.height / 2;
      window.scrollTo(0, Math.max(0, target));
    }, 140);
    return () => clearTimeout(t);
  }, [home]);

  if (loading) {
    return (
      <div className="hm" style={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: "#120E26", color: "var(--text-muted)", fontFamily: "var(--font-body)" }}>
        <span style={{ width: 26, height: 26, borderRadius: "50%", border: "3px solid rgba(255,255,255,.2)", borderTopColor: "var(--brand)", animation: "hm-bob 1s linear infinite" }} />
      </div>
    );
  }

  if (error || !home) {
    return (
      <div className="hm" style={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: "#120E26", color: "var(--text-muted)", fontFamily: "var(--font-body)", padding: 24, textAlign: "center" }}>
        <div>
          <p style={{ marginBottom: 14 }}>{error || "Không tải được trang chủ."}</p>
          <button type="button" onClick={() => location.reload()} className="hm-cta" style={{ height: 46, padding: "0 22px", border: "none", borderRadius: 12, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, color: "#1a1030", background: "var(--neon)" }}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const chapter = currentChapter(journey);
  const streak = home.stats.streak;

  return (
    <div
      className="hm"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "flex-start",
        backgroundColor: "#120E26",
        backgroundImage:
          "radial-gradient(900px 600px at 78% -8%,rgba(111,79,227,.22),transparent 60%),radial-gradient(700px 560px at 6% 110%,rgba(224,82,156,.08),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
        backgroundSize: "auto,auto,44px 44px,44px 44px",
        color: "var(--text-muted)",
        fontFamily: "var(--font-body)",
      }}
    >
      <Sidebar tab={tab} setTab={setTab} companionName={home.companion.name} />

      <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 10,
            flex: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "20px 28px",
            borderBottom: "1px solid var(--border)",
            background: "rgba(18,12,40,.82)",
            backdropFilter: "blur(10px)",
          }}
        >
          <div>
            <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-.02em", margin: "0 0 2px" }}>
              Bản đồ hành trình
            </h1>
            <div style={{ fontSize: 13, color: "var(--text-faint)" }}>
              {chapter ? `${chapter.title} · TOEIC` : "TOEIC"}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {chapter && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 38, padding: "0 14px", border: "1px solid var(--border)", borderRadius: 999, background: "var(--surface)", fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>
                Tiến độ chương <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, color: "var(--text)" }}>{chapter.chapter_progress}</span>
              </span>
            )}
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", border: "1px solid rgba(255,122,26,.35)", borderRadius: 999, background: "rgba(255,122,26,.12)" }}>
              <span style={{ fontSize: 15, animation: "hm-flame 1.6s ease-in-out infinite" }}>🔥</span>
              <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 15, color: "#FFB020" }}>{streak}</span>
            </span>
          </div>
        </div>

        <JourneyMap data={data} currentRef={currentRef} />
      </main>

      <RightRail home={home} />
    </div>
  );
}
