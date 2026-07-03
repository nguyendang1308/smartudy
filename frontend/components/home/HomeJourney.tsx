"use client";

import { CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PixelSprite } from "@/components/PixelSprite";
import { BottomNav, Sidebar } from "@/components/Sidebar";
import {
  chapterAccent,
  layoutJourney,
  pickCols,
  type LaidChapter,
  type PositionedNode,
} from "@/lib/journeyLayout";
import { ApiError, getHome, getJourney, type HomePayload, type JourneyMap } from "@/lib/api";
import { Icon, type LucideIcon } from "@/lib/icons";

function Luna() {
  return <PixelSprite name="luna" ariaLabel="Luna" />;
}

// Per-quest-type icon so the daily quests don't all share one glyph.
function questIcon(code: string) {
  if (code.startsWith("daily_lessons")) return Icon.Reading;
  if (code.startsWith("daily_xp")) return Icon.Xp;
  return Icon.Goal;
}

// Quest titles + greeting come from the backend in Vietnamese only; re-derive
// them on the client from the quest code / streak so they follow the UI locale
// (otherwise the panel shows mixed VI/EN). Falls back to the backend string.
type TFn = ReturnType<typeof useTranslations>;
function questLabel(code: string, target: number, t: TFn): string | null {
  if (code.startsWith("daily_lessons")) return t("quests.lessons", { count: target });
  if (code.startsWith("daily_xp")) return t("quests.xp", { xp: target });
  if (code.startsWith("daily_streak")) return t("quests.streak");
  return null;
}
function greetingText(streak: number, t: TFn): string {
  if (streak <= 0) return t("greeting.start");
  if (streak === 1) return t("greeting.day1");
  return t("greeting.streak", { streak });
}

// ---------------------------------------------------------------------------
// Node visuals (icon per type). Lesson nodes branch on `skill` (reading →
// book-open, listening → headphones); non-lesson nodes use their type glyph.
// ---------------------------------------------------------------------------
function lessonSkillIcon(skill: string): LucideIcon {
  if (skill === "listening") return Icon.Listening;
  if (skill === "grammar") return Icon.Brain;
  return Icon.Reading;
}
function nodeIcon(type: string, status: string, skill: string): LucideIcon {
  if (type === "boss") return Icon.Boss;
  if (type === "reward") return Icon.Reward;
  if (type === "checkpoint") return Icon.Exercise;
  // lesson: locked shows a padlock; otherwise the skill icon (the star row below
  // already signals "done", so done lessons keep their reading/listening glyph).
  if (status === "locked") return Icon.Lock;
  return lessonSkillIcon(skill);
}

const ariaKindKey = (type: string) =>
  type === "boss" ? "ariaKind.boss" : type === "reward" ? "ariaKind.reward" : type === "checkpoint" ? "ariaKind.checkpoint" : "ariaKind.lesson";

