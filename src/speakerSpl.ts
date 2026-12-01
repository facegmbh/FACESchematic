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
 * The directivity is not a full balloon. The EASE GLL Viewer exports the horizontal and the
 * vertical cut only, so directions between the two are mixed from them (`directivityDb`).
 * For anything rotationally symmetric — every ceiling speaker — that is exact; for horns
 * and columns it is an approximation between the cuts.
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec, type SpeakerBandHz } from "./types";
import { paperMmToRealMm, type Vec2 } from "./floorplan";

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

  const heading = (speaker.rotationDeg * Math.PI) / 180;
  const hx = Math.cos(heading);
  const hy = Math.sin(heading);
  const tilt = (speaker.tiltDeg * Math.PI) / 180;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);

  // The loudspeaker's own frame. `up` is the top of the cabinet, `right` its right-hand
  // side seen from behind — clockwise from the heading on a sheet whose y runs down.
  let ax: number, ay: number, az: number, ux: number, uy: number, uz: number;
  if (speaker.aim === "down") {
    ax = st * hx; ay = st * hy; az = -ct;
    ux = ct * hx; uy = ct * hy; uz = st;
  } else {
    ax = ct * hx; ay = ct * hy; az = -st;
    ux = st * hx; uy = st * hy; uz = ct;
  }
  const rx = -hy;
  const ry = hx;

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
 * compare against a datasheet or EASE Focus at that frequency.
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
    cut.push(Math.round(db * 100) / 100);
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
