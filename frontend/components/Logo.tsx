// Pixel "S" logo (rounded purple tile + white pixel S + yellow spark).
// Animations (draw/shine sweep/twinkle) live in globals.css and key off the
// .logo-svg / .shine / .pixspark classes. Self-contained gradients (unique ids
// per instance via idPrefix) so multiple logos can render without id clashes.

// White pixel cells forming the "S" — [x, y], each 4x4 with rx .5 (from source).
const S_PIXELS: [string, string][] = [
  ["12.60", "7.05"], ["16.30", "7.05"], ["20.00", "7.05"], ["23.70", "7.05"],
  ["8.90", "10.75"], ["12.60", "10.75"],
  ["8.90", "14.45"], ["12.60", "14.45"],
  ["12.60", "18.15"], ["16.30", "18.15"], ["20.00", "18.15"], ["23.70", "18.15"],
  ["23.70", "21.85"], ["27.40", "21.85"],
  ["23.70", "25.55"], ["27.40", "25.55"],
  ["12.60", "29.25"], ["16.30", "29.25"], ["20.00", "29.25"], ["23.70", "29.25"],
];

type LogoProps = {
  /** unique prefix for gradient/clip ids (keep distinct per instance) */
  idPrefix?: string;
  /** include the shine sweep + twinkling spark (nav) vs. static (footer) */
  animated?: boolean;
};

export function Logo({ idPrefix = "logo", animated = true }: LogoProps) {
  const lg = `${idPrefix}-lg`;
  const lgspark = `${idPrefix}-lgspark`;
  const tile = `${idPrefix}-tile`;

  return (
    <svg className="logo-svg" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id={lg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#AB97F0" />
          <stop offset=".55" stopColor="#6F4FE3" />
          <stop offset="1" stopColor="#5A3BD0" />
        </linearGradient>
        <linearGradient id={lgspark} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE9A8" />
          <stop offset="1" stopColor="#FFAE16" />
        </linearGradient>
        <clipPath id={tile}>
          <rect x="2" y="2" width="36" height="36" rx="12" />
        </clipPath>
      </defs>

      <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${lg})`} />

      {animated && (
        <g clipPath={`url(#${tile})`}>
          <rect className="shine" x="-2" y="2" width="9" height="36" fill="#fff" opacity="0" />
        </g>
      )}

      <g shapeRendering="crispEdges">
        {S_PIXELS.map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="4.0" height="4.0" rx=".5" fill="#fff" />
        ))}
      </g>

      <rect
        className={animated ? "pixspark" : undefined}
        x="29.4"
        y="7.6"
        width="3.6"
        height="3.6"
        rx=".6"
        fill="#FFD75E"
      />
    </svg>
  );
}