// ===== A single journey node (button / current marker) =====
function JourneyNode({
  p,
  accent,
  currentRef,
  onSelect,
}: {
  p: PositionedNode;
  accent: string;
  currentRef: React.RefObject<HTMLDivElement>;
  onSelect: (nodeId: string) => void;
}) {
  const t = useTranslations("journey");
  const { node, x, y } = p;
  const { type, status, stars, title, node_id, is_current, skill } = node;
  const locked = status === "locked";
  const done = status === "done";
  const size = type === "boss" ? 56 : type === "reward" || type === "checkpoint" ? 50 : 46;
  const radius = type === "lesson" ? "50%" : "16px";
  const NodeIcon = nodeIcon(type, status, skill);

  const stateKey = done ? "ariaState.done" : locked ? "ariaState.locked" : "ariaState.current";
  const aria = t("nodeAria", { kind: t(ariaKindKey(type)), name: title, state: t(stateKey) });

  // Colours per state, tinted by the chapter accent.
  let bg = "rgba(13,9,28,.85)";
  let border = "2px solid rgba(255,255,255,.32)";
  let iconColor = "rgba(238,234,251,.62)";
  let shadow = "0 4px 12px rgba(0,0,0,.55)";
  if (done) {
    bg = `linear-gradient(160deg,${accent},rgba(255,255,255,.2))`;
    border = "3px solid rgba(255,255,255,.9)";
    iconColor = "#0c1f18";
    shadow = `0 5px 16px ${accent}66`;
  } else if (!locked && !is_current) {
    // unlocked & actionable (active but not the current marker, or a done-review)
    bg = `linear-gradient(160deg,${accent}cc,rgba(255,255,255,.14))`;
    border = "3px solid rgba(255,255,255,.9)";
    iconColor = "#fff";
    shadow = `0 5px 16px ${accent}55`;
  }

  const wrapStyle: CSSProperties = {
    position: "absolute",
    left: x,
    top: y,
    transform: "translate(-50%,-50%)",
    width: size,
    height: size,
    zIndex: Math.round(y),
  };

  // The current node renders the companion marker + "you are here" bubble.
  if (is_current) {
    return (
      <div ref={currentRef} data-cur="yes" style={wrapStyle}>
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 15px)",
            left: "50%",
            transform: "translateX(-50%)",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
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
          {t("youAreHere")} <Icon.Sparkle size={12} aria-hidden style={{ flex: "none" }} />
        </div>
        <button
          type="button"
          className="hm-node"
          aria-label={aria}
          onClick={() => node_id && onSelect(node_id)}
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
            cursor: "pointer",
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
        </button>
        <div style={labelStyle(true, "var(--text)")}>{title}</div>
      </div>
    );
  }

  return (
    <div style={wrapStyle}>
      {done && type === "lesson" && stars != null && (
        <div style={{ position: "absolute", bottom: "calc(100% + 6px)", left: "50%", transform: "translateX(-50%)", display: "flex", gap: 2 }}>
          {[0, 1, 2].map((k) => {
            const on = k < (stars ?? 0);
            return (
              <span key={k} style={{ display: "inline-flex", lineHeight: 1, color: on ? "#FFD75E" : "rgba(255,255,255,.22)", filter: on ? "drop-shadow(0 0 4px rgba(255,215,94,.7))" : "none", animation: "hm-starpop .4s ease-out both" }}>
                <Icon.Star size={14} fill="currentColor" aria-hidden />
              </span>
            );
          })}
        </div>
      )}
      <button
        type="button"
        className="hm-node"
        aria-label={aria}
        title={locked ? t("lockedHint") : undefined}
        disabled={locked}
        onClick={() => { if (!locked && node_id) onSelect(node_id); }}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: bg,
          border,
          display: "grid",
          placeItems: "center",
          color: iconColor,
          cursor: locked ? "not-allowed" : "pointer",
          boxShadow: shadow,
          padding: 0,
          transition: "transform .12s",
        }}
      >
        <NodeIcon size={type === "boss" ? 26 : locked ? 18 : 22} aria-hidden />
      </button>
      <div style={labelStyle(false, locked ? "var(--text-faint)" : done ? "var(--text)" : "var(--text-muted)")}>
        {locked ? "" : title}
      </div>
    </div>
  );
}

function labelStyle(isCurrent: boolean, color: string): CSSProperties {
  return {
    position: "absolute",
    top: isCurrent ? "calc(100% + 17px)" : "calc(100% + 6px)",
    left: "50%",
    transform: "translateX(-50%)",
    maxWidth: 118,
    textAlign: "center",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    fontSize: 11.5,
    fontWeight: 600,
    color,
    textShadow: "0 1px 4px rgba(0,0,0,.7)",
  };
}

// ===== One chapter cluster (header + zone panel + serpentine path + nodes) =====
function JourneyChapterView({
  laid,
  currentRef,
  onSelect,
}: {
  laid: LaidChapter;
  currentRef: React.RefObject<HTMLDivElement>;
  onSelect: (nodeId: string) => void;
}) {
  const { chapter, nodes, segments, width, height } = laid;
  const accent = chapterAccent(chapter.order);

  return (
    <section style={{ marginBottom: 26 }}>
      {/* chapter header */}
      <div style={{ width, margin: "0 auto 12px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ flex: "none", width: 8, height: 8, borderRadius: "50%", background: accent, boxShadow: `0 0 8px ${accent}` }} />
        <span style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 16, color: "var(--text)" }}>{chapter.title}</span>
        {chapter.level_range && (
          <span style={{ fontFamily: "var(--font-numeric)", fontSize: 11, fontWeight: 700, color: accent, background: `${accent}1f`, border: `1px solid ${accent}44`, padding: "2px 8px", borderRadius: 999 }}>{chapter.level_range}</span>
        )}
        <span style={{ marginLeft: "auto", fontFamily: "var(--font-numeric)", fontSize: 12, fontWeight: 700, color: "var(--text-muted)" }}>{chapter.chapter_progress}</span>
      </div>

      {/* zone panel */}
      <div
        style={{
          position: "relative",
          zIndex: 0,
          width,
          height,
          margin: "0 auto",
          borderRadius: 22,
          border: `1px solid ${accent}33`,
          background: `radial-gradient(120% 90% at 50% 0%, ${accent}1a, transparent 68%), rgba(255,255,255,.02)`,
          overflow: "visible",
        }}
      >
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} aria-hidden="true">
          {segments.map((s, i) =>
            s.done ? (
              <path key={i} d={s.d} fill="none" stroke="rgba(255,215,94,.7)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 12" />
            ) : (
              <path key={i} d={s.d} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 12" />
            ),
          )}
        </svg>
        {nodes.map((p) => (
          <JourneyNode key={p.node.node_id} p={p} accent={accent} currentRef={currentRef} onSelect={onSelect} />
        ))}
      </div>
    </section>
  );
}

