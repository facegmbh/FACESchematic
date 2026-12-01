/**
 * Loudspeaker level: from a loudspeaker's sensitivity and directivity, its mounting and its
 * tap to a sound pressure level on the listening plane (SPEC-lautsprecher-pegel.md).
 *
 * Per octave band:
 *
 *     Lp = S + 20·log₁₀(U / 2.83 V) − 20·log₁₀(r / 1 m) + D(θ, φ)
 *
 * `S` is the sensitivity, `U` the voltage at the loudspeaker, `r` the distance in the room
 * (not on the sheet: the mounting height counts), `D` the directivity towards the point.
 * Several loudspeakers add as energy.
 *
 * This is direct sound only, which is also all EASE Focus shows. There is no room in it:
 * no reflections, no reverberant field. In a real room it is louder and more even away
 * from the axis than this says — the map answers "does the direct sound reach every seat",
 * not "how loud is the room".
 *
 * Walls shadow: a point with a wall between it and a loudspeaker gets nothing from that
 * loudspeaker. Real walls let some sound through and sound bends around their ends; for
 * direct sound in the next room "nothing" is the honest planning answer.
 *
 * The directivity is not a full balloon. The EASE GLL Viewer exports the horizontal and the
 * vertical cut only, so directions between the two are mixed from them (`directivityDb`).
 * For anything rotationally symmetric — every ceiling speaker — that is exact; for horns
 * and columns it is an approximation between the cuts.
 */

import {
  SPEAKER_BANDS_HZ,
  type FloorplanWall,
  type SpeakerAcousticSpec,
  type SpeakerBandHz,
} from "./types";
import { paperMmToRealMm, type Vec2 } from "./floorplan";
import { segmentsCross } from "./wifiCoverage";

/** The voltage sensitivities are stated at: 1 W into 8 Ω. */
export const SENSITIVITY_REF_V = 2.83;

/** Angular step of the polar tables, degrees. */
const POLAR_STEP_DEG = 5;

/** Closer than this the far-field figures stop meaning anything; clamping keeps the spot
 *  under a loudspeaker from going to +∞ instead of producing a hot dot. */
const MIN_DISTANCE_M = 0.1;

/** A-weighting at the octave band centres (IEC 61672-1), dB. */
export const A_WEIGHTING_DB: Record<SpeakerBandHz, number> = {
  63: -26.2,
  125: -16.1,
  250: -8.6,
  500: -3.2,
  1000: 0,
  2000: 1.2,
  4000: 1.0,
  8000: -1.1,
  16000: -6.6,
};

/** What the map shows: the A-weighted level of pink noise, or one octave band. */
export type SplQuantity = "A" | SpeakerBandHz;

/** One placed loudspeaker, as the level computation needs it. */
export interface SpeakerPlacement {
  /** Where it sits on the sheet, in paper mm. */
  positionMm: Vec2;
  /** Acoustic centre above the floor, metres. */
  mountHeightM: number;
  /** "down" = the axis points at the floor (ceiling and pendant speakers); "horizontal" =
   *  the axis runs along the symbol's heading (boxes on a wall or a stand). */
  aim: "down" | "horizontal";
  /** The symbol's heading, degrees clockwise, 0 = to the right of the sheet. For a speaker
   *  aimed down this is where the top of the cabinet points. */
  rotationDeg: number;
  /** "horizontal": tilt of the axis below the horizon. "down": tilt of the axis off the
   *  vertical, towards the heading. Degrees. */
  tiltDeg: number;
  /** RMS voltage at the loudspeaker, see `speakerVoltageV`. */
  voltageV: number;
  acoustics: SpeakerAcousticSpec;
  /** The symbol, for naming a loudspeaker in a warning. */
  id?: string;
}

/**
 * The voltage that puts `powerW` into the loudspeaker: the tap of a 100 V transformer, or
 * the amplifier power on a low-impedance line. The sensitivity is stated per volt, so this
 * is what turns "15 W tap" into a level.
 *
 * A model without a stated impedance counts as 8 Ω — that is what a 2.83 V sensitivity
 * assumes anyway. The transformer's insertion loss (around 1 dB) is not in here.
 */
