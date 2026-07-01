"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PIX, type SpriteName } from "@/lib/sprites";
import { Icon, type LucideIcon } from "@/lib/icons";
import { useVoicePreview } from "@/lib/useVoicePreview";
import { ListeningPlayer } from "@/components/onboarding/ListeningPlayer";
import { LunaGuideProvider, GuideReopenButton } from "@/components/onboarding/LunaGuide";
import {
  ApiError,
  completeOnboarding,
  generatePlacement,
  getOnboardingOptions,
  getOnboardingStatus,
  setCompanion as apiSetCompanion,
  setTarget as apiSetTarget,
  skipTest as apiSkipTest,
  submitPlacement,
  submitSelfAssessment,
  type OnboardingOptions,
  type PlacementTest,
} from "@/lib/api";

/* ── Static data (ported from Smartudy Onboarding.dc.html) ───────────────── */

// Level names/descriptions (6 bands, index 0–5) are translated at render via
// t("levels.{i}.name|desc"); the slider uses the rating value directly as index.

type SkillKey = "reading" | "listening" | "speaking" | "writing";
// name (localized) is resolved at render via t("skills.{key}"); en + icon stay static.
const SKILL_META: Record<SkillKey, { en: string; icon: LucideIcon }> = {
  reading: { en: "Reading", icon: Icon.Reading },
  listening: { en: "Listening", icon: Icon.Listening },
  speaking: { en: "Speaking", icon: Icon.Speaking },
  writing: { en: "Writing", icon: Icon.Writing },
};
const SKILL_ORDER: SkillKey[] = ["reading", "listening", "speaking", "writing"];

// name + desc resolved at render via t("certs.{id}.name|desc"); id/icon/soon static.
const CERT_DEFS: { id: string; icon: LucideIcon; soon?: boolean }[] = [
  { id: "toeic", icon: Icon.Goal },
  { id: "ielts", icon: Icon.Ielts, soon: true },
  { id: "toefl", icon: Icon.Toefl, soon: true },
  { id: "cefr", icon: Icon.Cefr, soon: true },
];

// name (proper noun) + role + persona resolved at render via t("chars.{id}.*").
const CHAR_DEFS: { id: SpriteName; featured?: boolean; bg: string }[] = [
  { id: "luna", featured: true, bg: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))" },
  { id: "kai", bg: "linear-gradient(160deg,rgba(58,160,224,.34),rgba(30,92,158,.3))" },
  { id: "anna", bg: "linear-gradient(160deg,rgba(110,67,41,.34),rgba(74,46,30,.32))" },
  { id: "park", bg: "linear-gradient(160deg,rgba(201,195,214,.26),rgba(73,67,57,.32))" },
  { id: "grace", bg: "linear-gradient(160deg,rgba(176,91,214,.32),rgba(142,63,176,.28))" },
];

// Icon per placed band label (for the result screen).
const BAND_EMOJI: Record<string, LucideIcon> = {
  Starter: Icon.Sprout,
  Elementary: Icon.CloudSun,
  Intermediate: Icon.Star,
  "Upper-Intermediate": Icon.Rocket,
  Advanced: Icon.Streak,
  Proficient: Icon.Trophy,
};

const NEON = "linear-gradient(95deg,#FFD75E,#FF6238 38%,#E0529C 70%,#8C6FEA)";

