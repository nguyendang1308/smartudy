"use client";

import { CSSProperties, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { PixelSprite } from "@/components/PixelSprite";
import { BottomNav, Sidebar } from "@/components/Sidebar";
import { Icon } from "@/lib/icons";
import { setLocale } from "@/app/actions/locale";
import { isSoundMuted, setSoundMuted } from "@/lib/sfx";
import {
  ApiError,
  clearSession,
  getHome,
  getProgress,
  getUser,
  setDailyGoal,
} from "@/lib/api";

const GUIDE_KEY = "smartudy_luna_guide_done"; // mirrors LunaGuide.tsx
const GOAL_OPTIONS = [5, 10, 15, 20];

type ProfileData = {
  name: string;
  email: string;
  band: string;
  levelLabel: string;
  level: number;
  xpInto: number;
  xpTotal: number;
  streak: number;
  lessons: number;
  companionName: string;
  goal: number;
};

export function Profile() {
  const t = useTranslations("profile");
  const locale = useLocale();
  const router = useRouter();

  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // settings state
  const [soundOn, setSoundOn] = useState(true);
  const [notif, setNotif] = useState(true);
  const [goal, setGoal] = useState(10);
  const [langOpen, setLangOpen] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [langPending, startLang] = useTransition();

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };
  const flashSaved = (key: string) => {
    setSavedKey(key);
    setTimeout(() => setSavedKey((k) => (k === key ? null : k)), 2000);
  };

  const load = useMemo(
    () => async () => {
      setLoading(true);
      try {
        const [prog, home] = await Promise.all([getProgress(), getHome()]);
        const u = getUser();
        setData({
          name: u?.name ?? "—",
          email: u?.email ?? "",
          band: prog.overview.band || "—",
          levelLabel: prog.overview.level_label || "",
          level: prog.overview.level,
          xpInto: prog.overview.xp_into_level,
          xpTotal: prog.overview.xp_into_level + prog.overview.xp_to_next,
          streak: prog.overview.streak,
          lessons: prog.overview.lessons_done,
          companionName: home.companion.name,
          goal: home.daily_goal.target_min || 10,
        });
        setGoal(home.daily_goal.target_min || 10);
        setError("");
      } catch (e) {
        if (e instanceof ApiError && e.code === "onboarding_required") {
          router.replace("/onboarding");
          return;
        }
        setError(e instanceof ApiError ? e.message : t("loadError"));
      } finally {
        setLoading(false);
      }
    },
    [router, t],
  );

  useEffect(() => {
    setSoundOn(!isSoundMuted());
    const onMute = (e: Event) => setSoundOn(!(e as CustomEvent<boolean>).detail);
    window.addEventListener("smartudy:sound-muted", onMute);
    void load();
    return () => {
      window.removeEventListener("smartudy:sound-muted", onMute);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [load]);

  // ----- actions -----
  const changeLang = (code: string) => {
    setLangOpen(false);
    if (code === locale) return;
    startLang(async () => {
      await setLocale(code);
      router.refresh();
    });
  };
  const toggleSound = () => {
    const next = !soundOn;
    setSoundMuted(!next);
    setSoundOn(next);
    flashSaved("sound");
  };
  const chooseGoal = async (g: number) => {
    if (g === goal || savingKey) return;
    setSavingKey("goal");
    setGoal(g);
    try {
      await setDailyGoal(g);
      flashSaved("goal");
    } catch {
      /* keep optimistic value; a reload will resync */
    } finally {
      setSavingKey(null);
    }
  };
  const resetGuide = () => {
    try {
      localStorage.removeItem(GUIDE_KEY);
    } catch {
      /* ignore */
    }
    showToast(t("guideReset"));
  };
  const logout = () => {
    showToast(t("loggingOut"));
    clearSession();
    setTimeout(() => router.replace("/"), 500);
  };

  // ----- render helpers -----
  const panel: CSSProperties = { border: "1px solid var(--border)", borderRadius: 20, background: "var(--surface)" };
  const group: CSSProperties = { border: "1px solid var(--border)", borderRadius: 18, background: "var(--surface)", overflow: "hidden" };
  const groupLabel: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--text-faint)", margin: "0 4px 10px" };
  const iconWrap: CSSProperties = { flex: "none", width: 38, height: 38, borderRadius: 11, display: "grid", placeItems: "center" };
  const rowTitle: CSSProperties = { fontSize: 14.5, fontWeight: 600, color: "var(--text)" };
  const rowSub: CSSProperties = { fontSize: 12.5, color: "var(--text-faint)" };
  const shimmer: CSSProperties = { background: "linear-gradient(100deg,rgba(255,255,255,.05) 30%,rgba(255,255,255,.11) 50%,rgba(255,255,255,.05) 70%)", backgroundSize: "760px 100%", animation: "pf-shimmer 1.3s linear infinite", border: "1px solid var(--border)" };

  const SavedTag = ({ k }: { k: string }) => {
    if (savingKey === k) return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: "var(--text-faint)" }}><span style={{ width: 12, height: 12, borderRadius: "50%", border: "2px solid rgba(255,255,255,.25)", borderTopColor: "var(--brand)", display: "inline-block", animation: "sd-spin .7s linear infinite" }} /> {t("saving")}</span>;
    if (savedKey === k) return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, color: "var(--success)", animation: "pf-fadeout 2s ease-out forwards" }}><Icon.Check size={13} strokeWidth={3} aria-hidden /> {t("saved")}</span>;
    return null;
  };

  const Toggle = ({ on, onClick, aria }: { on: boolean; onClick: () => void; aria: string }) => (
    <button type="button" onClick={onClick} role="switch" aria-checked={on} aria-label={aria} style={{ flex: "none", width: 48, height: 28, border: "none", borderRadius: 999, background: on ? "var(--brand)" : "rgba(255,255,255,.14)", position: "relative", cursor: "pointer", transition: "background .2s" }}>
      <span style={{ position: "absolute", top: 3, left: on ? 23 : 3, width: 22, height: 22, borderRadius: "50%", background: "#fff", transition: "left .2s", boxShadow: "0 2px 5px rgba(0,0,0,.3)" }} />
    </button>
  );

  return (
    <div className="pf app-shell" style={{ minHeight: "100vh", display: "flex", alignItems: "flex-start", backgroundColor: "#120E26", backgroundImage: "radial-gradient(900px 600px at 78% -8%,rgba(111,79,227,.2),transparent 60%),radial-gradient(700px 560px at 6% 110%,rgba(224,82,156,.07),transparent 55%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)", backgroundSize: "auto,auto,44px 44px,44px 44px", color: "var(--text-muted)", fontFamily: "var(--font-body)" }}>
      <Sidebar active="profile" companionName={data?.companionName ?? "Luna"} />

      <main className="app-main" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div className="app-head" style={{ position: "sticky", top: 0, zIndex: 10, flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "20px 32px", borderBottom: "1px solid var(--border)", background: "rgba(18,12,40,.9)", backdropFilter: "blur(10px)" }}>
          <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 23, color: "#fff", letterSpacing: "-.02em", margin: 0 }}>{t("title")}</h1>
        </div>

        <div style={{ flex: 1, padding: "26px 32px 60px", maxWidth: 1180, width: "100%" }}>
          {error ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 16, padding: "80px 20px" }}>
              <span style={{ width: 64, height: 64, borderRadius: 18, display: "grid", placeItems: "center", background: "rgba(255,107,110,.12)", border: "1px solid rgba(255,107,110,.3)", color: "var(--error)" }}><Icon.Warn size={30} aria-hidden /></span>
              <div>
                <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 18, color: "#fff", marginBottom: 6 }}>{t("errorTitle")}</div>
                <div style={{ fontSize: 14, color: "var(--text-muted)", maxWidth: "34ch" }}>{t("loadError")}</div>
              </div>
              <button type="button" onClick={() => location.reload()} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 46, padding: "0 22px", border: "none", borderRadius: 13, fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, color: "#1a1030", background: "var(--neon)", cursor: "pointer", boxShadow: "0 6px 18px rgba(255,98,56,.3)" }}><Icon.Loop size={17} aria-hidden /> {t("retry")}</button>
            </div>
          ) : loading || !data ? (
            <div className="pf-grid" style={{ display: "grid", gridTemplateColumns: "minmax(280px,320px) minmax(0,1fr)", gap: 20, alignItems: "start" }}>
              <div style={{ height: 300, borderRadius: 20, ...shimmer }} />
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[0, 1, 2, 3].map((k) => <div key={k} style={{ height: 66, borderRadius: 16, ...shimmer }} />)}
              </div>
            </div>
          ) : (
            <div className="pf-grid" style={{ display: "grid", gridTemplateColumns: "minmax(280px,320px) minmax(0,1fr)", gap: 20, alignItems: "start" }}>
              {/* LEFT column */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {/* profile header */}
                <div style={{ position: "relative", border: "1px solid var(--border-2)", borderRadius: 20, background: "linear-gradient(160deg,rgba(140,111,234,.16),rgba(224,82,156,.05) 65%,rgba(255,255,255,.02))", padding: 24, overflow: "hidden", textAlign: "center" }}>
                  <span aria-hidden="true" style={{ position: "absolute", right: -50, top: -50, width: 180, height: 180, borderRadius: "50%", background: "radial-gradient(circle,rgba(255,98,56,.18),transparent 70%)", pointerEvents: "none" }} />
                  <div style={{ position: "relative", width: 84, height: 84, margin: "0 auto 14px", borderRadius: 24, background: "var(--neon)", display: "grid", placeItems: "center", fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 34, color: "#1a1030", boxShadow: "0 12px 30px rgba(255,98,56,.32)" }}>{(data.name[0] || "?").toUpperCase()}</div>
                  <div style={{ fontFamily: "var(--font-heading)", fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-.02em" }}>{data.name}</div>
                  <div style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 3, wordBreak: "break-word" }}>{data.email}</div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 14, padding: "7px 14px", borderRadius: 999, background: "rgba(255,215,94,.1)", border: "1px solid rgba(255,215,94,.3)" }}>
                    <Icon.Trophy size={14} aria-hidden style={{ color: "var(--gold)" }} />
                    <span style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 13, color: "var(--gold)" }}>{data.band}{data.levelLabel ? ` · ${data.levelLabel}` : ""}</span>
                  </div>
                </div>

                {/* quick stats */}
                <div style={{ ...panel, padding: "18px 20px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                    <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5, color: "var(--text)" }}>{t("summaryTitle")}</span>
                    <button type="button" onClick={() => router.push("/progress")} style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "none", fontFamily: "var(--font-body)", fontSize: 12.5, fontWeight: 600, color: "var(--brand)", cursor: "pointer" }}>{t("detail")} <Icon.ChevronRight size={14} aria-hidden /></button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <div style={{ textAlign: "center", padding: "12px 6px", border: "1px solid var(--border)", borderRadius: 14, background: "rgba(255,255,255,.02)" }}>
                      <div style={{ display: "flex", justifyContent: "center", color: "var(--brand)", marginBottom: 5 }}><Icon.Level size={15} aria-hidden /></div>
                      <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 19, color: "#fff", lineHeight: 1 }}>{t("levelPrefix")} {data.level}</div>
                      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>{t("xpLabel", { into: data.xpInto, total: data.xpTotal })}</div>
                    </div>
                    <div style={{ textAlign: "center", padding: "12px 6px", border: "1px solid var(--border)", borderRadius: 14, background: "rgba(255,255,255,.02)" }}>
                      <div style={{ display: "flex", justifyContent: "center", color: "#FF7A1A", marginBottom: 5, animation: "pf-flame 1.6s ease-in-out infinite" }}><Icon.Streak size={16} aria-hidden /></div>
                      <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 19, color: "#fff", lineHeight: 1 }}>{data.streak}</div>
                      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>{t("streakLabel")}</div>
                    </div>
                    <div style={{ textAlign: "center", padding: "12px 6px", border: "1px solid var(--border)", borderRadius: 14, background: "rgba(255,255,255,.02)" }}>
                      <div style={{ display: "flex", justifyContent: "center", color: "var(--cyan)", marginBottom: 5 }}><Icon.Books size={16} aria-hidden /></div>
                      <div style={{ fontFamily: "var(--font-numeric)", fontWeight: 700, fontSize: 19, color: "#fff", lineHeight: 1 }}>{data.lessons}</div>
                      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>{t("lessonsLabel")}</div>
                    </div>
                  </div>
                </div>

                {/* logout */}
                <div style={{ ...panel, padding: 8 }}>
                  <button type="button" onClick={logout} className="pf-logout" style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, height: 52, padding: "0 14px", border: "none", borderRadius: 14, background: "transparent", cursor: "pointer", color: "var(--error)" }}>
                    <span style={{ ...iconWrap, background: "rgba(255,107,110,.12)" }}><Icon.Logout size={18} aria-hidden /></span>
                    <span style={{ flex: 1, textAlign: "left", fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14.5 }}>{t("logout")}</span>
                  </button>
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontSize: 12, color: "var(--text-faint)" }}>
                  <span>{t("terms")}</span><span style={{ opacity: 0.4 }}>·</span><span>{t("privacy")}</span><span style={{ opacity: 0.4 }}>·</span><span>v1.4.0</span>
                </div>
              </div>

              {/* RIGHT column: settings */}
              <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
                {/* Preferences */}
                <div>
                  <div style={groupLabel}>{t("groupPrefs")}</div>
                  <div style={group}>
                    {/* language */}
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
                      <span style={{ ...iconWrap, background: "rgba(140,111,234,.14)", color: "var(--brand)" }}><Icon.Language size={19} aria-hidden /></span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("language")}</div><div style={rowSub}>{t("languageSub")}</div></div>
                      <div style={{ position: "relative", flex: "none", opacity: langPending ? 0.6 : 1 }}>
                        <button type="button" onClick={() => setLangOpen((v) => !v)} aria-expanded={langOpen} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 40, padding: "0 12px", border: `1.5px solid ${langOpen ? "var(--brand)" : "var(--border-2)"}`, borderRadius: 11, background: langOpen ? "rgba(140,111,234,.12)" : "rgba(255,255,255,.04)", color: "var(--text)", fontFamily: "var(--font-body)", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
                          {locale === "en" ? "English" : "Tiếng Việt"} <span style={{ display: "inline-flex", color: "var(--text-faint)", transform: langOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }}><Icon.ChevronRight size={13} aria-hidden style={{ transform: "rotate(90deg)" }} /></span>
                        </button>
                        {langOpen && (
                          <>
                            <div onClick={() => setLangOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 4 }} />
                            <div role="listbox" style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 5, width: 170, border: "1px solid var(--border-2)", borderRadius: 13, background: "#171033", boxShadow: "0 18px 40px rgba(0,0,0,.5)", padding: 6 }}>
                              {[{ id: "vi", name: "Tiếng Việt" }, { id: "en", name: "English" }].map((o) => {
                                const sel = locale === o.id;
                                return (
                                  <button key={o.id} type="button" onClick={() => changeLang(o.id)} role="option" aria-selected={sel} className="pf-langopt" style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, height: 42, padding: "0 11px", border: "none", borderRadius: 9, background: sel ? "rgba(140,111,234,.14)" : "transparent", cursor: "pointer", textAlign: "left" }}>
                                    <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>{o.name}</span>
                                    {sel && <Icon.Check size={16} aria-hidden style={{ color: "var(--brand)" }} />}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* sound */}
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
                      <span style={{ ...iconWrap, background: "var(--surface-2)", color: soundOn ? "var(--text-muted)" : "var(--text-faint)" }}>{soundOn ? <Icon.Volume size={19} aria-hidden /> : <Icon.Mute size={19} aria-hidden />}</span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("sound")}</div><div style={rowSub}>{soundOn ? t("soundOn") : t("soundOff")}</div></div>
                      <SavedTag k="sound" />
                      <Toggle on={soundOn} onClick={toggleSound} aria={t("soundToggleAria")} />
                    </div>

                    {/* daily goal */}
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 13, minHeight: 64, padding: "14px 16px" }}>
                      <span style={{ ...iconWrap, background: "rgba(255,98,56,.14)", color: "var(--accent)" }}><Icon.Goal size={19} aria-hidden /></span>
                      <div style={{ flex: 1, minWidth: 120 }}><div style={rowTitle}>{t("goal")}</div><div style={rowSub}>{t("goalSub")}</div></div>
                      <SavedTag k="goal" />
                      <div style={{ flex: "none", display: "flex", gap: 4, padding: 4, background: "rgba(255,255,255,.04)", border: "1px solid var(--border)", borderRadius: 11 }}>
                        {GOAL_OPTIONS.map((g) => {
                          const sel = goal === g;
                          return (
                            <button key={g} type="button" onClick={() => chooseGoal(g)} aria-pressed={sel} style={{ height: 34, minWidth: 44, padding: "0 10px", border: "none", borderRadius: 8, cursor: "pointer", fontFamily: "var(--font-numeric)", fontSize: 13, fontWeight: 700, background: sel ? "var(--brand)" : "transparent", color: sel ? "#fff" : "var(--text-muted)", boxShadow: sel ? "0 2px 8px rgba(140,111,234,.4)" : "none", transition: "all .15s" }}>{g}</button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Learning */}
                <div>
                  <div style={groupLabel}>{t("groupLearning")}</div>
                  <div style={group}>
                    <button type="button" onClick={() => router.push("/character")} className="pf-row" style={{ width: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px", border: "none", borderBottom: "1px solid var(--border)", background: "transparent", cursor: "pointer", textAlign: "left" }}>
                      <span style={{ ...iconWrap, background: "linear-gradient(160deg,rgba(140,111,234,.4),rgba(224,82,156,.25))", border: "1px solid var(--border-2)", padding: 4 }}><PixelSprite name="luna" ariaLabel="Luna" /></span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("companion")}</div><div style={rowSub}>{t("companionSub", { name: data.companionName })}</div></div>
                      <Icon.ChevronRight size={17} aria-hidden style={{ flex: "none", color: "var(--text-faint)" }} />
                    </button>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px" }}>
                      <span style={{ ...iconWrap, background: "var(--surface-2)", color: "var(--brand)" }}><Icon.Help size={19} aria-hidden /></span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("guide")}</div><div style={rowSub}>{t("guideSub")}</div></div>
                      <button type="button" onClick={resetGuide} className="pf-outbtn" style={{ flex: "none", height: 40, padding: "0 15px", border: "1px solid var(--border-2)", borderRadius: 11, background: "rgba(255,255,255,.04)", color: "var(--text)", fontFamily: "var(--font-body)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t("guideAction")}</button>
                    </div>
                  </div>
                </div>

                {/* Security */}
                <div>
                  <div style={groupLabel}>{t("groupSecurity")}</div>
                  <div style={group}>
                    <button type="button" onClick={() => showToast(t("comingSoon"))} className="pf-row" style={{ width: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px", border: "none", borderBottom: "1px solid var(--border)", background: "transparent", cursor: "pointer", textAlign: "left" }}>
                      <span style={{ ...iconWrap, background: "var(--surface-2)", color: "var(--text-muted)" }}><Icon.Password size={19} aria-hidden /></span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("changePassword")}</div></div>
                      <Icon.ChevronRight size={17} aria-hidden style={{ flex: "none", color: "var(--text-faint)" }} />
                    </button>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "13px 12px", minHeight: 64, padding: "12px 16px" }}>
                      <span style={{ ...iconWrap, background: "var(--surface-2)", color: "var(--text-muted)" }}><Icon.Bell size={19} aria-hidden /></span>
                      <div style={{ flex: "1 1 150px", minWidth: 140 }}><div style={rowTitle}>{t("notif")}</div><div style={rowSub}>{t("notifSub")}</div></div>
                      <Toggle on={notif} onClick={() => { setNotif((v) => !v); showToast(t("comingSoon")); }} aria={t("notifToggleAria")} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <BottomNav active="profile" />
      </main>

      {toast && (
        <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", bottom: 30, transform: "translateX(-50%)", zIndex: 60, display: "flex", alignItems: "center", gap: 11, padding: "13px 18px", border: "1px solid rgba(52,214,160,.4)", borderRadius: 14, background: "rgba(16,32,26,.97)", boxShadow: "0 16px 40px rgba(0,0,0,.5)", animation: "pf-slidein .32s ease-out" }}>
          <span style={{ flex: "none", width: 26, height: 26, borderRadius: "50%", background: "var(--success)", color: "#0c1f18", display: "grid", placeItems: "center" }}><Icon.Check size={15} strokeWidth={3} aria-hidden /></span>
          <span style={{ fontSize: 14, color: "var(--text)" }}>{toast}</span>
        </div>
      )}
    </div>
  );
}