export function speakerVoltageV(drive: { powerW: number; impedanceOhm?: number }): number {
  const ohm = drive.impedanceOhm && drive.impedanceOhm > 0 ? drive.impedanceOhm : 8;
  return Math.sqrt(Math.max(0, drive.powerW) * ohm);
}

/** Sum of levels as energy. Silence (-∞) adds nothing; no sources at all is silence. */
export function sumDb(levels: readonly number[]): number {
  let energy = 0;
  for (const level of levels) {
    if (level > -Infinity && !Number.isNaN(level)) energy += 10 ** (level / 10);
  }
  return energy > 0 ? 10 * Math.log10(energy) : -Infinity;
}

/** One cut at an angle of 0…360°, linear between the 5° steps. */
function polarAt(cut: readonly number[] | undefined, angleDeg: number): number {
  if (!cut || cut.length === 0) return 0;
  const steps = cut.length;
  const pos = (((angleDeg % 360) + 360) % 360) / POLAR_STEP_DEG;
  const i = Math.floor(pos) % steps;
  const f = pos - Math.floor(pos);
  const a = cut[i] ?? 0;
  const b = cut[(i + 1) % steps] ?? 0;
  return a + (b - a) * f;
}

/**
 * Directivity towards a direction, in dB against the axis.
 *
 * `thetaDeg` is the angle off the axis (0…180). `phiDeg` turns around the axis: 0° is the
 * loudspeaker's right in its horizontal plane, 90° is up, ±180° left, -90° down.
 *
 * Between the cuts the two are mixed by cos² / sin² of φ — the elliptical interpolation
 * ODEON uses for the same data — each cut read on the side the direction lies on. This is
 * the one place that would change if a full balloon ever became available.
 *
 * Checked against the EASE GLL Viewer's own balloon on 01.12.2026 (tools/gll-export/
 * VERGLEICH.md): the sides are as assumed here — the viewer's "Right" is 0…180° of the
 * horizontal cut, its "Top" 0…180° of the vertical one — and of five rules tried for the
 * directions in between this one came closest, 0.9 dB off on average up to 60° off axis.
 */
export function directivityDb(
  spec: SpeakerAcousticSpec,
  bandIndex: number,
  thetaDeg: number,
  phiDeg: number,
): number {
  const phi = (phiDeg * Math.PI) / 180;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const theta = Math.min(180, Math.max(0, thetaDeg));
  // Right of the axis is 0…180° of the horizontal cut, left is 360° − θ; likewise up / down.
  const h = polarAt(spec.polarH[bandIndex], c >= 0 ? theta : 360 - theta);
  const v = polarAt(spec.polarV[bandIndex], s >= 0 ? theta : 360 - theta);
  return h * c * c + v * s * s;
}

/** Options every level needs: the sheet's scale and how high the listeners' ears are. */
export interface SplOptions {
  /** The page's drawing scale (50 for 1:50). */
  scaleDenominator: number;
  /** Listening plane above the floor, metres: 1.2 seated, 1.7 standing. */
  earHeightM: number;
  /** The plan's walls. A wall between a loudspeaker and a point takes that loudspeaker
   *  away from the point; hidden walls do not count. */
  walls?: readonly FloorplanWall[];
}

/** Is there a wall between two points of the sheet? */
export function isShadowed(from: Vec2, to: Vec2, walls: readonly FloorplanWall[] | undefined): boolean {
  if (!walls) return false;
  for (const wall of walls) {
    if (wall.hidden) continue;
    const pts = wall.pointsMm;
    for (let i = 1; i < pts.length; i++) {
      if (segmentsCross(from, to, pts[i - 1], pts[i])) return true;
    }
  }
  return false;
}

/** The loudspeaker's own frame in room coordinates (x and y as on the sheet, y running
 *  down it, z up): its axis, the top of the cabinet, and its right-hand side seen from
 *  behind — clockwise from the heading on the sheet. */
interface SpeakerFrame {
  ax: number; ay: number; az: number;
  ux: number; uy: number; uz: number;
  rx: number; ry: number;
}

