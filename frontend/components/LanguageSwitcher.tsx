"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/app/actions/locale";
import { Icon } from "@/lib/icons";

const LANGS = [
  { code: "vi", short: "VI", label: "Tiếng Việt" },
  { code: "en", short: "EN", label: "English" },
];

// Compact language toggle: sets the NEXT_LOCALE cookie then refreshes so the UI
// re-renders in the chosen language (persists across reloads via the cookie).
export function LanguageSwitcher() {
  const active = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const change = (code: string) => {
    if (code === active || pending) return;
    startTransition(async () => {
      await setLocale(code);
      router.refresh();
    });
  };

  return (
    <div
      role="group"
      aria-label="Language"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 2,
        padding: 3,
        borderRadius: 999,
        border: "1px solid var(--border-2)",
        background: "var(--surface-2)",
        opacity: pending ? 0.6 : 1,
      }}
    >
      <Icon.Language size={15} aria-hidden style={{ margin: "0 4px 0 6px", color: "var(--text-faint)" }} />
      {LANGS.map((l) => {
        const on = l.code === active;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => change(l.code)}
            aria-pressed={on}
            aria-label={l.label}
            title={l.label}
            style={{
              border: "none",
              cursor: on ? "default" : "pointer",
              borderRadius: 999,
              padding: "5px 10px",
              fontFamily: "var(--font-body)",
              fontSize: 12.5,
              fontWeight: 700,
              background: on ? "var(--neon)" : "transparent",
              color: on ? "#1a1030" : "var(--text-muted)",
              transition: "background .15s,color .15s",
            }}
          >
            {l.short}
          </button>
        );
      })}
    </div>
  );
}
