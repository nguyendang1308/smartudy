// Journey-map geometry + node/quest data, ported verbatim from the design
// source (Smartudy Journey Map.dc.html, renderVals()). Pure + deterministic —
// no randomness — so it can be computed once and reused.

export interface Tile {
  cy: number;
  top: string;
  side: string;
  topFill: string;
  sideFill: string;
  edge: string;
}

export interface StarDef {
  color: string;
  glow: string;
}

export interface MapNode {
  left: number;
  top: number;
  cx: number;
  cy: number;
  size: number;
  radius: string;
  icon: string;
  iconSize: number;
  iconColor: string;
  bg: string;
  borderCss: string;
  shadow: string;
  cursor: string;
  locked: boolean;
  isCurrent: boolean;
  isPlain: boolean;
  showStars: boolean;
  stars: StarDef[];
  label: string;
  labelColor: string;
  aria: string;
  z: number;
  curAttr: "yes" | "no";
}

export interface MapLabel {
  left: number;
  top: number;
  align: "left" | "center" | "right";
  kicker: string;
  kickerColor: string;
  name: string;
  nameColor: string;
  size: number;
}

export interface Quest {
  icon: string;
  title: string;
  xp: number;
  complete: boolean;
  pending: boolean;
  frac: string;
  pct: string;
  titleColor: string;
  iconBg: string;
  barBg: string;
}

export interface JourneyData {
  mapH: number;
  tiles: Tile[];
  nodes: MapNode[];
  labels: MapLabel[];
  donePath: string;
  lockedPath: string;
  glowCy: { a: number; b: number; c: number };
  crack1: string;
  crack2: string;
  quests: Quest[];
}

type Kind = "lesson" | "boss" | "chest";
type NodeState = "done" | "current" | "locked";

interface NodeDef {
  col: number;
  row: number;
  kind: Kind;
  state: NodeState;
  stars?: number;
  label: string;
}

// NodeOverride supplies live per-node progress (from GET /journey), applied to
// the static layout slots by index. Geometry + node kind stay hand-authored.
export interface NodeOverride {
  status: "locked" | "active" | "done";
  stars: number | null;
}