function frameOf(speaker: SpeakerPlacement): SpeakerFrame {
  const heading = (speaker.rotationDeg * Math.PI) / 180;
  const hx = Math.cos(heading);
  const hy = Math.sin(heading);
  const tilt = (speaker.tiltDeg * Math.PI) / 180;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  return speaker.aim === "down"
    ? { ax: st * hx, ay: st * hy, az: -ct, ux: ct * hx, uy: ct * hy, uz: st, rx: -hy, ry: hx }
    : { ax: ct * hx, ay: ct * hy, az: -st, ux: st * hx, uy: st * hy, uz: ct, rx: -hy, ry: hx };
}

/** Where a point of the listening plane lies as the loudspeaker sees it. */
function directionFrom(
  speaker: SpeakerPlacement,
  pointMm: Vec2,
  opts: SplOptions,
): { distanceM: number; thetaDeg: number; phiDeg: number } {
  // Room coordinates in metres: x and y as on the sheet (y runs down the sheet), z up.
  const dx = paperMmToRealMm(pointMm.x - speaker.positionMm.x, opts.scaleDenominator) / 1000;
  const dy = paperMmToRealMm(pointMm.y - speaker.positionMm.y, opts.scaleDenominator) / 1000;
  const dz = opts.earHeightM - speaker.mountHeightM;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-9) return { distanceM: MIN_DISTANCE_M, thetaDeg: 0, phiDeg: 0 };

  const { ax, ay, az, ux, uy, uz, rx, ry } = frameOf(speaker);
  const along = (dx * ax + dy * ay + dz * az) / dist;
  const up = dx * ux + dy * uy + dz * uz;
  const right = dx * rx + dy * ry;
  return {
    distanceM: Math.max(MIN_DISTANCE_M, dist),
    thetaDeg: (Math.acos(Math.min(1, Math.max(-1, along))) * 180) / Math.PI,
    phiDeg: (Math.atan2(up, right) * 180) / Math.PI,
  };
}

/**
 * Level in dB SPL of one loudspeaker at a point of the listening plane, for one band, at
 * the loudspeaker's full voltage in that band. Direct sound only.
 *
 * A band the data does not carry is silent rather than guessed.
 */
export function splAtDb(
  speaker: SpeakerPlacement,
  pointMm: Vec2,
  bandIndex: number,
  opts: SplOptions,
): number {
  const sensitivity = speaker.acoustics.sensitivityDb[bandIndex];
  if (typeof sensitivity !== "number" || !Number.isFinite(sensitivity)) return -Infinity;
  if (!(speaker.voltageV > 0)) return -Infinity;
  if (isShadowed(speaker.positionMm, pointMm, opts.walls)) return -Infinity;
  const { distanceM, thetaDeg, phiDeg } = directionFrom(speaker, pointMm, opts);
  return (
    sensitivity +
    20 * Math.log10(speaker.voltageV / SENSITIVITY_REF_V) -
    20 * Math.log10(distanceM) +
    directivityDb(speaker.acoustics, bandIndex, thetaDeg, phiDeg)
  );
}

/** The bands a loudspeaker's data carries, as indices into SPEAKER_BANDS_HZ. */
function carriedBands(spec: SpeakerAcousticSpec): number[] {
  const out: number[] = [];
  for (let i = 0; i < SPEAKER_BANDS_HZ.length; i++) {
    const s = spec.sensitivityDb[i];
    if (typeof s === "number" && Number.isFinite(s)) out.push(i);
  }
  return out;
}

/**
 * What all loudspeakers together deliver at a point.
 *
 * One octave band: every loudspeaker at its full voltage in that band — the figure to
 * compare against a datasheet. EASE Focus reads 10 dB lower per octave band: it spreads the
 * input voltage over ten octaves (tools/gll-export/VERGLEICH.md).
 *
 * "A": pink noise. The loudspeaker's power is spread evenly over the octave bands its data
 * carries, each band is A-weighted, and the bands add as energy. That is the level a sound
 * level meter set to dB(A) would read in the direct field.
 */
