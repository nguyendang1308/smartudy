"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PIX, type SpriteName } from "@/lib/sprites";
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

const LEVELS = [
  { name: "Mất gốc", desc: "Gần như chưa học, bắt đầu lại từ đầu." },
  { name: "Mới bắt đầu", desc: "Biết vài từ và câu đơn giản." },
  { name: "Cơ bản", desc: "Hiểu câu ngắn, giao tiếp đơn giản." },
  { name: "Trung cấp", desc: "Đọc/nghe ý chính, còn vấp ngữ pháp." },
  { name: "Khá vững", desc: "Xử lý tốt hầu hết tình huống quen thuộc." },
  { name: "Thành thạo", desc: "Tự tin với văn bản & hội thoại phức tạp." },
];

type SkillKey = "reading" | "listening" | "speaking" | "writing";
const SKILL_META: Record<SkillKey, { name: string; en: string; emoji: string }> = {
  reading: { name: "Đọc", en: "Reading", emoji: "📖" },
  listening: { name: "Nghe", en: "Listening", emoji: "🎧" },
  speaking: { name: "Nói", en: "Speaking", emoji: "🗣️" },
  writing: { name: "Viết", en: "Writing", emoji: "✍️" },
};
const SKILL_ORDER: SkillKey[] = ["reading", "listening", "speaking", "writing"];

const CERT_DEFS = [
  { id: "toeic", name: "TOEIC", desc: "Listening & Reading", emoji: "🎯" },
  { id: "ielts", name: "IELTS", desc: "Academic & General", emoji: "🌍", soon: true },
  { id: "toefl", name: "TOEFL iBT", desc: "Internet-based Test", emoji: "🎓", soon: true },
  { id: "cefr", name: "CEFR (B1–C1)", desc: "Khung tham chiếu", emoji: "📊", soon: true },
];

const CHAR_DEFS: { id: SpriteName; name: string; role: string; persona: string; featured?: boolean; bg: string }[] = [
  { id: "luna", name: "Luna", role: "Dịu dàng · cho người mới", persona: "Kiên nhẫn, đi từng bước nhỏ và luôn khích lệ.", featured: true, bg: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))" },
  { id: "kai", name: "Kai", role: "Năng động · hội thoại", persona: "Vui tính, học qua tình huống đời thường.", bg: "linear-gradient(160deg,rgba(58,160,224,.34),rgba(30,92,158,.3))" },
  { id: "anna", name: "Ms. Anna", role: "Nghiêm túc · kỹ thuật làm bài", persona: "Chuẩn chỉnh ngữ pháp và mẹo phòng thi.", bg: "linear-gradient(160deg,rgba(110,67,41,.34),rgba(74,46,30,.32))" },
  { id: "park", name: "Prof. Park", role: "Hài hước · ghi nhớ lâu", persona: "Dạy từ vựng bằng câu chuyện khó quên.", bg: "linear-gradient(160deg,rgba(201,195,214,.26),rgba(73,67,57,.32))" },
  { id: "grace", name: "Grace", role: "Ấm áp · luyện nghe", persona: "Nói chậm, rõ — hợp khi bạn mới luyện Nghe.", bg: "linear-gradient(160deg,rgba(176,91,214,.32),rgba(142,63,176,.28))" },
];

