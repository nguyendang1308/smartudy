"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";
import { ApiError, submitNode, type LessonPayload, type SubmitResult } from "@/lib/api";
import { LessonResult } from "@/components/lesson/LessonResult";
import { ExitConfirm, LessonShell, NEON } from "@/components/lesson/lessonShared";
import { SoundToggle } from "@/components/SoundToggle";

/* Reading lesson body. The learner answers every question (no inline check —
   answers live server-side), then submits once; correctness + explanations come
   back in the submit response and render on the shared result screen. */
export function ReadingLesson({ data }: { data: LessonPayload }) {
  const t = useTranslations("lesson");
  const tc = useTranslations("common");
  const router = useRouter();

  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [hlOn, setHlOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const startedAt = useRef<number>(Date.now());
  const passageEl = useRef<HTMLDivElement | null>(null);

  const questions = data.lesson.questions;
  const total = questions.length;
  const q = questions[qIndex];
  const selected = q ? answers[q.id] : undefined;
  const isLast = qIndex + 1 >= total;

  const onPassageMouseUp = useCallback(() => {
    if (!hlOn || !passageEl.current) return;
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!passageEl.current.contains(range.commonAncestorContainer)) return;
    try {
      const mark = document.createElement("mark");
      mark.className = "ls-l-mark";
      range.surroundContents(mark);
    } catch {
      try {
        const frag = range.extractContents();
        const mark = document.createElement("mark");
        mark.className = "ls-l-mark";
        mark.appendChild(frag);
        range.insertNode(mark);
      } catch {
        /* selection spanned element boundaries — ignore */
      }
    }
    sel.removeAllRanges();
  }, [hlOn]);

  const choose = (idx: number) => {
    if (!q || submitting) return;
    setAnswers((prev) => ({ ...prev, [q.id]: idx }));
  };

  const onAction = async () => {
    if (selected == null || submitting) return;
    if (!isLast) {
      setQIndex((i) => i + 1);
      return;
    }
    setSubmitting(true);
    setSubmitErr("");
    try {
      const r = await submitNode(data.node.id, {
        answers: questions.map((qq) => ({ question_id: qq.id, choice_index: answers[qq.id] ?? -1 })),
        duration_sec: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      });
      setResult(r);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setSubmitErr(e instanceof ApiError ? e.message : tc("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const goHome = () => router.push("/home");
  const onContinue = () => (result?.next_node ? router.push(`/lesson/${result.next_node.id}`) : goHome());
  const exitLesson = useCallback(() => {
    const dirty = !result && Object.keys(answers).length > 0;
    if (dirty) {
      setConfirmOpen(true);
      return;
    }
    goHome();
  }, [result, answers]); // eslint-disable-line react-hooks/exhaustive-deps

  if (result) {
    return (
      <LessonShell>
        <LessonResult result={result} questions={questions} skill={data.node.skill} onContinue={onContinue} onHome={goHome} />
      </LessonShell>
    );
  }

  const answeredN = qIndex + (selected != null ? 1 : 0);
  const progressPct = total ? `${Math.round((answeredN / total) * 100)}%` : "0%";

  return (
    <LessonShell
      header={
        <div style={{ width: "min(680px,100%)", display: "flex", alignItems: "center", gap: 14, padding: "13px 20px" }}>
          <button type="button" aria-label={t("backAria")} onClick={exitLesson} className="ls-back" style={{ flex: "none", width: 40, height: 40, borderRadius: 12, border: "1px solid var(--border-2)", background: "var(--surface)", color: "var(--text-muted)", cursor: "pointer", display: "grid", placeItems: "center", transition: "border-color .15s,color .15s" }}>
            <Icon.Back size={18} aria-hidden />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.node.title}</span>
              {data.node.skill === "grammar" ? (
                <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: "var(--brand)", background: "rgba(140,111,234,.12)", border: "1px solid rgba(140,111,234,.3)", padding: "3px 9px", borderRadius: 999 }}>
                  <Icon.Brain size={12} aria-hidden /> {t("skill.grammar")}
                </span>
              ) : (
                <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: "var(--cyan)", background: "rgba(52,214,224,.12)", border: "1px solid rgba(52,214,224,.3)", padding: "3px 9px", borderRadius: 999 }}>
                  <Icon.Reading size={12} aria-hidden /> {t("skill.reading")}
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <div style={{ flex: 1, height: 7, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: progressPct, borderRadius: 999, background: NEON, transition: "width .4s cubic-bezier(.22,1,.36,1)" }} />
              </div>
              <span style={{ flex: "none", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 12, color: "var(--text-muted)" }}>{Math.min(qIndex + 1, total)}/{total}</span>
            </div>
          </div>
          <SoundToggle />
        </div>
      }
    >
      <main style={{ width: "min(680px,100%)", flex: 1, padding: "20px 20px 130px" }}>
        {data.lesson.passage && (
          <div style={{ border: "1px solid var(--border)", borderRadius: 18, background: "rgba(255,255,255,.035)", padding: "22px 24px", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--text-faint)" }}>{t("passageLabel")}</span>
              <button type="button" onClick={() => setHlOn((v) => !v)} aria-pressed={hlOn} className="ls-hl" style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 11px", border: `1px solid ${hlOn ? "rgba(255,215,94,.5)" : "var(--border-2)"}`, borderRadius: 999, background: hlOn ? "rgba(255,215,94,.14)" : "var(--surface)", color: hlOn ? "var(--gold)" : "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 12, fontWeight: 600, cursor: "pointer", transition: "all .15s" }}>
                <Icon.Highlight size={13} aria-hidden /> {t("highlight")}
              </button>
            </div>
            <div ref={passageEl} onMouseUp={onPassageMouseUp} onTouchEnd={onPassageMouseUp} style={{ fontSize: 16.5, lineHeight: 1.85, color: "#ECE9F6", letterSpacing: ".005em", userSelect: "text", cursor: hlOn ? "text" : "auto", whiteSpace: "pre-wrap" }}>
              {data.lesson.passage}
            </div>
          </div>
        )}

        {q && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 14 }}>
              <span style={{ flex: "none", width: 26, height: 26, borderRadius: 8, background: "rgba(140,111,234,.18)", color: "var(--brand)", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, display: "grid", placeItems: "center", marginTop: 2 }}>{qIndex + 1}</span>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 17, color: "var(--text)", lineHeight: 1.4 }}>{q.prompt}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {q.options.map((opt, idx) => {
                const seld = selected === idx;
                return (
                  <button key={idx} type="button" onClick={() => choose(idx)} className="ls-opt" style={{ display: "flex", alignItems: "center", gap: 13, textAlign: "left", padding: "15px 16px", border: "1.5px solid", borderColor: seld ? "var(--brand)" : "var(--border-2)", borderRadius: 14, background: seld ? "rgba(140,111,234,.1)" : "rgba(255,255,255,.04)", color: "var(--text)", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 15, transition: "border-color .15s,background .15s" }}>
                    <span style={{ flex: "none", width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, background: seld ? "var(--brand)" : "var(--surface-2)", color: seld ? "#fff" : "var(--text-muted)", transition: "all .15s" }}>{String.fromCharCode(65 + idx)}</span>
                    <span style={{ flex: 1 }}>{opt}</span>
                  </button>
                );
              })}
            </div>
            {submitErr && (
              <div role="alert" style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 8, background: "rgba(255,107,110,.10)", border: "1px solid rgba(255,107,110,.4)", color: "var(--error)", borderRadius: 12, padding: "10px 14px", fontSize: 13.5, fontWeight: 600 }}>
                <Icon.Warn size={14} aria-hidden /> {submitErr}
              </div>
            )}
          </div>
        )}
      </main>

      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 20, display: "flex", justifyContent: "center", background: "linear-gradient(0deg,rgba(18,12,40,.98),rgba(18,12,40,.78))", backdropFilter: "blur(10px)", borderTop: "1px solid var(--border)" }}>
        <div style={{ width: "min(680px,100%)", padding: "16px 20px calc(16px + env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={onAction} disabled={selected == null || submitting} className="ls-action" style={{ width: "100%", height: 54, border: "none", borderRadius: 15, cursor: selected == null || submitting ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: selected == null ? "var(--text-faint)" : "#1a1030", background: selected == null ? "rgba(255,255,255,.08)" : NEON, display: "flex", alignItems: "center", justifyContent: "center", gap: 9, opacity: submitting ? 0.7 : 1, boxShadow: selected == null ? "none" : "0 7px 20px rgba(255,98,56,.3),0 5px 0 rgba(0,0,0,.26)", transition: "transform .12s,box-shadow .12s,filter .12s" }}>
            {submitting ? (
              <><span style={{ width: 17, height: 17, borderRadius: "50%", border: "2.5px solid rgba(26,16,48,.35)", borderTopColor: "#1a1030", animation: "sd-spin .7s linear infinite" }} /> {t("action.submitting")}</>
            ) : (
              <>{isLast ? t("action.submit") : t("action.next")} <Icon.Next size={18} aria-hidden /></>
            )}
          </button>
        </div>
      </div>

      <ExitConfirm open={confirmOpen} onStay={() => setConfirmOpen(false)} onLeave={goHome} />
    </LessonShell>
  );
}
