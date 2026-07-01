"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PixelSprite } from "@/components/PixelSprite";

// Shared left rail for the in-app screens (/home, /progress, …). Highlights the
// `active` item and routes on click. Items without an `href` aren't built yet,
// so they render but don't navigate.
export type NavId = "learn" | "progress" | "character" | "profile";

// label is a key under the "appnav" namespace, translated at the render site.
const NAV: { id: NavId; labelKey: string; href?: string }[] = [
  { id: "learn", labelKey: "nav.learn", href: "/home" },
  { id: "progress", labelKey: "nav.progress", href: "/progress" },
  { id: "character", labelKey: "nav.character", href: "/character" },
  { id: "profile", labelKey: "nav.profile", href: "/profile" },
];

function NavIcon({ name }: { name: NavId }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (name === "learn") {
    return (
      <svg {...common}>
        <path d="M12 3l9 5-9 5-9-5 9-5z" />
        <path d="M21 8v6" />
        <path d="M6 11v5c0 1 2.5 3 6 3s6-2 6-3v-5" />
      </svg>
    );
  }
  if (name === "progress") {
    return (
      <svg {...common}>
        <path d="M4 19V5" />
        <path d="M4 19h16" />
        <rect x={7} y={11} width={3} height={5} rx={1} />
        <rect x={13} y={7} width={3} height={9} rx={1} />
      </svg>
    );
  }
  if (name === "character") {
    return (
      <svg {...common}>
        <path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7L12 3z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx={12} cy={8} r={3.5} />
      <path d="M5.5 20a6.5 6.5 0 0113 0" />
    </svg>
  );
}

export function Sidebar({ active, companionName = "Luna" }: { active: NavId; companionName?: string }) {
  const router = useRouter();
  const t = useTranslations("appnav");

  return (
    <aside
      className="app-sidebar"
      style={{
        position: "sticky",
        top: 0,
        height: "100vh",
        flex: "none",
        width: 248,
        display: "flex",
        flexDirection: "column",
        padding: "22px 18px",
        borderRight: "1px solid var(--border)",
        background: "rgba(18,12,40,.55)",
        backdropFilter: "blur(8px)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "4px 8px 22px" }}>
        <svg
          width={36}
          height={36}
          viewBox="0 0 40 40"
          aria-hidden="true"
          style={{ display: "block", filter: "drop-shadow(0 4px 14px rgba(140,111,234,.5))" }}
        >
          <defs>
            <linearGradient id="sblg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#AB97F0" />
              <stop offset=".55" stopColor="#6F4FE3" />
              <stop offset="1" stopColor="#5A3BD0" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="36" height="36" rx="12" fill="url(#sblg)" />
          <g shapeRendering="crispEdges">
            {[
              [12.6, 7.05], [16.3, 7.05], [20, 7.05], [23.7, 7.05],
              [8.9, 10.75], [12.6, 10.75], [8.9, 14.45], [12.6, 14.45],
              [12.6, 18.15], [16.3, 18.15], [20, 18.15], [23.7, 18.15],
              [23.7, 21.85], [27.4, 21.85], [23.7, 25.55], [27.4, 25.55],
              [12.6, 29.25], [16.3, 29.25], [20, 29.25], [23.7, 29.25],
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="4" height="4" rx=".5" fill="#fff" />
            ))}
          </g>
          <rect x="29.4" y="7.6" width="3.6" height="3.6" rx=".6" fill="#FFD75E" />
        </svg>
        <span
          style={{
            fontFamily: "var(--font-heading)",
            fontWeight: 800,
            fontSize: 20,
            color: "#fff",
            letterSpacing: "-.03em",
            whiteSpace: "nowrap",
          }}
        >
          Smartudy
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {NAV.map((nv) => {
          const on = active === nv.id;
          return (
            <button
              key={nv.id}
              type="button"
              className="sb-nav"
              aria-current={on ? "page" : "false"}
              onClick={() => {
                if (nv.href && !on) router.push(nv.href);
              }}
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 12,
                height: 48,
                padding: "0 14px",
                border: "none",
                borderRadius: 13,
                background: on ? "rgba(140,111,234,.16)" : "transparent",
                color: on ? "#fff" : "var(--text-faint)",
                cursor: nv.href || on ? "pointer" : "default",
                fontFamily: "var(--font-body)",
                fontSize: 14.5,
                fontWeight: on ? 700 : 500,
                whiteSpace: "nowrap",
                transition: "background .15s,color .15s",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 3,
                  height: 22,
                  borderRadius: 3,
                  background: "var(--neon)",
                  opacity: on ? 1 : 0,
                }}
              />
              <span style={{ display: "grid", placeItems: "center", width: 24, height: 24 }}>
                <NavIcon name={nv.id} />
              </span>
              {t(nv.labelKey)}
            </button>
          );
        })}
      </div>

      <div style={{ flex: 1 }} />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 11,
          padding: 12,
          border: "1px solid var(--border)",
          borderRadius: 15,
          background: "var(--surface)",
        }}
      >
        <span
          style={{
            position: "relative",
            flex: "none",
            width: 40,
            height: 40,
            borderRadius: 12,
            background: "linear-gradient(160deg,rgba(140,111,234,.42),rgba(224,82,156,.26))",
            border: "1px solid var(--border-2)",
            padding: 4,
            animation: "sb-bob 5s ease-in-out infinite",
          }}
        >
          <PixelSprite name="luna" ariaLabel="Luna" />
          <span
            style={{
              position: "absolute",
              right: -2,
              bottom: -2,
              width: 11,
              height: 11,
              borderRadius: "50%",
              background: "var(--success)",
              border: "2.5px solid #181030",
            }}
          />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 14, color: "var(--text)" }}>
            {companionName}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{t("companionTagline")}</div>
        </div>
      </div>
    </aside>
  );
}

// BottomNav is the mobile counterpart of Sidebar: a fixed bottom bar with the
// same 4 nav items (shares NAV + NavIcon + routing so navigation logic isn't
// duplicated). It only renders on narrow viewports (CSS: .app-bottomnav is
// display:none by default and shown < lg). The companion widget is intentionally
// dropped here to keep the bar compact and avoid overlapping content.
export function BottomNav({ active }: { active: NavId }) {
  const router = useRouter();
  const t = useTranslations("appnav");

  return (
    <nav
      className="app-bottomnav"
      aria-label={t("aria")}
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 50,
        justifyContent: "space-around",
        alignItems: "stretch",
        gap: 2,
        padding: "6px 6px calc(6px + env(safe-area-inset-bottom))",
        borderTop: "1px solid var(--border)",
        background: "rgba(18,12,40,.92)",
        backdropFilter: "blur(12px)",
      }}
    >
      {NAV.map((nv) => {
        const on = active === nv.id;
        return (
          <button
            key={nv.id}
            type="button"
            className="bn-item"
            aria-current={on ? "page" : undefined}
            onClick={() => {
              if (nv.href && !on) router.push(nv.href);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 52,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              border: "none",
              borderRadius: 12,
              background: on ? "rgba(140,111,234,.16)" : "transparent",
              color: on ? "#fff" : "var(--text-faint)",
              cursor: nv.href || on ? "pointer" : "default",
              fontFamily: "var(--font-body)",
              fontSize: 10.5,
              fontWeight: on ? 700 : 500,
            }}
          >
            <span style={{ display: "grid", placeItems: "center", width: 22, height: 22 }}>
              <NavIcon name={nv.id} />
            </span>
            <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t(nv.labelKey)}</span>
          </button>
        );
      })}
    </nav>
  );
}