// Emoji per placed band label (for the result screen).
const BAND_EMOJI: Record<string, string> = {
  Starter: "🌱",
  Elementary: "🌤️",
  Intermediate: "⭐",
  "Upper-Intermediate": "🚀",
  Advanced: "🔥",
  Proficient: "🏆",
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
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [cert, setCert] = useState("toeic");
  const [skills, setSkills] = useState<SkillKey[]>(["reading", "listening"]);
  const [ratings, setRatings] = useState<Record<SkillKey, number>>({ reading: 2, listening: 1, speaking: 0, writing: 0 });
  const [qIndex, setQIndex] = useState(0);
  const [answersById, setAnswersById] = useState<Record<string, number>>({});
  const [character, setCharacter] = useState<SpriteName>("luna");
  const [playing, setPlaying] = useState<string | null>(null);
  const [confetti] = useState<Confetto[]>(makeConfetti);

  // API-backed state
  const [options, setOptions] = useState<OnboardingOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState("");
  const [needTest, setNeedTest] = useState(true);
  const [placement, setPlacement] = useState<PlacementTest | null>(null);
  const [placed, setPlaced] = useState<{ range: string; label: string } | null>(null);

  const playTimer = useRef<ReturnType<typeof setTimeout>>();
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
        if (alive) setApiError(e instanceof ApiError ? e.message : "Không tải được dữ liệu thiết lập.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [router]);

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
    setPlaying(null);
  }, []);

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
      clearTimeout(playTimer.current);
    },
    [onMove, onUp],
  );

  const toggleSkill = (k: SkillKey) =>
    setSkills((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const playVoice = (id: string) => {
    setPlaying(id);
    clearTimeout(playTimer.current);
    playTimer.current = setTimeout(() => setPlaying((p) => (p === id ? null : p)), 1800);
  };

  /* ── placement test (backend-driven) ───────────────────────────────────── */
  const questions = placement?.questions ?? [];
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
      goStep(5); // → choose companion, then result (step 6)
    } catch (e) {
      setApiError(e instanceof ApiError ? e.message : "Không chấm được bài, thử lại nhé.");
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
        if (!certId) throw new ApiError("Chưa tải được chứng chỉ.", { status: 0 });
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
        await apiSetCompanion(companionIdBySlug[character]);
        goStep(6);
      } else if (step === 6) {
        await completeOnboarding();
        router.push("/home");
      }
    } catch (e) {
      setApiError(e instanceof ApiError ? e.message : "Có lỗi xảy ra, thử lại nhé.");
    } finally {
      setBusy(false);
    }
  };

  /* ── derived view data ─────────────────────────────────────────────────── */
  const segs = Array.from({ length: 6 }, (_, i) => {
    const on = i + 1 <= step;
    return { bg: on ? NEON : "rgba(255,255,255,.08)", glow: on ? "0 0 10px rgba(255,98,56,.4)" : "none" };
  });

  const skillHint = skills.length === 0 ? "Hãy chọn ít nhất 1 kỹ năng để tiếp tục." : `Đã chọn ${skills.length} kỹ năng — tuyệt vời!`;

  const charName = CHAR_DEFS.find((c) => c.id === character)?.name ?? "Luna";

  const resultRange = placed?.range ?? "—";
  const resultTier = placed?.label ?? "Starter";
  const resultEmoji = BAND_EMOJI[resultTier] ?? "⭐";
  const resultMessage = `Tuyệt vời! ${charName} đã chuẩn bị lộ trình ${resultTier} với bài học mỗi ngày. Cùng bắt đầu nào!`;

  const showTest = step === 4 && needTest;
  const showSkip = step === 4 && !needTest;
  const showFooter = !(step === 4 && needTest);
  const ctaDisabled = busy || (step === 2 && skills.length === 0) || (step === 1 && !certId);
  const ctaLabel = step === 6 ? "Bắt đầu học" : "Tiếp tục";
  const ctaIcon = step === 6 ? "🚀" : "→";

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
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "6px 13px", borderRadius: 999 }}>
          Bước {step}/6
        </span>
      </header>

      <main style={{ flex: 1, display: "grid", placeItems: "center", padding: "6px 24px 56px" }}>
        <div style={{ width: "min(720px,100%)" }}>
          {/* progress + back */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22, minHeight: 38 }}>
            {step > 1 && (
              <button type="button" onClick={() => goStep(step - 1)} className="ob-back" style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", border: "1px solid var(--border-2)", borderRadius: 11, background: "var(--surface)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 13.5, fontWeight: 600, cursor: "pointer", transition: "border-color .15s,color .15s" }}>
                <span aria-hidden="true">←</span> Quay lại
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
                <span aria-hidden="true">⚠</span> {apiError}
              </div>
            )}

            {/* STEP 1 · cert */}
            {step === 1 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>Mục tiêu của bạn</div>
                <h1 style={cardTitle}>Bạn muốn chinh phục chứng chỉ nào?</h1>
                <p style={lead}>Chọn mục tiêu để Luna thiết kế lộ trình riêng cho bạn.</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  {CERT_DEFS.map((c) => {
                    const seld = !c.soon && cert === c.id;
                    return (
                      <button key={c.id} type="button" onClick={c.soon ? undefined : () => setCert(c.id)} disabled={!!c.soon} aria-pressed={seld} className="ob-card-btn" style={{ position: "relative", textAlign: "left", padding: 18, border: "1.5px solid", borderColor: c.soon ? "var(--border)" : sel(seld), borderRadius: 16, background: c.soon ? "rgba(255,255,255,.02)" : bgFor(seld), cursor: c.soon ? "not-allowed" : "pointer", opacity: c.soon ? 0.55 : 1, transition: "border-color .18s,background .18s,transform .12s" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ flex: "none", width: 46, height: 46, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 24, background: seld ? "rgba(140,111,234,.22)" : "rgba(255,255,255,.05)", border: "1px solid var(--border)" }}>{c.emoji}</span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>{c.name}</div>
                            <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{c.desc}</div>
                          </div>
                        </div>
                        {seld && <span style={checkBadge}>✓</span>}
                        {c.soon && <span style={soonBadge}>Sắp ra mắt</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2 · skills */}
            {step === 2 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>Kỹ năng</div>
                <h1 style={cardTitle}>Bạn muốn luyện kỹ năng nào?</h1>
                <p style={lead}>TOEIC bắt đầu với <strong style={{ color: "var(--text)" }}>Đọc &amp; Nghe</strong>. Nói &amp; Viết sẽ sớm có mặt.</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  {SKILL_ORDER.map((k) => {
                    const meta = SKILL_META[k];
                    const soon = k === "speaking" || k === "writing";
                    const seld = skills.includes(k);
                    return (
                      <button key={k} type="button" onClick={soon ? undefined : () => toggleSkill(k)} disabled={soon} aria-pressed={seld} className="ob-card-btn" style={{ position: "relative", textAlign: "left", padding: 18, border: "1.5px solid", borderColor: soon ? "var(--border)" : sel(seld), borderRadius: 16, background: soon ? "rgba(255,255,255,.02)" : bgFor(seld), cursor: soon ? "not-allowed" : "pointer", opacity: soon ? 0.55 : 1, transition: "border-color .18s,background .18s,transform .12s" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ flex: "none", width: 46, height: 46, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 24, background: seld ? "rgba(140,111,234,.22)" : "rgba(255,255,255,.05)", border: "1px solid var(--border)" }}>{meta.emoji}</span>
                          <div>
                            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>{meta.name}</div>
                            <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{meta.en}</div>
                          </div>
                        </div>
                        {seld && <span style={checkBadge}>✓</span>}
                        {soon && <span style={soonBadge}>Sắp ra mắt</span>}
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
                    <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-.02em" }}>Bạn tự thấy mình ở đâu? 🌙</div>
                    <div style={{ fontSize: 14, color: "var(--text-muted)" }}>Cứ thật lòng nhé — Luna sẽ chọn bài phù hợp, không chấm điểm.</div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 22, marginTop: 8 }}>
                  {skills.map((k) => {
                    const meta = SKILL_META[k];
                    const v = ratings[k];
                    const lv = LEVELS[v];
                    const fillPct = `${(v / 5) * 100}%`;
                    return (
                      <div key={k} style={{ border: "1px solid var(--border)", borderRadius: 16, background: "var(--surface)", padding: "18px 18px 20px" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 9, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}><span style={{ fontSize: 18 }}>{meta.emoji}</span>{meta.name}</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 15, color: "var(--accent)" }}>{v}/5</span>
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "3px 10px", borderRadius: 999 }}>{lv.name}</span>
                          </span>
                        </div>
                        <div role="slider" tabIndex={0} aria-label={`Tự đánh giá ${meta.name}`} aria-valuemin={0} aria-valuemax={5} aria-valuenow={v} onPointerDown={(e) => startDrag(k, e)} onKeyDown={(e) => sliderKey(k, e)} className="ob-slider" style={{ position: "relative", height: 30, display: "flex", alignItems: "center", cursor: "pointer", touchAction: "none", outline: "none" }}>
                          <div style={{ position: "absolute", left: 0, right: 0, height: 10, borderRadius: 999, background: "rgba(255,255,255,.08)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.35)" }} />
                          <div style={{ position: "absolute", left: 0, height: 10, width: fillPct, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 12px rgba(255,98,56,.45)", transition: "width .12s" }} />
                          <div style={{ position: "absolute", left: 0, right: 0, display: "flex", justifyContent: "space-between", pointerEvents: "none" }}>
                            {Array.from({ length: 6 }, (_, t) => (
                              <span key={t} style={{ width: 2, height: 14, borderRadius: 2, background: t <= v ? "rgba(26,16,48,.35)" : "rgba(255,255,255,.18)" }} />
                            ))}
                          </div>
                          <div style={{ position: "absolute", left: fillPct, transform: "translateX(-50%)", width: 24, height: 24, borderRadius: "50%", background: "#fff", border: "3px solid var(--accent)", boxShadow: "0 4px 12px rgba(255,98,56,.5)", transition: "left .12s" }} />
                        </div>
                        <div style={{ marginTop: 12, fontSize: 13, color: "var(--text-muted)" }}><strong style={{ color: "var(--text)" }}>{lv.name}</strong> — {lv.desc}</div>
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
                  <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)" }}>Mini test · xác định trình độ</span>
                  <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--text-muted)" }}>Câu {qIndex + 1}/{questions.length}</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden", marginBottom: 22 }}>
                  <div style={{ height: "100%", width: `${((qIndex + (answered ? 1 : 0)) / Math.max(1, questions.length)) * 100}%`, borderRadius: 999, background: "var(--neon)", transition: "width .35s" }} />
                </div>
                {q?.context && (
                  <div style={{ border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "14px 16px", marginBottom: 18, maxHeight: 220, overflowY: "auto" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 8 }}>
                      {q.skill_id === skillIdByCode["listening"] ? "🎧 Đoạn hội thoại" : "📖 Đoạn đọc"}
                    </div>
                    <div style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--text-muted)", whiteSpace: "pre-wrap" }}>{q.context}</div>
                  </div>
                )}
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
                    {busy ? "Đang chấm…" : isLastQ ? "Xem kết quả" : "Câu tiếp theo"} <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4 · skip */}
            {showSkip && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 18, ...fadein }}>
                <span style={{ width: 64, height: 64, borderRadius: 18, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 7, animation: "ob-bob 5s ease-in-out infinite" }}><Sprite name="luna" /></span>
                <div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--success)", background: "rgba(52,214,160,.12)", border: "1px solid rgba(52,214,160,.35)", padding: "6px 12px", borderRadius: 999, marginBottom: 14 }}>🌱 Bỏ qua bài test</div>
                  <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 24, color: "#fff", letterSpacing: "-.02em", margin: "0 0 8px" }}>Mình sẽ bắt đầu thật nhẹ nhàng</h1>
                  <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "42ch", margin: "0 auto" }}>Vì bạn mới làm quen, Luna đưa bạn vào <strong style={{ color: "var(--text)" }}>level Starter</strong> với những bài vỡ lòng. Không cần kiểm tra — cứ học rồi lên cấp dần nhé!</p>
                </div>
              </div>
            )}

            {/* STEP 5 · character */}
            {step === 5 && (
              <div style={{ flex: 1, ...fadein }}>
                <div style={eyebrow}>Bạn đồng hành AI</div>
                <h1 style={cardTitle}>Chọn người học cùng bạn</h1>
                <p style={{ ...lead, margin: "0 0 22px" }}>Mỗi nhân vật có một giọng nói &amp; cá tính riêng. Bạn đổi lúc nào cũng được.</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14 }}>
                  {CHAR_DEFS.map((c) => {
                    const seld = character === c.id;
                    const isPlaying = playing === c.id;
                    return (
                      <div key={c.id} onClick={() => setCharacter(c.id)} role="button" tabIndex={0} aria-pressed={seld} className="ob-char" style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 9, textAlign: "center", padding: "18px 14px 14px", border: "1.5px solid", borderColor: seld ? "var(--brand)" : "var(--border-2)", borderRadius: 18, background: seld ? "rgba(140,111,234,.12)" : "rgba(255,255,255,.04)", cursor: "pointer", transition: "border-color .18s,background .18s,transform .12s" }}>
                        <span style={{ position: "relative", width: 58, height: 58, borderRadius: 16, display: "grid", placeItems: "center", background: c.bg, border: "1px solid var(--border-2)", padding: 6 }}>
                          <Sprite name={c.id} />
                          {c.featured && <span style={{ position: "absolute", WebkitTextFillColor: "initial", top: -7, right: -7, fontSize: 11, fontWeight: 700, color: "#1a1030", background: "var(--neon)", padding: "2px 7px", borderRadius: 999, boxShadow: "0 3px 8px rgba(255,98,56,.4)" }}>Gợi ý</span>}
                        </span>
                        <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>{c.name}</div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--accent)", lineHeight: 1.3 }}>{c.role}</div>
                        <div style={{ fontSize: 12, color: "var(--text-faint)", lineHeight: 1.45, minHeight: 34 }}>{c.persona}</div>
                        <button type="button" onClick={(e) => { e.stopPropagation(); playVoice(c.id); }} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 32, padding: "0 12px", border: "1px solid var(--border-2)", borderRadius: 999, background: "var(--surface-2)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                          {isPlaying ? (
                            <>
                              <span style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 13 }}>
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out infinite" }} />
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out .2s infinite" }} />
                                <span style={{ width: 3, height: "100%", background: "var(--accent)", borderRadius: 2, animation: "ob-eq .6s ease-in-out .4s infinite" }} />
                              </span>
                              Đang phát
                            </>
                          ) : (
                            <><span aria-hidden="true">🔊</span> Nghe thử</>
                          )}
                        </button>
                        {seld && <span style={{ position: "absolute", top: 11, left: 11, width: 22, height: 22, borderRadius: "50%", background: "var(--neon)", color: "#1a1030", fontWeight: 800, fontSize: 12, display: "grid", placeItems: "center", WebkitTextFillColor: "initial" }}>✓</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 6 · result */}
            {step === 6 && (
              <div style={{ position: "relative", flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 16, overflow: "hidden" }}>
                <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                  {confetti.map((p, i) => (
                    <span key={i} style={{ position: "absolute", top: -30, left: `${p.left}%`, width: p.w, height: p.h, background: p.bg, borderRadius: 2, transform: `rotate(${p.rot}deg)`, animation: `ob-fall ${p.dur}s linear ${p.delay}s infinite` }} />
                  ))}
                </div>
                <span style={{ position: "relative", width: 74, height: 74, borderRadius: 20, background: "linear-gradient(160deg,rgba(140,111,234,.45),rgba(224,82,156,.28))", border: "1px solid var(--border-2)", padding: 8, animation: "ob-bob 4.5s ease-in-out infinite" }}><Sprite name={character} /></span>
                <div style={{ position: "relative", animation: "ob-pop .5s cubic-bezier(.22,1,.36,1) both" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 10 }}>🎉 Lộ trình đã sẵn sàng</div>
                  <div style={{ fontSize: 15, color: "var(--text-muted)", marginBottom: 6 }}>Điểm TOEIC dự kiến của bạn</div>
                  <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 52, lineHeight: 1, letterSpacing: "-.02em", background: "var(--neon)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" }}>{resultRange}</div>
                  <div style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)", background: "var(--surface-2)", border: "1px solid var(--border-2)", padding: "8px 16px", borderRadius: 999 }}><span style={{ fontSize: 17 }}>{resultEmoji}</span>{resultTier}</div>
                </div>
                <p style={{ position: "relative", fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", maxWidth: "40ch", margin: "6px auto 0" }}>{resultMessage}</p>
              </div>
            )}

            {/* footer CTA */}
            {showFooter && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 26, paddingTop: 22, borderTop: "1px solid var(--border)" }}>
                <button type="button" onClick={onCta} disabled={ctaDisabled} className="ob-cta" style={{ height: 54, padding: "0 30px", border: "none", borderRadius: 14, cursor: ctaDisabled ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#1a1030", background: "var(--neon)", display: "inline-flex", alignItems: "center", gap: 9, opacity: ctaDisabled ? 0.5 : 1, boxShadow: "0 7px 22px rgba(255,98,56,.34),0 6px 0 rgba(0,0,0,.28)", transition: "transform .12s,box-shadow .12s,filter .12s" }}>
                  {busy ? "Đang lưu…" : ctaLabel} <span aria-hidden="true">{ctaIcon}</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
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
