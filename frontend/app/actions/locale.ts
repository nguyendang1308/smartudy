"use server";

import { cookies } from "next/headers";
import { locales } from "@/i18n/request";

// Persist the chosen UI language in the NEXT_LOCALE cookie. The client calls this
// then router.refresh() so server components re-render in the new locale.
export async function setLocale(locale: string) {
  const valid = (locales as readonly string[]).includes(locale) ? locale : "vi";
  cookies().set("NEXT_LOCALE", valid, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
  });
}