// ===== Center: the journey map (data-driven from GET /journey) =====
function JourneyMapView({
  journey,
  currentRef,
  onSelect,
}: {
  journey: JourneyMap | null;
  currentRef: React.RefObject<HTMLDivElement>;
  onSelect: (nodeId: string) => void;
}) {
  const t = useTranslations("journey");
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);

  // Measure the available width so the serpentine layout is responsive.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setBoxW(Math.min(680, Math.max(300, el.clientWidth - 8)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cols = boxW ? pickCols(boxW) : 4;
  const laid = useMemo(
    () => (journey && boxW ? layoutJourney(journey, cols, boxW) : []),
    [journey, cols, boxW],
  );

  const isEmpty = !journey || journey.chapters.every((c) => c.nodes.length === 0);

  return (
    // minWidth:0 + overflow-x:auto keep a wide chapter zone (on a squeezed map
    // area) scrolling inside itself instead of forcing the whole page to scroll.
    <div ref={wrapRef} className="hm-mapwrap" style={{ padding: "22px 24px 70px", minWidth: 0, overflowX: "auto" }}>
      {isEmpty ? (
        <div style={{ width: "min(460px,100%)", margin: "40px auto", textAlign: "center", border: "1px solid var(--border)", borderRadius: 20, background: "var(--surface)", padding: "44px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <span style={{ width: 72, height: 72, borderRadius: 18, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 8, marginBottom: 8 }}>
            <Luna />
          </span>
          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 19, color: "#fff" }}>{t("empty.title")}</div>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--text-muted)", margin: "0 0 12px" }}>{t("empty.body")}</p>
          <button type="button" onClick={() => router.push("/onboarding")} style={{ height: 46, padding: "0 24px", border: "none", borderRadius: 13, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "#1a1030", background: "var(--neon)" }}>
            {t("empty.cta")}
          </button>
        </div>
      ) : (
        laid.map((lc) => (
          <JourneyChapterView key={lc.chapter.unit_id} laid={lc} currentRef={currentRef} onSelect={onSelect} />
        ))
      )}
    </div>
  );
}

// ===== Right rail (driven by GET /home) — unchanged =====
function RightRail({ home, onContinue }: { home: HomePayload; onContinue: (nodeId: string) => void }) {
  const t = useTranslations("home");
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
      className="app-rail"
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
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>{t("welcomeBack")}</div>
          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>
            {greetingText(stats.streak, t)}
          </div>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 4 }}>
          {t("projectedToeic")}
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 14 }}>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 34, color: "#fff", letterSpacing: "-.01em" }}>{profile.current_band || "—"}</span>
          {profile.level_label && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>{profile.level_label}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "var(--text)" }}>
            <span style={{ color: "var(--brand)", display: "inline-flex" }}><Icon.Level size={14} strokeWidth={2.25} aria-hidden /></span>{t("level", { level: stats.level })}
          </span>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text-faint)" }}>{t("xpProgress", { current: stats.xp_into_level, total: xpDenom })}</span>
        </div>
        <div style={{ height: 9, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${xpPct}%`, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.4)" }} />
        </div>
      </div>

      {next_lesson && (
        <button
          type="button"
          className="hm-cta"
          onClick={() => onContinue(next_lesson.node_id)}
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
          <span style={{ flex: "none", width: 44, height: 44, borderRadius: 13, background: "rgba(26,16,48,.18)", display: "grid", placeItems: "center", fontSize: 22, color: "#1a1030" }}>
            <Icon.Play size={22} aria-hidden />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 17, color: "#1a1030", lineHeight: 1.15 }}>
              {t("continueLearning")}
            </span>
            <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "rgba(26,16,48,.7)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {next_lesson.chapter} · {next_lesson.title}
            </span>
          </span>
          <span style={{ flex: "none", fontSize: 20, color: "#1a1030", display: "inline-flex" }}><Icon.Next size={20} aria-hidden /></span>
        </button>
      )}

      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>
            <span style={{ fontSize: 16, display: "inline-flex" }}><Icon.Quests size={16} strokeWidth={2.25} aria-hidden /></span>{t("questsToday")}
          </span>
          <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text-faint)" }}>{questsDone}/{quests_today.length}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {quests_today.map((q, i) => {
            const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0;
            const QIcon = questIcon(q.code);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <span style={{ flex: "none", width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", background: q.completed ? "rgba(52,214,160,.14)" : "var(--surface-2)", border: "1px solid var(--border)", color: q.completed ? "var(--success)" : "var(--text-muted)" }}>
                  {q.completed ? <Icon.Done size={17} strokeWidth={2.25} aria-hidden /> : <QIcon size={17} strokeWidth={2.25} aria-hidden />}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: q.completed ? "var(--text-faint)" : "var(--text)" }}>{questLabel(q.code, q.target, t) ?? q.title}</span>
                    <span style={{ fontFamily: "var(--font-numeric)", fontSize: 11, fontWeight: 600, color: "var(--gold)" }}>+{q.reward_xp}</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, borderRadius: 999, background: q.completed ? "var(--success)" : "var(--neon)" }} />
                  </div>
                </div>
                {q.completed ? (
                  <span style={{ flex: "none", width: 22, height: 22, borderRadius: "50%", background: "var(--success)", color: "#0c1f18", fontWeight: 800, fontSize: 12, display: "grid", placeItems: "center" }}>
                    <Icon.Check size={14} strokeWidth={2.5} aria-hidden />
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
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 6 }}><Icon.Goal size={14} strokeWidth={2.25} aria-hidden /> {t("dailyGoal")}</span>
            <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text)" }}>{t("dailyGoalMinutes", { progress: daily_goal.progress_min, target: daily_goal.target_min })}</span>
          </div>
          <div style={{ height: 9, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${goalPct}%`, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.4)" }} />
          </div>
        </div>
      </div>
    </aside>
  );
}