export function buildJourney(override?: NodeOverride[]): JourneyData {
  // ----- hex geometry (desktop, wider) -----
  const r = 46,
    dx = 69,
    hy = 26,
    dy = 52,
    depth = 19,
    ox = 34,
    oy = 70,
    hw = 23;
  const ctr = (col: number, row: number) => ({ cx: ox + col * dx, cy: oy + row * dy + (col % 2) * hy });
  const pts = (arr: number[][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const hexTop = (cx: number, cy: number) =>
    pts([
      [cx - hw, cy - hy],
      [cx + hw, cy - hy],
      [cx + r, cy],
      [cx + hw, cy + hy],
      [cx - hw, cy + hy],
      [cx - r, cy],
    ]);
  const hexSide = (cx: number, cy: number) =>
    pts([
      [cx - r, cy],
      [cx - hw, cy + hy],
      [cx + hw, cy + hy],
      [cx + r, cy],
      [cx + r, cy + depth],
      [cx + hw, cy + hy + depth],
      [cx - hw, cy + hy + depth],
      [cx - r, cy + depth],
    ]);

  const fills: Record<string, { top: string; side: string; edge: string }> = {
    A: { top: "url(#wtopA)", side: "#19493D", edge: "rgba(255,255,255,.2)" },
    B: { top: "url(#wtopB)", side: "#3A2A7C", edge: "rgba(255,255,255,.22)" },
    C: { top: "url(#wtopC)", side: "#150E2A", edge: "rgba(255,255,255,.07)" },
  };
  const regions: { id: string; rows: Record<number, number[]> }[] = [
    { id: "C", rows: { 0: [4, 5], 1: [3, 4, 5, 6], 2: [3, 4, 5, 6], 3: [4, 5] } },
    { id: "B", rows: { 4: [4], 5: [3, 4, 5], 6: [2, 3, 4, 5, 6], 7: [2, 3, 4, 5], 8: [3, 4] } },
    { id: "A", rows: { 9: [3], 10: [2, 3, 4], 11: [1, 2, 3, 4, 5], 12: [1, 2, 3, 4, 5, 6], 13: [2, 3, 4, 5], 14: [3, 4] } },
  ];

  const tiles: Tile[] = [];
  let maxCy = 0;
  regions.forEach((rg) => {
    Object.keys(rg.rows).forEach((rowKey) => {
      const row = +rowKey;
      rg.rows[row].forEach((col) => {
        const c = ctr(col, row);
        if (c.cy > maxCy) maxCy = c.cy;
        const f = fills[rg.id];
        tiles.push({
          cy: c.cy,
          top: hexTop(c.cx, c.cy),
          side: hexSide(c.cx, c.cy),
          topFill: f.top,
          sideFill: f.side,
          edge: f.edge,
        });
      });
    });
  });
  tiles.sort((a, b) => a.cy - b.cy);
  const mapH = Math.round(maxCy + hy + depth + 54);

  // ----- nodes (route bottom -> top) -----
  const nodeDefs: NodeDef[] = [
    { col: 2, row: 13, kind: "lesson", state: "done", stars: 3, label: "Từ vựng" },
    { col: 3, row: 13, kind: "lesson", state: "done", stars: 2, label: "Ngữ pháp" },
    { col: 4, row: 13, kind: "lesson", state: "done", stars: 3, label: "Luyện đề" },
    { col: 5, row: 13, kind: "lesson", state: "done", stars: 3, label: "Nghe hiểu" },
    { col: 5, row: 11, kind: "lesson", state: "done", stars: 2, label: "Đọc hiểu" },
    { col: 3, row: 11, kind: "lesson", state: "done", stars: 3, label: "Phát âm" },
    { col: 3, row: 9, kind: "lesson", state: "done", stars: 2, label: "Ngữ pháp" },
    { col: 4, row: 7, kind: "lesson", state: "current", label: "Dạng bài mới" },
    { col: 5, row: 6, kind: "lesson", state: "locked", label: "Bài tập" },
    { col: 3, row: 5, kind: "lesson", state: "locked", label: "Luyện đề" },
    { col: 4, row: 4, kind: "boss", state: "locked", label: "Thử thách chương" },
    { col: 3, row: 2, kind: "lesson", state: "locked", label: "Từ vựng" },
    { col: 5, row: 2, kind: "lesson", state: "locked", label: "Ngữ pháp" },
    { col: 4, row: 0, kind: "chest", state: "locked", label: "Rương thưởng" },
  ];
  const regionOf = (row: number) => (row >= 9 ? "A" : row >= 4 ? "B" : "C");
  const accent: Record<string, string> = { A: "#34D6A0", B: "#8C6FEA", C: "#6B6390" };

  let curIdx = -1;
  const nodes: MapNode[] = nodeDefs.map((nd, i) => {
    const c = ctr(nd.col, nd.row),
      reg = regionOf(nd.row),
      acc = accent[reg];
    // When live progress is supplied, the node's state/stars come from the
    // backend; otherwise the static demo state is used. Geometry + kind
    // (icon shape) always come from the hand-authored layout.
    const ov = override?.[i];
    const state: NodeState = ov ? (ov.status === "active" ? "current" : ov.status) : nd.state;
    const starsCount = ov ? (ov.stars ?? 0) : (nd.stars ?? 0);
    let size = 44,
      icon = "✓",
      iconSize = 20,
      iconColor = "#fff",
      bg = "",
      borderCss = "3px solid rgba(255,255,255,.9)",
      shadow = "0 5px 14px rgba(0,0,0,.45)",
      cursor = "pointer",
      radius = "50%",
      showStars = false,
      labelColor = "var(--text-muted)",
      label = nd.label;
    const stars: StarDef[] = [];
    if (state === "current") {
      curIdx = i;
    }
    if (nd.kind === "boss") {
      size = 50;
      radius = "16px";
      icon = "👑";
      iconSize = 24;
    }
    if (nd.kind === "chest") {
      size = 48;
      radius = "15px";
      icon = "🎁";
      iconSize = 24;
    }
    if (state === "done") {
      bg = `linear-gradient(160deg,${acc},rgba(255,255,255,.2))`;
      shadow = `0 5px 16px ${acc}66`;
      iconColor = reg === "A" ? "#06231b" : "#fff";
      if (nd.kind === "lesson") {
        showStars = true;
        for (let k = 0; k < 3; k++) {
          const on = k < starsCount;
          stars.push({
            color: on ? "#FFD75E" : "rgba(255,255,255,.22)",
            glow: on ? "drop-shadow(0 0 4px rgba(255,215,94,.7))" : "none",
          });
        }
      }
      labelColor = "var(--text)";
    } else if (state === "locked") {
      bg = "rgba(255,255,255,.06)";
      borderCss = "1.5px solid var(--border-2)";
      iconColor = "var(--text-faint)";
      shadow = "0 3px 10px rgba(0,0,0,.4)";
      cursor = "not-allowed";
      iconSize = 17;
      labelColor = "var(--text-faint)";
      if (nd.kind === "lesson") {
        icon = "🔒";
        iconSize = 16;
        label = "";
      }
    }
    const labels: Record<Kind, string> = { lesson: "Bài học", boss: "Thử thách cuối chương", chest: "Rương thưởng" };
    const aria =
      labels[nd.kind] +
      " " +
      nd.label +
      " · " +
      (state === "done" ? "đã hoàn thành" : state === "current" ? "đang học" : "đã khóa");
    return {
      left: Math.round(c.cx),
      top: Math.round(c.cy),
      cx: c.cx,
      cy: c.cy,
      size,
      radius,
      icon,
      iconSize,
      iconColor,
      bg,
      borderCss,
      shadow,
      cursor,
      locked: state === "locked",
      isCurrent: state === "current",
      isPlain: state !== "current",
      showStars,
      stars,
      label,
      labelColor,
      aria,
      z: Math.round(c.cy),
      curAttr: state === "current" ? "yes" : "no",
    };
  });

  const buildPath = (a: number, b: number) => {
    if (b - a < 2) return "";
    let d = "M " + nodes[a].cx.toFixed(1) + " " + nodes[a].cy.toFixed(1);
    for (let i = a + 1; i < b; i++) {
      const my = ((nodes[i - 1].cy + nodes[i].cy) / 2).toFixed(1);
      d +=
        " C " +
        nodes[i - 1].cx.toFixed(1) +
        " " +
        my +
        " " +
        nodes[i].cx.toFixed(1) +
        " " +
        my +
        " " +
        nodes[i].cx.toFixed(1) +
        " " +
        nodes[i].cy.toFixed(1);
    }
    return d;
  };
  const donePath = buildPath(0, curIdx + 1);
  const lockedPath = buildPath(curIdx, nodes.length);

  const lA = ctr(1, 13),
    lB = ctr(1, 5),
    lC = ctr(6, 1);
  const labels: MapLabel[] = [
    {
      left: Math.round(lA.cx),
      top: Math.round(lA.cy),
      align: "center",
      kicker: "Phần 3-3",
      kickerColor: "#34D6A0",
      name: "✓ Hoàn tất",
      nameColor: "var(--success)",
      size: 14,
    },
    {
      left: Math.round(lB.cx),
      top: Math.round(lB.cy),
      align: "left",
      kicker: "Chương 3 · đang học",
      kickerColor: "#AB97F0",
      name: "Nền tảng",
      nameColor: "#fff",
      size: 20,
    },
    {
      left: Math.round(lC.cx),
      top: Math.round(lC.cy),
      align: "center",
      kicker: "Phần 4-1",
      kickerColor: "var(--text-faint)",
      name: "🔒 Đã khóa",
      nameColor: "var(--text-faint)",
      size: 14,
    },
  ];
  const glowCy = {
    a: Math.round(ctr(3, 12).cy),
    b: Math.round(ctr(4, 7).cy),
    c: Math.round(ctr(4, 1).cy),
  };
  const crack1 = "M 14 " + (oy + 10) + " L 46 " + (oy + 70) + " L 20 " + (oy + 130) + " L 52 " + (oy + 180);
  const crack2 = "M 606 " + (oy + 30) + " L 572 " + (oy + 90) + " L 600 " + (oy + 150);

  const questDefs = [
    { icon: "📖", title: "Hoàn thành 1 bài học", xp: 20, cur: 0, total: 1 },
    { icon: "⚡", title: "Đạt 50 XP hôm nay", xp: 15, cur: 30, total: 50 },
    { icon: "🔥", title: "Giữ streak của bạn", xp: 10, cur: 1, total: 1 },
  ];
  const quests: Quest[] = questDefs.map((q) => {
    const complete = q.cur >= q.total;
    return {
      icon: q.icon,
      title: q.title,
      xp: q.xp,
      complete,
      pending: !complete,
      frac: q.cur + "/" + q.total,
      pct: Math.round((q.cur / q.total) * 100) + "%",
      titleColor: complete ? "var(--text-faint)" : "var(--text)",
      iconBg: complete ? "rgba(52,214,160,.14)" : "var(--surface-2)",
      barBg: complete ? "var(--success)" : "var(--neon)",
    };
  });

  return { mapH, tiles, nodes, labels, donePath, lockedPath, glowCy, crack1, crack2, quests };
}
