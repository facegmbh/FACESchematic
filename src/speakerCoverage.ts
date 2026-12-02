/**
 * The cone a loudspeaker radiates into, as an outline on the plan
 * (SPEC-lautsprecher-pegel.md, "Abstrahlkegel").
 *
 * It is read off the loudspeaker's own data — where its level at 2 kHz is 6 dB below the
 * axis — and nothing about it is a setting: a loudspeaker has no zoom.
 *
 * A box gets the wedge of its horizontal angle, as far as its axis reaches the listening
 * plane when it is tilted down. A loudspeaker aimed at the floor gets the circle it covers
 * on the listening plane (`coverageAngleDeg`, the longer way to a seat off its axis in it).
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "./types";
import type { Vec2 } from "./floorplan";
import { directivityDb, type SpeakerPlacement } from "./speakerSpl";
import { coverageAngleDeg } from "./speakerLayout";

const BAND = SPEAKER_BANDS_HZ.indexOf(2000);
const EDGE_DB = -6;
/** A wedge is drawn this far when the axis never meets the listening plane, metres. */
const WEDGE_DEFAULT_M = 8;
const WEDGE_MIN_M = 2;
const WEDGE_MAX_M = 30;

/** How far off the axis the level at 2 kHz has fallen by 6 dB, degrees, towards `phiDeg`
 *  (0 = the loudspeaker's right, 180 = its left). 180 when it never does. */
export function halfAngleDeg(spec: SpeakerAcousticSpec, phiDeg: number): number {
  for (let theta = 1; theta < 180; theta++) {
    const level = directivityDb(spec, BAND, theta, phiDeg);
    if (!Number.isFinite(level)) return 180;
    if (level <= EDGE_DB + 1e-9) return theta;
  }
  return 180;
}

export type SpeakerCoverage =
  /** Angles on the sheet, degrees clockwise from its right, `fromDeg` < `toDeg`. */
  | { kind: "wedge"; apexMm: Vec2; fromDeg: number; toDeg: number; radiusMm: number }
  | { kind: "circle"; centreMm: Vec2; radiusMm: number };

/** The outline of one loudspeaker's cone, or null when there is nothing to draw: a ceiling
 *  loudspeaker at or below the listeners' ears. */
export function speakerCoverage(sp: SpeakerPlacement, earHeightM: number, metresPerMm: number): SpeakerCoverage | null {
  if (!(metresPerMm > 0)) return null;
  const aboveEarsM = sp.mountHeightM - earHeightM;
  const heading = (sp.rotationDeg * Math.PI) / 180;
  const tilt = (sp.tiltDeg * Math.PI) / 180;
  if (sp.aim === "down") {
    if (!(aboveEarsM > 0)) return null;
    const half = (coverageAngleDeg(sp.acoustics) / 2) * (Math.PI / 180);
    // Tilted off the vertical, the axis meets the plane that far towards the heading.
    const shiftMm = (aboveEarsM * Math.tan(Math.max(-1.2, Math.min(1.2, tilt)))) / metresPerMm;
    return {
      kind: "circle",
      centreMm: { x: sp.positionMm.x + Math.cos(heading) * shiftMm, y: sp.positionMm.y + Math.sin(heading) * shiftMm },
      radiusMm: (aboveEarsM * Math.tan(half)) / metresPerMm,
    };
  }
  const right = Math.min(180, halfAngleDeg(sp.acoustics, 0));
  const left = Math.min(180, halfAngleDeg(sp.acoustics, 180));
  const reachM = aboveEarsM > 0 && tilt > 0.02
    ? Math.min(WEDGE_MAX_M, Math.max(WEDGE_MIN_M, aboveEarsM / Math.tan(tilt)))
    : WEDGE_DEFAULT_M;
  return { kind: "wedge", apexMm: sp.positionMm, fromDeg: sp.rotationDeg - left, toDeg: sp.rotationDeg + right, radiusMm: reachM / metresPerMm };
}

/** The outline as points on the sheet, closed by the caller: the apex and the arc of a
 *  wedge, or a circle. */
export function coverageOutlineMm(shape: SpeakerCoverage, stepDeg = 5): Vec2[] {
  const at = (c: Vec2, deg: number, r: number): Vec2 => ({ x: c.x + Math.cos((deg * Math.PI) / 180) * r, y: c.y + Math.sin((deg * Math.PI) / 180) * r });
  const out: Vec2[] = [];
  if (shape.kind === "circle") {
    for (let deg = 0; deg < 360; deg += stepDeg) out.push(at(shape.centreMm, deg, shape.radiusMm));
    return out;
  }
  const full = shape.toDeg - shape.fromDeg >= 360;
  if (!full) out.push(shape.apexMm);
  const span = Math.min(360, shape.toDeg - shape.fromDeg);
  const n = Math.max(2, Math.ceil(span / stepDeg));
  for (let i = 0; i <= (full ? n - 1 : n); i++) out.push(at(shape.apexMm, shape.fromDeg + (span * i) / n, shape.radiusMm));
  return out;
}
