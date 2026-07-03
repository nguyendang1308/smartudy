// Data-driven journey-map layout. Replaces the old hand-authored 14-slot / 3-region
// hex layout: positions are computed from the REAL GET /journey response so a
// chapter with any number of nodes renders faithfully.
//
// Layout model: each chapter is its own cluster. Inside a cluster nodes are laid
// out in a serpentine (boustrophedon) — left→right, then right→left on the next
// row, etc. — and joined by a smooth SVG path. Pure + deterministic (no window,
// no randomness) so it is unit-testable; the caller passes the pixel width + the
// column count it wants (responsive is decided in the component).

import type { JourneyChapter, JourneyMap, JourneyNode } from "@/lib/api";

export interface PositionedNode {
  node: JourneyNode;
  x: number;
  y: number;
  row: number;
}

// One curve between two consecutive nodes. `done` = the trail is already lit
// (the source node is completed), so it renders as the gold "walked" path.
export interface PathSegment {
  d: string;
  done: boolean;
}

export interface LaidChapter {
  chapter: JourneyChapter;
  nodes: PositionedNode[];
  segments: PathSegment[];
  width: number;
  height: number;
}

// Geometry constants (virtual px; the SVG scales to its container via width:100%).
export const NODE_BOX = 54; // node hit-box (largest variant)
const ROW_GAP = 98; // vertical distance between serpentine rows
const TOP_PAD = 20;
// Leaves room below the last row for the node's title label (which sits at
// calc(100% + 6px) under the node) so the zone-panel border doesn't hug the nodes.
// The boss node (56px) is the tallest variant, so this must clear half of it plus
// the label height with breathing room.
const BOTTOM_PAD = 72;

// pickCols returns a sensible column count for a given map width. Kept here so the
// component and any test agree on the breakpoints.
export function pickCols(width: number): number {
  if (width >= 600) return 4;
  if (width >= 440) return 3;
  return 2;
}

// layoutChapter positions one chapter's nodes (sorted by order) in a serpentine.
export function layoutChapter(chapter: JourneyChapter, cols: number, width: number): LaidChapter {
  const c = Math.max(1, cols);
  const ordered = [...chapter.nodes].sort((a, b) => a.order - b.order);
  const colW = width / c;
  const xForCol = (col: number) => Math.round(colW * col + colW / 2);

  const nodes: PositionedNode[] = ordered.map((node, i) => {
    const row = Math.floor(i / c);
    let col = i % c;
    if (row % 2 === 1) col = c - 1 - col; // reverse direction every other row
    return { node, x: xForCol(col), y: TOP_PAD + row * ROW_GAP + NODE_BOX / 2, row };
  });

  const segments: PathSegment[] = [];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i];
    const my = ((a.y + b.y) / 2).toFixed(1);
    const d = `M ${a.x} ${a.y} C ${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`;
    segments.push({ d, done: a.node.status === "done" });
  }

  const rows = Math.max(1, Math.ceil(ordered.length / c));
  const height = TOP_PAD + (rows - 1) * ROW_GAP + NODE_BOX / 2 + BOTTOM_PAD;
  return { chapter, nodes, segments, width, height };
}

// layoutJourney lays out every chapter (in order) at the given width + columns.
export function layoutJourney(map: JourneyMap, cols: number, width: number): LaidChapter[] {
  return [...map.chapters]
    .sort((a, b) => a.order - b.order)
    .map((ch) => layoutChapter(ch, cols, width));
}

// A rotating accent per chapter so each cluster reads as its own "zone" (keeps the
// multi-terrain feel of the old fixed A/B/C regions, but for N chapters).
const CHAPTER_ACCENTS = ["#34D6A0", "#8C6FEA", "#E0529C", "#FFB020", "#34D6E0", "#FF6238"];
export function chapterAccent(order: number): string {
  return CHAPTER_ACCENTS[((order % CHAPTER_ACCENTS.length) + CHAPTER_ACCENTS.length) % CHAPTER_ACCENTS.length];
}
