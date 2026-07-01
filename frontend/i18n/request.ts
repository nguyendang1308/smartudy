import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

import viMessages from "../messages/vi.json";
import enMessages from "../messages/en.json";

// Supported locales (default first). To add a language: drop a messages/<code>.json
// and register it here + in MESSAGES below.
export const locales = ["vi", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "vi";

export const localeNames: Record<Locale, string> = {
  vi: "Tiếng Việt",
  en: "English",
};

const MESSAGES: Record<Locale, Record<string, unknown>> = {
  vi: viMessages,
  en: enMessages,
};

// Deep-merge a translation over the Vietnamese base so any missing key falls
// back to Vietnamese instead of throwing (keeps vi.json the source of truth).
function deepMerge<T>(base: T, over: unknown): T {
  if (over == null) return base;
  if (typeof base !== "object" || typeof over !== "object" || Array.isArray(base)) {
    return over as T;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const key of Object.keys(over as Record<string, unknown>)) {
    out[key] = deepMerge((base as Record<string, unknown>)[key], (over as Record<string, unknown>)[key]);
  }
  return out as T;
}

function resolveLocale(value: string | undefined): Locale {
  return (locales as readonly string[]).includes(value ?? "") ? (value as Locale) : defaultLocale;
}

// Cookie-based locale (no i18n routing): the locale lives in NEXT_LOCALE, set via
// the setLocale server action. TODO: switch to locale-prefixed routing if the
// marketing pages ever need per-locale URLs for SEO.
export default getRequestConfig(async () => {
  const cookieLocale = cookies().get("NEXT_LOCALE")?.value;
  const locale = resolveLocale(cookieLocale);
  const messages = locale === defaultLocale ? viMessages : deepMerge(viMessages, MESSAGES[locale]);
  return { locale, messages };
});
