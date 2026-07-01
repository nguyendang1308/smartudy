"use client";

import { CSSProperties, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PixelSprite } from "@/components/PixelSprite";
import { BottomNav, Sidebar } from "@/components/Sidebar";
import { Icon } from "@/lib/icons";
import {
  ApiError,
  changeCompanion,
  getCompanions,
  getOnboardingStatus,
  type Companion,
} from "@/lib/api";
import type { SpriteName } from "@/lib/sprites";

// Per-slug visuals (avatar gradient + featured-card tints), ported from the
// design. Role/specialty/persona copy lives in i18n (characters.meta.*).
const VISUAL: Record<string, { bg: string; tintA: string; tintB: string }> = {
  luna: { bg: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", tintA: "rgba(140,111,234,.2)", tintB: "rgba(224,82,156,.08)" },
  kai: { bg: "linear-gradient(160deg,rgba(58,160,224,.34),rgba(30,92,158,.3))", tintA: "rgba(58,160,224,.18)", tintB: "rgba(30,92,158,.08)" },
  anna: { bg: "linear-gradient(160deg,rgba(110,67,41,.34),rgba(74,46,30,.3))", tintA: "rgba(181,102,60,.18)", tintB: "rgba(74,46,30,.08)" },
  park: { bg: "linear-gradient(160deg,rgba(201,195,214,.26),rgba(73,67,57,.32))", tintA: "rgba(201,195,214,.16)", tintB: "rgba(73,67,57,.1)" },
  grace: { bg: "linear-gradient(160deg,rgba(176,91,214,.32),rgba(142,63,176,.28))", tintA: "rgba(176,91,214,.18)", tintB: "rgba(142,63,176,.08)" },
};
const DEFAULT_VISUAL = VISUAL.luna;
const KNOWN = new Set(["luna", "kai", "anna", "park", "grace"]);

// Voice-preview button state → little equalizer bars while playing.
function WaveBars() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3, height: 18 }}>
      {[0, 0.12, 0.24, 0.36, 0.48].map((d, i) => (
        <span key={i} style={{ width: 3, height: 16, borderRadius: 2, background: "var(--brand)", transformOrigin: "center", display: "inline-block", animation: `ch-wave .9s ease-in-out ${d}s infinite` }} />
      ))}
    </span>
  );
}

