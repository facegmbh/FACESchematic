/**
 * Beams and trusses on a floorplan (asked for 01.12.2026). The geometry lives here, in paper
 * mm, so the sheet and the PDF draw exactly the same lines.
 *
 * A structure is a centre line at its real width. In plan a beam is drawn as its two edges,
 * dashed — it is overhead. A truss is its two outer chords with the lacing zig-zagging
 * between them, one diagonal per bay roughly as long as the truss is wide, which is how
 * rigging plans show it.
 */
import { DEFAULT_BEAM_WIDTH_MM, DEFAULT_TRUSS_TYPE, TRUSS_TYPES, type FloorplanPage, type FloorplanStructure, type FloorplanSymbolGroup } from "./types";

export interface Vec2 { x: number; y: number }
type Seg = [Vec2, Vec2];

/** Real width in mm: set on the structure, else its truss type's, else a beam's default. */
export function structureWidthMm(s: Pick<FloorplanStructure, "kind" | "widthMm" | "trussType">): number {
  if (s.widthMm && s.widthMm > 0) return s.widthMm;
  if (s.kind === "truss") return trussTypeOf(s).widthMm;
  return DEFAULT_BEAM_WIDTH_MM;
}

export function trussTypeOf(s: Pick<FloorplanStructure, "trussType">) {
  return TRUSS_TYPES.find((tt) => tt.id === s.trussType) ?? TRUSS_TYPES.find((tt) => tt.id === DEFAULT_TRUSS_TYPE)!;
}

/** Length along the centre line, in metres on site. */
export function structureLengthM(s: Pick<FloorplanStructure, "pointsMm">, scaleDenominator: number): number {
  let paper = 0;
  for (let i = 1; i < s.pointsMm.length; i++) {
    paper += Math.hypot(s.pointsMm[i].x - s.pointsMm[i - 1].x, s.pointsMm[i].y - s.pointsMm[i - 1].y);
  }
  return (paper * scaleDenominator) / 1000;
}

/** "2,40" — metres the way a German plan writes them. */
function metres(m: number): string {
  return m.toFixed(2).replace(".", ",");
}

/** What is written next to it: "Traverse F34 · 12,00 m · UK 4,50 m". `kindLabel` is the
 *  translated word for the kind; a label of its own goes first. Parts switched off on the
 *  structure are left out; with everything off the caption is empty. */
export function structureCaption(s: FloorplanStructure, scaleDenominator: number, kindLabel: string): string {
  const what = s.kind === "truss" ? `${kindLabel} ${trussTypeOf(s).label}` : kindLabel;
  return [
    s.label?.trim() || undefined,
    s.captionType !== false ? what : undefined,
    s.captionLength !== false ? `${metres(structureLengthM(s, scaleDenominator))} m` : undefined,
    s.captionHeight !== false && s.heightM !== undefined && Number.isFinite(s.heightM) ? `UK ${metres(s.heightM)} m` : undefined,
  ].filter(Boolean).join(" · ");
}

/** The full description whatever the caption shows — for the panel, the list and tooltips. */
export function structureTitle(s: FloorplanStructure, scaleDenominator: number, kindLabel: string): string {
  return structureCaption({ ...s, captionType: undefined, captionLength: undefined, captionHeight: undefined }, scaleDenominator, kindLabel);
}

/** How a structure is drawn, with every default filled in — sheet, PDF and legend read this. */
export interface StructureStyle {
  color: string;
  edgeMm: number;
  lacingMm: number;
  dashed: boolean;
  fill?: { color: string; opacity: number };
  caption: { show: boolean; side: "above" | "below"; sizeMm: number };
}

export function structureStyle(s: Pick<FloorplanStructure, "kind" | "color" | "lineWidthMm" | "lineStyle" | "fillColor" | "fillOpacity" | "showCaption" | "captionSide" | "captionSizeMm">): StructureStyle {
  const edgeMm = s.lineWidthMm && s.lineWidthMm > 0 ? s.lineWidthMm : STRUCTURE_EDGE_MM;
  return {
    color: s.color || STRUCTURE_COLOR,
    edgeMm,
    lacingMm: Math.max(0.1, edgeMm * 0.6),
    dashed: (s.lineStyle ?? (s.kind === "beam" ? "dashed" : "solid")) === "dashed",
    ...(s.fillColor ? { fill: { color: s.fillColor, opacity: Math.min(1, Math.max(0, s.fillOpacity ?? 0.25)) } } : {}),
    caption: {
      show: s.showCaption !== false,
      side: s.captionSide ?? "above",
      sizeMm: s.captionSizeMm && s.captionSizeMm > 0 ? s.captionSizeMm : STRUCTURE_CAPTION_MM,
    },
  };
}

