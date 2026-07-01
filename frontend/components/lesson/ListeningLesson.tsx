"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";
import { ApiError, checkNodeAnswer, submitNode, type CheckResult, type LessonPayload, type SubmitResult } from "@/lib/api";
import { playSound } from "@/lib/sfx";
import { SoundToggle } from "@/components/SoundToggle";
import { LessonResult } from "@/components/lesson/LessonResult";
import { ExitConfirm, LessonShell, LunaSprite, NEON, lunaTileBg } from "@/components/lesson/lessonShared";

const SPEEDS = [0.75, 1, 1.25] as const;
const fmt = (sec: number) => {
  if (!isFinite(sec)) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* Listening lesson body. Unlike Reading, the learner checks EACH question as
   they go (POST /check reveals that one question's verdict + explanation). The
   explanation surfaces as a floating Luna coach-mark bubble (like onboarding),
   not inline. A final submit records the attempt + rewards. */
export function ListeningLesson({ data }: { data: LessonPayload }) {
  const t = useTranslations("lesson");
  const tc = useTranslations("common");
  const router = useRouter();

  // audio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playCount, setPlayCount] = useState(0);

  // quiz
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [verdict, setVerdict] = useState<CheckResult | null>(null); // current question's check result
  const [checking, setChecking] = useState(false);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const startedAt = useRef<number>(Date.now());

  const questions = data.lesson.questions;
  const total = questions.length;
  const q = questions[qIndex];
  const selected = q ? answers[q.id] : undefined;
  const checked = verdict != null;
  const isLast = qIndex + 1 >= total;

  // keep playbackRate in sync
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      if (a.ended || a.currentTime <= 0) setPlayCount((c) => c + 1);
      a.playbackRate = speed;
      void a.play();
    } else {
      a.pause();
    }
  };
  const replay = () => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = 0;
    a.playbackRate = speed;
    setPlayCount((c) => c + 1);
    void a.play();
  };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  };

  const choose = (idx: number) => {
    if (checked || checking) return;
    if (q) setAnswers((prev) => ({ ...prev, [q.id]: idx }));
  };

  const onCheck = async () => {
    if (!q || selected == null) return;
    setChecking(true);
    setErr("");
    try {
      const v = await checkNodeAnswer(data.node.id, { question_id: q.id, choice_index: selected });
      setVerdict(v);
      setBubbleOpen(true);
      playSound(v.is_correct ? "correct" : "incorrect");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : tc("genericError"));
    } finally {
      setChecking(false);
    }
  };

  const submitAll = async () => {
    setSubmitting(true);
    setErr("");
    try {
      const r = await submitNode(data.node.id, {
        answers: questions.map((qq) => ({ question_id: qq.id, choice_index: answers[qq.id] ?? -1 })),
        duration_sec: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      });
      setResult(r);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : tc("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const onAction = () => {
    if (submitting || checking) return;
    if (!checked) {
      if (selected != null) void onCheck();
      return;
    }
    if (isLast) {
      void submitAll();
      return;
    }
    // next question — reset per-question state
    setQIndex((i) => i + 1);
    setVerdict(null);
    setBubbleOpen(false);
    setTranscriptOpen(false);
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
        <LessonResult result={result} questions={questions} skill="listening" onContinue={onContinue} onHome={goHome} />
      </LessonShell>
    );
  }

  const answeredN = qIndex + (checked ? 1 : 0);
  const progressPct = total ? `${Math.round((answeredN / total) * 100)}%` : "0%";
  const status = playing ? t("listen.statusPlaying") : cur >= dur && dur > 0 ? t("listen.statusDone") : t("listen.statusReady");
  const actionReady = checked || selected != null;
  const actionLabel = checking ? t("checking") : submitting ? t("action.submitting") : !checked ? t("action.check") : isLast ? t("action.seeResult") : t("action.next");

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
              <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: "var(--brand)", background: "rgba(140,111,234,.14)", border: "1px solid rgba(140,111,234,.32)", padding: "3px 9px", borderRadius: 999 }}>
                <Icon.Listening size={12} aria-hidden /> {t("skill.listening")}
              </span>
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
        {data.lesson.audio_url && (
          <audio
            ref={audioRef}
            src={data.lesson.audio_url}
            preload="metadata"
            onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
        )}

        {/* AUDIO PLAYER */}
        <div style={{ border: "1px solid var(--border-2)", borderRadius: 20, background: "linear-gradient(180deg,rgba(140,111,234,.1),rgba(255,255,255,.03))", padding: 20, marginBottom: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 13, marginBottom: 18 }}>
            <div style={{ position: "relative", flex: "none", width: 52, height: 52, display: "grid", placeItems: "center" }}>
              {playing && <span style={{ position: "absolute", inset: 0, borderRadius: 15, border: "2px solid var(--brand)", animation: "ls-ring 1.8s ease-out infinite" }} />}
              <span style={{ position: "relative", width: 52, height: 52, borderRadius: 15, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 5 }}><LunaSprite /></span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>Luna</span>
                {playing && (
                  <span style={{ display: "inline-flex", alignItems: "flex-end", gap: 2.5, height: 13 }}>
                    {[0, 0.15, 0.3, 0.45].map((d) => (
                      <span key={d} style={{ width: 3, height: "100%", background: "var(--brand)", borderRadius: 2, animation: `ob-eq .6s ease-in-out ${d}s infinite` }} />
                    ))}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-faint)" }}>{status}</div>
            </div>
            <span style={{ flex: "none", fontFamily: "var(--font-numeric)", fontWeight: 600, fontSize: 12, color: "var(--text-faint)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "4px 10px", borderRadius: 999 }}>{t("listen.playCount", { count: playCount })}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button type="button" onClick={togglePlay} aria-label={playing ? t("listen.pause") : t("listen.play")} className="ls-playbtn" style={{ flex: "none", width: 56, height: 56, borderRadius: "50%", border: "none", cursor: "pointer", background: NEON, display: "grid", placeItems: "center", color: "#1a1030", boxShadow: "0 6px 18px rgba(255,98,56,.4)", transition: "transform .12s" }}>
              {playing ? <Icon.Pause size={22} aria-hidden /> : <Icon.Play size={22} aria-hidden />}
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div onClick={seek} role="slider" aria-label={t("listen.seek")} aria-valuenow={Math.floor(cur)} aria-valuemin={0} aria-valuemax={Math.floor(dur)} tabIndex={0} style={{ position: "relative", height: 22, display: "flex", alignItems: "center", cursor: "pointer" }}>
                <div style={{ position: "absolute", left: 0, right: 0, height: 7, borderRadius: 999, background: "rgba(255,255,255,.1)" }} />
                <div style={{ position: "absolute", left: 0, height: 7, width: `${dur ? (cur / dur) * 100 : 0}%`, borderRadius: 999, background: NEON }} />
                <div style={{ position: "absolute", left: `${dur ? (cur / dur) * 100 : 0}%`, transform: "translateX(-50%)", width: 15, height: 15, borderRadius: "50%", background: "#fff", boxShadow: "0 2px 6px rgba(0,0,0,.5)" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontFamily: "var(--font-numeric)", fontSize: 11.5, color: "var(--text-faint)" }}><span>{fmt(cur)}</span><span>{fmt(dur)}</span></div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{t("listen.speed")}</span>
              <div style={{ display: "flex", gap: 3, padding: 3, background: "rgba(255,255,255,.05)", border: "1px solid var(--border)", borderRadius: 10 }}>
                {SPEEDS.map((sp) => {
                  const on = speed === sp;
                  return (
                    <button key={sp} type="button" onClick={() => setSpeed(sp)} style={{ height: 28, padding: "0 11px", border: "none", borderRadius: 7, cursor: "pointer", fontFamily: "var(--font-numeric)", fontSize: 12.5, fontWeight: 600, background: on ? "var(--brand)" : "transparent", color: on ? "#fff" : "var(--text-muted)", transition: "all .15s" }}>{sp}×</button>
                  );
                })}
              </div>
            </div>
            <button type="button" onClick={replay} className="ls-replay" style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 34, padding: "0 14px", border: "1px solid var(--border-2)", borderRadius: 999, background: "var(--surface)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", transition: "border-color .15s,color .15s" }}>
              <Icon.Loop size={14} aria-hidden /> {t("listen.replay")}
            </button>
          </div>
        </div>

        {/* Luna explanation (coach-mark style) — placed ABOVE the question so it
            never covers the options the learner is reviewing. */}
        {bubbleOpen && verdict && (
          <div role="status" style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 20, animation: "ls-fadein .3s ease-out" }}>
            <div style={{ flex: "none", width: 46, height: 46, borderRadius: 14, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 5, animation: "ls-bob 4.5s ease-in-out infinite" }}>
              <LunaSprite />
            </div>
            <div style={{ position: "relative", flex: 1, minWidth: 0, background: "linear-gradient(180deg,rgba(30,22,58,.97),rgba(24,17,48,.97))", border: `1px solid ${verdict.is_correct ? "rgba(52,214,160,.4)" : "rgba(255,107,110,.4)"}`, borderRadius: 16, borderTopLeftRadius: 6, padding: "13px 15px 12px", boxShadow: "0 10px 30px rgba(0,0,0,.4)" }}>
              <span aria-hidden="true" style={{ position: "absolute", left: -7, top: 14, width: 14, height: 14, background: "linear-gradient(135deg,rgba(30,22,58,.97),rgba(24,17,48,.97))", borderLeft: `1px solid ${verdict.is_correct ? "rgba(52,214,160,.4)" : "rgba(255,107,110,.4)"}`, borderTop: `1px solid ${verdict.is_correct ? "rgba(52,214,160,.4)" : "rgba(255,107,110,.4)"}`, transform: "rotate(-45deg)" }} />
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 13.5, color: "var(--text)" }}>Luna</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: verdict.is_correct ? "var(--success)" : "var(--error)" }}>{verdict.is_correct ? t("result.feedbackCorrect") : t("result.feedbackWrong")}</span>
                <span style={{ flex: 1 }} />
                <button type="button" onClick={() => setBubbleOpen(false)} aria-label={tc("close")} className="lg-x" style={{ flex: "none", width: 24, height: 24, border: "none", borderRadius: 7, background: "rgba(255,255,255,.06)", color: "var(--text-faint)", cursor: "pointer", display: "grid", placeItems: "center", transition: "background .15s,color .15s" }}>
                  <Icon.Close size={14} aria-hidden />
                </button>
              </div>
              <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--text-muted)", margin: 0 }}>{verdict.explanation}</p>
            </div>
          </div>
        )}

        {/* QUESTION */}
        {q && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 14 }}>
              <span style={{ flex: "none", width: 26, height: 26, borderRadius: 8, background: "rgba(140,111,234,.18)", color: "var(--brand)", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, display: "grid", placeItems: "center", marginTop: 2 }}>{qIndex + 1}</span>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 17, color: "var(--text)", lineHeight: 1.4 }}>{q.prompt}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {q.options.map((opt, idx) => {
                let border = "var(--border-2)", bg = "rgba(255,255,255,.04)", keyBg = "var(--surface-2)", keyColor = "var(--text-muted)", color = "var(--text)";
                let mark: React.ReactNode = null;
                if (!checked) {
                  if (selected === idx) { border = "var(--brand)"; bg = "rgba(140,111,234,.1)"; keyBg = "var(--brand)"; keyColor = "#fff"; }
                } else if (verdict) {
                  if (idx === verdict.answer_index) { border = "var(--success)"; bg = "rgba(52,214,160,.12)"; keyBg = "var(--success)"; keyColor = "#0c1f18"; mark = <Icon.Check size={16} aria-hidden style={{ color: "var(--success)" }} />; }
                  else if (idx === selected) { border = "var(--error)"; bg = "rgba(255,107,110,.1)"; keyBg = "var(--error)"; keyColor = "#2a0c0c"; mark = <Icon.Close size={16} aria-hidden style={{ color: "var(--error)" }} />; }
                  else { color = "var(--text-muted)"; }
                }
                return (
                  <button key={idx} type="button" onClick={() => choose(idx)} disabled={checked} className="ls-opt" style={{ display: "flex", alignItems: "center", gap: 13, textAlign: "left", padding: "15px 16px", border: "1.5px solid", borderColor: border, borderRadius: 14, background: bg, color, cursor: checked ? "default" : "pointer", fontFamily: "var(--font-body)", fontSize: 15, transition: "border-color .15s,background .15s" }}>
                    <span style={{ flex: "none", width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, background: keyBg, color: keyColor, transition: "all .15s" }}>{String.fromCharCode(65 + idx)}</span>
                    <span style={{ flex: 1 }}>{opt}</span>
                    {checked && verdict?.is_correct && idx === verdict.answer_index && (
                      <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 3, fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 12, color: "#1a1030", background: "var(--gold)", padding: "3px 8px", borderRadius: 999, boxShadow: "0 2px 8px rgba(255,215,94,.5)", animation: "ls-pop .35s ease-out both" }}>+10 XP</span>
                    )}
                    {mark && <span style={{ flex: "none" }}>{mark}</span>}
                  </button>
                );
              })}
            </div>

            {/* transcript toggle — only after the learner has answered */}
            {checked && data.lesson.transcript && (
              <>
                <button type="button" onClick={() => setTranscriptOpen((v) => !v)} aria-expanded={transcriptOpen} className="ls-replay" style={{ marginTop: 12, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 16px", border: "1px solid var(--border-2)", borderRadius: 14, background: "var(--surface)", color: "var(--text)", fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 600, cursor: "pointer", transition: "border-color .15s" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Icon.Books size={16} aria-hidden /> {transcriptOpen ? t("listen.transcriptHide") : t("listen.transcriptShow")}</span>
                  <span aria-hidden="true" style={{ color: "var(--text-faint)" }}>{transcriptOpen ? "▲" : "▼"}</span>
                </button>
                {transcriptOpen && (
                  <div style={{ marginTop: 10, border: "1px solid var(--border)", borderRadius: 14, background: "rgba(255,255,255,.03)", padding: "18px 20px", animation: "ls-fadein .25s ease-out" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--text-faint)", marginBottom: 10 }}>{t("listen.transcriptLabel")}</div>
                    <p style={{ fontSize: 15, lineHeight: 1.8, color: "#ECE9F6", margin: 0, whiteSpace: "pre-wrap" }}>{data.lesson.transcript}</p>
                  </div>
                )}
              </>
            )}

            {err && (
              <div role="alert" style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 8, background: "rgba(255,107,110,.10)", border: "1px solid rgba(255,107,110,.4)", color: "var(--error)", borderRadius: 12, padding: "10px 14px", fontSize: 13.5, fontWeight: 600 }}>
                <Icon.Warn size={14} aria-hidden /> {err}
              </div>
            )}
          </div>
        )}
      </main>

      <ExitConfirm open={confirmOpen} onStay={() => setConfirmOpen(false)} onLeave={goHome} />

      {/* sticky action bar */}
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 20, display: "flex", justifyContent: "center", background: "linear-gradient(0deg,rgba(18,12,40,.98),rgba(18,12,40,.78))", backdropFilter: "blur(10px)", borderTop: "1px solid var(--border)" }}>
        <div style={{ width: "min(680px,100%)", padding: "16px 20px calc(16px + env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={onAction} disabled={!actionReady || submitting || checking} className="ls-action" style={{ width: "100%", height: 54, border: "none", borderRadius: 15, cursor: !actionReady ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: actionReady ? "#1a1030" : "var(--text-faint)", background: actionReady ? NEON : "rgba(255,255,255,.08)", display: "flex", alignItems: "center", justifyContent: "center", gap: 9, opacity: submitting || checking ? 0.7 : 1, boxShadow: actionReady ? "0 7px 20px rgba(255,98,56,.3),0 5px 0 rgba(0,0,0,.26)" : "none", transition: "transform .12s,box-shadow .12s,filter .12s" }}>
            {(submitting || checking) && <span style={{ width: 17, height: 17, borderRadius: "50%", border: "2.5px solid rgba(26,16,48,.35)", borderTopColor: "#1a1030", animation: "sd-spin .7s linear infinite" }} />}
            {actionLabel} {checked && !submitting && <Icon.Next size={18} aria-hidden />}
          </button>
        </div>
      </div>
    </LessonShell>
  );
}
