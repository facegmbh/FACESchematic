/**
 * The cone a loudspeaker radiates into, as an outline on the plan
 * (SPEC-lautsprecher-pegel.md, "Abstrahlkegel").
 *
 * It is read off the loudspeaker's own data — where its level at 2 kHz is 6 dB below the
 * axis — and nothing about it is a setting: a loudspeaker has no zoom.
 *
 * A box gets the wedge of its horizontal angle, as far as its axis reaches the listening
 * plane when it is tilted down. A loudspeaker aimed at the floor gets where the same cone
 * meets the listening plane. For an ordinary ceiling loudspeaker that is a circle under it;
 * for one that throws sideways from a wall (Bose EdgeMax) it is the fan out into the room,
 * which is the whole point of drawing it.
 */

import { SPEAKER_BANDS_HZ, type FloorplanWall, type SpeakerAcousticSpec } from "./types";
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
const FOOTPRINT_PHI_STEP_DEG = 5;

/** The outline of one loudspeaker's cone, or null when there is nothing to draw: a ceiling
 *  loudspeaker at or below the listeners' ears. */
export function speakerCoverage(
  sp: SpeakerPlacement,
  earHeightM: number,
  metresPerMm: number,
  walls?: readonly FloorplanWall[],
): SpeakerCoverage | null {
  if (!(metresPerMm > 0)) return null;
  const aboveEarsM = sp.mountHeightM - earHeightM;
  if (sp.aim === "down") {
    const shape = aboveEarsM > 0 ? footprint(sp, aboveEarsM, metresPerMm) : null;
    return shape?.kind === "footprint" && walls?.length ? { kind: "footprint", pointsMm: clipToWalls(sp.positionMm, shape.pointsMm, walls, metresPerMm) } : shape;
  }
  const tilt = (sp.tiltDeg * Math.PI) / 180;
  const right = Math.min(180, halfAngleDeg(sp.acoustics, 0));
  const left = Math.min(180, halfAngleDeg(sp.acoustics, 180));
  const reachM = aboveEarsM > 0 && tilt > 0.02
    ? Math.min(WEDGE_MAX_M, Math.max(WEDGE_MIN_M, aboveEarsM / Math.tan(tilt)))
    : WEDGE_DEFAULT_M;
  return { kind: "wedge", apexMm: sp.positionMm, fromDeg: sp.rotationDeg - left, toDeg: sp.rotationDeg + right, radiusMm: reachM / metresPerMm };
}

/**
 * The cone where the loudspeaker is within 6 dB of its axis, where it meets the listening
 * plane: per direction around the axis, the ray out to the first angle that falls below —
 * the directivity alone, as the wedge of a box. For an ordinary ceiling loudspeaker that is
 * the circle h·tan(α/2); for a Bose EdgeMax the fan from the wall out into the room. No ray
 * goes further than 80° off the axis: beyond it the plane is all but parallel to it.
 */
function footprint(sp: SpeakerPlacement, aboveEarsM: number, metresPerMm: number): SpeakerCoverage | null {
  const f = frameOf(sp);
  const under = { x: sp.positionMm.x + ((f.ax / -f.az) * aboveEarsM) / metresPerMm, y: sp.positionMm.y + ((f.ay / -f.az) * aboveEarsM) / metresPerMm };
  if (!(f.az < -0.05)) return null;
  const pointsMm: Vec2[] = [];
  for (let phi = 0; phi < 360; phi += FOOTPRINT_PHI_STEP_DEG) {
    const cp = Math.cos((phi * Math.PI) / 180);
    const spn = Math.sin((phi * Math.PI) / 180);
    let edge: Vec2 = under;
    for (let theta = 0; theta <= FOOTPRINT_MAX_DEG; theta++) {
      const pattern = directivityDb(sp.acoustics, BAND, theta, phi);
      if (!Number.isFinite(pattern) || pattern < EDGE_DB - 1e-9) break;
      const ct = Math.cos((theta * Math.PI) / 180);
      const st = Math.sin((theta * Math.PI) / 180);
      // The ray in the room: off the axis by θ, towards the cabinet's right (φ = 0) or top (90).
      const dx = ct * f.ax + st * (cp * f.rx + spn * f.ux);
      const dy = ct * f.ay + st * (cp * f.ry + spn * f.uy);
      const dz = ct * f.az + st * spn * f.uz;
      if (!(dz < -0.05)) break;
      const way = aboveEarsM / -dz;
      edge = { x: sp.positionMm.x + (dx * way) / metresPerMm, y: sp.positionMm.y + (dy * way) / metresPerMm };
    }
    pointsMm.push(edge);
  }
  return { kind: "footprint", pointsMm };
}

/** A wall this close to a ceiling loudspeaker is the one it is mounted at, metres. */
const MOUNT_WALL_M = 0.3;

/**
 * A footprint as far as the room reaches: each point pulled back along its ray from the
 * loudspeaker to the first wall in the way. A wall the loudspeaker is mounted at (EdgeMax
 * on the wall line) gives no crossing to find — there, the side the cone mostly lies on is
 * the room, and what lies on the other side ends at the wall.
 */
export function clipToWalls(origin: Vec2, points: readonly Vec2[], walls: readonly FloorplanWall[], metresPerMm: number): Vec2[] {
  const nearMm = MOUNT_WALL_M / metresPerMm;
  let far = origin;
  for (const p of points) if (Math.hypot(p.x - origin.x, p.y - origin.y) > Math.hypot(far.x - origin.x, far.y - origin.y)) far = p;
  const segs: { a: Vec2; b: Vec2; room: number }[] = [];
  for (const wall of walls) {
    if (wall.hidden) continue;
    for (let i = 1; i < wall.pointsMm.length; i++) {
      const a = wall.pointsMm[i - 1];
      const b = wall.pointsMm[i];
      const ex = b.x - a.x, ey = b.y - a.y;
      const len = Math.hypot(ex, ey);
      if (!(len > 0)) continue;
      const t = Math.min(1, Math.max(0, ((origin.x - a.x) * ex + (origin.y - a.y) * ey) / (len * len)));
      const near = Math.hypot(a.x + ex * t - origin.x, a.y + ey * t - origin.y) <= nearMm;
      // For the wall it is mounted at: which side of it the room is (+1 / −1).
      const room = near ? Math.sign(ex * (far.y - a.y) - ey * (far.x - a.x)) : 0;
      segs.push({ a, b, room: near && room === 0 ? 2 : room });
    }
  }
  return points.map((p) => {
    const dx = p.x - origin.x, dy = p.y - origin.y;
    let keep = 1;
    for (const { a, b, room } of segs) {
      if (room === 2) continue;
      const ex = b.x - a.x, ey = b.y - a.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      // origin + t·(p − origin) = a + u·(b − a)
      const t = ((a.x - origin.x) * ey - (a.y - origin.y) * ex) / den;
      const u = ((a.x - origin.x) * dy - (a.y - origin.y) * dx) / den;
      if (room !== 0) {
        const side = Math.sign(ex * (p.y - a.y) - ey * (p.x - a.x));
        if (side !== room && u >= -0.05 && u <= 1.05) keep = Math.min(keep, Math.max(0, t));
      } else if (t > 1e-6 && t <= 1 && u >= 0 && u <= 1) {
        keep = Math.min(keep, t);
      }
    }
    return keep < 1 ? { x: origin.x + dx * keep, y: origin.y + dy * keep } : p;
  });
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