/** Drawn at all: its own switch, then the layer it is filed under. A layer that no longer
 *  exists hides nothing. */
export function isStructureVisible(
  s: Pick<FloorplanStructure, "hidden" | "groupId">,
  groups: readonly Pick<FloorplanSymbolGroup, "id" | "hidden">[],
): boolean {
  if (s.hidden) return false;
  if (!s.groupId) return true;
  return !groups.find((g) => g.id === s.groupId)?.hidden;
}

/** The polyline moved sideways by `d` (left of the direction of travel is positive), with
 *  mitred corners so the two edges of a run meet instead of leaving gaps. */
export function offsetPolyline(points: readonly Vec2[], d: number): Vec2[] {
  const n = points.length;
  if (n < 2) return points.map((p) => ({ ...p }));
  const normals: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
    normals.push({ x: dy / len, y: -dx / len });
  }
  return points.map((p, i) => {
    if (i === 0) return { x: p.x + normals[0].x * d, y: p.y + normals[0].y * d };
    if (i === n - 1) return { x: p.x + normals[n - 2].x * d, y: p.y + normals[n - 2].y * d };
    const a = normals[i - 1];
    const b = normals[i];
    const mx = a.x + b.x;
    const my = a.y + b.y;
    const mlen = Math.hypot(mx, my);
    if (mlen < 1e-6) return { x: p.x + b.x * d, y: p.y + b.y * d }; // folds back on itself
    // Miter length 1/cos(half angle), capped so a sharp corner does not shoot off.
    const cos = mlen / 2;
    const k = Math.min(4, 1 / Math.max(cos, 0.25));
    return { x: p.x + (mx / mlen) * d * k, y: p.y + (my / mlen) * d * k };
  });
}

export interface StructureGeometry {
  /** The two long edges (beam) or outer chords (truss), each a polyline. */
  edges: [Vec2[], Vec2[]];
  /** Short closing lines at both ends. */
  caps: Seg[];
  /** Truss lacing; empty for a beam. */
  lacing: Seg[];
  /** Whether the edges are dashed (a beam by default, overhead). */
  dashed: boolean;
  /** The outline as one closed polygon, for the fill. */
  outline: Vec2[];
  /** Where the caption sits and how it is turned: beside the longest piece, readable. */
  caption: { at: Vec2; angleDeg: number };
  /** Half the width on paper, in mm. */
  halfWidthMm: number;
}

/** Everything that is drawn for one structure, in paper mm. */
export function structureGeometry(s: FloorplanStructure, scaleDenominator: number, captionGapMm = 1.5): StructureGeometry {
  const half = structureWidthMm(s) / scaleDenominator / 2;
  const pts = s.pointsMm;
  const left = offsetPolyline(pts, half);
  const right = offsetPolyline(pts, -half);
  const caps: Seg[] = pts.length >= 2 ? [[left[0], right[0]], [left[left.length - 1], right[right.length - 1]]] : [];

  const lacing: Seg[] = [];
  if (s.kind === "truss") {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len <= 0) continue;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      const nx = uy;
      const ny = -ux;
      const bays = Math.max(1, Math.round(len / Math.max(2 * half, 0.5)));
      for (let k = 0; k < bays; k++) {
        const t0 = (k / bays) * len;
        const t1 = ((k + 1) / bays) * len;
        const side0 = k % 2 === 0 ? 1 : -1;
        lacing.push([
          { x: a.x + ux * t0 + nx * half * side0, y: a.y + uy * t0 + ny * half * side0 },
          { x: a.x + ux * t1 - nx * half * side0, y: a.y + uy * t1 - ny * half * side0 },
        ]);
      }
    }
  }

  // Caption beside the longest piece, on its upper/left side, turned to read left to right.
  let best = 0;
  let bestLen = -1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    if (len > bestLen) { bestLen = len; best = i; }
  }
  let caption = { at: pts[0] ?? { x: 0, y: 0 }, angleDeg: 0 };
  if (pts.length >= 2) {
    const a = pts[best];
    const b = pts[best + 1];
    let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle <= -90) angle += 180;
    const rad = (angle * Math.PI) / 180;
    // "Up" for text turned by `angle` is (sin, -cos); the caption sits that far out. The
    // text hangs from its baseline, so below the run it moves out by its own size too.
    const style = structureStyle(s);
    const off = style.caption.side === "below" ? -(half + captionGapMm + style.caption.sizeMm) : half + captionGapMm;
    caption = { at: { x: (a.x + b.x) / 2 + Math.sin(rad) * off, y: (a.y + b.y) / 2 - Math.cos(rad) * off }, angleDeg: angle };
  }

  return {
    edges: [left, right], caps, lacing, dashed: structureStyle(s).dashed, caption, halfWidthMm: half,
    outline: [...left, ...[...right].reverse()],
  };
}

