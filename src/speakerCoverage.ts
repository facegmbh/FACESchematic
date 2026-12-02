/**
 * The cone a loudspeaker radiates into, as an outline on the plan
 * (SPEC-lautsprecher-pegel.md, "Abstrahlkegel").
 *
 * It is read off the loudspeaker's own data — where its level at 2 kHz is 6 dB below the
 * axis — and nothing about it is a setting: a loudspeaker has no zoom.
 *
 * A box gets the wedge of its horizontal angle, as far as its axis reaches the listening
 * plane when it is tilted down. A loudspeaker aimed at the floor gets what it covers on the
 * listening plane: where the level there is within 6 dB of the loudest spot — directivity
 * and the longer way to a seat off the axis together. For an ordinary ceiling loudspeaker
 * that is a circle under it; for one that throws sideways from a wall (Bose EdgeMax) it is
 * the patch out in the room, which is the whole point of drawing it.
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "./types";
import type { Vec2 } from "./floorplan";
import { directivityDb, frameOf, type SpeakerPlacement } from "./speakerSpl";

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
  /** What a loudspeaker aimed at the floor covers on the listening plane, as an outline. */
  | { kind: "footprint"; pointsMm: Vec2[] };

/** No footprint reaches further than this off the axis: beyond it the plane is all but
 *  parallel to the ray. */
const FOOTPRINT_MAX_DEG = 80;
const FOOTPRINT_PHI_STEP_DEG = 10;

/** The outline of one loudspeaker's cone, or null when there is nothing to draw: a ceiling
 *  loudspeaker at or below the listeners' ears. */
export function speakerCoverage(sp: SpeakerPlacement, earHeightM: number, metresPerMm: number): SpeakerCoverage | null {
  if (!(metresPerMm > 0)) return null;
  const aboveEarsM = sp.mountHeightM - earHeightM;
  if (sp.aim === "down") return aboveEarsM > 0 ? footprint(sp, aboveEarsM, metresPerMm) : null;
  const tilt = (sp.tiltDeg * Math.PI) / 180;
  const right = Math.min(180, halfAngleDeg(sp.acoustics, 0));
  const left = Math.min(180, halfAngleDeg(sp.acoustics, 180));
  const reachM = aboveEarsM > 0 && tilt > 0.02
    ? Math.min(WEDGE_MAX_M, Math.max(WEDGE_MIN_M, aboveEarsM / Math.tan(tilt)))
    : WEDGE_DEFAULT_M;
  return { kind: "wedge", apexMm: sp.positionMm, fromDeg: sp.rotationDeg - left, toDeg: sp.rotationDeg + right, radiusMm: reachM / metresPerMm };
}

/**
 * Where on the listening plane the level is within 6 dB of the loudest spot there, as an
 * outline around the point the loudspeaker's axis is seen from: per direction around the
 * axis, the furthest ray that still is.
 */
function footprint(sp: SpeakerPlacement, aboveEarsM: number, metresPerMm: number): SpeakerCoverage | null {
  const f = frameOf(sp);
  const rays: { phi: number; hits: { level: number; x: number; y: number }[] }[] = [];
  let top = -Infinity;
  for (let phi = 0; phi < 360; phi += FOOTPRINT_PHI_STEP_DEG) {
    const cp = Math.cos((phi * Math.PI) / 180);
    const spn = Math.sin((phi * Math.PI) / 180);
    const hits: { level: number; x: number; y: number }[] = [];
    for (let theta = 0; theta <= FOOTPRINT_MAX_DEG; theta++) {
      const ct = Math.cos((theta * Math.PI) / 180);
      const st = Math.sin((theta * Math.PI) / 180);
      // The ray in the room: off the axis by θ, towards the cabinet's right (φ = 0) or top (90).
      const dx = ct * f.ax + st * (cp * f.rx + spn * f.ux);
      const dy = ct * f.ay + st * (cp * f.ry + spn * f.uy);
      const dz = ct * f.az + st * spn * f.uz;
      if (!(dz < -0.05)) continue;
      const way = aboveEarsM / -dz;
      const pattern = directivityDb(sp.acoustics, BAND, theta, phi);
      if (!Number.isFinite(pattern)) continue;
      const level = pattern - 20 * Math.log10(way);
      if (level > top) top = level;
      hits.push({ level, x: sp.positionMm.x + (dx * way) / metresPerMm, y: sp.positionMm.y + (dy * way) / metresPerMm });
    }
    rays.push({ phi, hits });
  }
  if (top === -Infinity) return null;
  // Straight under the loudspeaker, for a direction none of whose rays is loud enough.
  const under = { x: sp.positionMm.x + ((f.ax / -f.az) * aboveEarsM) / metresPerMm, y: sp.positionMm.y + ((f.ay / -f.az) * aboveEarsM) / metresPerMm };
  const pointsMm = rays.map(({ hits }) => {
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].level >= top + EDGE_DB - 1e-9) return { x: hits[i].x, y: hits[i].y };
    return under;
  });
  return { kind: "footprint", pointsMm };
}

/** The outline as points on the sheet, closed by the caller: the apex and the arc of a
 *  wedge, or a footprint as it is. */
export function coverageOutlineMm(shape: SpeakerCoverage, stepDeg = 5): Vec2[] {
  if (shape.kind === "footprint") return shape.pointsMm;
  const at = (c: Vec2, deg: number, r: number): Vec2 => ({ x: c.x + Math.cos((deg * Math.PI) / 180) * r, y: c.y + Math.sin((deg * Math.PI) / 180) * r });
  const out: Vec2[] = [];
  const full = shape.toDeg - shape.fromDeg >= 360;
  if (!full) out.push(shape.apexMm);
  const span = Math.min(360, shape.toDeg - shape.fromDeg);
  const n = Math.max(2, Math.ceil(span / stepDeg));
  for (let i = 0; i <= (full ? n - 1 : n); i++) out.push(at(shape.apexMm, shape.fromDeg + (span * i) / n, shape.radiusMm));
  return out;
}