export function totalSplDb(
  speakers: readonly SpeakerPlacement[],
  pointMm: Vec2,
  quantity: SplQuantity,
  opts: SplOptions,
): number {
  if (quantity !== "A") {
    const band = SPEAKER_BANDS_HZ.indexOf(quantity);
    return sumDb(speakers.map((sp) => splAtDb(sp, pointMm, band, opts)));
  }
  const perBand: number[] = SPEAKER_BANDS_HZ.map(() => 0);
  for (const sp of speakers) {
    const bands = carriedBands(sp.acoustics);
    if (bands.length === 0) continue;
    const share = 10 * Math.log10(bands.length);
    for (const band of bands) {
      const level = splAtDb(sp, pointMm, band, opts);
      if (level > -Infinity) perBand[band] += 10 ** ((level - share) / 10);
    }
  }
  return sumDb(
    perBand.map((energy, band) =>
      energy > 0 ? 10 * Math.log10(energy) + A_WEIGHTING_DB[SPEAKER_BANDS_HZ[band]] : -Infinity,
    ),
  );
}

/** A computed level map: `db[y * cols + x]`, with the grid's origin and pitch in paper mm.
 *  The same layout as the Wi-Fi heatmap's grid. -Infinity = no direct sound reaches there. */
export interface SplGrid {
  cols: number;
  rows: number;
  /** Paper mm between samples. */
  pitchMm: number;
  originMm: Vec2;
  db: Float32Array;
}

/** Steps of the per-loudspeaker lookup tables below. */
const TABLE_STEP_DEG = 5;
const TABLE_THETA = 180 / TABLE_STEP_DEG + 1;
const TABLE_PHI = 360 / TABLE_STEP_DEG + 1;
/** Bearing bins of the shadow table: a tenth of a degree is 1 cm at 6 m. */
const SHADOW_BINS = 3600;

/**
 * What a loudspeaker sends in each direction, as a level at 1 m: sensitivity, voltage and
 * directivity folded into one table over (θ, φ), for the quantity being drawn.
 *
 * A map is a hundred thousand points times every loudspeaker; doing the band sums and the
 * two polar interpolations at each of them is what would make dragging a loudspeaker
 * sluggish. Per direction they do not change, so they are done once here.
 */
function levelTable(speaker: SpeakerPlacement, quantity: SplQuantity): Float32Array {
  const table = new Float32Array(TABLE_THETA * TABLE_PHI).fill(-Infinity);
  if (!(speaker.voltageV > 0)) return table;
  const drive = 20 * Math.log10(speaker.voltageV / SENSITIVITY_REF_V);
  const spec = speaker.acoustics;
  const bands =
    quantity === "A"
      ? carriedBands(spec)
      : carriedBands(spec).filter((b) => SPEAKER_BANDS_HZ[b] === quantity);
  if (bands.length === 0) return table;
  // "A": the power spread over the carried bands, each band weighted. One band: as it is.
  const offsets = bands.map((b) =>
    quantity === "A"
      ? spec.sensitivityDb[b] + drive - 10 * Math.log10(bands.length) + A_WEIGHTING_DB[SPEAKER_BANDS_HZ[b]]
      : spec.sensitivityDb[b] + drive,
  );
  for (let t = 0; t < TABLE_THETA; t++) {
    for (let p = 0; p < TABLE_PHI; p++) {
      const theta = t * TABLE_STEP_DEG;
      const phi = p * TABLE_STEP_DEG - 180;
      let energy = 0;
      for (let i = 0; i < bands.length; i++) {
        energy += 10 ** ((offsets[i] + directivityDb(spec, bands[i], theta, phi)) / 10);
      }
      table[t * TABLE_PHI + p] = 10 * Math.log10(energy);
    }
  }
  return table;
}

/**
 * How far a loudspeaker sees in each direction of the sheet before a wall is in the way,
 * in paper mm per bearing bin. A point is in a wall's shadow when it lies further out than
 * that — one comparison per point instead of a crossing test against every wall segment.
 */