/** Line weights and colour on paper, shared by sheet and PDF. */
export const STRUCTURE_COLOR = "#1f2937";
export const STRUCTURE_EDGE_MM = 0.35;
export const STRUCTURE_LACING_MM = 0.2;
export const STRUCTURE_DASH_MM: [number, number] = [2.5, 1.5];
export const STRUCTURE_CAPTION_MM = 2.5;

// ── Legend ─────────────────────────────────────────────────────────

/** One legend row: every visible truss of one type, or every visible beam, with the total
 *  length on site. */
export interface LegendStructureRow {
  key: string;
  kind: FloorplanStructure["kind"];
  /** Truss system label ("F34"); undefined for beams. */
  trussType?: string;
  count: number;
  totalLengthM: number;
  /** Drawn the way the first of them is, so the swatch looks like the plan. */
  style: StructureStyle;
}

/** Height of a structure row in the legend, in paper mm. */
export const LEGEND_STRUCTURE_ROW_MM = 9;

/** Does the legend list the beams and trusses? Asked for 01.12.2026 as an option: on unless
 *  switched off, and only when the plan shows some. */
export function legendShowsStructures(page: Pick<FloorplanPage, "legend" | "structures" | "groups">): boolean {
  if (page.legend.showStructures === false) return false;
  return (page.structures ?? []).some((s) => s.pointsMm.length >= 2 && isStructureVisible(s, page.groups));
}

/** The rows: trusses by type (in the order of TRUSS_TYPES), then beams. Empty when the
 *  legend does not list them. */
export function buildLegendStructureRows(page: Pick<FloorplanPage, "legend" | "structures" | "groups" | "scaleDenominator">): LegendStructureRow[] {
  if (!legendShowsStructures(page)) return [];
  const rows = new Map<string, LegendStructureRow>();
  for (const s of page.structures ?? []) {
    if (s.pointsMm.length < 2 || !isStructureVisible(s, page.groups)) continue;
    const trussType = s.kind === "truss" ? trussTypeOf(s).id : undefined;
    const key = trussType ? `truss:${trussType}` : "beam";
    const row = rows.get(key) ?? { key, kind: s.kind, trussType, count: 0, totalLengthM: 0, style: structureStyle(s) };
    row.count += 1;
    row.totalLengthM += structureLengthM(s, page.scaleDenominator);
    rows.set(key, row);
  }
  const order = (r: LegendStructureRow) => (r.kind === "beam" ? TRUSS_TYPES.length : TRUSS_TYPES.findIndex((tt) => tt.id === r.trussType));
  return [...rows.values()].sort((a, b) => order(a) - order(b));
}

/** The small line under a row's name: "gesamt 24,00 m" — `totalWord` is the translated word. */
export function legendStructureDetail(row: LegendStructureRow, totalWord: string): string {
  return `${totalWord} ${metres(row.totalLengthM)} m`;
}

/** The pattern in front of a legend row, in paper mm, as wide as the symbol column: a
 *  short piece of truss with its lacing, or a dashed beam. */
export function legendStructureSwatch(kind: FloorplanStructure["kind"], x: number, y: number, lengthMm: number, style?: StructureStyle): StructureGeometry {
  return structureGeometry({
    id: "legend", kind, pointsMm: [{ x, y }, { x: x + lengthMm, y }], widthMm: 2.4,
    ...(style ? { lineStyle: style.dashed ? "dashed" : "solid" } : {}),
  }, 1, 0);
}

/** Shorter dashes for the swatch — the sheet's would not fit twice into it. */
export const LEGEND_STRUCTURE_DASH_MM: [number, number] = [0.9, 0.6];