/* ── Pixel sprite (fills its tile) ───────────────────────────────────────── */
function Sprite({ name }: { name: SpriteName }) {
  const def = PIX[name] ?? PIX.luna;
  const { map, pal } = def;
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

/* ── Confetti (generated once on the client) ─────────────────────────────── */
type Confetto = { left: number; bg: string; delay: string; dur: string; w: number; h: number; rot: number };
function makeConfetti(): Confetto[] {
  const cols = ["#FFD75E", "#FF6238", "#E0529C", "#8C6FEA", "#34D6E0"];
  const out: Confetto[] = [];
  for (let i = 0; i < 28; i++) {
    const sz = 6 + Math.round(Math.random() * 6);
    out.push({
      left: Math.round(Math.random() * 100),
      bg: cols[i % cols.length],
      delay: (Math.random() * 2.4).toFixed(2),
      dur: (2.6 + Math.random() * 1.8).toFixed(2),
      w: sz,
      h: Math.round(sz * 1.5),
      rot: Math.round(Math.random() * 360),
    });
  }
  return out;
}

const clamp = (v: number) => Math.max(0, Math.min(5, v));
const sel = (cond: boolean) => (cond ? "var(--brand)" : "var(--border-2)");
const bgFor = (cond: boolean) => (cond ? "rgba(140,111,234,.12)" : "rgba(255,255,255,.04)");
const fadein = { animation: "ob-fadein .3s ease-out" } as const;

export function OnboardingFlow() {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [cert, setCert] = useState("toeic");
  const [skills, setSkills] = useState<SkillKey[]>(["reading", "listening"]);
  const [ratings, setRatings] = useState<Record<SkillKey, number>>({ reading: 2, listening: 1, speaking: 0, writing: 0 });
  const [qIndex, setQIndex] = useState(0);
  const [answersById, setAnswersById] = useState<Record<string, number>>({});
  const [character, setCharacter] = useState<SpriteName>("luna");
  const [confetti] = useState<Confetto[]>(makeConfetti);
  const { play: playVoice, stop: stopVoice, stateFor: voiceStateFor } = useVoicePreview();

  // API-backed state
  const [options, setOptions] = useState<OnboardingOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState("");
  const [needTest, setNeedTest] = useState(true);
  const [placement, setPlacement] = useState<PlacementTest | null>(null);
  const [placed, setPlaced] = useState<{ range: string; label: string } | null>(null);

  const dragSkill = useRef<SkillKey | null>(null);
  const dragRect = useRef<DOMRect | null>(null);

  // Load options (for the real IDs) + status (resume / already-onboarded check).
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [opts, status] = await Promise.all([getOnboardingOptions(), getOnboardingStatus()]);
        if (!alive) return;
        setOptions(opts);
        if (status.onboarded) {
          router.replace("/home");
          return;
        }
      } catch (e) {
        if (alive) setApiError(e instanceof ApiError ? e.message : t("errors.load"));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [router, t]);

  const certId = useMemo(() => options?.certificates.find((c) => c.code === "TOEIC")?.id, [options]);
  const skillIdByCode = useMemo(() => {
    const m: Record<string, string> = {};
    options?.skills.forEach((s) => (m[s.code] = s.id));
    return m;
  }, [options]);
  const companionIdBySlug = useMemo(() => {
    const m: Record<string, string> = {};
    options?.companions.forEach((c) => (m[c.slug] = c.id));
    return m;
  }, [options]);

  const goStep = useCallback((n: number) => {
    setStep(Math.max(1, n));
    stopVoice(); // stop any voice preview when leaving the step
  }, [stopVoice]);

  const setRating = useCallback((k: SkillKey, v: number) => {
    setRatings((prev) => ({ ...prev, [k]: clamp(v) }));
  }, []);

  /* slider drag (pointer events on document) */
  const applyDrag = useCallback(
    (clientX: number) => {
      const r = dragRect.current;
      const k = dragSkill.current;
      if (!r || !k) return;
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      setRating(k, Math.round(ratio * 5));
    },
    [setRating],
  );
  const onMove = useCallback((e: PointerEvent) => { if (dragSkill.current) applyDrag(e.clientX); }, [applyDrag]);
  const onUp = useCallback(() => {
    dragSkill.current = null;
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onUp);
  }, [onMove]);
  const startDrag = (k: SkillKey, e: React.PointerEvent) => {
    dragSkill.current = k;
    dragRect.current = e.currentTarget.getBoundingClientRect();
    applyDrag(e.clientX);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    e.preventDefault();
  };
  const sliderKey = (k: SkillKey, e: React.KeyboardEvent) => {
    const cur = ratings[k];
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { setRating(k, cur + 1); e.preventDefault(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setRating(k, cur - 1); e.preventDefault(); }
  };

  useEffect(
    () => () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    },
    [onMove, onUp],
  );

  const toggleSkill = (k: SkillKey) =>
    setSkills((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  /* ── placement test (backend-driven) — flatten the sections into one question
     sequence; each question carries its section's source material ──────────── */
  const questions = useMemo(() => {
    const out: {
      id: string;
      prompt: string;
      options: string[];
      skill: string;
      passage?: string;
      audioUrl?: string;
      audioError?: boolean;
      convoTitle?: string;
    }[] = [];
    let convo = 0; // numbers each listening section so the user can tell clips apart
    placement?.sections?.forEach((sec) => {
      let convoTitle: string | undefined;
      if (sec.skill === "listening") {
        convo += 1;
        convoTitle = t("convoTitle", { n: convo });
      }
      sec.questions.forEach((qq) =>
        out.push({
          ...qq,
          skill: sec.skill,
          passage: sec.passage,
          audioUrl: sec.audio_url,
          audioError: sec.audio_error,
          convoTitle,
        }),
      );
    });
    return out;
  }, [placement, t]);
  const q = questions[qIndex];
  const chosenIdx = q ? answersById[q.id] : undefined;
  const answered = chosenIdx != null;
  const isLastQ = qIndex + 1 >= questions.length;

  const answerTest = (qid: string, idx: number) => setAnswersById((prev) => ({ ...prev, [qid]: idx }));

  const testNext = async () => {
    if (busy) return;
    if (!isLastQ) {
      setQIndex((i) => i + 1);
      return;
    }
    if (!placement) return;
    setBusy(true);
    setApiError("");
    try {
      const answers = Object.entries(answersById).map(([question_id, choice_index]) => ({ question_id, choice_index }));
      const r = await submitPlacement({ test_id: placement.test_id, answers });
      setPlaced({ range: r.range, label: r.level_label });
      goStep(5); // → result screen, then companion (step 6)
    } catch (e) {
      setApiError(e instanceof ApiError ? e.message : t("errors.grade"));
    } finally {
      setBusy(false);
    }
  };

  /* ── step CTA (footer) → API calls ─────────────────────────────────────── */
  const onCta = async () => {
    if (busy) return;
    setApiError("");
    setBusy(true);
    try {
      if (step === 1) {
        if (!certId) throw new ApiError(t("errors.noCert"), { status: 0 });
        await apiSetTarget({ certificate_id: certId, cert_mode: 2 });
        goStep(2);
      } else if (step === 2) {
        goStep(3);
      } else if (step === 3) {
        const res = await submitSelfAssessment(skills.map((k) => ({ skill_id: skillIdByCode[k], score: ratings[k] })));
        setNeedTest(res.need_test);
        if (res.need_test) {
          const t = await generatePlacement();
          setPlacement(t);
          setQIndex(0);
          setAnswersById({});
        }
        goStep(4);
      } else if (step === 4) {
        // skip path only (the test path uses testNext)
        const r = await apiSkipTest();
        setPlaced({ range: r.range, label: r.level_label });
        goStep(5);
      } else if (step === 5) {
        // result screen → just continue to companion choice (no API call)
        goStep(6);
      } else if (step === 6) {
        await apiSetCompanion(companionIdBySlug[character]);
        await completeOnboarding();
        router.push("/home");
      }
    } catch (e) {
      setApiError(e instanceof ApiError ? e.message : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  };

  /* ── derived view data ─────────────────────────────────────────────────── */
  const segs = Array.from({ length: 6 }, (_, i) => {
    const on = i + 1 <= step;
    return { bg: on ? NEON : "rgba(255,255,255,.08)", glow: on ? "0 0 10px rgba(255,98,56,.4)" : "none" };
  });

  const skillHint = skills.length === 0 ? t("skillStep.hintEmpty") : t("skillStep.hintCount", { count: skills.length });

  const resultRange = placed?.range ?? "—";
  const resultTier = placed?.label ?? "Starter";
  const ResultIcon = BAND_EMOJI[resultTier] ?? Icon.Star;
  const resultMessage = t("result.message", { tier: resultTier });

  const showTest = step === 4 && needTest;
  const showSkip = step === 4 && !needTest;
  const showFooter = !(step === 4 && needTest);
  const ctaDisabled = busy || (step === 2 && skills.length === 0) || (step === 1 && !certId);
  const ctaLabel = step === 6 ? t("cta.start") : t("cta.continue");

  const cardTitle: React.CSSProperties = { fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 26, color: "#fff", letterSpacing: "-.02em", margin: "0 0 6px" };
  const eyebrow: React.CSSProperties = { fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 8 };
  const lead: React.CSSProperties = { fontSize: 15, color: "var(--text-muted)", margin: "0 0 24px" };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: "#120E26", color: "var(--text-muted)", fontFamily: "var(--font-body)" }}>
        <span style={{ width: 26, height: 26, borderRadius: "50%", border: "3px solid rgba(255,255,255,.2)", borderTopColor: "var(--brand)", animation: "ob-bob 1s linear infinite" }} />
      </div>
    );
  }

  return (
    <LunaGuideProvider step={step}>
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#120E26",
        backgroundImage:
          "radial-gradient(1100px 600px at 82% -8%,rgba(111,79,227,.32),transparent 60%),radial-gradient(820px 560px at -5% 108%,rgba(224,82,156,.12),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)",
        backgroundSize: "auto,auto,42px 42px,42px 42px",
        backgroundAttachment: "fixed",
        color: "var(--text-muted)",
        fontFamily: "var(--font-body)",
      }}
    >
      {/* header */}
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 70, padding: "0 32px", maxWidth: 840, width: "100%", margin: "0 auto" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 20, color: "var(--text)", letterSpacing: "-.03em", lineHeight: 1 }}>
          <span style={{ width: 34, height: 34, display: "block", filter: "drop-shadow(0 4px 14px rgba(140,111,234,.5))" }}>
            <OnboardingLogo />
          </span>
          <span style={{ whiteSpace: "nowrap" }}>Smartudy</span>
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <GuideReopenButton />
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "6px 13px", borderRadius: 999 }}>
            {t("stepIndicator", { step })}
          </span>
        </div>
      </header>

      <main style={{ flex: 1, display: "grid", placeItems: "center", padding: "6px 24px 56px" }}>
        <div style={{ width: "min(720px,100%)" }}>
          {/* progress + back */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22, minHeight: 38 }}>
            {step > 1 && (
              <button type="button" onClick={() => goStep(step - 1)} className="ob-back" style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", border: "1px solid var(--border-2)", borderRadius: 11, background: "var(--surface)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 13.5, fontWeight: 600, cursor: "pointer", transition: "border-color .15s,color .15s" }}>
                <span aria-hidden="true">←</span> {t("back")}
              </button>
            )}
            <div style={{ flex: 1, display: "flex", gap: 6 }} aria-hidden="true">
              {segs.map((sg, i) => (
                <div key={i} style={{ flex: 1, height: 6, borderRadius: 999, background: sg.bg, boxShadow: sg.glow, transition: "background .35s,box-shadow .35s" }} />
              ))}
            </div>
          </div>

          {/* card */}
          <section style={{ border: "1px solid var(--border-2)", borderRadius: 26, background: "linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.018))", boxShadow: "0 30px 80px rgba(0,0,0,.5)", padding: "34px 36px", minHeight: 440, display: "flex", flexDirection: "column" }}>

            {apiError && (
              <div role="alert" style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(255,107,110,.10)", border: "1px solid rgba(255,107,110,.4)", color: "var(--error)", borderRadius: 12, padding: "10px 14px", marginBottom: 18, fontSize: 13.5, fontWeight: 600 }}>
                <Icon.Warn size={14} aria-hidden /> {apiError}
              </div>
            )}

            {/* STEP 1 · cert */}
            {step === 1 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>{t("certStep.eyebrow")}</div>
                <h1 style={cardTitle}>{t("certStep.title")}</h1>
                <p style={lead}>{t("certStep.lead")}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  {CERT_DEFS.map((c) => {
                    const seld = !c.soon && cert === c.id;
                    const CertIcon = c.icon;
                    return (
                      <button key={c.id} type="button" onClick={c.soon ? undefined : () => setCert(c.id)} disabled={!!c.soon} aria-pressed={seld} className="ob-card-btn" style={{ position: "relative", textAlign: "left", padding: 18, border: "1.5px solid", borderColor: c.soon ? "var(--border)" : sel(seld), borderRadius: 16, background: c.soon ? "rgba(255,255,255,.02)" : bgFor(seld), cursor: c.soon ? "not-allowed" : "pointer", opacity: c.soon ? 0.55 : 1, transition: "border-color .18s,background .18s,transform .12s" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ flex: "none", width: 46, height: 46, borderRadius: 12, display: "grid", placeItems: "center", background: seld ? "rgba(140,111,234,.22)" : "rgba(255,255,255,.05)", border: "1px solid var(--border)" }}><CertIcon size={24} aria-hidden /></span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>{t(`certs.${c.id}.name`)}</div>
                            <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{t(`certs.${c.id}.desc`)}</div>
                          </div>
                        </div>
                        {seld && <span style={checkBadge}><Icon.Check size={14} aria-hidden /></span>}
                        {c.soon && <span style={soonBadge}>{t("soon")}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2 · skills */}
            {step === 2 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>{t("skillStep.eyebrow")}</div>
                <h1 style={cardTitle}>{t("skillStep.title")}</h1>
                <p style={lead}>{t.rich("skillStep.lead", { strong: (chunks) => <strong style={{ color: "var(--text)" }}>{chunks}</strong> })}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  {SKILL_ORDER.map((k) => {
                    const meta = SKILL_META[k];
                    const I = meta.icon;
                    const soon = k === "speaking" || k === "writing";
                    const seld = skills.includes(k);
                    return (
                      <button key={k} type="button" onClick={soon ? undefined : () => toggleSkill(k)} disabled={soon} aria-pressed={seld} className="ob-card-btn" style={{ position: "relative", textAlign: "left", padding: 18, border: "1.5px solid", borderColor: soon ? "var(--border)" : sel(seld), borderRadius: 16, background: soon ? "rgba(255,255,255,.02)" : bgFor(seld), cursor: soon ? "not-allowed" : "pointer", opacity: soon ? 0.55 : 1, transition: "border-color .18s,background .18s,transform .12s" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ flex: "none", width: 46, height: 46, borderRadius: 12, display: "grid", placeItems: "center", background: seld ? "rgba(140,111,234,.22)" : "rgba(255,255,255,.05)", border: "1px solid var(--border)" }}><I size={24} aria-hidden /></span>
                          <div>
                            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>{t(`skills.${k}`)}</div>
                            <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{meta.en}</div>
                          </div>
                        </div>
                        {seld && <span style={checkBadge}><Icon.Check size={14} aria-hidden /></span>}
                        {soon && <span style={soonBadge}>{t("soon")}</span>}
                      </button>
                    );
                  })}
                </div>
                <div style={{ marginTop: 18, fontSize: 13, color: "var(--text-faint)" }}>{skillHint}</div>
              </div>
            )}

            {/* STEP 3 · self-assess */}
            {step === 3 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
                  <span style={{ flex: "none", width: 46, height: 46, borderRadius: 13, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 5, animation: "ob-bob 5s ease-in-out infinite" }}><Sprite name="luna" /></span>
                  <div>
                    <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-.02em" }}>{t("assessStep.title")}</div>
                    <div style={{ fontSize: 14, color: "var(--text-muted)" }}>{t("assessStep.subtitle")}</div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 22, marginTop: 8 }}>
                  {skills.map((k) => {
                    const meta = SKILL_META[k];
                    const I = meta.icon;
                    const v = ratings[k];
                    const lvName = t(`levels.${v}.name`);
                    const lvDesc = t(`levels.${v}.desc`);
                    const skillName = t(`skills.${k}`);
                    const fillPct = `${(v / 5) * 100}%`;
                    return (
                      <div key={k} style={{ border: "1px solid var(--border)", borderRadius: 16, background: "var(--surface)", padding: "18px 18px 20px" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 9, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}><span style={{ display: "grid", placeItems: "center" }}><I size={18} aria-hidden /></span>{skillName}</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 15, color: "var(--accent)" }}>{v}/5</span>
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "3px 10px", borderRadius: 999 }}>{lvName}</span>
                          </span>
                        </div>
                        <div role="slider" tabIndex={0} aria-label={t("assessStep.sliderLabel", { skill: skillName })} aria-valuemin={0} aria-valuemax={5} aria-valuenow={v} onPointerDown={(e) => startDrag(k, e)} onKeyDown={(e) => sliderKey(k, e)} className="ob-slider" style={{ position: "relative", height: 30, display: "flex", alignItems: "center", cursor: "pointer", touchAction: "none", outline: "none" }}>
                          <div style={{ position: "absolute", left: 0, right: 0, height: 10, borderRadius: 999, background: "rgba(255,255,255,.08)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.35)" }} />
                          <div style={{ position: "absolute", left: 0, height: 10, width: fillPct, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.45)", transition: "width .12s" }} />
                          <div style={{ position: "absolute", left: 0, right: 0, display: "flex", justifyContent: "space-between", pointerEvents: "none" }}>
                            {Array.from({ length: 6 }, (_, t) => (
                              <span key={t} style={{ width: 2, height: 14, borderRadius: 2, background: t <= v ? "rgba(26,16,48,.35)" : "rgba(255,255,255,.18)" }} />
                            ))}
                          </div>
                          <div style={{ position: "absolute", left: fillPct, transform: "translateX(-50%)", width: 24, height: 24, borderRadius: "50%", background: "#fff", border: "3px solid var(--accent)", boxShadow: "0 4px 12px rgba(255,98,56,.5)", transition: "left .12s" }} />
                        </div>
                        <div style={{ marginTop: 12, fontSize: 13, color: "var(--text-muted)" }}><strong style={{ color: "var(--text)" }}>{lvName}</strong> — {lvDesc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 4 · placement test (backend questions, no answer key on client) */}
            {showTest && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", ...fadein }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)" }}>{t("test.eyebrow")}</span>
                  <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)" }}>{t("test.progress", { current: qIndex + 1, total: questions.length })}</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden", marginBottom: 22 }}>
                  <div style={{ height: "100%", width: `${((qIndex + (answered ? 1 : 0)) / Math.max(1, questions.length)) * 100}%`, borderRadius: 999, background: "var(--neon)", transition: "width .35s" }} />
                </div>
                {q && q.skill === "listening" ? (
                  <div style={{ border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "14px 16px", marginBottom: 18 }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 10 }}>
                      <Icon.Listening size={14} aria-hidden /> {t("test.listenHeader")}
                    </div>
                    {q.audioUrl && !q.audioError ? (
                      <ListeningPlayer src={q.audioUrl} title={q.convoTitle} />
                    ) : (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, lineHeight: 1.5, color: "var(--text-faint)" }}>
                        <Icon.Loading size={16} aria-hidden style={{ animation: "sd-spin 1s linear infinite" }} /> {t("test.audioGenerating")}
                      </div>
                    )}
                  </div>
                ) : q?.passage ? (
                  <div style={{ border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "14px 16px", marginBottom: 18, maxHeight: 220, overflowY: "auto" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 8 }}>
                      <Icon.Reading size={14} aria-hidden /> {t("test.readHeader")}
                    </div>
                    <div style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--text-muted)", whiteSpace: "pre-wrap" }}>{q.passage}</div>
                  </div>
                ) : null}
                <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 21, color: "#fff", lineHeight: 1.4, margin: "0 0 20px" }}>{q?.prompt}</h1>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {q?.options.map((txt, idx) => {
                    const isChosen = idx === chosenIdx;
                    const border = isChosen ? "var(--brand)" : "var(--border-2)";
                    const bg = isChosen ? "rgba(140,111,234,.12)" : "rgba(255,255,255,.04)";
                    const keyBg = isChosen ? "var(--brand)" : "var(--surface-2)";
                    const keyColor = isChosen ? "#1a1030" : "var(--text-muted)";
                    return (
                      <button key={idx} type="button" onClick={() => answerTest(q.id, idx)} className="ob-opt" style={{ display: "flex", alignItems: "center", gap: 13, textAlign: "left", padding: "15px 16px", border: "1.5px solid", borderColor: border, borderRadius: 14, background: bg, color: "var(--text)", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 15, transition: "all .15s" }}>
                        <span style={{ flex: "none", width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, background: keyBg, color: keyColor }}>{String.fromCharCode(65 + idx)}</span>
                        <span style={{ flex: 1 }}>{txt}</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ flex: 1 }} />
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 22 }}>
                  <button type="button" onClick={testNext} disabled={!answered || busy} className="ob-test-next" style={{ height: 50, padding: "0 26px", border: "none", borderRadius: 13, cursor: answered && !busy ? "pointer" : "default", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "#1a1030", background: "var(--neon)", display: "inline-flex", alignItems: "center", gap: 8, opacity: answered && !busy ? 1 : 0.5, boxShadow: "0 6px 18px rgba(255,98,56,.32),0 5px 0 rgba(0,0,0,.26)", transition: "transform .12s,box-shadow .12s" }}>
                    {busy ? t("test.grading") : isLastQ ? t("test.seeResult") : t("test.nextQuestion")} <Icon.Next size={16} aria-hidden />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4 · skip */}
            {showSkip && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 18, ...fadein }}>
                <span style={{ width: 64, height: 64, borderRadius: 18, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 7, animation: "ob-bob 5s ease-in-out infinite" }}><Sprite name="luna" /></span>
                <div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--success)", background: "rgba(52,214,160,.12)", border: "1px solid rgba(52,214,160,.35)", padding: "6px 12px", borderRadius: 999, marginBottom: 14 }}><Icon.Sprout size={14} aria-hidden /> {t("skip.badge")}</div>
                  <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 24, color: "#fff", letterSpacing: "-.02em", margin: "0 0 8px" }}>{t("skip.title")}</h1>
                  <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "42ch", margin: "0 auto" }}>{t.rich("skip.lead", { strong: (chunks) => <strong style={{ color: "var(--text)" }}>{chunks}</strong> })}</p>
                </div>
              </div>
            )}

            {/* STEP 6 · character */}
            {step === 6 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>{t("companionStep.eyebrow")}</div>
                <h1 style={cardTitle}>{t("companionStep.title")}</h1>
                <p style={{ ...lead, margin: "0 0 22px" }}>{t("companionStep.lead")}</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14 }}>
                  {CHAR_DEFS.map((c) => {
                    const seld = character === c.id;
                    const vstate = voiceStateFor(c.id);
                    return (
                      <div key={c.id} onClick={() => setCharacter(c.id)} role="button" tabIndex={0} aria-pressed={seld} className="ob-char" style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 9, textAlign: "center", padding: "34px 14px 14px", border: "1.5px solid", borderColor: seld ? "var(--brand)" : "var(--border-2)", borderRadius: 18, background: seld ? "rgba(140,111,234,.12)" : "rgba(255,255,255,.04)", cursor: "pointer", transition: "border-color .18s,background .18s,transform .12s" }}>
                        {c.featured && <span style={{ position: "absolute", top: 10, right: 10, WebkitTextFillColor: "initial", fontSize: 10.5, fontWeight: 700, letterSpacing: ".02em", color: "#1a1030", background: "var(--neon)", padding: "3px 9px", borderRadius: 999, boxShadow: "0 3px 8px rgba(255,98,56,.4)" }}>{t("companionStep.suggested")}</span>}
                        <span style={{ position: "relative", width: 58, height: 58, borderRadius: 16, display: "grid", placeItems: "center", background: c.bg, border: "1px solid var(--border-2)", padding: 6 }}>
                          <Sprite name={c.id} />
                        </span>
                        <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>{t(`chars.${c.id}.name`)}</div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--accent)", lineHeight: 1.3 }}>{t(`chars.${c.id}.role`)}</div>
                        <div style={{ fontSize: 12, color: "var(--text-faint)", lineHeight: 1.45, minHeight: 34 }}>{t(`chars.${c.id}.persona`)}</div>
                        <button type="button" onClick={(e) => { e.stopPropagation(); playVoice(c.id); }} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 32, padding: "0 12px", border: "1px solid var(--border-2)", borderRadius: 999, background: "var(--surface-2)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                          {vstate === "playing" ? (
                            <>
                              <span style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 13 }}>
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out infinite" }} />
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out .2s infinite" }} />
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out .4s infinite" }} />
                              </span>
                              {t("voice.playing")}
                            </>
                          ) : vstate === "loading" ? (
                            <><Icon.Loading size={16} aria-hidden style={{ animation: "sd-spin 1s linear infinite" }} /> {t("voice.loading")}</>
                          ) : (
                            <><Icon.Volume size={16} aria-hidden /> {t("voice.preview")}</>
                          )}
                        </button>
                        {seld && <span style={{ position: "absolute", top: 11, left: 11, width: 22, height: 22, borderRadius: "50%", background: "var(--neon)", color: "#1a1030", fontWeight: 800, fontSize: 12, display: "grid", placeItems: "center", WebkitTextFillColor: "initial" }}><Icon.Check size={14} aria-hidden /></span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 5 · result */}
            {step === 5 && (
              <div style={{ position: "relative", flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 16, overflow: "hidden" }}>
                <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                  {confetti.map((p, i) => (
                    <span key={i} style={{ position: "absolute", top: -30, left: `${p.left}%`, width: p.w, height: p.h, background: p.bg, borderRadius: 2, transform: `rotate(${p.rot}deg)`, animation: `ob-fall ${p.dur}s linear ${p.delay}s infinite` }} />
                  ))}
                </div>
                <span style={{ position: "relative", width: 74, height: 74, borderRadius: 20, background: "linear-gradient(160deg,rgba(140,111,234,.45),rgba(224,82,156,.28))", border: "1px solid var(--border-2)", padding: 8, animation: "ob-bob 4.5s ease-in-out infinite" }}><Sprite name={character} /></span>
                <div style={{ position: "relative", animation: "ob-pop .5s cubic-bezier(.22,1,.36,1) both" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 10 }}>{t("result.eyebrow")}</div>
                  <div style={{ fontSize: 15, color: "var(--text-muted)", marginBottom: 6 }}>{t("result.scoreLabel")}</div>
                  <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 52, lineHeight: 1, letterSpacing: "-.02em", background: "var(--neon)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" }}>{resultRange}</div>
                  <div style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)", background: "var(--surface-2)", border: "1px solid var(--border-2)", padding: "8px 16px", borderRadius: 999 }}><span style={{ display: "grid", placeItems: "center" }}><ResultIcon size={40} aria-hidden /></span>{resultTier}</div>
                </div>
                <p style={{ position: "relative", fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "40ch", margin: "6px auto 0" }}>{resultMessage}</p>
              </div>
            )}

            {/* footer CTA */}
            {showFooter && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 26, paddingTop: 22, borderTop: "1px solid var(--border)" }}>
                <button type="button" onClick={onCta} disabled={ctaDisabled} className="ob-cta" style={{ height: 54, padding: "0 30px", border: "none", borderRadius: 14, cursor: ctaDisabled ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#1a1030", background: "var(--neon)", display: "inline-flex", alignItems: "center", gap: 9, opacity: ctaDisabled ? 0.5 : 1, boxShadow: "0 7px 22px rgba(255,98,56,.34),0 6px 0 rgba(0,0,0,.28)", transition: "transform .12s,box-shadow .12s,filter .12s" }}>
                  {busy ? t("cta.saving") : ctaLabel} {step === 6 ? <Icon.Rocket size={18} aria-hidden /> : <Icon.Next size={18} aria-hidden />}
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
    </LunaGuideProvider>
  );
}

