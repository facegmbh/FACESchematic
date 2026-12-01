/**
 * The side section of a Simulationsplan: where the section line runs, what it meets on
 * the way, and where the loudspeakers stand in it (SPEC-lautsprecher-pegel.md).
 *
 * A section is drawn with the line's first point on the left: distance along the line to
 * the right, height upwards.
 */

import type { FloorplanPage, FloorplanWall } from "./types";
import { drawingAreaMm, paperMmToRealMm, type Vec2 } from "./floorplan";
import type { SpeakerPlacement } from "./speakerSpl";

/** A loudspeaker as it stands in a section. */
export interface SectionSpeaker {
  id?: string;
  /** Along the section line from its start, metres. */
  alongM: number;
  /** Beside the section plane, metres — positive to the right of the line's direction. */
  besideM: number;
  heightM: number;
  /** The axis as it shows in the section: its part along the line and its part upwards,
   *  both -1…1. A loudspeaker pointing across the plane has a short arrow. */
  axis: { along: number; up: number };
}

/** Farther than this beside the plane a loudspeaker is drawn pale: it contributes, but it
 *  is not what the section is cut through. */
export const SECTION_IN_PLANE_M = 0.5;

/** Where the loudspeakers stand in the section through `lineMm`. */
export function sectionSpeakers(
  speakers: readonly SpeakerPlacement[],
  lineMm: readonly [Vec2, Vec2],
  scaleDenominator: number,
): SectionSpeaker[] {
  const metresPerMm = paperMmToRealMm(1, scaleDenominator) / 1000;
  const [a, b] = lineMm;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  return speakers.map((sp) => {
    const dx = sp.positionMm.x - a.x;
    const dy = sp.positionMm.y - a.y;
    const heading = (sp.rotationDeg * Math.PI) / 180;
    const tilt = (sp.tiltDeg * Math.PI) / 180;
    // The axis in the room: its part in the plane of the sheet, along the heading, and
    // its part upwards (negative: it points down).
    const flat = sp.aim === "down" ? Math.sin(tilt) : Math.cos(tilt);
    const up = sp.aim === "down" ? -Math.cos(tilt) : -Math.sin(tilt);
    return {
      id: sp.id,
      alongM: (dx * ux + dy * uy) * metresPerMm,
      // Clockwise from the line's direction on a sheet whose y runs down: its right.
      besideM: (-dx * uy + dy * ux) * metresPerMm,
      heightM: sp.mountHeightM,
      axis: { along: flat * (Math.cos(heading) * ux + Math.sin(heading) * uy), up },
    };
  });
}

/** Where the section line crosses walls, in metres along it — the vertical lines of the
 *  building in the section. Hidden walls are not there. */
