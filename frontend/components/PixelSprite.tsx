import { PIX, type SpriteName } from "@/lib/sprites";

type PixelSpriteProps = {
  name: SpriteName;
  /** extra class(es) added to the `.pix` wrapper, e.g. "luna-hero" or "cav" */
  className?: string;
  ariaLabel?: string;
};

// Renders a pixel-art sprite as one <rect> per filled cell, mirroring the
// original PIX render loop. shape-rendering="crispEdges" keeps pixels sharp.
export function PixelSprite({ name, className, ariaLabel }: PixelSpriteProps) {
  const def = PIX[name];
  if (!def) return null;

  const { map, pal } = def;
  const w = map[0].length;
  const h = map.length;

  const rects: JSX.Element[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = map[y].charAt(x);
      const col = pal[c];
      if (c !== "." && col) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill={col} />);
      }
    }
  }

  return (
    <div
      className={`pix${className ? ` ${className}` : ""}`}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      <svg viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet">
        {rects}
      </svg>
    </div>
  );
}
