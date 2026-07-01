"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/lib/icons";

function fmt(s: number): string {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

const SPEEDS = [1, 1.25, 1.5, 0.75];
const fmtSpeed = (s: number) => `${s}x`;

// A themed audio player for the placement Listening sections (replaces the raw
// <audio controls>). Shows which conversation it is (title) so the learner can
// tell a fresh clip from a replay, plus a playback-speed toggle.
export function ListeningPlayer({ src, title }: { src: string; title?: string }) {
  const t = useTranslations("player");
  const audioRef = useRef<HTMLAudioElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [loop, setLoop] = useState(false);
  const speed = SPEEDS[speedIdx];

  // Reset position + loop when the clip changes (a new conversation).
  useEffect(() => {
    setPlaying(false);
    setCur(0);
    setDur(0);
    setLoop(false);
  }, [src]);

  // Keep the chosen speed applied across clips/reloads.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed, src]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    a.playbackRate = speed;
    if (a.paused) void a.play().catch(() => setPlaying(false));
    else a.pause();
  };

  const cycleSpeed = () => setSpeedIdx((i) => (i + 1) % SPEEDS.length);

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    const bar = barRef.current;
    if (!a || !bar || !dur) return;
    const r = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    a.currentTime = ratio * dur;
    setCur(a.currentTime);
  };

  const pct = dur > 0 ? (cur / dur) * 100 : 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <audio
        ref={audioRef}
        src={src}
        loop={loop}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setDur(e.currentTarget.duration);
          e.currentTarget.playbackRate = speed;
        }}
        onDurationChange={(e) => setDur(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        style={{ display: "none" }}
      />

      {/* play / pause */}
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? t("pause") : t("play")}
        style={{
          flex: "none",
          width: 52,
          height: 52,
          borderRadius: "50%",
          border: "none",
          cursor: "pointer",
          background: "var(--neon)",
          display: "grid",
          placeItems: "center",
          boxShadow: playing
            ? "0 0 0 6px rgba(255,98,56,.14), 0 8px 20px rgba(255,98,56,.4)"
            : "0 6px 18px rgba(255,98,56,.36)",
          transition: "box-shadow .2s",
        }}
      >
        {playing ? (
          <svg width="18" height="18" viewBox="0 0 18 18" fill="#1a1030" aria-hidden="true">
            <rect x="3" y="2" width="4.2" height="14" rx="1.3" />
            <rect x="10.8" y="2" width="4.2" height="14" rx="1.3" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="#1a1030" aria-hidden="true">
            <path d="M5 3.2c0-.9 1-1.5 1.8-1l9 6.8c.7.5.7 1.5 0 2l-9 6.8c-.8.5-1.8-.1-1.8-1V3.2z" />
          </svg>
        )}
      </button>

      {/* title + progress + time */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {title || t("conversation")}
            </span>
            {/* equalizer (animates only while playing) */}
            <span style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12, opacity: playing ? 1 : 0, transition: "opacity .2s" }} aria-hidden="true">
              {[0.5, 0.9, 0.4, 0.7].map((h, i) => (
                <span key={i} style={{ width: 3, height: `${Math.round(h * 100)}%`, borderRadius: 2, background: "var(--accent)", transformOrigin: "bottom", animation: playing ? `ob-eq .7s ease-in-out ${i * 0.1}s infinite` : "none" }} />
              ))}
            </span>
          </span>
          <span style={{ fontFamily: "var(--font-numeric)", fontSize: 12, fontWeight: 600, color: "var(--text-muted)", flex: "none" }}>
            {fmt(cur)} / {fmt(dur)}
          </span>
        </div>
        <div
          ref={barRef}
          onClick={seek}
          role="slider"
          aria-label={t("seekBar")}
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(cur)}
          style={{ position: "relative", height: 16, display: "flex", alignItems: "center", cursor: "pointer" }}
        >
          <div style={{ position: "absolute", left: 0, right: 0, height: 7, borderRadius: 999, background: "rgba(255,255,255,.12)" }} />
          <div style={{ position: "absolute", left: 0, height: 7, width: `${pct}%`, borderRadius: 999, background: "var(--neon)", boxShadow: "0 0 10px rgba(255,98,56,.4)" }} />
          <div style={{ position: "absolute", left: `${pct}%`, transform: "translateX(-50%)", width: 14, height: 14, borderRadius: "50%", background: "#fff", border: "2.5px solid var(--accent)", boxShadow: "0 2px 6px rgba(0,0,0,.4)" }} />
        </div>
      </div>

      {/* speed */}
      <button
        type="button"
        onClick={cycleSpeed}
        aria-label={t("speedLabel", { speed: fmtSpeed(speed) })}
        title={t("changeSpeed")}
        style={{
          flex: "none",
          minWidth: 46,
          height: 38,
          padding: "0 10px",
          borderRadius: 999,
          border: "1px solid var(--border-2)",
          background: speed === 1 ? "var(--surface-2)" : "rgba(140,111,234,.18)",
          color: speed === 1 ? "var(--text-muted)" : "var(--text)",
          cursor: "pointer",
          fontFamily: "var(--font-numeric)",
          fontWeight: 700,
          fontSize: 13,
        }}
      >
        {fmtSpeed(speed)}
      </button>

      {/* loop toggle — when on, the clip repeats continuously */}
      <button
        type="button"
        onClick={() => setLoop((v) => !v)}
        aria-label={loop ? t("loopOff") : t("loopOn")}
        aria-pressed={loop}
        title={loop ? t("loopActive") : t("loopRepeat")}
        style={{
          flex: "none",
          width: 38,
          height: 38,
          borderRadius: "50%",
          border: `1px solid ${loop ? "var(--brand)" : "var(--border-2)"}`,
          background: loop ? "rgba(140,111,234,.2)" : "var(--surface-2)",
          color: loop ? "var(--brand)" : "var(--text-muted)",
          cursor: "pointer",
          display: "grid",
          placeItems: "center",
          transition: "color .15s,background .15s,border-color .15s",
        }}
      >
        <Icon.Loop size={17} strokeWidth={2.25} aria-hidden />
      </button>
    </div>
  );
}
