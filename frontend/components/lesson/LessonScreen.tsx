"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ApiError, getNodeLesson, type LessonPayload } from "@/lib/api";
import { Icon } from "@/lib/icons";
import { LessonShell, LunaSprite, ctaSmall, lunaTileBg } from "@/components/lesson/lessonShared";
import { ReadingLesson } from "@/components/lesson/ReadingLesson";
import { ListeningLesson } from "@/components/lesson/ListeningLesson";

// Entry point for a lesson: fetches the node's content once (the LLM may take a
// while), shows the loading / locked (403) / error states, then hands off to the
// Reading or Listening body. Both bodies share the result screen + shell.
export function LessonScreen({ nodeId }: { nodeId: string }) {
  const t = useTranslations("lesson");
  const router = useRouter();
  const [data, setData] = useState<LessonPayload | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadErr("");
    setLocked(false);
    (async () => {
      try {
        const d = await getNodeLesson(nodeId);
        if (alive) setData(d);
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 403) setLocked(true);
        else setLoadErr(e instanceof ApiError ? e.message : t("loadError"));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [nodeId, t]);

  if (loading) {
    return (
      <LessonShell>
        <div style={{ minHeight: "60vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, textAlign: "center", padding: 24 }}>
          <span style={{ width: 64, height: 64, borderRadius: 18, background: lunaTileBg, border: "1px solid var(--border-2)", padding: 7, animation: "ls-bob 3s ease-in-out infinite" }}>
            <LunaSprite />
          </span>
          <div>
            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 17, color: "var(--text)", marginBottom: 6 }}>{t("loadingTitle")}</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 9, fontSize: 14, color: "var(--text-muted)" }}>
              <span style={{ width: 16, height: 16, borderRadius: "50%", border: "2.5px solid rgba(255,255,255,.18)", borderTopColor: "var(--brand)", animation: "sd-spin .8s linear infinite" }} />
              {t("loadingHint")}
            </div>
          </div>
        </div>
      </LessonShell>
    );
  }
  if (locked) {
    return (
      <LessonShell>
        <div style={{ minHeight: "50vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center", padding: 24 }}>
          <span style={{ width: 56, height: 56, borderRadius: 16, display: "grid", placeItems: "center", background: "rgba(255,255,255,.05)", border: "1px solid var(--border-2)", color: "var(--text-faint)" }}>
            <Icon.Lock size={24} aria-hidden />
          </span>
          <p style={{ color: "var(--text-muted)", fontSize: 15, margin: 0, maxWidth: "34ch" }}>{t("lockedMsg")}</p>
          <button type="button" onClick={() => router.push("/home")} className="ls-cta" style={ctaSmall}>{t("backToMap")}</button>
        </div>
      </LessonShell>
    );
  }
  if (loadErr || !data) {
    return (
      <LessonShell>
        <div style={{ minHeight: "50vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center", padding: 24 }}>
          <Icon.Warn size={30} aria-hidden style={{ color: "var(--error)" }} />
          <p style={{ color: "var(--text-muted)", fontSize: 15, margin: 0 }}>{loadErr || t("loadError")}</p>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={() => router.refresh()} className="ls-cta" style={ctaSmall}>{t("retry")}</button>
            <button type="button" onClick={() => router.push("/home")} style={{ height: 44, padding: "0 18px", border: "1px solid var(--border-2)", borderRadius: 13, background: "var(--surface)", color: "var(--text-muted)", fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{t("backToMap")}</button>
          </div>
        </div>
      </LessonShell>
    );
  }

  const listening = data.node.skill === "listening" || !!data.lesson.audio_url;
  return listening ? <ListeningLesson data={data} /> : <ReadingLesson data={data} />;
}