const checkBadge: React.CSSProperties = { position: "absolute", top: 12, right: 12, width: 24, height: 24, borderRadius: "50%", background: "var(--neon)", color: "#1a1030", fontWeight: 800, fontSize: 13, display: "grid", placeItems: "center", boxShadow: "0 3px 10px rgba(255,98,56,.4)" };
const soonBadge: React.CSSProperties = { position: "absolute", top: 13, right: 13, fontSize: 10.5, fontWeight: 700, letterSpacing: ".04em", textTransform: "uppercase", color: "var(--text-faint)", background: "rgba(255,255,255,.06)", border: "1px solid var(--border)", padding: "4px 8px", borderRadius: 999 };

function OnboardingLogo() {
  const S: [string, string][] = [
    ["12.6", "7.05"], ["16.3", "7.05"], ["20", "7.05"], ["23.7", "7.05"],
    ["8.9", "10.75"], ["12.6", "10.75"], ["8.9", "14.45"], ["12.6", "14.45"],
    ["12.6", "18.15"], ["16.3", "18.15"], ["20", "18.15"], ["23.7", "18.15"],
    ["23.7", "21.85"], ["27.4", "21.85"], ["23.7", "25.55"], ["27.4", "25.55"],
    ["12.6", "29.25"], ["16.3", "29.25"], ["20", "29.25"], ["23.7", "29.25"],
  ];
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <linearGradient id="ob-lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#AB97F0" />
          <stop offset=".55" stopColor="#6F4FE3" />
          <stop offset="1" stopColor="#5A3BD0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="12" fill="url(#ob-lg)" />
      <g shapeRendering="crispEdges">
        {S.map(([x, y], i) => (<rect key={i} x={x} y={y} width="4" height="4" rx=".5" fill="#fff" />))}
      </g>
      <rect x="29.4" y="7.6" width="3.6" height="3.6" rx=".6" fill="#FFD75E" />
    </svg>
  );
}
