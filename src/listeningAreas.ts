/**
 * Listening areas: where people actually sit or stand, and so where the level map's
 * figures are taken (SPEC-lautsprecher-pegel.md). An area is an outline on the sheet — a
 * rectangle to begin with, any polygon once corners are added.
 */

import type { FloorplanWall } from "./types";
import type { Vec2 } from "./floorplan";
import { areaStats, computeSplGrid, type SpeakerPlacement, type SplAreaStats, type SplModel, type SplQuantity } from "./speakerSpl";

/** The whole outline moved by `d`. */
export function movePolygon(points: readonly Vec2[], d: Vec2): Vec2[] {
  return points.map((p) => ({ x: p.x + d.x, y: p.y + d.y }));
}

/** One corner moved to `to`. An index that is not a corner changes nothing. */
export function moveVertex(points: readonly Vec2[], index: number, to: Vec2): Vec2[] {
  return points.map((p, i) => (i === index ? { ...to } : { ...p }));
}

/**
 * The edge of the outline nearest to a point: the edge's index (edge i runs from corner i
 * to the next, the last one back to the first), the nearest point on it and how far away
 * it is. This is what a double-click on the outline turns into a new corner.
 */
export function nearestEdge(
  points: readonly Vec2[],
  at: Vec2,
): { index: number; pointMm: Vec2; distanceMm: number } | null {
  let best: { index: number; pointMm: Vec2; distanceMm: number } | null = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len2 = ex * ex + ey * ey;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((at.x - a.x) * ex + (at.y - a.y) * ey) / len2));
    const p = { x: a.x + ex * t, y: a.y + ey * t };
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (!best || d < best.distanceMm) best = { index: i, pointMm: p, distanceMm: d };
  }
  return best;
}

/** A new corner in edge `edgeIndex`, at `at`. */
export function insertVertex(points: readonly Vec2[], edgeIndex: number, at: Vec2): Vec2[] {
  const next = points.map((p) => ({ ...p }));
  next.splice(edgeIndex + 1, 0, { ...at });
  return next;
}

/** A corner taken out. An area keeps at least three: below that it is no area. */
export function removeVertex(points: readonly Vec2[], index: number): Vec2[] {
  if (points.length <= 3) return points.map((p) => ({ ...p }));
  return points.filter((_, i) => i !== index).map((p) => ({ ...p }));
}

/** Margin around the loudspeakers of a new area, and the half-size of one around a single
 *  loudspeaker, in metres on site. */
const NEW_AREA_MARGIN_M = 1;
const NEW_AREA_SINGLE_M = 3;

/**
 * The rectangle a new listening area starts as: around the plan's loudspeakers with a
 * metre to spare — the room they were hung for is the best first guess — or, on a plan
 * without loudspeakers, the middle half of the sheet. Kept on the sheet either way; the
 * planner drags it to where the seats really are.
 */
export function defaultListeningArea(
  speakersMm: readonly Vec2[],
  sheet: { x: number; y: number; w: number; h: number },
  scaleDenominator: number,
): Vec2[] {
  const mmPerM = scaleDenominator > 0 ? 1000 / scaleDenominator : 10;
  let x0: number, y0: number, x1: number, y1: number;
  if (speakersMm.length === 0) {
    x0 = sheet.x + sheet.w / 4; x1 = sheet.x + (sheet.w * 3) / 4;
    y0 = sheet.y + sheet.h / 4; y1 = sheet.y + (sheet.h * 3) / 4;
  } else {
    const pad = (speakersMm.length === 1 ? NEW_AREA_SINGLE_M : NEW_AREA_MARGIN_M) * mmPerM;
    x0 = Math.min(...speakersMm.map((p) => p.x)) - pad; x1 = Math.max(...speakersMm.map((p) => p.x)) + pad;
    y0 = Math.min(...speakersMm.map((p) => p.y)) - pad; y1 = Math.max(...speakersMm.map((p) => p.y)) + pad;
  }
  x0 = Math.max(sheet.x, x0); y0 = Math.max(sheet.y, y0);
  x1 = Math.min(sheet.x + sheet.w, x1); y1 = Math.min(sheet.y + sheet.h, y1);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/** Samples an area's figures are taken from, about: enough for a steady mean and a
 *  meaningful "within ±3 dB", few enough to recompute on every edit. */
const STATS_SAMPLES = 2500;

/**
 * The level map's figures inside one listening area.
 *
 * The area gets a grid of its own, sized to it. Taking the figures from the picture's grid
 * would make them depend on the "Detail" slider, and would leave a small area — the three
 * seats at the bar — with a handful of samples.
 */
export function listeningAreaStats(
  speakers: readonly SpeakerPlacement[],
  pointsMm: readonly Vec2[],
  quantity: SplQuantity,
  opts: SplModel & { scaleDenominator: number; earHeightM: number; walls?: readonly FloorplanWall[] },
): SplAreaStats | null {
  if (pointsMm.length < 3 || speakers.length === 0) return null;
  const x0 = Math.min(...pointsMm.map((p) => p.x));
  const y0 = Math.min(...pointsMm.map((p) => p.y));
  const w = Math.max(...pointsMm.map((p) => p.x)) - x0;
  const h = Math.max(...pointsMm.map((p) => p.y)) - y0;
  if (!(w > 0) || !(h > 0)) return null;
  // The grid starts half a step inside the outline: a sample exactly on an edge is in or
  // out by rounding, and a rectangle would lose a whole row that way.
  const pitchMm = Math.sqrt((w * h) / STATS_SAMPLES);
  const grid = computeSplGrid(
    speakers,
    { x: x0 + pitchMm / 2, y: y0 + pitchMm / 2, w: w - pitchMm, h: h - pitchMm },
    quantity,
    { ...opts, pitchMm },
  );
  return areaStats(grid, pointsMm);
}
