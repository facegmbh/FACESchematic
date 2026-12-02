/**
 * Laying out ceiling loudspeakers over a listening area: how far apart they go for an even
 * level, and where that puts them (SPEC-lautsprecher-pegel.md, "Verteilen").
 *
 * The rule every manufacturer's spacing table is built on: a ceiling loudspeaker covers a
 * circle on the listening plane, its radius the height above the ears times the tangent of
 * half the angle it covers there (`coverageAngleDeg`). Edge to edge the circles just touch; with "minimum overlap" they
 * close the gaps between four of them; "dense" puts the next loudspeaker where the last
 * one's circle ends.
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "./types";
import type { Vec2 } from "./floorplan";
import { directivityDb } from "./speakerSpl";

export type LayoutDensity = "edge" | "overlap" | "dense";
export const LAYOUT_DENSITIES: LayoutDensity[] = ["edge", "overlap", "dense"];
const SPACING_FACTOR: Record<LayoutDensity, number> = { edge: 2, overlap: Math.SQRT2, dense: 1 };

/** Coverage is judged at 2 kHz, where speech is understood. */
const COVERAGE_BAND = SPEAKER_BANDS_HZ.indexOf(2000);
/** Even a loudspeaker that radiates the same all round is 6 dB down on the listening plane
 *  60° off its axis: the way there is twice as long. */
const COVERAGE_MAX_DEG = 120;
const COVERAGE_FALLBACK_DEG = 90;

/**
 * The angle a ceiling loudspeaker covers on the listening plane: the full angle within
 * which the level there is no more than 6 dB below the level straight underneath, at 2 kHz.
 * That is the loudspeaker's directivity and the longer way to a seat off its axis together
 * (20·log₁₀ cos θ) — the datasheet's coverage angle alone would put wide loudspeakers much
 * too far apart.
 */
export function coverageAngleDeg(spec: SpeakerAcousticSpec | undefined): number {
  if (!spec) return COVERAGE_FALLBACK_DEG;
  for (let theta = 1; theta <= COVERAGE_MAX_DEG / 2; theta++) {
    const pattern = (directivityDb(spec, COVERAGE_BAND, theta, 0) + directivityDb(spec, COVERAGE_BAND, theta, 90)) / 2;
    if (!Number.isFinite(pattern)) return COVERAGE_FALLBACK_DEG;
    if (pattern + 20 * Math.log10(Math.cos((theta * Math.PI) / 180)) <= -6 + 1e-9) return 2 * theta;
  }
  return COVERAGE_MAX_DEG;
}

/** Centre to centre, metres, for loudspeakers `aboveEarsM` over the listeners. */
export function ceilingSpacingM(coverageDeg: number, aboveEarsM: number, density: LayoutDensity): number {
  const half = (Math.min(COVERAGE_MAX_DEG, Math.max(10, coverageDeg)) / 2) * (Math.PI / 180);
  return Math.max(0.5, Math.max(0.3, aboveEarsM) * Math.tan(half) * SPACING_FACTOR[density]);
}

/** No plan gets more loudspeakers than this from one click. */
export const LAYOUT_MAX = 200;

/**
 * An even grid over an outline: as many columns and rows as the spacing asks for, spread so
 * that the outer loudspeakers are half a spacing from the edge. Points outside the outline
 * are left out. Paper mm in, paper mm out.
 */
export function gridOver(polygonMm: readonly Vec2[], spacingMm: number): Vec2[] {
  if (polygonMm.length < 3 || !(spacingMm > 0)) return [];
  const x0 = Math.min(...polygonMm.map((p) => p.x));
  const y0 = Math.min(...polygonMm.map((p) => p.y));
  const w = Math.max(...polygonMm.map((p) => p.x)) - x0;
  const h = Math.max(...polygonMm.map((p) => p.y)) - y0;
  if (!(w > 0) || !(h > 0)) return [];
  const cols = Math.max(1, Math.round(w / spacingMm));
  const rows = Math.max(1, Math.round(h / spacingMm));
  if (cols * rows > LAYOUT_MAX * 4) return [];
  const out: Vec2[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = { x: x0 + ((c + 0.5) * w) / cols, y: y0 + ((r + 0.5) * h) / rows };
      if (inside(p, polygonMm)) out.push(p);
    }
  }
  return out.length <= LAYOUT_MAX ? out : [];
}

function inside(p: Vec2, polygon: readonly Vec2[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Where ceiling loudspeakers of one model go over a listening area, and how far apart. */
export function ceilingLayout(args: {
  polygonMm: readonly Vec2[];
  scaleDenominator: number;
  mountHeightM: number;
  earHeightM: number;
  acoustics: SpeakerAcousticSpec | undefined;
  density: LayoutDensity;
}): { spacingM: number; coverageDeg: number; pointsMm: Vec2[] } {
  const coverageDeg = coverageAngleDeg(args.acoustics);
  const spacingM = ceilingSpacingM(coverageDeg, args.mountHeightM - args.earHeightM, args.density);
  const mmPerM = args.scaleDenominator > 0 ? 1000 / args.scaleDenominator : 10;
  return { spacingM, coverageDeg, pointsMm: gridOver(args.polygonMm, spacingM * mmPerM) };
}