function shadowTable(from: Vec2, walls: readonly FloorplanWall[] | undefined): Float32Array | null {
  if (!walls || walls.every((w) => w.hidden || w.pointsMm.length < 2)) return null;
  const reach = new Float32Array(SHADOW_BINS).fill(Infinity);
  const binsPerRad = SHADOW_BINS / (2 * Math.PI);
  for (const wall of walls) {
    if (wall.hidden) continue;
    const pts = wall.pointsMm;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1].x - from.x;
      const ay = pts[i - 1].y - from.y;
      const bx = pts[i].x - from.x;
      const by = pts[i].y - from.y;
      const ex = bx - ax;
      const ey = by - ay;
      const a1 = Math.atan2(ay, ax);
      // The segment's bearings run from a1 over the shorter way round to its other end.
      let sweep = Math.atan2(by, bx) - a1;
      if (sweep > Math.PI) sweep -= 2 * Math.PI;
      if (sweep < -Math.PI) sweep += 2 * Math.PI;
      const first = Math.ceil(Math.min(a1, a1 + sweep) * binsPerRad);
      const last = Math.floor(Math.max(a1, a1 + sweep) * binsPerRad);
      const num = ax * ey - ay * ex;
      for (let bin = first; bin <= last; bin++) {
        const angle = bin / binsPerRad;
        const den = Math.cos(angle) * ey - Math.sin(angle) * ex;
        if (Math.abs(den) < 1e-12) continue;
        const dist = num / den;
        if (dist <= 0) continue;
        const slot = ((bin % SHADOW_BINS) + SHADOW_BINS) % SHADOW_BINS;
        if (dist < reach[slot]) reach[slot] = dist;
      }
    }
  }
  return reach;
}

/**
 * What one loudspeaker contributes at a point, as energy (10^(dB/10)): the point is given
 * relative to the loudspeaker — across the sheet in paper mm, and in height in metres.
 *
 * Everything that does not change from point to point is worked out once here: the level
 * the loudspeaker sends in each direction, how far it sees before a wall, and its own
 * frame. The top view and the section both sample through this.
 */
function speakerSampler(
  speaker: SpeakerPlacement,
  quantity: SplQuantity,
  walls: readonly FloorplanWall[] | undefined,
  metresPerMm: number,
): (pxMm: number, pyMm: number, dz: number) => number {
  const table = levelTable(speaker, quantity);
  const reach = shadowTable(speaker.positionMm, walls);
  const { ax, ay, az, ux, uy, uz, rx, ry } = frameOf(speaker);
  const binsPerRad = SHADOW_BINS / (2 * Math.PI);
  const toDeg = 180 / Math.PI;
  return (pxMm, pyMm, dz) => {
    if (reach) {
      const bin = Math.round(Math.atan2(pyMm, pxMm) * binsPerRad);
      const slot = ((bin % SHADOW_BINS) + SHADOW_BINS) % SHADOW_BINS;
      if (Math.hypot(pxMm, pyMm) > reach[slot]) return 0;
    }
    const dx = pxMm * metresPerMm;
    const dy = pyMm * metresPerMm;
    const dist = Math.hypot(dx, dy, dz);
    let t = 0;
    let p = 180 / TABLE_STEP_DEG;
    if (dist > 1e-9) {
      const along = (dx * ax + dy * ay + dz * az) / dist;
      t = (Math.acos(along > 1 ? 1 : along < -1 ? -1 : along) * toDeg) / TABLE_STEP_DEG;
      p = (Math.atan2(dx * ux + dy * uy + dz * uz, dx * rx + dy * ry) * toDeg + 180) / TABLE_STEP_DEG;
    }
    // Bilinear in the table; both ends of φ are stored, so there is no wrap to handle.
    const t0 = Math.min(TABLE_THETA - 2, Math.floor(t));
    const p0 = Math.min(TABLE_PHI - 2, Math.floor(p));
    const ft = t - t0;
    const fp = p - p0;
    const i = t0 * TABLE_PHI + p0;
    const level =
      (table[i] * (1 - fp) + table[i + 1] * fp) * (1 - ft) +
      (table[i + TABLE_PHI] * (1 - fp) + table[i + TABLE_PHI + 1] * fp) * ft;
    if (level === -Infinity || Number.isNaN(level)) return 0;
    const d = dist < MIN_DISTANCE_M ? MIN_DISTANCE_M : dist;
    return 10 ** (level / 10) / (d * d);
  };
}

