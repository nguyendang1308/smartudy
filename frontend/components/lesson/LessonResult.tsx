"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";
import type { LessonQuestion, SubmitResult } from "@/lib/api";
import { LunaSprite, NEON, StatCard, lunaTileBg } from "@/components/lesson/lessonShared";
import { useCelebration, type CelebrationEvent } from "@/components/celebration/Celebration";

// The shared lesson results screen (Reading + Listening). Stats + level-up
// celebration + quests + per-question review with Luna feedback. `skill` only
// flavours the headline copy.
export function LessonResult({
  result,
  questions,
  skill,
  onContinue,
  onHome,
}: {
  result: SubmitResult;
  questions: LessonQuestion[];
  skill: string;
  onContinue: () => void;
  onHome: () => void;
}) {
  const t = useTranslations("lesson");
  const listening = skill === "listening";
  const perfect = result.correct === result.total;
  const titleKey = listening ? "result.titleListening" : "result.title";
  const summaryLine = perfect
    ? t(listening ? "result.summaryListeningPerfect" : "result.summaryPerfect", { total: result.total })
    : t(listening ? "result.summaryListeningGood" : "result.summaryGood", { correct: result.correct, total: result.total });
  const qById = new Map(questions.map((q) => [q.id, q]));

  // Fire the queued celebrations once, in order: level up → badges → quests. The
  // provider sequences them (never overlapping) and plays each one's sound.
  const { celebrate } = useCelebration();
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    const events: CelebrationEvent[] = [];
    if (result.level_up) events.push({ kind: "levelup", level: result.level });
    (result.badges ?? []).forEach((b) => events.push({ kind: "badge", code: b.code, title: b.title, icon: b.icon }));
    result.quests.filter((q) => q.just_completed).forEach((q) => events.push({ kind: "quest", title: q.title, rewardXp: q.reward_xp }));
    celebrate(events);
  }, [celebrate, result]);

  return (
    <>
      <main style={{ width: "min(680px,100%)", flex: 1, padding: "20px 20px 60px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "20px 6px 6px", animation: "ls-fadein .35s ease-out" }}>
          <span style={{ width: 84, height: 84, borderRadius: 24, background: "linear-gradient(160deg,rgba(140,111,234,.45),rgba(224,82,156,.28))", border: "1px solid var(--border-2)", padding: 9, animation: "ls-bob 4.5s ease-in-out infinite" }}>
            <LunaSprite />
          </span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--accent)", margin: "16px 0 8px" }}>
            <Icon.Celebrate size={15} aria-hidden /> {t("result.eyebrow")}
          </div>
          <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 25, color: "#fff", letterSpacing: "-.02em", margin: "0 0 6px" }}>{t(titleKey)}</h1>
          <p style={{ fontSize: 15, color: "var(--text-muted)", margin: "0 0 22px", maxWidth: "36ch" }}>{summaryLine}</p>

          {result.level_up && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 18, padding: "8px 16px", borderRadius: 999, border: "1px solid rgba(255,215,94,.4)", background: "rgba(255,215,94,.1)", color: "var(--gold)", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14, animation: "ls-pop .4s ease-out both" }}>
              <Icon.Rocket size={16} aria-hidden /> {t("result.levelUp", { level: result.level })}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, width: "100%", maxWidth: 400, marginBottom: 24 }}>
            <StatCard value={`${result.correct}/${result.total}`} label={t("result.statCorrect")} color="#fff" />
            <StatCard value={`+${result.xp_earned}`} label={t("result.statXp")} color="var(--gold)" border="rgba(255,215,94,.3)" bg="rgba(255,215,94,.08)" delay=".08s" />
            <StatCard
              value={<span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>{result.streak}<Icon.Streak size={20} aria-hidden style={{ color: "#FF7A1A" }} /></span>}
              label={t("result.statStreak")}
              color="#FFB020"
              border="rgba(255,122,26,.3)"
              bg="rgba(255,122,26,.08)"
              delay=".16s"
            />
          </div>

          {result.quests.length > 0 && (
            <div style={{ width: "100%", maxWidth: 400, marginBottom: 24, textAlign: "left" }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 10 }}>{t("result.questsTitle")}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {result.quests.map((qq) => {
                  const pct = qq.target ? Math.min(100, Math.round((qq.progress / qq.target) * 100)) : 0;
                  return (
                    <div key={qq.code} style={{ border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: "10px 12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                        {qq.completed ? <Icon.Done size={15} aria-hidden style={{ color: "var(--success)", flex: "none" }} /> : <Icon.Quests size={15} aria-hidden style={{ color: "var(--brand)", flex: "none" }} />}
                        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{qq.title}</span>
                        <span style={{ flex: "none", fontFamily: "var(--font-numeric)", fontSize: 12, fontWeight: 700, color: qq.completed ? "var(--success)" : "var(--text-muted)" }}>{qq.progress}/{qq.target}</span>
                      </div>
                      <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pct}%`, borderRadius: 999, background: qq.completed ? "var(--success)" : NEON, transition: "width .4s" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ width: "100%", textAlign: "left", marginBottom: 26 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 12 }}>{t("result.reviewTitle")}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {result.review.map((rv, i) => {
                const rq = qById.get(rv.question_id);
                if (!rq) return null;
                return (
                  <div key={rv.question_id} style={{ border: "1px solid var(--border)", borderRadius: 16, background: "rgba(255,255,255,.02)", padding: 16 }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 12 }}>
                      <span style={{ flex: "none", width: 24, height: 24, borderRadius: 7, background: rv.is_correct ? "rgba(52,214,160,.18)" : "rgba(255,107,110,.16)", color: rv.is_correct ? "var(--success)" : "var(--error)", display: "grid", placeItems: "center", marginTop: 1 }}>
                        {rv.is_correct ? <Icon.Check size={14} aria-hidden /> : <Icon.Close size={14} aria-hidden />}
                      </span>
                      <span style={{ flex: 1, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)", lineHeight: 1.4 }}>
                        <span style={{ color: "var(--text-faint)", marginRight: 6 }}>{i + 1}.</span>
                        {rq.prompt}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {rq.options.map((opt, oi) => {
                        const isCorrect = oi === rv.answer_index;
                        const isYours = oi === rv.your_choice;
                        const border = isCorrect ? "var(--success)" : isYours ? "var(--error)" : "var(--border)";
                        const bg = isCorrect ? "rgba(52,214,160,.1)" : isYours ? "rgba(255,107,110,.08)" : "transparent";
                        return (
                          <div key={oi} style={{ display: "flex", alignItems: "center", gap: 11, padding: "10px 12px", border: "1.5px solid", borderColor: border, borderRadius: 11, background: bg }}>
                            <span style={{ flex: "none", width: 24, height: 24, borderRadius: 7, display: "grid", placeItems: "center", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 12, background: isCorrect ? "var(--success)" : isYours ? "var(--error)" : "var(--surface-2)", color: isCorrect ? "#0c1f18" : isYours ? "#2a0c0c" : "var(--text-muted)" }}>{String.fromCharCode(65 + oi)}</span>
                            <span style={{ flex: 1, fontSize: 14, color: isCorrect || isYours ? "var(--text)" : "var(--text-muted)" }}>{opt}</span>
                            {isCorrect && <span style={{ flex: "none", fontSize: 11, fontWeight: 700, color: "var(--success)" }}>{t("result.correctTag")}</span>}
                            {isYours && !isCorrect && <span style={{ flex: "none", fontSize: 11, fontWeight: 700, color: "var(--error)" }}>{t("result.yourTag")}</span>}
                          </div>
                        );
                      })}
                    </div>
                    {rv.explanation && (
                      <div style={{ marginTop: 12, display: "flex", gap: 10, padding: 12, border: `1px solid ${rv.is_correct ? "rgba(52,214,160,.3)" : "rgba(255,107,110,.28)"}`, borderRadius: 13, background: rv.is_correct ? "rgba(52,214,160,.06)" : "rgba(255,107,110,.05)" }}>
                        <span style={{ flex: "none", width: 32, height: 32, borderRadius: 10, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 3 }}>
                          <LunaSprite />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 13, color: rv.is_correct ? "var(--success)" : "var(--error)", marginBottom: 2 }}>
                            {rv.is_correct ? t("result.feedbackCorrect") : t("result.feedbackWrong")}
                          </div>
                          <div style={{ fontSize: 13, lineHeight: 1.55, color: "var(--text-muted)" }}>{rv.explanation}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={onContinue} className="ls-cta" style={{ width: "100%", maxWidth: 400, height: 54, border: "none", borderRadius: 15, cursor: "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#1a1030", background: NEON, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9, boxShadow: "0 8px 24px rgba(255,98,56,.34),0 6px 0 rgba(0,0,0,.28)", transition: "transform .12s,filter .12s" }}>
            {result.next_node ? t("result.continueNext") : t("result.goHome")} <Icon.Next size={18} aria-hidden />
          </button>
          {result.next_node && (
            <button type="button" onClick={onHome} style={{ marginTop: 12, border: "none", background: "none", fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 600, color: "var(--text-muted)", cursor: "pointer" }}>
              {t("result.goHome")}
            </button>
          )}
        </div>
      </main>
    </>
  );
}