export function sectionWallCrossings(
  lineMm: readonly [Vec2, Vec2],
  walls: readonly FloorplanWall[] | undefined,
  scaleDenominator: number,
): number[] {
  const metresPerMm = paperMmToRealMm(1, scaleDenominator) / 1000;
  const [a, b] = lineMm;
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const len = Math.hypot(rx, ry);
  const out: number[] = [];
  for (const wall of walls ?? []) {
    if (wall.hidden) continue;
    for (let i = 1; i < wall.pointsMm.length; i++) {
      const p = wall.pointsMm[i - 1];
      const q = wall.pointsMm[i];
      const sx = q.x - p.x;
      const sy = q.y - p.y;
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue; // parallel: runs along the section, not across it
      const t = ((p.x - a.x) * sy - (p.y - a.y) * sx) / den;
      const u = ((p.x - a.x) * ry - (p.y - a.y) * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push(t * len * metresPerMm);
    }
  }
  return out.sort((x, y) => x - y);
}

/** Room around the loudspeakers a default section takes in, metres. */
const SECTION_MARGIN_M = 3;

/**
 * The section line a Simulationsplan starts with: through the given loudspeaker along
 * where it points — the cut a planner wants first, the one that shows its throw — or,
 * without one, lengthwise through the middle of all loudspeakers. It reaches a few metres
 * past them and stays on the sheet. Left to right as drawn, so a section does not come
 * out mirrored against the plan.
 */
export function defaultSectionLine(
  speakers: readonly SpeakerPlacement[],
  sheet: { x: number; y: number; w: number; h: number },
  scaleDenominator: number,
  through?: SpeakerPlacement,
): [Vec2, Vec2] {
  const mmPerM = scaleDenominator > 0 ? 1000 / scaleDenominator : 10;
  const pad = SECTION_MARGIN_M * mmPerM;
  if (speakers.length === 0 && !through) {
    const y = sheet.y + sheet.h / 2;
    return [{ x: sheet.x + sheet.w / 4, y }, { x: sheet.x + (sheet.w * 3) / 4, y }];
  }
  const all = speakers.length ? speakers : [through!];
  const xs = all.map((s) => s.positionMm.x);
  const ys = all.map((s) => s.positionMm.y);
  const box = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
  let centre: Vec2;
  let dir: Vec2;
  const flat = through ? (through.aim === "down" ? Math.sin((through.tiltDeg * Math.PI) / 180) : 1) : 0;
  if (through && Math.abs(flat) > 1e-6) {
    const h = (through.rotationDeg * Math.PI) / 180;
    centre = through.positionMm;
    dir = { x: Math.cos(h), y: Math.sin(h) };
  } else {
    centre = through ? through.positionMm : { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
    dir = box.x1 - box.x0 >= box.y1 - box.y0 ? { x: 1, y: 0 } : { x: 0, y: 1 };
  }
  // The stretch of the line through `centre` that lies inside the box around the
  // loudspeakers, and on the sheet.
  const lo = { x: Math.max(box.x0, sheet.x), y: Math.max(box.y0, sheet.y) };
  const hi = { x: Math.min(box.x1, sheet.x + sheet.w), y: Math.min(box.y1, sheet.y + sheet.h) };
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const k of ["x", "y"] as const) {
    if (Math.abs(dir[k]) < 1e-9) continue;
    const ta = (lo[k] - centre[k]) / dir[k];
    const tb = (hi[k] - centre[k]) / dir[k];
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) { t0 = -pad; t1 = pad; }
  let p: Vec2 = { x: centre.x + dir.x * t0, y: centre.y + dir.y * t0 };
  let q: Vec2 = { x: centre.x + dir.x * t1, y: centre.y + dir.y * t1 };
  if (q.x < p.x - 1e-9 || (Math.abs(q.x - p.x) < 1e-9 && q.y < p.y)) [p, q] = [q, p];
  return [p, q];
}

/** The height a section is drawn to when no room height is given: half a metre above the
 *  highest loudspeaker, and no less than an ordinary room. */
export function defaultSectionHeightM(speakers: readonly SpeakerPlacement[]): number {
  const top = speakers.reduce((m, s) => Math.max(m, s.mountHeightM), 0);
  return Math.max(3, Math.ceil((top + 0.5) * 2) / 2);
}

/** The section of a Simulationsplan as it is drawn: the line it has been given or the
 *  default through its loudspeakers, and the room height it has been given or the default.
 *  The sheet, the section view and the PDF all cut here. */
export function planSection(
  page: Parameters<typeof drawingAreaMm>[0] & Pick<FloorplanPage, "simulation" | "scaleDenominator">,
  speakers: readonly SpeakerPlacement[],
): { lineMm: [Vec2, Vec2]; heightM: number } {
  const given = page.simulation?.sectionLineMm;
  const lineMm: [Vec2, Vec2] =
    given && Math.hypot(given[1].x - given[0].x, given[1].y - given[0].y) > 0.5
      ? [{ ...given[0] }, { ...given[1] }]
      : defaultSectionLine(speakers, drawingAreaMm(page), page.scaleDenominator);
  const room = page.simulation?.roomHeightM;
  return { lineMm, heightM: room !== undefined && room > 0 ? room : defaultSectionHeightM(speakers) };
}

/**
 * The tilt a loudspeaker gets when its axis is dragged to a point of the section: `dAlongM`
 * and `dUpM` are where the pointer is from the loudspeaker, along the line and upwards.
 *
 * A box tilts below the horizon, whichever way along the line it points. A loudspeaker
 * aimed at the floor tilts off the vertical towards its heading — so dragging against its
 * heading gives a negative tilt. Whole degrees: nobody mounts to a tenth.
 */
export function tiltFromSectionDrag(
  aim: "down" | "horizontal",
  headingAlong: number,
  dAlongM: number,
  dUpM: number,
): number {
  const deg = 180 / Math.PI;
  if (aim === "horizontal") {
    const tilt = Math.atan2(-dUpM, Math.abs(dAlongM)) * deg;
    return Math.round(Math.min(90, Math.max(-90, tilt))) + 0; // "+ 0": no -0 into the file
  }
  const side = headingAlong < 0 ? -1 : 1;
  const tilt = Math.atan2(dAlongM * side, Math.max(1e-6, -dUpM)) * deg;
  return Math.round(Math.min(90, Math.max(-90, tilt))) + 0;
}