/**
 * Sample the level over a rectangle of the sheet — the picture of the level map, and what
 * the figures of a listening area are taken from.
 *
 * Cost is cols × rows × loudspeakers; the pitch is the knob, and the caller owns it (a
 * coarser grid while a loudspeaker is being dragged).
 */
export function computeSplGrid(
  speakers: readonly SpeakerPlacement[],
  area: { x: number; y: number; w: number; h: number },
  quantity: SplQuantity,
  opts: SplOptions & { pitchMm: number },
): SplGrid {
  // The floor only keeps a zero or negative pitch from asking for an endless grid: the
  // figures of a small listening area are sampled well below half a millimetre.
  const pitch = Math.max(0.05, opts.pitchMm);
  const cols = Math.max(1, Math.ceil(area.w / pitch) + 1);
  const rows = Math.max(1, Math.ceil(area.h / pitch) + 1);
  const origin = { x: area.x, y: area.y };
  const energy = new Float64Array(cols * rows);
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;

  for (const speaker of speakers) {
    const sample = speakerSampler(speaker, quantity, opts.walls, metresPerMm);
    const dz = opts.earHeightM - speaker.mountHeightM;
    for (let r = 0; r < rows; r++) {
      const pyMm = origin.y + r * pitch - speaker.positionMm.y;
      for (let c = 0; c < cols; c++) {
        energy[r * cols + c] += sample(origin.x + c * pitch - speaker.positionMm.x, pyMm, dz);
      }
    }
  }

  const db = new Float32Array(cols * rows);
  for (let i = 0; i < db.length; i++) db[i] = energy[i] > 0 ? 10 * Math.log10(energy[i]) : -Infinity;
  return { cols, rows, pitchMm: pitch, originMm: origin, db };
}

/**
 * The colours of the level map, loudest first: `downToDb` is how far below the scale's top
 * a step reaches.
 *
 * The scale hangs from the map's own loudest level rather than from fixed levels: what a
 * planner reads off the map is how far the level falls away from the loudspeakers, and a
 * fixed scale wide enough for a 15 W ceiling speaker and a 500 W box alike would give
 * either of them two colours. The colour key prints the absolute levels.
 *
 * Red for loud through to blue for quiet is the convention of every sound-system tool;
 * unlike the Wi-Fi key, no colour here means "bad".
 *
 * The scale ends 24 dB down. Direct sound never quite stops, so without an end the last
 * colour would flood the whole sheet; what is that far below the loudspeakers' own level
 * is not being served by them and is left blank.
 */
export const SPL_STEPS: { downToDb: number; color: string }[] = [
  { downToDb: 3, color: "#b91c1c" },
  { downToDb: 6, color: "#ea580c" },
  { downToDb: 9, color: "#eab308" },
  { downToDb: 12, color: "#65a30d" },
  { downToDb: 18, color: "#0891b2" },
  { downToDb: 24, color: "#1d4ed8" },
];

/** Where the colour scale starts: the map's loudest level, rounded up to a full 3 dB so
 *  the scale does not creep with every millimetre a loudspeaker is moved. Null when
 *  nothing reaches the map. */
export function splTopDb(grid: Pick<SplGrid, "db">): number | null {
  let max = -Infinity;
  for (let i = 0; i < grid.db.length; i++) if (grid.db[i] > max) max = grid.db[i];
  return max > -Infinity ? Math.ceil(max / 3 - 1e-9) * 3 : null;
}

/** Grid the colour scale is worked out on, in paper mm — see `splScaleTopDb`. */
const SPL_SCALE_PITCH_MM = 5;

/**
 * Where the colour scale of a plan's map starts.
 *
 * The picture on the sheet, the colour key in the panel, the legend and the PDF all need
 * this number, and each would get a slightly different one from its own grid: a finer grid
 * lands closer to the spot right under a loudspeaker. So the scale is taken from one fixed
 * grid, whatever pitch the picture is drawn at. A sample of the picture that is louder
 * than this simply takes the top colour.
 */
