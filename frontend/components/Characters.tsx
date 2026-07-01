"use client";

import { PixelSprite } from "@/components/PixelSprite";
import { useVoicePreview, type VoiceState } from "@/lib/useVoicePreview";
import type { SpriteName } from "@/lib/sprites";
import { Icon } from "@/lib/icons";
import { useTranslations } from "next-intl";

type Char = { slug: SpriteName; name: string; hero?: boolean };

const CHARS: Char[] = [
  { slug: "luna", name: "Luna", hero: true },
  { slug: "kai", name: "Kai" },
  { slug: "anna", name: "Ms. Anna" },
  { slug: "park", name: "Prof. Park" },
  { slug: "grace", name: "Grace" },
];

function VoiceChip({ state, label, t }: { state: VoiceState; label: string; t: ReturnType<typeof useTranslations> }) {
  if (state === "loading") {
    return (
      <>
        <Icon.Loading size={16} aria-hidden style={{ animation: "sd-spin 1s linear infinite" }} /> {t("characters.voiceLoading")}
      </>
    );
  }
  if (state === "playing") {
    return (
      <>
        <Icon.Pause size={16} aria-hidden /> {t("characters.voicePlaying")}
      </>
    );
  }
  return (
    <>
      <Icon.Volume size={16} aria-hidden /> {label}
    </>
  );
}

export function Characters() {
  const { play, stateFor } = useVoicePreview();
  const t = useTranslations("landing");

  return (
    <section id="characters">
      <div className="wrap">
        <div className="sec-head reveal">
          <span className="eyebrow">{t("characters.eyebrow")}</span>
          <h2>{t("characters.title")}</h2>
          <p>{t("characters.subtitle")}</p>
        </div>
        <div className="chars">
          {CHARS.map((c) => {
            const state = stateFor(c.slug);
            const label = c.hero
              ? t("characters.voiceTryNamed", { name: c.name })
              : t("characters.voiceTry");
            return (
              <div key={c.slug} className={`char${c.hero ? " hero-char" : ""} card reveal`}>
                <PixelSprite name={c.slug} className="cav" />
                <div>
                  <div className="nm">{c.name}</div>
                  <div className="role">{t(`characters.${c.slug}.role`)}</div>
                </div>
                <p>{t(`characters.${c.slug}.blurb`)}</p>
                <button
                  type="button"
                  className="voicechip"
                  aria-pressed={state === "playing"}
                  onClick={() => play(c.slug)}
                >
                  <VoiceChip state={state} label={label} t={t} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
