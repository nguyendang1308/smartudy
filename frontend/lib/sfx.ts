// Lightweight sound-effects layer for learning feedback. Two sources per sound:
//   (a) a file at /public/sounds/{name}.mp3 if present (drop in nicer SFX later),
//   (b) a synthesized fallback via the Web Audio API — so it works with NO assets.
// Sounds only fire after a user gesture (submit/check click), which satisfies the
// browser autoplay policy. Respects a persisted mute setting.

export type SoundName = "correct" | "incorrect" | "quest" | "achievement" | "levelup";

const MUTE_KEY = "smartudy_sound_muted";
const VOLUME = 0.4;

// ----- mute setting (localStorage; broadcast so toggles stay in sync) -----
export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  window.dispatchEvent(new CustomEvent("smartudy:sound-muted", { detail: muted }));
}

// ----- Web Audio context (created lazily on first play, after a gesture) -----
let ctx: AudioContext | null = null;
function audioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// Synth recipes: [freqHz, startOffsetSec, durSec][]. Simple, cheerful, short.
const RECIPES: Record<SoundName, [number, number, number][]> = {
  correct: [[660, 0, 0.12], [880, 0.1, 0.16]], // two ascending notes
  incorrect: [[190, 0, 0.22]], // one low short note
  quest: [[523, 0, 0.12], [700, 0.1, 0.18]], // pleasant two-note
  achievement: [[523, 0, 0.13], [659, 0.12, 0.13], [784, 0.24, 0.22]], // arpeggio ×3
  levelup: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.26]], // rising arpeggio ×4
};

function synth(name: SoundName): void {
  const ac = audioCtx();
  if (!ac) return;
  const now = ac.currentTime;
  for (const [freq, off, dur] of RECIPES[name]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = name === "incorrect" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(freq, now + off);
    // quick attack + exponential release envelope, scaled by VOLUME
    gain.gain.setValueAtTime(0.0001, now + off);
    gain.gain.exponentialRampToValueAtTime(VOLUME, now + off + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + off + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + off);
    osc.stop(now + off + dur + 0.02);
  }
}

// Sounds whose file was found missing — go straight to synth next time.
const synthOnly = new Set<SoundName>();

function playFile(name: SoundName): Promise<void> {
  return new Promise((resolve, reject) => {
    const a = new Audio(`/sounds/${name}.mp3`);
    a.volume = VOLUME;
    a.addEventListener("error", () => reject(new Error("missing")), { once: true });
    const p = a.play();
    if (p && typeof p.then === "function") p.then(resolve).catch(reject);
    else resolve();
  });
}

// playSound plays a feedback sound (file if available, else synth). No-op if muted.
export function playSound(name: SoundName): void {
  if (isSoundMuted() || typeof window === "undefined") return;
  if (synthOnly.has(name)) {
    synth(name);
    return;
  }
  playFile(name).catch(() => {
    synthOnly.add(name); // remember so we don't re-probe the missing file
    synth(name);
  });
}
