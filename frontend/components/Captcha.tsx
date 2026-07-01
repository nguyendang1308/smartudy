"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useEffect, useRef } from "react";

// Dev test key that always passes. Override with NEXT_PUBLIC_TURNSTILE_SITE_KEY
// (baked at build time) for staging/production.
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "1x00000000000000000000AA";

// Cloudflare Turnstile widget (bot protection). Reports the solved token via
// onToken (and null on error/expiry). Bump `resetKey` after a submit to force a
// fresh token — Turnstile tokens are single-use and expire (~300s).
export function Captcha({
  onToken,
  resetKey = 0,
}: {
  onToken: (token: string | null) => void;
  resetKey?: number;
}) {
  const ref = useRef<TurnstileInstance>(null);

  useEffect(() => {
    if (resetKey > 0) ref.current?.reset();
  }, [resetKey]);

  return (
    <div style={{ minHeight: 65 }}>
      <Turnstile
        ref={ref}
        siteKey={SITE_KEY}
        options={{ theme: "dark", size: "flexible" }}
        onSuccess={(token) => onToken(token)}
        onError={() => onToken(null)}
        onExpire={() => onToken(null)}
      />
    </div>
  );
}