export function splScaleTopDb(
  speakers: readonly SpeakerPlacement[],
  area: { x: number; y: number; w: number; h: number },
  quantity: SplQuantity,
  opts: SplOptions,
): number | null {
  if (speakers.length === 0) return null;
  return splTopDb(computeSplGrid(speakers, area, quantity, { ...opts, pitchMm: SPL_SCALE_PITCH_MM }));
}

/** The colour of a level on a scale that starts at `topDb`; null below the scale's end. */
export function splColor(db: number, topDb: number): string | null {
  const below = topDb - db;
  for (const step of SPL_STEPS) if (below <= step.downToDb) return step.color;
  return null;
}

/** The colour key for a scale that starts at `topDb`: one row per step, in absolute levels. */
export function splScaleRows(topDb: number): { color: string; label: string }[] {
  return SPL_STEPS.map((step, i) => {
    const upper = topDb - (i === 0 ? 0 : SPL_STEPS[i - 1].downToDb);
    return { color: step.color, label: `${topDb - step.downToDb} … ${upper} dB` };
  });
}

/** The level in a vertical plane: `db[row * cols + col]`, column 0 at the start of the
 *  section line, row 0 at the ceiling — laid out the way a section is drawn. */
export interface SplSection {
  cols: number;
  rows: number;
  /** Metres between samples, along the line and in height. */
  pitchM: number;
  /** Length of the section line and height of the section, metres. */
  lengthM: number;
  heightM: number;
  db: Float32Array;
}

/**
 * Sample the level in the vertical plane through a line on the sheet, from the floor to
 * `heightM` — the side section of a Simulationsplan.
 *
 * It is the same computation as the top view, cut the other way: every loudspeaker
 * contributes with its real distance and direction to each point of the plane, whether it
 * hangs in that plane or beside it. Walls shadow as they do from above — a wall is a wall
 * over its whole height.
 */
export function computeSplSection(
  speakers: readonly SpeakerPlacement[],
  lineMm: readonly [Vec2, Vec2],
  quantity: SplQuantity,
  opts: { scaleDenominator: number; heightM: number; pitchM: number; walls?: readonly FloorplanWall[] },
): SplSection {
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  const [a, b] = lineMm;
  const lengthMm = Math.hypot(b.x - a.x, b.y - a.y);
  const lengthM = lengthMm * metresPerMm;
  const heightM = Math.max(0, opts.heightM);
  const pitchM = Math.max(0.01, opts.pitchM);
  const cols = Math.max(1, Math.ceil(lengthM / pitchM) + 1);
  const rows = Math.max(1, Math.ceil(heightM / pitchM) + 1);
  const energy = new Float64Array(cols * rows);
  const ux = lengthMm > 0 ? (b.x - a.x) / lengthMm : 1;
  const uy = lengthMm > 0 ? (b.y - a.y) / lengthMm : 0;
  const stepMm = metresPerMm > 0 ? pitchM / metresPerMm : 0;

  for (const speaker of speakers) {
    const sample = speakerSampler(speaker, quantity, opts.walls, metresPerMm);
    for (let c = 0; c < cols; c++) {
      const pxMm = a.x + ux * c * stepMm - speaker.positionMm.x;
      const pyMm = a.y + uy * c * stepMm - speaker.positionMm.y;
      for (let r = 0; r < rows; r++) {
        energy[r * cols + c] += sample(pxMm, pyMm, heightM - r * pitchM - speaker.mountHeightM);
      }
    }
  }
  const db = new Float32Array(cols * rows);
  for (let i = 0; i < db.length; i++) db[i] = energy[i] > 0 ? 10 * Math.log10(energy[i]) : -Infinity;
  return { cols, rows, pitchM, lengthM, heightM, db };
}

/** The figures of a listening area. */
export interface SplAreaStats {
  /** Samples of the map that lie inside the area. */
  samples: number;
  /** Share of those that no loudspeaker reaches at all. */
  silentFraction: number;
  /** Quietest and loudest served sample, dB. */
  minDb: number;
  maxDb: number;
  /** Mean of the served samples' levels, dB. */
  meanDb: number;
  /** Loudest minus quietest served sample. */
  spreadDb: number;
  /** Share of the whole area within ±3 dB of the mean — the usual "is it even" figure.
   *  Samples nothing reaches count as outside. */
  within3DbFraction: number;
}

