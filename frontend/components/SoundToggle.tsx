"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";
import { isSoundMuted, playSound, setSoundMuted } from "@/lib/sfx";

// A compact mute toggle for SFX. Persists to localStorage (via lib/sfx) and stays
// in sync across instances through the "smartudy:sound-muted" event. `variant`
// picks the chrome: "chip" (sidebar row) or "icon" (header icon button).
export function SoundToggle({ variant = "icon" }: { variant?: "icon" | "chip" }) {
  const t = useTranslations("settings");
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMuted(isSoundMuted());
    setReady(true);
    const onChange = (e: Event) => setMuted(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener("smartudy:sound-muted", onChange);
    return () => window.removeEventListener("smartudy:sound-muted", onChange);
  }, []);

  const toggle = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    if (!next) playSound("correct"); // little confirmation cue when turning ON
  };

  const label = muted ? t("soundOn") : t("soundOff");
  const IconEl = muted ? Icon.Mute : Icon.Volume;

  if (variant === "chip") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={!muted}
        aria-label={label}
        title={label}
        className="sb-nav"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          height: 44,
          padding: "0 14px",
          border: "1px solid var(--border)",
          borderRadius: 13,
          background: "var(--surface)",
          color: "var(--text-muted)",
          cursor: "pointer",
          fontFamily: "var(--font-body)",
          fontSize: 13.5,
          fontWeight: 600,
          visibility: ready ? "visible" : "hidden",
        }}
      >
        <span style={{ display: "grid", placeItems: "center", width: 22, height: 22, color: muted ? "var(--text-faint)" : "var(--brand)" }}>
          <IconEl size={19} aria-hidden />
        </span>
        {t("sound")}
        <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 700, color: muted ? "var(--text-faint)" : "var(--success)" }}>{muted ? "OFF" : "ON"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={!muted}
      aria-label={label}
      title={label}
      className="ls-back"
      style={{
        flex: "none",
        width: 40,
        height: 40,
        borderRadius: 12,
        border: "1px solid var(--border-2)",
        background: "var(--surface)",
        color: muted ? "var(--text-faint)" : "var(--brand)",
        cursor: "pointer",
        display: "grid",
        placeItems: "center",
        visibility: ready ? "visible" : "hidden",
        transition: "border-color .15s,color .15s",
      }}
    >
      <IconEl size={18} aria-hidden />
    </button>
  );
}