export function Characters() {
  const t = useTranslations("characters");
  const router = useRouter();

  const [companions, setCompanions] = useState<Companion[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Voice preview (one clip at a time; stateFor(slug) drives per-button UI).
  const [voiceActive, setVoiceActive] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<"idle" | "loading" | "playing">("idle");
  const audioRef = useMemo(() => ({ current: null as HTMLAudioElement | null }), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [cs, status] = await Promise.all([getCompanions(), getOnboardingStatus()]);
        if (!alive) return;
        setCompanions(cs.companions ?? []);
        setSelectedId(status.companion_id ?? cs.companions?.[0]?.id ?? null);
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
  }, [router, t]);

  // Stop audio on unmount.
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [audioRef]);

  const stopVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setVoiceActive(null);
    setVoiceState("idle");
  };

  const playVoice = (slug: string) => {
    if (audioRef.current && voiceActive === slug) {
      stopVoice();
      return;
    }
    stopVoice();
    const audio = new Audio(`${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"}/companions/${encodeURIComponent(slug)}/preview-voice`);
    audioRef.current = audio;
    setVoiceActive(slug);
    setVoiceState("loading");
    audio.addEventListener("playing", () => setVoiceState("playing"));
    audio.addEventListener("ended", stopVoice);
    audio.addEventListener("error", stopVoice);
    void audio.play().catch(stopVoice);
  };
  const voiceFor = (slug: string) => (voiceActive === slug ? voiceState : "idle");

  const onSelect = async (c: Companion) => {
    if (c.id === selectedId || saving) return;
    setSaving(c.id);
    try {
      await changeCompanion(c.id);
      setSelectedId(c.id);
      setToast(c.name);
      window.setTimeout(() => setToast(null), 2400);
    } catch {
      /* keep previous selection on failure */
    } finally {
      setSaving(null);
    }
  };

  const metaRole = (slug: string) => (KNOWN.has(slug) ? t(`meta.${slug}.role`) : "");
  const metaSpecialty = (slug: string) => (KNOWN.has(slug) ? t(`meta.${slug}.specialty`) : "");
  const metaPersona = (slug: string, backend: string | null) => (KNOWN.has(slug) ? t(`meta.${slug}.persona`) : backend ?? "");
  const visual = (slug: string) => VISUAL[slug] ?? DEFAULT_VISUAL;

  const selected = companions.find((c) => c.id === selectedId) ?? companions[0] ?? null;

  const panel: CSSProperties = { border: "1px solid var(--border)", borderRadius: 20, background: "var(--surface)" };
  const gridCols = "repeat(auto-fill,minmax(232px,1fr))";
  const shimmer: CSSProperties = {
    background: "linear-gradient(100deg,rgba(255,255,255,.05) 30%,rgba(255,255,255,.11) 50%,rgba(255,255,255,.05) 70%)",
    backgroundSize: "760px 100%",
    animation: "ch-shimmer 1.3s linear infinite",
    border: "1px solid var(--border)",
  };

  const playBtnInner = (slug: string) => {
    const vs = voiceFor(slug);
    if (vs === "playing") return <WaveBars />;
    if (vs === "loading") return <Icon.Loading size={18} aria-hidden style={{ animation: "sd-spin .7s linear infinite" }} />;
    return <Icon.Volume size={18} aria-hidden />;
  };

  return (
    <div
      className="ch app-shell"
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
      <Sidebar active="character" companionName={selected?.name ?? "Luna"} />

      <main className="app-main" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {/* header */}
        <div className="app-head" style={{ position: "sticky", top: 0, zIndex: 10, flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "20px 32px", borderBottom: "1px solid var(--border)", background: "rgba(18,12,40,.82)", backdropFilter: "blur(10px)" }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 23, color: "#fff", letterSpacing: "-.02em", margin: "0 0 2px" }}>{t("title")}</h1>
            <div style={{ fontSize: 13, color: "var(--text-faint)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t("subtitle")}</div>
          </div>
        </div>

        <div style={{ flex: 1, padding: "26px 32px 60px", display: "flex", flexDirection: "column", gap: 20, maxWidth: 1180, width: "100%" }}>
          {error ? (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 16, padding: "60px 20px" }}>
              <span style={{ width: 64, height: 64, borderRadius: 18, display: "grid", placeItems: "center", background: "rgba(255,107,110,.12)", border: "1px solid rgba(255,107,110,.3)", color: "var(--error)" }}>
                <Icon.Warn size={30} aria-hidden />
              </span>
              <div>
                <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 18, color: "#fff", marginBottom: 6 }}>{t("errorTitle")}</div>
                <div style={{ fontSize: 14, color: "var(--text-muted)", maxWidth: "34ch" }}>{t("loadError")}</div>
              </div>
              <button type="button" onClick={() => location.reload()} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 46, padding: "0 22px", border: "none", borderRadius: 13, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, color: "#1a1030", background: "var(--neon)", cursor: "pointer", boxShadow: "0 6px 18px rgba(255,98,56,.3)" }}>
                <Icon.Loop size={17} aria-hidden /> {t("retry")}
              </button>
            </div>
          ) : loading ? (
            <>
              <div style={{ height: 168, borderRadius: 22, ...shimmer }} />
              <div style={{ display: "grid", gridTemplateColumns: gridCols, gap: 14 }}>
                {[0, 1, 2, 3, 4].map((k) => (
                  <div key={k} style={{ height: 176, borderRadius: 18, ...shimmer }} />
                ))}
              </div>
            </>
          ) : selected ? (
            <>
              {/* FEATURED current companion */}
              <div style={{ position: "relative", border: "1px solid var(--border-2)", borderRadius: 22, background: `linear-gradient(120deg,${visual(selected.slug).tintA},${visual(selected.slug).tintB} 65%,rgba(255,255,255,.02))`, padding: "26px 28px", overflow: "hidden", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 22 }}>
                <span aria-hidden="true" style={{ position: "absolute", right: -60, top: -60, width: 220, height: 220, borderRadius: "50%", background: `radial-gradient(circle,${visual(selected.slug).tintA},transparent 70%)`, pointerEvents: "none" }} />
                <div style={{ position: "relative", flex: "none", width: 132, height: 132, borderRadius: 24, background: visual(selected.slug).bg, border: "1px solid var(--border-2)", padding: 12, boxShadow: "0 14px 34px rgba(0,0,0,.4)", animation: "ch-bob 5s ease-in-out infinite" }}>
                  <PixelSprite name={selected.slug as SpriteName} ariaLabel={selected.name} />
                </div>
                <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--success)", background: "rgba(52,214,160,.12)", border: "1px solid rgba(52,214,160,.3)", padding: "5px 11px", borderRadius: 999, marginBottom: 11 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--success)" }} /> {t("companioning")}
                  </span>
                  <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 26, color: "#fff", letterSpacing: "-.02em", lineHeight: 1.1 }}>{selected.name}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "9px 0 12px" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", background: "var(--surface-2)", border: "1px solid var(--border)", padding: "4px 11px", borderRadius: 999 }}>{metaRole(selected.slug)}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--brand)", background: "rgba(140,111,234,.14)", border: "1px solid rgba(140,111,234,.28)", padding: "4px 11px", borderRadius: 999 }}>⌁ {metaSpecialty(selected.slug)}</span>
                  </div>
                  <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--text-muted)", margin: "0 0 16px", maxWidth: "52ch" }}>{metaPersona(selected.slug, selected.persona)}</p>
                  <button type="button" onClick={() => playVoice(selected.slug)} aria-label={t("playAria", { name: selected.name })} className="ch-featplay" style={{ display: "inline-flex", alignItems: "center", gap: 10, height: 46, padding: "0 20px", border: "1px solid var(--border-2)", borderRadius: 13, background: "rgba(255,255,255,.05)", color: "var(--text)", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14, cursor: "pointer", transition: "border-color .15s,background .15s" }}>
                    {playBtnInner(selected.slug)}
                    {voiceFor(selected.slug) === "playing" ? t("playing") : t("playVoice")}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 2 }}>
                <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 15, color: "var(--text)" }}>{t("allTitle")}</span>
                <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{t("count", { n: companions.length })}</span>
              </div>

              {/* GRID */}
              <div style={{ display: "grid", gridTemplateColumns: gridCols, gap: 14 }}>
                {companions.map((c) => {
                  const seld = c.id === selectedId;
                  const isSaving = saving === c.id;
                  return (
                    <div key={c.id} aria-selected={seld} className="ch-card" style={{ position: "relative", border: `1.5px solid ${seld ? "var(--brand)" : "var(--border)"}`, borderRadius: 18, background: seld ? "rgba(140,111,234,.09)" : "var(--surface)", padding: "18px 16px 16px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
                      {seld && (
                        <span aria-hidden="true" style={{ position: "absolute", top: 11, right: 11, width: 24, height: 24, borderRadius: "50%", background: "var(--brand)", color: "#fff", display: "grid", placeItems: "center", boxShadow: "0 3px 10px rgba(140,111,234,.5)" }}>
                          <Icon.Check size={14} strokeWidth={3} aria-hidden />
                        </span>
                      )}
                      <div style={{ position: "relative", width: 74, height: 74, borderRadius: 19, background: visual(c.slug).bg, border: "1px solid var(--border-2)", padding: 9, marginBottom: 12, animation: seld ? "ch-bob 5s ease-in-out infinite" : undefined }}>
                        <PixelSprite name={c.slug as SpriteName} ariaLabel={c.name} />
                      </div>
                      <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "#fff", lineHeight: 1.15 }}>{c.name}</div>
                      <div style={{ fontSize: 12, color: "var(--brand)", fontWeight: 600, marginTop: 3 }}>{metaSpecialty(c.slug)}</div>
                      <div style={{ fontSize: 12.5, color: "var(--text-faint)", lineHeight: 1.4, margin: "7px 0 14px", minHeight: 34 }}>{metaPersona(c.slug, c.persona)}</div>
                      <div style={{ display: "flex", gap: 8, width: "100%", marginTop: "auto" }}>
                        <button type="button" onClick={() => playVoice(c.slug)} aria-label={t("playAria", { name: c.name })} className="ch-play" style={{ flex: "none", width: 44, height: 44, border: "1px solid var(--border-2)", borderRadius: 12, background: "rgba(255,255,255,.04)", color: voiceFor(c.slug) === "playing" ? "var(--brand)" : "var(--text-muted)", cursor: "pointer", display: "grid", placeItems: "center", transition: "border-color .15s" }}>
                          {playBtnInner(c.slug)}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelect(c)}
                          disabled={seld || isSaving}
                          aria-pressed={seld}
                          className="ch-select"
                          style={{
                            flex: 1,
                            height: 44,
                            border: "none",
                            borderRadius: 12,
                            cursor: isSaving ? "wait" : seld ? "default" : "pointer",
                            fontFamily: "var(--font-heading)",
                            fontWeight: 700,
                            fontSize: 13.5,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 7,
                            background: isSaving ? "var(--neon)" : seld ? "rgba(140,111,234,.18)" : "rgba(255,255,255,.06)",
                            color: isSaving ? "#1a1030" : seld ? "var(--brand)" : "var(--text)",
                            boxShadow: isSaving ? "0 5px 14px rgba(255,98,56,.3)" : "none",
                          }}
                        >
                          {isSaving ? (
                            <Icon.Loading size={16} aria-hidden style={{ animation: "sd-spin .7s linear infinite", color: "#1a1030" }} />
                          ) : seld ? (
                            <>
                              <Icon.Check size={15} aria-hidden /> {t("selected")}
                            </>
                          ) : (
                            t("select")
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 4, padding: "12px 15px", ...panel, borderRadius: 14, fontSize: 12.5, color: "var(--text-muted)" }}>
                <Icon.Help size={16} aria-hidden style={{ flex: "none", color: "var(--brand)" }} />
                {t("footer")}
              </div>
            </>
          ) : null}
        </div>

        <BottomNav active="character" />
      </main>

      {toast && (
        <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", bottom: 30, transform: "translateX(-50%)", zIndex: 60, display: "flex", alignItems: "center", gap: 11, padding: "13px 18px", border: "1px solid rgba(52,214,160,.4)", borderRadius: 14, background: "rgba(16,32,26,.97)", boxShadow: "0 16px 40px rgba(0,0,0,.5)", animation: "ch-slidein .32s ease-out" }}>
          <span style={{ flex: "none", width: 26, height: 26, borderRadius: "50%", background: "var(--success)", color: "#0c1f18", display: "grid", placeItems: "center" }}>
            <Icon.Check size={15} strokeWidth={3} aria-hidden />
          </span>
          <span style={{ fontSize: 14, color: "var(--text)" }}>{t("changedTo", { name: toast })}</span>
        </div>
      )}
    </div>
  );
}
