/**
 * Room modes: what a closed, rectangular room does to a subwoofer below the frequency where
 * its resonances still stand apart (SPEC-lautsprecher-pegel.md, "Decke und Raummoden").
 *
 * The sound field is the sum of the room's modes — standing waves between its six faces,
 * each driven by how strongly the loudspeaker sits in it and heard by how strongly the
 * listener does:
 *
 *     p(r) / p₁ₘ = 4π·c² / V · Σₙ εₙ · ψₙ(source) · ψₙ(r) / (ωₙ² − ω² + 2j·δ·ω)
 *
 * `p₁ₘ` is the loudspeaker's pressure at 1 m in free air, so the result hangs on the same
 * sensitivity as everything else; `ψₙ` are the cosines of a room with hard faces, `εₙ` 1, 2,
 * 4 or 8 by how many of the three indices are not zero, `δ = 6.91 / T₆₀` the damping.
 *
 * It is a rectangular room with the same damping for every mode — no niches, no sloping
 * ceiling, no bass traps in one corner. Good for where a subwoofer should stand and where
 * the seats fall into a hole; not a substitute for a measurement.
 */

import type { FloorplanWall } from "./types";
import type { Vec2 } from "./floorplan";

/** A rectangular room, its sides along the sheet: the corner with the smallest x and y in
 *  paper mm, and its size in metres. */
export interface ShoeboxRoom {
  xMm: number;
  yMm: number;
  lxM: number;
  lyM: number;
  lzM: number;
}

/** No room is narrower than this or longer than that, metres: outside it the walls found
 *  are not a room around the loudspeaker. */
const ROOM_MIN_M = 1;
const ROOM_MAX_M = 120;

/**
 * The room a point stands in: the nearest wall to its left, right, top and bottom on the
 * sheet, and the ceiling height. Null when a side has no wall, or the result is no room.
 *
 * That is exact for a rectangular room drawn square to the sheet, and a guess for anything
 * else — which is why the plan shows the size it found.
 */
export function roomAround(
  at: Vec2,
  walls: readonly FloorplanWall[] | undefined,
  metresPerMm: number,
  ceilingM: number | undefined,
): ShoeboxRoom | null {
  if (!walls || !(metresPerMm > 0) || !(ceilingM !== undefined && ceilingM > 0)) return null;
  let left = -Infinity, right = Infinity, top = -Infinity, bottom = Infinity;
  for (const wall of walls) {
    if (wall.hidden) continue;
    const pts = wall.pointsMm;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if ((a.y - at.y) * (b.y - at.y) <= 0 && a.y !== b.y) {
        const x = a.x + ((at.y - a.y) / (b.y - a.y)) * (b.x - a.x);
        if (x > at.x) right = Math.min(right, x);
        else if (x < at.x) left = Math.max(left, x);
      }
      if ((a.x - at.x) * (b.x - at.x) <= 0 && a.x !== b.x) {
        const y = a.y + ((at.x - a.x) / (b.x - a.x)) * (b.y - a.y);
        if (y > at.y) bottom = Math.min(bottom, y);
        else if (y < at.y) top = Math.max(top, y);
      }
    }
  }
  const lxM = (right - left) * metresPerMm;
  const lyM = (bottom - top) * metresPerMm;
  const ok = (m: number) => Number.isFinite(m) && m >= ROOM_MIN_M && m <= ROOM_MAX_M;
  if (!ok(lxM) || !ok(lyM) || !ok(ceilingM)) return null;
  return { xMm: left, yMm: top, lxM, lyM, lzM: ceilingM };
}

/** Below this frequency a room's modes stand apart (Schroeder); above it they overlap into
 *  the even field the reverberation figure describes. */
export function schroederHz(rt60S: number, volumeM3: number): number {
  return rt60S > 0 && volumeM3 > 0 ? 2000 * Math.sqrt(rt60S / volumeM3) : 0;
}

/** The room's lowest resonances between two opposite faces, Hz, lowest first — the ones a
 *  planner can place a subwoofer or a seat by. */
export function axialModesHz(room: ShoeboxRoom, speedMs: number, maxHz: number): { hz: number; axis: "x" | "y" | "z"; order: number }[] {
  const out: { hz: number; axis: "x" | "y" | "z"; order: number }[] = [];
  for (const [axis, length] of [["x", room.lxM], ["y", room.lyM], ["z", room.lzM]] as const) {
    for (let order = 1; (order * speedMs) / (2 * length) <= maxHz; order++) out.push({ hz: (order * speedMs) / (2 * length), axis, order });
  }
  return out.sort((a, b) => a.hz - b.hz);
}

/** A loudspeaker in the room: where (metres from the room's corner, z from the floor), its
 *  pressure at 1 m in free air, its polarity and its delay. */
export interface ModalSource {
  xM: number;
  yM: number;
  zM: number;
  amp: number;
  sign: number;
  delayS: number;
}