// The chapter containing the current node (for the header subtitle + progress).
function currentChapter(journey: JourneyMap | null) {
  if (!journey) return null;
  return journey.chapters.find((ch) => ch.nodes.some((n) => n.is_current)) ?? journey.chapters[0] ?? null;
}

export function HomeJourney() {
  const router = useRouter();
  const t = useTranslations("home");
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
        setError(e instanceof ApiError ? e.message : t("loadError"));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [router, t]);

  // Center the "you are here" node in the viewport once data is rendered.
  useEffect(() => {
    if (!home || !journey) return;
    const timer = setTimeout(() => {
      const el = currentRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const target = window.scrollY + r.top - window.innerHeight * 0.55 + r.height / 2;
      window.scrollTo(0, Math.max(0, target));
    }, 220);
    return () => clearTimeout(timer);
  }, [home, journey]);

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
          <p style={{ marginBottom: 14 }}>{error || t("loadError")}</p>
          <button type="button" onClick={() => location.reload()} className="hm-cta" style={{ height: 46, padding: "0 22px", border: "none", borderRadius: 12, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, color: "#1a1030", background: "var(--neon)" }}>
            {t("retry")}
          </button>
        </div>
      </div>
    );
  }

  const chapter = currentChapter(journey);
  const streak = home.stats.streak;

  return (
    <div
      className="hm app-shell"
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
      <Sidebar active="learn" companionName={home.companion.name} />

      <main className="app-main" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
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
            padding: "20px 28px",
            borderBottom: "1px solid var(--border)",
            background: "rgba(18,12,40,.82)",
            backdropFilter: "blur(10px)",
          }}
        >
          <div>
            <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-.02em", margin: "0 0 2px" }}>
              {t("journeyMap")}
            </h1>
            <div style={{ fontSize: 13, color: "var(--text-faint)" }}>
              {chapter ? t("subtitleWithChapter", { chapter: chapter.title }) : t("subtitle")}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {chapter && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 38, padding: "0 14px", border: "1px solid var(--border)", borderRadius: 999, background: "var(--surface)", fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>
                {t("chapterProgress")} <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, color: "var(--text)" }}>{chapter.chapter_progress}</span>
              </span>
            )}
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", border: "1px solid rgba(255,122,26,.35)", borderRadius: 999, background: "rgba(255,122,26,.12)" }}>
              <span style={{ fontSize: 15, animation: "hm-flame 1.6s ease-in-out infinite", display: "inline-flex", color: "#FF7A1A" }}><Icon.Streak size={15} strokeWidth={2.25} aria-hidden /></span>
              <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 15, color: "#FFB020" }}>{streak}</span>
            </span>
          </div>
        </div>

        <JourneyMapView journey={journey} currentRef={currentRef} onSelect={(id) => router.push(`/lesson/${id}`)} />
      </main>

      <RightRail home={home} onContinue={(id) => router.push(`/lesson/${id}`)} />

      <BottomNav active="learn" />
    </div>
  );
}
