"use client";

import { CSSProperties, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { PixelSprite } from "@/components/PixelSprite";
import { BottomNav, Sidebar } from "@/components/Sidebar";
import { ApiError, getProgress, type AccuracyPoint, type ProgressPayload } from "@/lib/api";
import { Icon, type LucideIcon } from "@/lib/icons";

/* Day-range options for the accuracy series. */
const RANGES = [7, 14, 30];

/* Badge code -> Lucide glyph (the DB stores emoji, but the app is emoji-free).
   Unknown codes fall back to a generic badge icon. */
const BADGE_ICONS: Record<string, LucideIcon> = {
  first_lesson: Icon.Learn,
  streak_7: Icon.Streak,
  xp_1000: Icon.Xp,
};
const badgeIcon = (code: string): LucideIcon => BADGE_ICONS[code] ?? Icon.Badge;

const SKILL_ICONS: Record<string, LucideIcon> = {
  reading: Icon.Reading,
  listening: Icon.Listening,
  grammar: Icon.Brain,
  speaking: Icon.Speaking,
  writing: Icon.Writing,
};

// Ring accent + glow per skill (reading cyan, listening brand, grammar gold).
const SKILL_RING: Record<string, { color: string; glow: string }> = {
  reading: { color: "#34D6E0", glow: "rgba(52,214,224,.5)" },
  listening: { color: "#8C6FEA", glow: "rgba(140,111,234,.5)" },
  grammar: { color: "#FFD75E", glow: "rgba(255,215,94,.5)" },
};

/* ── chart geometry ────────────────────────────────────────────────────────
   Plots the daily accuracy series (0–100). Null points (skill not practised
   that day) are skipped; the line bridges the gap between the points that do
   exist, so a sparse series still reads as a trend. */
type Pt = { x: number; y: number };

function smooth(pts: Pt[]): string {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const mx = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
    d += ` C ${mx} ${pts[i - 1].y.toFixed(1)} ${mx} ${pts[i].y.toFixed(1)} ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return d;
}

function buildChart(points: AccuracyPoint[]) {
  const n = points.length;
  const padL = 46, padR = 16, padT = 18, plotW = 560 - padL - padR, plotH = 250 - padT - 44;
  const ymin = 0, ymax = 100;
  const xFor = (i: number) => padL + (n <= 1 ? plotW / 2 : i * (plotW / (n - 1)));
  const yFor = (v: number) => padT + (1 - (v - ymin) / (ymax - ymin)) * plotH;

  const collect = (pick: (p: AccuracyPoint) => number | null): Pt[] => {
    const out: Pt[] = [];
    points.forEach((p, i) => {
      const v = pick(p);
      if (v != null) out.push({ x: xFor(i), y: yFor(v) });
    });
    return out;
  };
  const ptsR = collect((p) => p.reading);
  const ptsL = collect((p) => p.listening);

  const gridLines = [100, 75, 50, 25, 0].map((v) => {
    const y = yFor(v);
    return { y: y.toFixed(1), ty: (y + 3.5).toFixed(1), label: String(v) };
  });

  const step = n > 10 ? Math.ceil(n / 8) : 1;
  const xLabels: { x: string; label: string }[] = [];
  for (let i = 0; i < n; i++) {
    if (i % step === 0 || i === n - 1) {
      const d = points[i].date.slice(5); // MM-DD
      xLabels.push({ x: xFor(i).toFixed(1), label: `${Number(d.slice(3))}/${Number(d.slice(0, 2))}` });
    }
  }

  const last = (pts: Pt[]) => (pts.length ? { x: pts[pts.length - 1].x.toFixed(1), y: pts[pts.length - 1].y.toFixed(1) } : null);
  return {
    lineR: smooth(ptsR), lineL: smooth(ptsL),
    lastR: last(ptsR), lastL: last(ptsL),
    gridLines, xLabels,
    hasR: ptsR.length > 0, hasL: ptsL.length > 0,
  };
}

const accColor = (a: number) => (a >= 80 ? "var(--success)" : a >= 65 ? "#FFD75E" : "var(--accent)");

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Progress() {
  const t = useTranslations("progress");
  const locale = useLocale();
  const router = useRouter();
  const [range, setRange] = useState(14);
  const [data, setData] = useState<ProgressPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      try {
        const d = await getProgress(range);
        if (alive) {
          setData(d);
          setError("");
        }
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.code === "onboarding_required") {
          router.replace("/onboarding");
          return;
        }
        setError(e instanceof ApiError ? e.message : t("loadError"));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [router, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const chart = useMemo(() => (data ? buildChart(data.accuracy) : null), [data]);

  if (loading && !data) {
    return (
      <div className="pg" style={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: "#120E26", color: "var(--text-muted)", fontFamily: "var(--font-body)" }}>
        <span style={{ width: 26, height: 26, borderRadius: "50%", border: "3px solid rgba(255,255,255,.2)", borderTopColor: "var(--brand)", animation: "pg-bob 1s linear infinite" }} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="pg" style={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: "#120E26", color: "var(--text-muted)", fontFamily: "var(--font-body)", padding: 24, textAlign: "center" }}>
        <div>
          <p style={{ marginBottom: 14 }}>{error || t("loadError")}</p>
          <button type="button" onClick={() => location.reload()} style={{ height: 46, padding: "0 22px", border: "none", borderRadius: 12, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, color: "#1a1030", background: "var(--neon)" }}>
            {t("retry")}
          </button>
        </div>
      </div>
    );
  }

  const { overview, skills, sessions, badges } = data;
  const hasActivity = sessions.length > 0;
  const xpDenom = overview.xp_into_level + overview.xp_to_next;
  const xpPct = xpDenom > 0 ? Math.round((overview.xp_into_level / xpDenom) * 100) : 0;
  const earnedCount = badges.filter((b) => b.earned).length;
  const skillLabel = (code: string) =>
    code === "reading" ? t("skillReading") : code === "listening" ? t("skillListening") : code === "grammar" ? t("skillGrammar") : code;

  const card: CSSProperties = { border: "1px solid var(--border)", borderRadius: 18, background: "var(--surface)", padding: "18px 20px" };
  const panel: CSSProperties = { border: "1px solid var(--border)", borderRadius: 20, background: "var(--surface)", padding: "20px 22px" };
  const panelTitle: CSSProperties = { fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" };
  const cardLabel: CSSProperties = { fontSize: 12, fontWeight: 600, color: "var(--text-faint)" };
  const bigNum: CSSProperties = { fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 30, color: "#fff" };

  return (
    <div
      className="pg app-shell"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "flex-start",
        backgroundColor: "#120E26",
        backgroundImage:
          "radial-gradient(900px 600px at 78% -8%,rgba(111,79,227,.2),transparent 60%),radial-gradient(700px 560px at 6% 110%,rgba(224,82,156,.07),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
        backgroundSize: "auto,auto,44px 44px,44px 44px",
        color: "var(--text-muted)",
        fontFamily: "var(--font-body)",
      }}
    >
      <Sidebar active="progress" />

      <main className="app-main" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {/* header */}
        <div
          className="app-head"
          style={{
            position: "sticky",
            top: 0,
            zIndex: 10,
            flex: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "20px 32px",
            borderBottom: "1px solid var(--border)",
            background: "rgba(18,12,40,.82)",
            backdropFilter: "blur(10px)",
          }}
        >
          <div>
            <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 23, color: "#fff", letterSpacing: "-.02em", margin: "0 0 2px" }}>
              {t("title")}
            </h1>
            <div style={{ fontSize: 13, color: "var(--text-faint)" }}>{t("subtitleShort")}</div>
          </div>
          <div role="tablist" aria-label={t("rangeAria")} style={{ display: "flex", gap: 4, padding: 4, background: "rgba(255,255,255,.04)", border: "1px solid var(--border)", borderRadius: 12 }}>
            {RANGES.map((r) => {
              const on = range === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setRange(r)}
                  style={{
                    height: 34,
                    padding: "0 14px",
                    border: "none",
                    borderRadius: 9,
                    cursor: "pointer",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    fontWeight: 600,
                    background: on ? "rgba(255,255,255,.1)" : "transparent",
                    color: on ? "#fff" : "var(--text-muted)",
                    boxShadow: on ? "0 2px 8px rgba(0,0,0,.3)" : "none",
                    transition: "all .15s",
                  }}
                >
                  {t("rangeDays", { days: r })}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ padding: "26px 32px 60px", display: "flex", flexDirection: "column", gap: 22, maxWidth: 1180, width: "100%" }}>
          {/* OVERVIEW CARDS */}
          <div className="pg-overview" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }}>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={cardLabel}>{t("cardEstimatedScore")}</span>
                <span style={{ width: 32, height: 32, borderRadius: 10, display: "grid", placeItems: "center", background: "rgba(255,98,56,.14)", color: "var(--accent)" }}><Icon.Score size={17} strokeWidth={2.25} aria-hidden /></span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                <span style={bigNum}>{overview.band || "—"}</span>
                {overview.level_label && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>{overview.level_label}</span>}
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-faint)", fontWeight: 600 }}>{t("lessonsDoneLabel", { n: overview.lessons_done })}</div>
            </div>

            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={cardLabel}>{t("cardLevelXp")}</span>
                <span style={{ width: 32, height: 32, borderRadius: 10, display: "grid", placeItems: "center", background: "rgba(140,111,234,.16)", color: "var(--brand)" }}><Icon.Level size={17} strokeWidth={2.25} aria-hidden /></span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 7, marginBottom: 9 }}>
                <span style={bigNum}>{t("levelPrefix")} {overview.level}</span>
                <span style={{ fontFamily: "var(--font-numeric)", fontSize: 12, color: "var(--text-faint)" }}>{overview.xp_into_level}/{xpDenom}</span>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${xpPct}%`, borderRadius: 999, background: "var(--neon)" }} />
              </div>
            </div>

            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={cardLabel}>{t("cardCurrentStreak")}</span>
                <span style={{ width: 32, height: 32, borderRadius: 10, display: "grid", placeItems: "center", background: "rgba(255,122,26,.14)", animation: "pg-flame 1.6s ease-in-out infinite", color: "#FF7A1A" }}><Icon.Streak size={17} strokeWidth={2.25} aria-hidden /></span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                <span style={bigNum}>{overview.streak}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>{t("days")}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-faint)" }}>{t("streakRecord", { days: overview.longest_streak })}</div>
            </div>

            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={cardLabel}>{t("cardAvgAccuracy")}</span>
                <span style={{ width: 32, height: 32, borderRadius: 10, display: "grid", placeItems: "center", background: "rgba(52,214,160,.14)", color: "var(--success)" }}><Icon.Check size={17} strokeWidth={2.5} aria-hidden /></span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                <span style={bigNum}>{Math.round(overview.overall_accuracy)}%</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-faint)", fontWeight: 600 }}>{t("totalTimeLabel", { min: overview.total_time_min })}</div>
            </div>
          </div>

          {!hasActivity ? (
            /* EMPTY STATE — new user with no graded attempts yet. */
            <div style={{ ...panel, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "48px 22px", gap: 6 }}>
              <span style={{ width: 76, height: 76, borderRadius: 20, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 8, marginBottom: 10 }}>
                <PixelSprite name="luna" ariaLabel="Luna" />
              </span>
              <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 20, color: "#fff" }}>{t("emptyTitle")}</div>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: 380, margin: "0 0 12px" }}>{t("emptyBody")}</p>
              <button type="button" onClick={() => router.push("/home")} style={{ height: 48, padding: "0 26px", border: "none", borderRadius: 13, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "#1a1030", background: "var(--neon)", display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Icon.Learn size={18} aria-hidden /> {t("emptyCta")}
              </button>
            </div>
          ) : (
            <>
              {/* CHART + SKILL COMPARE */}
              <div className="pg-split" style={{ display: "grid", gridTemplateColumns: "1.55fr 1fr", gap: 18 }}>
                <div style={panel}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <div>
                      <div style={panelTitle}>{t("chartTitle")}</div>
                      <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{t("chartSubtitleDaily")}</div>
                    </div>
                    <div style={{ display: "flex", gap: 14 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>
                        <span style={{ width: 11, height: 11, borderRadius: 3, background: "var(--cyan)" }} />{t("legendReading")}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>
                        <span style={{ width: 11, height: 11, borderRadius: 3, background: "var(--brand)" }} />{t("legendListening")}
                      </span>
                    </div>
                  </div>
                  <svg viewBox="0 0 560 250" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label={t("chartAria")}>
                    {chart?.gridLines.map((g, i) => (
                      <g key={i}>
                        <line x1="46" y1={g.y} x2="544" y2={g.y} stroke="rgba(255,255,255,.07)" strokeWidth="1" />
                        <text x="38" y={g.ty} textAnchor="end" fontFamily="Space Grotesk,monospace" fontSize="11" fill="#726C92">{g.label}</text>
                      </g>
                    ))}
                    {chart?.hasL && <path d={chart.lineL} fill="none" stroke="#8C6FEA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                    {chart?.hasR && <path d={chart.lineR} fill="none" stroke="#34D6E0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                    {chart?.lastR && <circle cx={chart.lastR.x} cy={chart.lastR.y} r="5" fill="#34D6E0" stroke="#0C0A1A" strokeWidth="2.5" />}
                    {chart?.lastL && <circle cx={chart.lastL.x} cy={chart.lastL.y} r="5" fill="#8C6FEA" stroke="#0C0A1A" strokeWidth="2.5" />}
                    {chart?.xLabels.map((xl, i) => (
                      <text key={i} x={xl.x} y="242" textAnchor="middle" fontFamily="Be Vietnam Pro,sans-serif" fontSize="11" fill="#726C92">{xl.label}</text>
                    ))}
                  </svg>
                </div>

                <div style={{ ...panel, display: "flex", flexDirection: "column" }}>
                  <div style={{ ...panelTitle, marginBottom: 2 }}>{t("readVsListen")}</div>
                  <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginBottom: 18 }}>{t("currentAccuracy")}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-around", gap: 12, marginBottom: 18 }}>
                    {skills.filter((s) => s.skill === "reading" || s.skill === "listening" || s.skill === "grammar").map((sk) => {
                      const SkIcon = SKILL_ICONS[sk.skill] ?? Icon.Reading;
                      const ring = SKILL_RING[sk.skill] ?? SKILL_RING.reading;
                      const color = ring.color;
                      const glow = ring.glow;
                      const circ = 2 * Math.PI * 46;
                      const offset = circ * (1 - sk.avg_accuracy / 100);
                      return (
                        <div key={sk.skill} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                          <div style={{ position: "relative", width: 92, height: 92 }}>
                            <svg viewBox="0 0 108 108" style={{ width: 92, height: 92, transform: "rotate(-90deg)" }}>
                              <circle cx="54" cy="54" r="46" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="11" />
                              <circle cx="54" cy="54" r="46" fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" strokeDasharray={circ.toFixed(1)} strokeDashoffset={offset.toFixed(1)} style={{ filter: `drop-shadow(0 0 6px ${glow})` }} />
                            </svg>
                            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                              <SkIcon size={20} aria-hidden />
                              <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 18, color: "#fff", lineHeight: 1.1 }}>{Math.round(sk.avg_accuracy)}%</span>
                            </div>
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{skillLabel(sk.skill)}</span>
                          <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{t("skillAttempts", { n: sk.attempts })}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ marginTop: "auto", display: "flex", gap: 10, padding: "13px 14px", border: "1px solid rgba(140,111,234,.28)", borderRadius: 14, background: "rgba(140,111,234,.08)" }}>
                    <span style={{ flex: "none", width: 34, height: 34, borderRadius: 10, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 4 }}>
                      <PixelSprite name="luna" ariaLabel="Luna" />
                    </span>
                    <div style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--text-muted)" }}>{t("lunaTipGeneric")}</div>
                  </div>
                </div>
              </div>

              {/* BADGES */}
              <div style={panel}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
                  <div>
                    <div style={panelTitle}>{t("trophiesTitle")}</div>
                    <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{t("trophiesSubtitle")}</div>
                  </div>
                  <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--gold)", background: "rgba(255,215,94,.12)", border: "1px solid rgba(255,215,94,.3)", padding: "5px 12px", borderRadius: 999 }}>
                    {t("trophiesUnlocked", { unlocked: earnedCount, total: badges.length })}
                  </span>
                </div>
                <div className="pg-badges" style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 14 }}>
                  {badges.map((b) => {
                    const u = b.earned;
                    const BIcon = badgeIcon(b.code);
                    const pct = b.progress && b.progress.target > 0 ? Math.round((b.progress.current / b.progress.target) * 100) : 0;
                    return (
                      <div key={b.code} title={b.description} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 9, padding: "16px 8px", border: `1px solid ${u ? "rgba(255,215,94,.28)" : "var(--border)"}`, borderRadius: 16, background: u ? "rgba(255,215,94,.06)" : "rgba(255,255,255,.02)" }}>
                        <div
                          style={{
                            position: "relative",
                            width: 60,
                            height: 60,
                            borderRadius: "50%",
                            display: "grid",
                            placeItems: "center",
                            background: u ? "radial-gradient(circle at 38% 30%,#FFE9A8,#FFB020 60%,#E07A12)" : "rgba(255,255,255,.05)",
                            border: `2px solid ${u ? "#FFD75E" : "var(--border-2)"}`,
                            overflow: "hidden",
                            filter: u ? "none" : "grayscale(1) brightness(.6) opacity(.55)",
                            color: u ? "#5A3B00" : "var(--text-faint)",
                          }}
                        >
                          <BIcon size={26} aria-hidden />
                          {u && <span style={{ position: "absolute", top: 0, left: 0, width: "40%", height: "160%", background: "linear-gradient(90deg,transparent,rgba(255,255,255,.6),transparent)", animation: "pg-shine 3.4s ease-in-out infinite" }} />}
                          {!u && <span style={{ position: "absolute", right: -3, bottom: -3, width: 22, height: 22, borderRadius: "50%", background: "#1c1633", border: "1.5px solid var(--border-2)", display: "grid", placeItems: "center", filter: "none", color: "var(--text-faint)" }}><Icon.Lock size={11} aria-hidden /></span>}
                        </div>
                        <div style={{ textAlign: "center", fontSize: 12, fontWeight: 600, color: u ? "var(--text)" : "var(--text-faint)", lineHeight: 1.25 }}>{b.title}</div>
                        {!u && b.progress && (
                          <div style={{ width: "100%", marginTop: 2 }}>
                            <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                              <div style={{ height: "100%", width: `${pct}%`, borderRadius: 999, background: "var(--brand)" }} />
                            </div>
                            <div style={{ textAlign: "center", fontSize: 10.5, color: "var(--text-faint)", marginTop: 4, fontFamily: "var(--font-numeric)" }}>{b.progress.current}/{b.progress.target}</div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* RECENT SESSIONS */}
              <div style={panel}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={panelTitle}>{t("recentSessions")}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {sessions.map((s, i) => {
                    const SessIcon = SKILL_ICONS[s.skill] ?? Icon.Exercise;
                    const acc = s.total > 0 ? Math.round((s.correct / s.total) * 100) : Math.round(s.score);
                    return (
                      <div key={s.attempt_id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 0", borderTop: `1px solid ${i === 0 ? "transparent" : "var(--border)"}` }}>
                        <span style={{ flex: "none", width: 42, height: 42, borderRadius: 12, display: "grid", placeItems: "center", background: s.skill === "reading" ? "rgba(52,214,224,.14)" : "rgba(140,111,234,.16)", border: "1px solid var(--border)" }}><SessIcon size={19} aria-hidden /></span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.node_title || skillLabel(s.skill)}</div>
                          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>{skillLabel(s.skill)} · {new Date(s.date).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>
                        </div>
                        <div style={{ flex: "none", display: "flex", gap: 1 }}>
                          {[0, 1, 2].map((k) => (
                            <span key={k} style={{ display: "inline-flex", color: k < s.stars ? "#FFD75E" : "rgba(255,255,255,.18)" }}><Icon.Star size={13} fill="currentColor" aria-hidden /></span>
                          ))}
                        </div>
                        <div style={{ flex: "none", width: 70, textAlign: "right" }}>
                          <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 15, color: accColor(acc) }}>{acc}%</div>
                          <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{t("accuracyLabel")}</div>
                        </div>
                        <div style={{ flex: "none", width: 60, textAlign: "right", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 14, color: "var(--text-muted)" }}>{fmtDuration(s.duration_sec)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      <BottomNav active="progress" />
    </div>
  );
}