/** More modes than this in a band and the room is too large for them to matter there —
 *  and the sum too slow to draw. */
const MODES_MAX = 1500;
/** Modes this far above the band still shape the field inside it. */
const MODES_ABOVE = 1.5;
const FREQUENCIES_PER_OCTAVE = 24;

/**
 * The energy all `sources` together leave at a place in the room, averaged over the band
 * `loHz`…`hiHz` — as a function of the place (metres from the room's corner). Outside the
 * room it is 0. Null when the band holds too many modes to be worth summing.
 */
export function modalField(
  room: ShoeboxRoom,
  sources: readonly ModalSource[],
  loHz: number,
  hiHz: number,
  speedMs: number,
  rt60S: number,
): ((xM: number, yM: number, zM: number) => number) | null {
  const { lxM: lx, lyM: ly, lzM: lz } = room;
  if (sources.length === 0 || !(hiHz > loHz) || !(rt60S > 0)) return null;
  const fMax = hiHz * MODES_ABOVE;
  const kx = Math.floor((2 * lx * fMax) / speedMs);
  const ky = Math.floor((2 * ly * fMax) / speedMs);
  const kz = Math.floor((2 * lz * fMax) / speedMs);
  const nx: number[] = [], ny: number[] = [], nz: number[] = [], wn2: number[] = [], eps: number[] = [];
  for (let a = 0; a <= kx; a++) {
    for (let b = 0; b <= ky; b++) {
      for (let c = 0; c <= kz; c++) {
        const f = (speedMs / 2) * Math.hypot(a / lx, b / ly, c / lz);
        if (f > fMax) break;
        nx.push(a); ny.push(b); nz.push(c);
        wn2.push((2 * Math.PI * f) ** 2);
        eps.push((a ? 2 : 1) * (b ? 2 : 1) * (c ? 2 : 1));
        if (nx.length > MODES_MAX) return null;
      }
    }
  }
  const modes = nx.length;
  const steps = Math.max(6, Math.round(FREQUENCIES_PER_OCTAVE * Math.log2(hiHz / loHz)));
  const delta = 6.91 / rt60S;
  const scale = (4 * Math.PI * speedMs * speedMs) / (lx * ly * lz);
  // What every mode carries at every frequency of the band, the sources already in it.
  const re = new Float64Array(steps * modes);
  const im = new Float64Array(steps * modes);
  const psi = sources.map((s) => {
    const of = new Float64Array(modes);
    for (let n = 0; n < modes; n++) {
      of[n] = Math.cos((nx[n] * Math.PI * s.xM) / lx) * Math.cos((ny[n] * Math.PI * s.yM) / ly) * Math.cos((nz[n] * Math.PI * s.zM) / lz);
    }
    return of;
  });
  for (let k = 0; k < steps; k++) {
    const w = 2 * Math.PI * loHz * (hiHz / loHz) ** ((k + 0.5) / steps);
    const turn = sources.map((s) => ({ re: s.amp * s.sign * Math.cos(w * s.delayS), im: -s.amp * s.sign * Math.sin(w * s.delayS) }));
    for (let n = 0; n < modes; n++) {
      let sr = 0, si = 0;
      for (let s = 0; s < sources.length; s++) { sr += turn[s].re * psi[s][n]; si += turn[s].im * psi[s][n]; }
      const a = wn2[n] - w * w;
      const b = 2 * delta * w;
      const g = (scale * eps[n]) / (a * a + b * b);
      // (sr + j·si) · (a − j·b)
      re[k * modes + n] = g * (sr * a + si * b);
      im[k * modes + n] = g * (si * a - sr * b);
    }
  }
  const cx = new Float64Array(kx + 1), cy = new Float64Array(ky + 1), cz = new Float64Array(kz + 1);
  const at = new Float64Array(modes);
  const EDGE = 1e-6;
  return (xM, yM, zM) => {
    if (xM < -EDGE || yM < -EDGE || zM < -EDGE || xM > lx + EDGE || yM > ly + EDGE || zM > lz + EDGE) return 0;
    for (let a = 0; a <= kx; a++) cx[a] = Math.cos((a * Math.PI * xM) / lx);
    for (let b = 0; b <= ky; b++) cy[b] = Math.cos((b * Math.PI * yM) / ly);
    for (let c = 0; c <= kz; c++) cz[c] = Math.cos((c * Math.PI * zM) / lz);
    for (let n = 0; n < modes; n++) at[n] = cx[nx[n]] * cy[ny[n]] * cz[nz[n]];
    let energy = 0;
    for (let k = 0, o = 0; k < steps; k++) {
      let pr = 0, pi = 0;
      for (let n = 0; n < modes; n++, o++) { pr += at[n] * re[o]; pi += at[n] * im[o]; }
      energy += pr * pr + pi * pi;
    }
    return energy / steps;
  };
}