function insidePolygon(x: number, y: number, polygon: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * Minimum, maximum, mean and evenness of the map inside a listening area (a polygon in
 * paper mm). Null when the area is not an area or catches no sample of the map.
 */
export function areaStats(grid: SplGrid, polygonMm: readonly Vec2[]): SplAreaStats | null {
  if (polygonMm.length < 3) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polygonMm) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const c0 = Math.max(0, Math.ceil((x0 - grid.originMm.x) / grid.pitchMm));
  const c1 = Math.min(grid.cols - 1, Math.floor((x1 - grid.originMm.x) / grid.pitchMm));
  const r0 = Math.max(0, Math.ceil((y0 - grid.originMm.y) / grid.pitchMm));
  const r1 = Math.min(grid.rows - 1, Math.floor((y1 - grid.originMm.y) / grid.pitchMm));

  const served: number[] = [];
  let samples = 0;
  for (let r = r0; r <= r1; r++) {
    const y = grid.originMm.y + r * grid.pitchMm;
    for (let c = c0; c <= c1; c++) {
      if (!insidePolygon(grid.originMm.x + c * grid.pitchMm, y, polygonMm)) continue;
      samples++;
      const level = grid.db[r * grid.cols + c];
      if (level > -Infinity) served.push(level);
    }
  }
  if (samples === 0) return null;
  if (served.length === 0) {
    return {
      samples, silentFraction: 1, minDb: -Infinity, maxDb: -Infinity, meanDb: -Infinity,
      spreadDb: 0, within3DbFraction: 0,
    };
  }
  let min = Infinity, max = -Infinity, sum = 0;
  for (const level of served) {
    if (level < min) min = level;
    if (level > max) max = level;
    sum += level;
  }
  const mean = sum / served.length;
  let within = 0;
  for (const level of served) if (Math.abs(level - mean) <= 3) within++;
  return {
    samples,
    silentFraction: (samples - served.length) / samples,
    minDb: min,
    maxDb: max,
    meanDb: mean,
    spreadDb: max - min,
    within3DbFraction: within / samples,
  };
}

/** How far a datasheet pattern is allowed to fall: behind a real cabinet there is still
 *  sound, and a pattern that drops without limit would paint silence that is not there. */
const DATASHEET_FLOOR_DB = -20;

/**
 * Acoustic data from a datasheet, for a model without a GLL: one sensitivity figure and
 * the nominal coverage angle (the full cone, -6 dB at its edge).
 *
 * The pattern is the usual smooth beam — the level falls with the square of the angle,
 * through -6 dB at half the coverage angle — the same in every direction around the axis
 * and in every band. A real loudspeaker narrows towards high frequencies; this cannot know
 * by how much, which is why it is marked "datasheet" and reported as such.
 */
export function datasheetAcoustics(sheet: {
  sensitivityDb: number;
  coverageDeg: number;
  note?: string;
}): SpeakerAcousticSpec {
  const half = Math.min(180, Math.max(5, sheet.coverageDeg / 2));
  const cut: number[] = [];
  for (let a = 0; a < 360; a += POLAR_STEP_DEG) {
    const off = a <= 180 ? a : 360 - a;
    const db = Math.max(DATASHEET_FLOOR_DB, -6 * (off / half) ** 2);
    // "+ 0" turns the -0 of the axis into 0: a pattern must come back from JSON as it went in.
    cut.push(Math.round(db * 100) / 100 + 0);
  }
  const bands = SPEAKER_BANDS_HZ.length;
  return {
    sensitivityDb: Array.from({ length: bands }, () => sheet.sensitivityDb),
    polarH: Array.from({ length: bands }, () => cut),
    polarV: Array.from({ length: bands }, () => cut),
    source: "datasheet",
    origin: sheet.note ? { note: sheet.note } : undefined,
  };
}
