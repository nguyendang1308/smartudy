"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { companionPreviewVoiceUrl } from "@/lib/api";

export type VoiceState = "idle" | "loading" | "playing";

// Plays a companion's voice preview (GET /companions/{slug}/preview-voice).
// Only one clip plays at a time; clicking the one that's already active stops it.
// `stateFor(slug)` drives per-button UI (loading spinner / playing animation).
export function useVoicePreview() {
  const [active, setActive] = useState<string | null>(null);
  const [state, setState] = useState<VoiceState>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setActive(null);
    setState("idle");
  }, []);

  const play = useCallback(
    (slug: string) => {
      // Toggle off if this slug is the one currently loading/playing.
      if (audioRef.current && active === slug) {
        stop();
        return;
      }
      stop();
      const audio = new Audio(companionPreviewVoiceUrl(slug));
      audioRef.current = audio;
      setActive(slug);
      setState("loading");
      audio.addEventListener("playing", () => setState("playing"));
      audio.addEventListener("ended", stop);
      audio.addEventListener("error", stop);
      void audio.play().catch(stop);
    },
    [active, stop],
  );

  // Stop any audio when the component using the hook unmounts.
  useEffect(() => () => stop(), [stop]);

  const stateFor = useCallback(
    (slug: string): VoiceState => (active === slug ? state : "idle"),
    [active, state],
  );

  return { play, stop, stateFor };
}
