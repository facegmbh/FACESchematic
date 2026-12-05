/**
 * Loudspeaker level: from a loudspeaker's sensitivity and directivity, its mounting and its
 * tap to a sound pressure level on the listening plane (SPEC-lautsprecher-pegel.md).
 *
 * Per octave band:
 *
 *     Lp = S + 20·log₁₀(U / 2.83 V) − 10 dB − 20·log₁₀(r / 1 m) − α·r + D(θ, φ)
 *
 * `S` is the sensitivity, `U` the voltage at the loudspeaker, `r` the distance in the room
 * (not on the sheet: the mounting height counts), `α` what the air takes per metre, `D`
 * the directivity towards the point.
 *
 * The signal is pink noise with the voltage `U` over ten octaves (31.5 Hz to 16 kHz), so
 * one octave band holds a tenth of the power — the 10 dB. That is EASE Focus's convention,
 * taken over so the figures agree with it (tools/gll-export/VERGLEICH.md).
 *
 * Several loudspeakers add as energy, as in EASE Focus. With `coherent` they add with the
 * phase of their path lengths instead, averaged over each octave band: loudspeakers fed
 * the same signal reinforce each other where their paths are equal and cancel beside it.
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
  type SpeakerBalloon,
  type SpeakerBandHz,
} from "./types";
import { paperMmToRealMm, type Vec2 } from "./floorplan";
import { segmentsCross } from "./wifiCoverage";
import { modalField, roomAround, schroederHz, type ModalSource, type ShoeboxRoom } from "./roomModes";

/** The voltage sensitivities are stated at: 1 W into 8 Ω. */
export const SENSITIVITY_REF_V = 2.83;

/** Angular step of the polar tables, degrees. */
const POLAR_STEP_DEG = 5;

/** Closer than this the far-field figures stop meaning anything; clamping keeps the spot
 *  under a loudspeaker from going to +∞ instead of producing a hot dot. */
const MIN_DISTANCE_M = 0.1;

/** The octaves the input voltage is spread over: pink noise from 31.5 Hz to 16 kHz. */
export const PINK_NOISE_OCTAVES = 10;
/** What one octave band of that noise lies below the full voltage, dB. */
const BAND_SHARE_DB = 10 * Math.log10(PINK_NOISE_OCTAVES);

/** Speed of sound at 20 °C, m/s. */
const SPEED_OF_SOUND = 343.2;

/**
 * What still air takes from a pure tone per metre, in dB (ISO 9613-1), at one atmosphere.
 * Nothing below 1 kHz worth drawing, 0.09 dB/m at 8 kHz — 2 dB at the back of a 20 m hall.
 */
export function airAbsorptionDbPerM(hz: number, celsius = 20, humidityPercent = 60): number {
  const T = celsius + 273.15;
  const T0 = 293.15;
  const psat = 10 ** (-6.8346 * (273.16 / T) ** 1.261 + 4.6151);
  const h = humidityPercent * psat;
  const frO = 24 + (4.04e4 * h * (0.02 + h)) / (0.391 + h);
  const frN = (T / T0) ** -0.5 * (9 + 280 * h * Math.exp(-4.17 * ((T / T0) ** (-1 / 3) - 1)));
  const f2 = hz * hz;
  return (
    8.686 * f2 *
    (1.84e-11 * (T / T0) ** 0.5 +
      (T / T0) ** -2.5 *
        ((0.01275 * Math.exp(-2239.1 / T)) / (frO + f2 / frO) + (0.1068 * Math.exp(-3352 / T)) / (frN + f2 / frN)))
  );
}

/** Air absorption per band at 20 °C and 60 % humidity — the air EASE Focus assumes. */
const AIR_DB_PER_M: number[] = SPEAKER_BANDS_HZ.map((hz) => airAbsorptionDbPerM(hz));

/** Speed of sound in air at a temperature, m/s. */
export function speedOfSoundMs(celsius: number): number {
  return 331.3 * Math.sqrt(1 + celsius / 273.15);
}

/** The air between loudspeaker and listener: what it takes per metre in each band, and how
 *  fast sound travels in it. */
interface Air {
  dbPerM: readonly number[];
  c: number;
}
const STANDARD_AIR: Air = { dbPerM: AIR_DB_PER_M, c: SPEED_OF_SOUND };
let lastAir: { key: string; air: Air } | undefined;
function airOf(air: { celsius: number; humidityPercent: number } | undefined): Air {
  if (!air || (air.celsius === 20 && air.humidityPercent === 60)) return STANDARD_AIR;
  const key = `${air.celsius}/${air.humidityPercent}`;
  if (lastAir?.key !== key) {
    lastAir = {
      key,
      air: {
        dbPerM: SPEAKER_BANDS_HZ.map((hz) => airAbsorptionDbPerM(hz, air.celsius, air.humidityPercent)),
        c: speedOfSoundMs(air.celsius),
      },
    };
  }
  return lastAir.air;
}

/**
 * A listening area whose floor rises: a grandstand, a raked auditorium, a gallery. The
 * floor is `fromM` above the room's floor where the outline begins, seen along
 * `directionDeg` (degrees clockwise on the sheet, 0 = to the right), and `toM` where it
 * ends; in between it rises evenly. Ears are the listening height above that.
 */
export interface ListeningSlope {
  pointsMm: readonly Vec2[];
  fromM: number;
  toM: number;
  directionDeg: number;
}

/** How far the floor lies above the room's floor at a point of the sheet, metres: inside a
 *  sloped listening area its rise there, anywhere else 0. */
export function floorRiseM(slopes: readonly ListeningSlope[] | undefined, xMm: number, yMm: number): number {
  if (!slopes) return 0;
  for (const slope of slopes) {
    if (slope.pointsMm.length < 3 || !insidePolygon(xMm, yMm, slope.pointsMm)) continue;
    const a = (slope.directionDeg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of slope.pointsMm) {
      const along = p.x * ux + p.y * uy;
      if (along < lo) lo = along;
      if (along > hi) hi = along;
    }
    const f = hi > lo ? (xMm * ux + yMm * uy - lo) / (hi - lo) : 0;
    return slope.fromM + (slope.toM - slope.fromM) * f;
  }
  return 0;
}

/** Steps per wavelength and reach, in wavelengths, of the coherence tables. */
const COHERENCE_STEPS = 64;
const COHERENCE_REACH = 48;

/** The mean of cos(2π·x·f/f₀) over a band `octaves` wide, by x in wavelengths of f₀. */
function coherenceTable(octaves: number): Float32Array {
  const table = new Float32Array(COHERENCE_STEPS * COHERENCE_REACH + 2);
  const samples = 1024;
  for (let i = 0; i < table.length; i++) {
    const x = i / COHERENCE_STEPS;
    let sum = 0;
    for (let k = 0; k < samples; k++) sum += Math.cos(2 * Math.PI * x * 2 ** (((k + 0.5) / samples - 0.5) * octaves));
    table[i] = sum / samples;
  }
  return table;
}

/**
 * How much of two equal signals' interference is left in a band, by their path difference
 * in wavelengths of the band centre. 1 at no difference (the two add to +6 dB), strongly
 * negative half a wavelength on (the notch), swinging out to nothing after a few
 * wavelengths — the band holds every phase by then. A third-octave keeps its fringes three
 * times as far out as an octave: the narrow look a subwoofer set-up is judged by.
 */
let coherenceOctave: Float32Array | undefined;
let coherenceThird: Float32Array | undefined;
function coherenceTableOf(narrow: boolean | undefined): Float32Array {
  return narrow ? (coherenceThird ??= coherenceTable(1 / 3)) : (coherenceOctave ??= coherenceTable(1));
}
function coherenceOf(narrow: boolean | undefined): (wavelengths: number) => number {
  const table = coherenceTableOf(narrow);
  return (wavelengths) => {
    const x = Math.abs(wavelengths) * COHERENCE_STEPS;
    if (x >= COHERENCE_STEPS * COHERENCE_REACH) return 0;
    const i = Math.floor(x);
    return table[i] + (table[i + 1] - table[i]) * (x - i);
  };
}

/** What a wall gives back of the sound pressure that hits it: a hard wall at low
 *  frequencies, a little under everything. */
const WALL_REFLECTION = 0.9;
/** Walls only mirror up to this band: above it the pattern is finer than anyone plans by,
 *  and furniture and people have broken the mirror long before. */
const REFLECTION_MAX_HZ = 250;
/** The walls a loudspeaker is mirrored in: its nearest ones, of some length, within reach. */
const REFLECTION_WALLS = 6;
const REFLECTION_MIN_LENGTH_M = 0.5;
const REFLECTION_REACH_M = 15;
/**
 * A loudspeaker this close to the floor stands on it, metres. Its floor image is always
 * summed with it, with phase, also when the map adds as energy: that is the half-space a
 * subwoofer on the floor has. The GLL data is measured in free field and does not carry it —
 * a datasheet's sensitivity for a subwoofer does, and lies 6 dB above the GLL's.
 */
const ON_FLOOR_M = 0.5;

/** Does this loudspeaker stand on the floor — its floor image always counts? */
export function standsOnFloor(speaker: Pick<SpeakerPlacement, "mountHeightM">): boolean {
  return speaker.mountHeightM <= ON_FLOOR_M;
}

/** More sources than this and mirror images only interfere with their own loudspeaker:
 *  every pair of them is loudspeakers² × walls² and stops being drawable. */
const FULL_PAIRS_MAX = 48;

/** With phase a sum can fall to nothing; this far below the plain sum it is held, so a
 *  notch stays a notch on the scale and not a hole in the map. */
const NOTCH_FLOOR = 1e-3;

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

/** C-weighting at the octave band centres (IEC 61672-1), dB: nearly flat, so the bass a
 *  listener hears at concert level counts — which A-weighting, made for quiet sound, drops. */
export const C_WEIGHTING_DB: Record<SpeakerBandHz, number> = {
  63: -0.8,
  125: -0.2,
  250: 0,
  500: 0,
  1000: 0,
  2000: -0.2,
  4000: -0.8,
  8000: -3.0,
  16000: -8.5,
};

/** A broadband level's weighting: A for speech and limits, C for music and subwoofers. */
export type SplWeighting = "A" | "C";

/** What the map shows: the weighted level of pink noise, or one octave band. */
export type SplQuantity = SplWeighting | SpeakerBandHz;

export function isBroadband(quantity: SplQuantity): quantity is SplWeighting {
  return quantity === "A" || quantity === "C";
}

/** What the quantity's weighting does to a band, dB; a single band is shown as it is. */
export function weightingDb(quantity: SplQuantity, hz: SpeakerBandHz): number {
  return quantity === "A" ? A_WEIGHTING_DB[hz] : quantity === "C" ? C_WEIGHTING_DB[hz] : 0;
}

/** The unit a level in this quantity is written with. */
export function splUnit(quantity: SplQuantity): string {
  return isBroadband(quantity) ? `dB(${quantity})` : "dB";
}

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
  /** Delay on this loudspeaker's signal, milliseconds. Only the sum with phase hears it. */
  delayMs?: number;
  /** Polarity reversed. Only the sum with phase hears it. */
  invert?: boolean;
  /** The symbol, for naming a loudspeaker in a warning. */
  id?: string;
  /** Where the symbol is drawn, when `positionMm` was moved off the wall it hangs on
   *  (`offTheWallMm`). */
  symbolMm?: Vec2;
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

/**
 * The highest voltage a loudspeaker's data allows, or undefined when the data states no
 * maximum level. The maximum is given per band as a level at 1 m for the loudspeaker's
 * rated noise signal, so it lies above the band's sensitivity by the same amount in every
 * band — the voltage above 2.83 V, less the band's share. The median over the bands keeps
 * one odd band (a limiter at the bottom of a small box) from deciding.
 */
export function maxVoltageV(spec: SpeakerAcousticSpec): number | undefined {
  if (!spec.maxSplDb) return undefined;
  const above: number[] = [];
  for (let b = 0; b < SPEAKER_BANDS_HZ.length; b++) {
    const max = spec.maxSplDb[b];
    const sens = spec.sensitivityDb[b];
    if (typeof max === "number" && Number.isFinite(max) && typeof sens === "number" && Number.isFinite(sens)) above.push(max - sens);
  }
  if (above.length === 0) return undefined;
  above.sort((p, q) => p - q);
  const mid = above.length % 2 ? above[(above.length - 1) / 2] : (above[above.length / 2 - 1] + above[above.length / 2]) / 2;
  return SENSITIVITY_REF_V * 10 ** ((mid + BAND_SHARE_DB) / 20);
}

/** What a crossover of 24 dB per octave leaves of a band, dB (Linkwitz-Riley, magnitude
 *  only): 6 dB down at the crossover frequency, 24 dB an octave beyond it. */
export function crossoverDb(hz: number, lowPassHz?: number, highPassHz?: number): number {
  let db = 0;
  if (lowPassHz && lowPassHz > 0) db -= 20 * Math.log10(1 + (hz / lowPassHz) ** 4);
  if (highPassHz && highPassHz > 0) db -= 20 * Math.log10(1 + (highPassHz / hz) ** 4);
  return db;
}

const crossoverCache = new WeakMap<SpeakerAcousticSpec, Map<string, SpeakerAcousticSpec>>();
/**
 * A loudspeaker's data behind a crossover: every band's sensitivity and maximum level less
 * what the filter takes. The makers' data describes the cabinet at full range — a
 * subwoofer is listed up to 16 kHz — and the map feeds every loudspeaker the whole pink
 * noise; without this a subwoofer would show in bands it never plays in. The same object
 * for the same filter, so what is worked out once per data set stays worked out.
 */
export function withCrossover(spec: SpeakerAcousticSpec, lowPassHz?: number, highPassHz?: number): SpeakerAcousticSpec {
  if (!(lowPassHz && lowPassHz > 0) && !(highPassHz && highPassHz > 0)) return spec;
  let made = crossoverCache.get(spec);
  if (!made) crossoverCache.set(spec, (made = new Map()));
  const key = `${lowPassHz ?? ""}/${highPassHz ?? ""}`;
  let filtered = made.get(key);
  if (!filtered) {
    const shift = (levels: readonly number[]) =>
      levels.map((v, b) => (typeof v === "number" && Number.isFinite(v) ? v + crossoverDb(SPEAKER_BANDS_HZ[b], lowPassHz, highPassHz) : v));
    filtered = { ...spec, sensitivityDb: shift(spec.sensitivityDb), ...(spec.maxSplDb ? { maxSplDb: shift(spec.maxSplDb) } : {}) };
    made.set(key, filtered);
  }
  return filtered;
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

/** The balloon towards a direction: bilinear between its grid points, φ going round. */
function balloonAt(balloon: SpeakerBalloon, bandIndex: number, thetaDeg: number, phiDeg: number): number {
  const grid = balloon.db[bandIndex];
  if (!grid) return 0;
  const cols = Math.round(360 / balloon.phiStepDeg);
  const rows = Math.round(180 / balloon.thetaStepDeg) + 1;
  const t = Math.min(180, Math.max(0, thetaDeg)) / balloon.thetaStepDeg;
  const i = Math.min(rows - 2, Math.floor(t));
  const ft = t - i;
  const p = (((phiDeg % 360) + 360) % 360) / balloon.phiStepDeg;
  const j = Math.floor(p) % cols;
  const fp = p - Math.floor(p);
  const j2 = (j + 1) % cols;
  const a = grid[i * cols + j] + (grid[i * cols + j2] - grid[i * cols + j]) * fp;
  const b = grid[(i + 1) * cols + j] + (grid[(i + 1) * cols + j2] - grid[(i + 1) * cols + j]) * fp;
  return a + (b - a) * ft;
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
  if (spec.balloon) return balloonAt(spec.balloon, bandIndex, thetaDeg, phiDeg);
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
  /** Add the loudspeakers with the phase of their path lengths instead of as energy: shows
   *  where loudspeakers on the same signal reinforce and cancel each other. */
  coherent?: boolean;
  /** With `coherent`: average the phase over a third-octave around the band centre instead
   *  of the whole octave. Notches stay deep further from the loudspeakers. */
  narrow?: boolean;
  /** With `coherent`: the walls act as mirrors in the bands up to 250 Hz — what a wall
   *  behind or beside a subwoofer does to it. */
  reflectWalls?: boolean;
  /** With `coherent`: the floor acts as a mirror in the bands up to 250 Hz — the difference
   *  between a subwoofer standing on the floor and one that is flown. */
  reflectFloor?: boolean;
  /** With `coherent`: the ceiling acts as a mirror in the bands up to 250 Hz. Needs
   *  `ceilingM`. */
  reflectCeiling?: boolean;
  /** Floor to ceiling, metres — for the ceiling's mirror and the room's modes. */
  ceilingM?: number;
  /** With `coherent`: below the frequency where a room's resonances stand apart, the
   *  loudspeakers in a rectangular room are summed over that room's modes instead of over
   *  mirror images (src/roomModes.ts). Needs walls around them and `ceilingM`; `rt60S` is
   *  how long the room rings down there. */
  modes?: { rt60S: number };
  /** The room's answer: a reverberant level, the same everywhere, from the loudspeakers'
   *  sound power, the room's volume and its reverberation time. */
  reverb?: { rt60S: number; volumeM3: number };
  /** The air in the room. Undefined = 20 °C and 60 % humidity. Cold or dry air takes more
   *  of the highs over a distance; the temperature also sets the speed of sound, and with
   *  it where the sum with phase puts its notches. */
  air?: { celsius: number; humidityPercent: number };
  /** Listening areas with a rising floor: inside them the listening plane follows it. */
  slopes?: readonly ListeningSlope[];
}

/** The parts of `SplOptions` that say how the loudspeakers add and what the room does. */
export type SplModel = Pick<SplOptions, "coherent" | "narrow" | "reflectWalls" | "reflectFloor" | "reflectCeiling" | "ceilingM" | "modes" | "reverb" | "air" | "slopes">;

/** `opts` for one point: the listening height there, with the floor's rise taken in. */
function levelled<T extends SplOptions>(opts: T, pointMm: Vec2): T {
  if (!opts.slopes?.length) return opts;
  return { ...opts, earHeightM: opts.earHeightM + floorRiseM(opts.slopes, pointMm.x, pointMm.y), slopes: undefined };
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

/** How much louder towards its loudest side than towards the opposite one, 60° off the
 *  axis at 2 kHz, before a ceiling loudspeaker counts as throwing one way. */
const THROW_DB = 3;

/**
 * Where a ceiling loudspeaker throws, if it throws one way rather than straight down all
 * round (Bose EdgeMax): the centre of its energy around the axis, 60° off it at 2 kHz, as
 * φ (0 = the cabinet's right, 90 = its top), whole degrees. Undefined unless that side is
 * clearly louder than the opposite one.
 */
export function throwDirectionDeg(spec: SpeakerAcousticSpec): number | undefined {
  const band = SPEAKER_BANDS_HZ.indexOf(2000);
  let sx = 0;
  let sy = 0;
  for (let phi = 0; phi < 360; phi += 5) {
    const e = 10 ** (directivityDb(spec, band, 60, phi) / 10);
    sx += e * Math.cos((phi * Math.PI) / 180);
    sy += e * Math.sin((phi * Math.PI) / 180);
  }
  if (Math.hypot(sx, sy) < 1e-9) return undefined;
  const at = ((Math.round((Math.atan2(sy, sx) * 180) / Math.PI) % 360) + 360) % 360;
  return directivityDb(spec, band, 60, at) - directivityDb(spec, band, 60, at + 180) > THROW_DB ? at : undefined;
}

export function throwsForward(spec: SpeakerAcousticSpec): boolean {
  return throwDirectionDeg(spec) !== undefined;
}

/** A loudspeaker this close to a wall hangs on it, metres — a wall drawn as two lines is
 *  that thick. */
const WALL_MOUNT_REACH_M = 0.4;
/** …and sounds from this far in front of it. */
const WALL_STAND_OFF_M = 0.05;

/**
 * Where a loudspeaker drawn on a wall sounds from: just in front of the wall, on the side
 * it faces.
 *
 * A wall on the sheet is a line without thickness and a wall loudspeaker's symbol sits on
 * it. Which side of the line that is, is an accident of a hundredth of a millimetre — and
 * it decides whether the whole room hears the loudspeaker or none of it does, and whether
 * the wall behind it is a mirror. Nudging the symbol along a wall that is not drawn dead
 * straight flipped the map (reported 02.12.2026). So the side is taken from where the
 * loudspeaker points, and from nothing else.
 *
 * A loudspeaker aimed at the floor has no such side and stays where it is — unless it
 * throws one way (Bose EdgeMax, `throwDirectionDeg`): that one hangs at a wall or in a
 * corner, and the room is where it throws.
 */
export function offTheWallMm(
  speaker: Pick<SpeakerPlacement, "positionMm" | "aim" | "rotationDeg"> & { acoustics?: SpeakerAcousticSpec },
  walls: readonly FloorplanWall[] | undefined,
  metresPerMm: number,
): Vec2 {
  const at = speaker.positionMm;
  const throwDeg = speaker.aim === "down" && speaker.acoustics ? throwDirectionDeg(speaker.acoustics) : undefined;
  if (!walls || (speaker.aim !== "horizontal" && throwDeg === undefined) || !(metresPerMm > 0)) return at;
  // A box faces along its heading. A ceiling loudspeaker throws at φ around its axis: the
  // cabinet's top is the heading, its right a quarter turn clockwise on the sheet.
  const heading = ((speaker.rotationDeg + (throwDeg === undefined ? 0 : 90 - throwDeg)) * Math.PI) / 180;
  const hx = Math.cos(heading);
  const hy = Math.sin(heading);
  const reach = WALL_MOUNT_REACH_M / metresPerMm;
  // The farthest wall line the axis passes within reach, behind the symbol or ahead of it.
  let far = -Infinity;
  for (const wall of walls) {
    if (wall.hidden) continue;
    for (let i = 1; i < wall.pointsMm.length; i++) {
      const a = wall.pointsMm[i - 1];
      const b = wall.pointsMm[i];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const det = hx * ey - hy * ex;
      // Along the wall there is no side to choose.
      if (Math.abs(det) < 0.2 * Math.hypot(ex, ey)) continue;
      const along = ((a.x - at.x) * ey - (a.y - at.y) * ex) / det;
      const onWall = ((a.x - at.x) * hy - (a.y - at.y) * hx) / det;
      if (onWall < 0 || onWall > 1 || Math.abs(along) > reach) continue;
      if (along > far) far = along;
    }
  }
  if (far === -Infinity) return at;
  const step = far + WALL_STAND_OFF_M / metresPerMm;
  // Already clear of every wall near it: leave it.
  if (step <= 0) return at;
  return { x: at.x + hx * step, y: at.y + hy * step };
}

/** The loudspeaker's own frame in room coordinates (x and y as on the sheet, y running
 *  down it, z up): its axis, the top of the cabinet, and its right-hand side seen from
 *  behind — clockwise from the heading on the sheet. */
export interface SpeakerFrame {
  ax: number; ay: number; az: number;
  ux: number; uy: number; uz: number;
  rx: number; ry: number;
}

export function frameOf(speaker: Pick<SpeakerPlacement, "aim" | "rotationDeg" | "tiltDeg">): SpeakerFrame {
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
 * Level in dB SPL of one loudspeaker at a point of the listening plane, for one octave band
 * of the pink noise it is fed. Direct sound only.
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
  opts = levelled(opts, pointMm);
  const { distanceM, thetaDeg, phiDeg } = directionFrom(speaker, pointMm, opts);
  return (
    sensitivity +
    20 * Math.log10(speaker.voltageV / SENSITIVITY_REF_V) -
    BAND_SHARE_DB -
    20 * Math.log10(distanceM) -
    airOf(opts.air).dbPerM[bandIndex] * distanceM +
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
 * One octave band: that band of the pink noise the loudspeakers are fed — what EASE Focus
 * shows at "1 Octave". A datasheet's figure at full voltage in one band is 10 dB higher.
 *
 * "A": every band A-weighted, the bands added as energy. That is the level a sound level
 * meter set to dB(A) would read in the direct field.
 *
 * Within a band the loudspeakers add as energy, or with `opts.coherent` with the phase of
 * their path lengths (see `coherence`).
 */
export function totalSplDb(
  speakers: readonly SpeakerPlacement[],
  pointMm: Vec2,
  quantity: SplQuantity,
  opts: SplOptions,
): number {
  if (speakers.length === 0) return -Infinity;
  opts = levelled(opts, pointMm);
  if (opts.coherent) return coherentSplDb(speakers, pointMm, quantity, opts);
  const bands = isBroadband(quantity) ? SPEAKER_BANDS_HZ.map((_, b) => b) : [SPEAKER_BANDS_HZ.indexOf(quantity)];
  let total = 0;
  for (const band of bands) {
    let energy = 0;
    for (const sp of speakers) {
      const direct = 10 ** (splAtDb(sp, pointMm, band, opts) / 10);
      energy += direct;
      if (standsOnFloor(sp)) energy += floorImageAt(sp, pointMm, band, opts, direct);
    }
    if (energy > 0 && opts.reverb) energy += reverbEnergy(speakers, band, opts.reverb);
    total += energy * 10 ** (weightingDb(quantity, SPEAKER_BANDS_HZ[band]) / 10);
  }
  return total > 0 ? 10 * Math.log10(total) : -Infinity;
}

/**
 * `totalSplDb` with phase: the same sum the map draws (`sumEnergy`), worked out exactly for
 * one point — loudspeakers and, with `reflectWalls`, their mirror images, each with its
 * amplitude, path length and sign.
 */
function coherentSplDb(
  speakers: readonly SpeakerPlacement[],
  pointMm: Vec2,
  quantity: SplQuantity,
  opts: SplOptions,
): number {
  const coherence = coherenceOf(opts.narrow);
  const speed = airOf(opts.air).c;
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  const open = { ...opts, walls: undefined };
  const m = new Float64Array(3);
  const images = speakers.map((sp) => imagesOf(sp, { ...opts, metresPerMm }));
  const rooms = modalRooms(speakers, { ...opts, metresPerMm });
  const bands = isBroadband(quantity) ? SPEAKER_BANDS_HZ.map((_, b) => b) : [SPEAKER_BANDS_HZ.indexOf(quantity)];
  let total = 0;
  for (const band of bands) {
    const hz = SPEAKER_BANDS_HZ[band];
    const modal = modalBand(speakers, rooms, hz, { ...opts, metresPerMm });
    const sources: { amp: number; path: number; sign: number; of: number; image: boolean }[] = [];
    speakers.forEach((sp, index) => {
      const extra = ((sp.delayMs ?? 0) / 1000) * speed;
      const sign = sp.invert ? -1 : 1;
      const amp = 10 ** (splAtDb(sp, pointMm, band, opts) / 20);
      if (amp > 0) sources.push({ amp, path: directionFrom(sp, pointMm, opts).distanceM + extra, sign, of: index, image: false });
      // A bounce only reaches where the loudspeaker itself is heard.
      if (hz > REFLECTION_MAX_HZ || !(amp > 0) || modal.inRoom.has(index)) return;
      const dz = opts.earHeightM - sp.mountHeightM;
      for (const image of images[index]) {
        if (!image.map(pointMm.x - sp.positionMm.x, pointMm.y - sp.positionMm.y, dz, m)) continue;
        const mirrored = { x: sp.positionMm.x + m[0], y: sp.positionMm.y + m[1] };
        const there = { ...open, earHeightM: sp.mountHeightM + m[2] };
        const iAmp = 10 ** (splAtDb(sp, mirrored, band, there) / 20) * image.factor;
        if (iAmp > 0) sources.push({ amp: iAmp, path: directionFrom(sp, mirrored, there).distanceM + extra, sign, of: index, image: true });
      }
    });
    const plain = sources.reduce((sum, src) => sum + src.amp * src.amp, 0);
    let energy = plain;
    const allPairs = sources.length <= FULL_PAIRS_MAX;
    for (let i = 0; i < sources.length; i++) {
      for (let j = i + 1; j < sources.length; j++) {
        const a = sources[i];
        const b = sources[j];
        if (!allPairs && (a.image || b.image) && a.of !== b.of) continue;
        energy += 2 * a.sign * b.sign * a.amp * b.amp * coherence(((a.path - b.path) * hz) / speed);
      }
    }
    energy = Math.max(energy, plain * NOTCH_FLOOR);
    // The modes are the room's whole answer; close to a loudspeaker its direct sound is more
    // than the modes summed here hold, so whichever is higher stands.
    let inModes = 0;
    for (const part of modal.parts) {
      inModes += part.energyAt((pointMm.x - part.room.xMm) * metresPerMm, (pointMm.y - part.room.yMm) * metresPerMm, opts.earHeightM);
    }
    energy = Math.max(energy, inModes);
    if (energy > 0 && opts.reverb) {
      energy += reverbEnergy(modal.inRoom.size ? speakers.filter((_, i) => !modal.inRoom.has(i)) : speakers, band, opts.reverb);
    }
    total += energy * 10 ** (weightingDb(quantity, hz) / 10);
  }
  return total > 0 ? 10 * Math.log10(total) : -Infinity;
}

/**
 * What a measuring microphone would read at a point: the level in every octave band and
 * the A-weighted sum — the frequency response of the whole system at that seat, as far as
 * octave bands can show one.
 */
export function splSpectrumDb(
  speakers: readonly SpeakerPlacement[],
  pointMm: Vec2,
  opts: SplOptions,
): { bandsDb: number[]; aDb: number } {
  return {
    bandsDb: SPEAKER_BANDS_HZ.map((hz) => totalSplDb(speakers, pointMm, hz, opts)),
    aDb: totalSplDb(speakers, pointMm, "A", opts),
  };
}

/** A loudspeaker's directivity index per band, dB: how much louder it is on its axis than
 *  a source sending the same power evenly all round. Worked out once per data set. */
const directivityIndexCache = new WeakMap<SpeakerAcousticSpec, number[]>();
export function directivityIndexDb(spec: SpeakerAcousticSpec, bandIndex: number): number {
  let cached = directivityIndexCache.get(spec);
  if (!cached) {
    cached = SPEAKER_BANDS_HZ.map((_, band) => {
      let sum = 0;
      let weight = 0;
      for (let theta = 2.5; theta < 180; theta += 5) {
        const ring = Math.sin((theta * Math.PI) / 180);
        for (let phi = -180; phi < 180; phi += 15) {
          sum += ring * 10 ** (directivityDb(spec, band, theta, phi) / 10);
          weight += ring;
        }
      }
      return -10 * Math.log10(sum / weight);
    });
    directivityIndexCache.set(spec, cached);
  }
  return cached[bandIndex];
}

/**
 * The reverberant energy all loudspeakers together leave in a room, in one band — the same
 * at every point (diffuse field): sound power times 4 / A, with the absorption area A from
 * Sabine's formula, A = 0.161·V / T. The sound power is the level on the axis at 1 m, plus
 * 11 dB for the sphere, less the directivity index: a loudspeaker that beams puts less
 * power into the room for the same level in front of it.
 */
export function reverbEnergy(
  speakers: readonly SpeakerPlacement[],
  bandIndex: number,
  room: { rt60S: number; volumeM3: number },
): number {
  if (!(room.rt60S > 0) || !(room.volumeM3 > 0)) return 0;
  const absorption = (0.161 * room.volumeM3) / room.rt60S;
  let power = 0;
  for (const sp of speakers) {
    const sensitivity = sp.acoustics.sensitivityDb[bandIndex];
    if (typeof sensitivity !== "number" || !Number.isFinite(sensitivity) || !(sp.voltageV > 0)) continue;
    const onAxis = sensitivity + 20 * Math.log10(sp.voltageV / SENSITIVITY_REF_V) - BAND_SHARE_DB;
    power += 10 ** ((onAxis + 11 - directivityIndexDb(sp.acoustics, bandIndex)) / 10);
  }
  return (power * 4) / absorption;
}

/** The level at which the room's reverberation and a loudspeaker's direct sound are equal
 *  lies this far from it on its axis, metres — beyond it the room dominates. */
export function criticalDistanceM(spec: SpeakerAcousticSpec, bandIndex: number, room: { rt60S: number; volumeM3: number }): number {
  if (!(room.rt60S > 0) || !(room.volumeM3 > 0)) return Infinity;
  const q = 10 ** (directivityIndexDb(spec, bandIndex) / 10);
  return 0.141 * Math.sqrt((q * 0.161 * room.volumeM3) / room.rt60S);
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
    isBroadband(quantity)
      ? carriedBands(spec)
      : carriedBands(spec).filter((b) => SPEAKER_BANDS_HZ[b] === quantity);
  if (bands.length === 0) return table;
  // Each band holds a tenth of the power; a weighting comes on top.
  const offsets = bands.map(
    (b) => spec.sensitivityDb[b] + drive - BAND_SHARE_DB + weightingDb(quantity, SPEAKER_BANDS_HZ[b]),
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

/** Reach and step, metres, of the table `airLoss` reads the broadband loss from. */
const AIR_TABLE_M = 400;

/**
 * What the air leaves of a loudspeaker's energy after `d` metres, as a factor.
 *
 * One band: its own loss per metre. "A": the bands lose differently, so the loss is taken
 * for the spectrum the loudspeaker sends along its axis — the highs go first and the rest
 * carries on. Off the axis the spectrum is duller and loses a little less than this says;
 * that stays within a few tenths of a dB.
 */
function airLoss(speaker: SpeakerPlacement, quantity: SplQuantity, air: Air): (d: number) => number {
  const spec = speaker.acoustics;
  if (!isBroadband(quantity)) {
    const perMetre = air.dbPerM[SPEAKER_BANDS_HZ.indexOf(quantity)] / 10;
    return (d) => 10 ** (-perMetre * d);
  }
  const bands = carriedBands(spec);
  const weights = bands.map((b) => 10 ** ((spec.sensitivityDb[b] + weightingDb(quantity, SPEAKER_BANDS_HZ[b])) / 10));
  const all = weights.reduce((sum, w) => sum + w, 0);
  const table = new Float32Array(AIR_TABLE_M + 2);
  for (let d = 0; d < table.length; d++) {
    table[d] = all > 0 ? bands.reduce((sum, b, i) => sum + weights[i] * 10 ** ((-air.dbPerM[b] * d) / 10), 0) / all : 1;
  }
  return (d) => {
    if (d >= AIR_TABLE_M) return table[AIR_TABLE_M];
    const i = Math.floor(d);
    return table[i] + (table[i + 1] - table[i]) * (d - i);
  };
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
  inAir: Air = STANDARD_AIR,
): (pxMm: number, pyMm: number, dz: number) => number {
  const aim = speakerAim(speaker, walls, metresPerMm);
  const level = speakerLevel(speaker, quantity, inAir);
  const at = new Float64Array(3);
  return (pxMm, pyMm, dz) => (aim(pxMm, pyMm, dz, at) ? level(at[0], at[1], at[2]) : 0);
}

/**
 * The geometry half of `speakerSampler`: where a point lies in the loudspeaker's own frame
 * — row and column of the level table (fractional) and the distance in metres, written
 * into `out`. False when a wall is in the way. None of this depends on the band, so the
 * sum with phase works it out once per loudspeaker and not once per band.
 */
function speakerAim(
  speaker: SpeakerPlacement,
  walls: readonly FloorplanWall[] | undefined,
  metresPerMm: number,
): (pxMm: number, pyMm: number, dz: number, out: Float64Array) => boolean {
  const reach = shadowTable(speaker.positionMm, walls);
  const { ax, ay, az, ux, uy, uz, rx, ry } = frameOf(speaker);
  const binsPerRad = SHADOW_BINS / (2 * Math.PI);
  const toDeg = 180 / Math.PI;
  return (pxMm, pyMm, dz, out) => {
    if (reach) {
      const bin = Math.round(Math.atan2(pyMm, pxMm) * binsPerRad);
      const slot = ((bin % SHADOW_BINS) + SHADOW_BINS) % SHADOW_BINS;
      if (Math.hypot(pxMm, pyMm) > reach[slot]) return false;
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
    out[0] = t;
    out[1] = p;
    out[2] = dist;
    return true;
  };
}

/** The level half of `speakerSampler`: the energy a loudspeaker sends to a place in its
 *  own frame, as `speakerAim` gives it, for the quantity being drawn. */
function speakerLevel(
  speaker: SpeakerPlacement,
  quantity: SplQuantity,
  inAir: Air,
): (t: number, p: number, dist: number) => number {
  const table = levelTable(speaker, quantity);
  const air = airLoss(speaker, quantity, inAir);
  return (t, p, dist) => {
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
    return (10 ** (level / 10) / (d * d)) * air(d);
  };
}

/** Where sample `i` lies as a loudspeaker sees it: across the sheet in paper mm, and in
 *  height in metres, written into `out`. */
type RelativePoint = (speaker: SpeakerPlacement, i: number, out: Float64Array) => void;

/** The wall segments a loudspeaker is mirrored in, in paper mm. */
function mirrorWalls(
  speaker: SpeakerPlacement,
  walls: readonly FloorplanWall[] | undefined,
  metresPerMm: number,
): { ax: number; ay: number; bx: number; by: number }[] {
  if (!walls) return [];
  const found: { ax: number; ay: number; bx: number; by: number; d: number }[] = [];
  const { x, y } = speaker.positionMm;
  for (const wall of walls) {
    if (wall.hidden) continue;
    for (let i = 1; i < wall.pointsMm.length; i++) {
      const a = wall.pointsMm[i - 1];
      const b = wall.pointsMm[i];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len2 = ex * ex + ey * ey;
      if (Math.sqrt(len2) * metresPerMm < REFLECTION_MIN_LENGTH_M) continue;
      // The mirror is the wall where the loudspeaker stands in front of it: its foot on
      // the wall's line has to lie on the wall.
      const t = ((x - a.x) * ex + (y - a.y) * ey) / len2;
      if (t < 0 || t > 1) continue;
      const d = (Math.abs((x - a.x) * ey - (y - a.y) * ex) / Math.sqrt(len2)) * metresPerMm;
      if (d < 0.02 || d > REFLECTION_REACH_M) continue;
      found.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, d });
    }
  }
  return found.sort((p, q) => p.d - q.d).slice(0, REFLECTION_WALLS);
}

/**
 * A point's mirror image in a wall, for the bounce a loudspeaker's sound takes off that
 * wall — everything relative to the loudspeaker, in paper mm. Null when there is no such
 * bounce: the point is behind the wall, or the bounce would land past the wall's end.
 */
function mirrorPoint(
  wall: { ax: number; ay: number; bx: number; by: number },
  speakerMm: Vec2,
  px0: number,
  py0: number,
  out: Float64Array,
): boolean {
  const ex = wall.bx - wall.ax;
  const ey = wall.by - wall.ay;
  const len2 = ex * ex + ey * ey;
  const wx = wall.ax - speakerMm.x;
  const wy = wall.ay - speakerMm.y;
  const side = wx * ey - wy * ex; // from the loudspeaker towards the wall
  const px = px0 - wx;
  const py = py0 - wy;
  // The listener has to stand on the loudspeaker's side of the wall.
  if ((px * ey - py * ex) * -side <= 0) return false;
  const along = (px * ex + py * ey) / len2;
  const mx = wx + 2 * along * ex - px;
  const my = wy + 2 * along * ey - py;
  // Where the straight line to the mirrored point crosses the wall's line is where the
  // sound bounces; that has to be on the wall.
  const den = mx * ey - my * ex;
  if (Math.abs(den) < 1e-12) return false;
  const s = side / den;
  const t = ((mx * s - wx) * ex + (my * s - wy) * ey) / len2;
  if (s <= 0 || s >= 1 || t < 0 || t > 1) return false;
  out[0] = mx;
  out[1] = my;
  return true;
}

/** A corner two mirror walls form: where their lines meet, in paper mm. */
interface MirrorCorner {
  cx: number;
  cy: number;
  a: { ax: number; ay: number; bx: number; by: number };
  b: { ax: number; ay: number; bx: number; by: number };
}

/** How close to a right angle two walls have to be to count as a corner (|cos|), and how
 *  far from the corner a wall may end, metres. */
const CORNER_COS_MAX = 0.17;
const CORNER_GAP_M = 0.3;

/**
 * The right-angled corners among a loudspeaker's mirror walls. In such a corner the sound
 * that bounces off both walls comes from one more image — the loudspeaker turned half round
 * about the corner — whichever wall it meets first. That image is what makes a subwoofer in
 * a corner louder than one at a wall. Other angles have no such single image and are left
 * at their first reflections.
 */
function mirrorCorners(walls: readonly MirrorCorner["a"][], metresPerMm: number): MirrorCorner[] {
  const out: MirrorCorner[] = [];
  const gapMm = metresPerMm > 0 ? CORNER_GAP_M / metresPerMm : 0;
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i];
      const b = walls[j];
      const ex = a.bx - a.ax, ey = a.by - a.ay, fx = b.bx - b.ax, fy = b.by - b.ay;
      const cross = ex * fy - ey * fx;
      const lengths = Math.hypot(ex, ey) * Math.hypot(fx, fy);
      if (!(lengths > 0) || Math.abs(ex * fx + ey * fy) / lengths > CORNER_COS_MAX) continue;
      const t = ((b.ax - a.ax) * fy - (b.ay - a.ay) * fx) / cross;
      const cx = a.ax + ex * t;
      const cy = a.ay + ey * t;
      const near = (w: MirrorCorner["a"]) => Math.min(Math.hypot(w.ax - cx, w.ay - cy), Math.hypot(w.bx - cx, w.by - cy)) <= gapMm;
      if (near(a) && near(b)) out.push({ cx, cy, a, b });
    }
  }
  return out;
}

/** A point's image for the bounce off both walls of a corner, relative to the loudspeaker
 *  in paper mm. False when the point is not in the corner with the loudspeaker, or the
 *  bounce would miss a wall. */
function cornerPoint(corner: MirrorCorner, speakerMm: Vec2, px0: number, py0: number, out: Float64Array): boolean {
  const cx = corner.cx - speakerMm.x;
  const cy = corner.cy - speakerMm.y;
  const mx = 2 * cx - px0;
  const my = 2 * cy - py0;
  // Where the straight line to the image crosses each wall's line (`along`), and where on
  // the wall that is — as it lies (`direct`) and turned half round about the corner (`turned`).
  const along = [0, 0], direct = [0, 0], turned = [0, 0];
  for (let k = 0; k < 2; k++) {
    const wall = k === 0 ? corner.a : corner.b;
    const ex = wall.bx - wall.ax, ey = wall.by - wall.ay;
    const wx = wall.ax - speakerMm.x, wy = wall.ay - speakerMm.y;
    const side = wx * ey - wy * ex;
    // The listener has to stand on the loudspeaker's side of the wall.
    if (((px0 - wx) * ey - (py0 - wy) * ex) * -side <= 0) return false;
    const den = mx * ey - my * ex;
    if (Math.abs(den) < 1e-12) return false;
    along[k] = side / den;
    if (along[k] <= 0 || along[k] >= 1) return false;
    const len2 = ex * ex + ey * ey;
    const qx = mx * along[k], qy = my * along[k];
    direct[k] = ((qx - wx) * ex + (qy - wy) * ey) / len2;
    turned[k] = ((2 * cx - qx - wx) * ex + (2 * cy - qy - wy) * ey) / len2;
  }
  // The wall met first is met where the line crosses it; behind it the room is folded
  // over, so the second wall is met where that crossing lies turned about the corner.
  const first = along[0] <= along[1] ? 0 : 1;
  const second = 1 - first;
  if (direct[first] < 0 || direct[first] > 1 || turned[second] < 0 || turned[second] > 1) return false;
  out[0] = mx;
  out[1] = my;
  return true;
}

/** One mirror image of a loudspeaker: what it keeps of the sound pressure, and where a
 *  point lies for it — across the sheet in paper mm and in height in metres, both relative
 *  to the loudspeaker. The image is the loudspeaker heard at the point's own mirror image. */
interface SourceImage {
  factor: number;
  map: (pxMm: number, pyMm: number, dz: number, out: Float64Array) => boolean;
}

/**
 * The mirror images a loudspeaker has in a room: one per wall it stands in front of, one
 * more per right-angled corner, the floor, the ceiling, and each of the wall images once
 * more in floor and ceiling. A subwoofer on the floor and its floor image are the same place — that is the
 * 6 dB a ground-stacked subwoofer has over a flown one; the flown one gets a second arrival
 * instead, and a notch where that is half a wavelength late.
 */
function imagesOf(
  speaker: SpeakerPlacement,
  env: { reflectWalls?: boolean; reflectFloor?: boolean; reflectCeiling?: boolean; ceilingM?: number; walls?: readonly FloorplanWall[]; metresPerMm: number },
): SourceImage[] {
  const at = speaker.positionMm;
  const walls = env.reflectWalls ? mirrorWalls(speaker, env.walls, env.metresPerMm) : [];
  const inPlan: { factor: number; plan: (px: number, py: number, out: Float64Array) => boolean }[] = [
    ...walls.map((wall) => ({ factor: WALL_REFLECTION, plan: (px: number, py: number, out: Float64Array) => mirrorPoint(wall, at, px, py, out) })),
    ...mirrorCorners(walls, env.metresPerMm).map((corner) => ({
      factor: WALL_REFLECTION * WALL_REFLECTION,
      plan: (px: number, py: number, out: Float64Array) => cornerPoint(corner, at, px, py, out),
    })),
  ];
  const images: SourceImage[] = inPlan.map(({ factor, plan }) => ({
    factor,
    map: (px, py, dz, out) => { if (!plan(px, py, out)) return false; out[2] = dz; return true; },
  }));
  // Floor and ceiling: where a point `dz` above the loudspeaker lies for the image.
  const h = speaker.mountHeightM;
  const up = env.reflectCeiling && env.ceilingM !== undefined && env.ceilingM > h ? env.ceilingM : undefined;
  const floor = env.reflectFloor || standsOnFloor(speaker);
  const vertical: { factor: number; z: (dz: number) => number; single: boolean }[] = [];
  if (floor) vertical.push({ factor: WALL_REFLECTION, z: (dz) => -dz - 2 * h, single: true });
  if (up !== undefined) vertical.push({ factor: WALL_REFLECTION, z: (dz) => 2 * (up - h) - dz, single: true });
  if (floor && up !== undefined) {
    // Off the floor and then the ceiling, and the other way round: the room once more
    // above and once more below.
    vertical.push({ factor: WALL_REFLECTION * WALL_REFLECTION, z: (dz) => dz + 2 * up, single: false });
    vertical.push({ factor: WALL_REFLECTION * WALL_REFLECTION, z: (dz) => dz - 2 * up, single: false });
  }
  for (const v of vertical) {
    images.push({ factor: v.factor, map: (px, py, dz, out) => { out[0] = px; out[1] = py; out[2] = v.z(dz); return true; } });
    if (!v.single) continue;
    for (const { factor, plan } of inPlan) {
      images.push({
        factor: factor * v.factor,
        map: (px, py, dz, out) => { if (!plan(px, py, out)) return false; out[2] = v.z(dz); return true; },
      });
    }
  }
  return images;
}

/** The bands up to 250 Hz in a quantity: where a floor mirrors. */
function floorBands(quantity: SplQuantity): SpeakerBandHz[] {
  return (isBroadband(quantity) ? [...SPEAKER_BANDS_HZ] : [quantity]).filter((hz) => hz <= REFLECTION_MAX_HZ);
}

/**
 * A loudspeaker on the floor in a map that adds as energy: its own energy at every sample,
 * and what its floor image adds — the image's energy and its interference with the
 * loudspeaker, in the bands up to 250 Hz. Close to the floor the two arrive together and add
 * to almost 6 dB.
 */
function addOnFloor(
  speaker: SpeakerPlacement,
  quantity: SplQuantity,
  env: { walls?: readonly FloorplanWall[]; metresPerMm: number },
  count: number,
  relative: RelativePoint,
  air: Air,
  energy: Float64Array,
): void {
  const bands = floorBands(quantity);
  const direct = speakerLevel(speaker, quantity, air);
  const [image] = imagesOf(speaker, { reflectFloor: true, metresPerMm: env.metresPerMm });
  // The coherence table is read in place: this loop runs at every sample of the map.
  const table = coherenceTableOf(false);
  const tableEnd = COHERENCE_STEPS * COHERENCE_REACH;
  const aim = speakerAim(speaker, env.walls, env.metresPerMm);
  // The image's sound has not crossed a wall: where the loudspeaker is heard, so is it.
  const open = speakerAim(speaker, undefined, env.metresPerMm);
  const levels = bands.map((hz) => speakerLevel(speaker, hz, air));
  const weights = bands.map((hz) => 10 ** (weightingDb(quantity, hz) / 10));
  const perMetre = bands.map((hz) => (hz / air.c) * COHERENCE_STEPS);
  const factor2 = image.factor * image.factor;
  const at = new Float64Array(3);
  const seen = new Float64Array(3);
  const m = new Float64Array(3);
  const mSeen = new Float64Array(3);
  for (let i = 0; i < count; i++) {
    relative(speaker, i, at);
    if (!aim(at[0], at[1], at[2], seen)) continue;
    energy[i] += direct(seen[0], seen[1], seen[2]);
    if (bands.length === 0 || !image.map(at[0], at[1], at[2], m)) continue;
    open(m[0], m[1], m[2], mSeen);
    const late = mSeen[2] - seen[2];
    let add = 0;
    for (let k = 0; k < levels.length; k++) {
      const a2 = levels[k](seen[0], seen[1], seen[2]);
      if (!(a2 > 0)) continue;
      const b2 = levels[k](mSeen[0], mSeen[1], mSeen[2]) * factor2;
      let x = late * perMetre[k];
      if (x < 0) x = -x;
      let c = 0;
      if (x < tableEnd) {
        const j = x | 0;
        c = table[j] + (table[j + 1] - table[j]) * (x - j);
      }
      add += weights[k] * (b2 + 2 * Math.sqrt(a2 * b2) * c);
    }
    energy[i] += add;
  }
}

/** `addOnFloor`'s floor image at one point, for one band: what the floor image of a loudspeaker on the
 *  floor adds to its energy `direct` there. */
function floorImageAt(sp: SpeakerPlacement, pointMm: Vec2, band: number, opts: SplOptions, direct: number): number {
  const hz = SPEAKER_BANDS_HZ[band];
  if (hz > REFLECTION_MAX_HZ || !(direct > 0)) return 0;
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  const [image] = imagesOf(sp, { reflectFloor: true, metresPerMm });
  const m = new Float64Array(3);
  if (!image.map(pointMm.x - sp.positionMm.x, pointMm.y - sp.positionMm.y, opts.earHeightM - sp.mountHeightM, m)) return 0;
  const mirrored = { x: sp.positionMm.x + m[0], y: sp.positionMm.y + m[1] };
  const there = { ...opts, walls: undefined, earHeightM: sp.mountHeightM + m[2] };
  const b = 10 ** (splAtDb(sp, mirrored, band, there) / 20) * image.factor;
  const late = directionFrom(sp, mirrored, there).distanceM - directionFrom(sp, pointMm, opts).distanceM;
  return b * b + 2 * Math.sqrt(direct) * b * coherenceOf(false)((late * hz) / airOf(opts.air).c);
}

/** The loudspeakers that share a rectangular room, for the sum over its modes. */
interface ModalRoom {
  room: ShoeboxRoom;
  of: number[];
}

type ModalEnv = Pick<SplOptions, "coherent" | "modes" | "ceilingM" | "narrow" | "walls" | "air"> & { metresPerMm: number };

function modalRooms(speakers: readonly SpeakerPlacement[], env: ModalEnv): ModalRoom[] {
  if (!env.coherent || !env.modes || !(env.modes.rt60S > 0)) return [];
  const rooms = new Map<string, ModalRoom>();
  speakers.forEach((speaker, index) => {
    const room = roomAround(speaker.positionMm, env.walls, env.metresPerMm, env.ceilingM);
    if (!room || speaker.mountHeightM > room.lzM) return;
    const key = [room.xMm, room.yMm, room.lxM, room.lyM].map((v) => v.toFixed(1)).join("/");
    const known = rooms.get(key);
    if (known) known.of.push(index);
    else rooms.set(key, { room, of: [index] });
  });
  return [...rooms.values()];
}

/** How far a band reaches either side of its centre, as a factor. */
const bandHalf = (narrow: boolean | undefined) => (narrow ? 2 ** (1 / 6) : Math.SQRT2);

/** Is this band of this room one for the modes? Up to 250 Hz, and only where the band
 *  begins below the room's Schroeder frequency. */
function modalBandOf(room: ShoeboxRoom, hz: number, env: ModalEnv): boolean {
  if (hz > REFLECTION_MAX_HZ || !env.modes) return false;
  return hz / bandHalf(env.narrow) < schroederHz(env.modes.rt60S, room.lxM * room.lyM * room.lzM);
}

/**
 * One band's sum over the modes: per room the energy at a place in it, and which
 * loudspeakers are in such a room — those take no mirror images and no reverberant level
 * in this band, the modes are both.
 */
function modalBand(
  speakers: readonly SpeakerPlacement[],
  rooms: readonly ModalRoom[],
  hz: SpeakerBandHz,
  env: ModalEnv,
): { parts: { ref: SpeakerPlacement; room: ShoeboxRoom; energyAt: (xM: number, yM: number, zM: number) => number }[]; inRoom: Set<number> } {
  const parts: { ref: SpeakerPlacement; room: ShoeboxRoom; energyAt: (xM: number, yM: number, zM: number) => number }[] = [];
  const inRoom = new Set<number>();
  if (!env.modes) return { parts, inRoom };
  const band = SPEAKER_BANDS_HZ.indexOf(hz);
  const half = bandHalf(env.narrow);
  for (const { room, of } of rooms) {
    if (!modalBandOf(room, hz, env)) continue;
    const sources: ModalSource[] = [];
    for (const index of of) {
      const sp = speakers[index];
      const sensitivity = sp.acoustics.sensitivityDb[band];
      if (typeof sensitivity !== "number" || !Number.isFinite(sensitivity) || !(sp.voltageV > 0)) continue;
      sources.push({
        xM: (sp.positionMm.x - room.xMm) * env.metresPerMm,
        yM: (sp.positionMm.y - room.yMm) * env.metresPerMm,
        zM: sp.mountHeightM,
        amp: 10 ** ((sensitivity + 20 * Math.log10(sp.voltageV / SENSITIVITY_REF_V) - BAND_SHARE_DB) / 20),
        sign: sp.invert ? -1 : 1,
        delayS: (sp.delayMs ?? 0) / 1000,
      });
    }
    const energyAt = modalField(room, sources, hz / half, hz * half, airOf(env.air).c, env.modes.rt60S);
    if (!energyAt) continue;
    parts.push({ ref: speakers[of[0]], room, energyAt });
    for (const index of of) inRoom.add(index);
  }
  return { parts, inRoom };
}

/**
 * The rooms the modes are summed in, as the plan can show them: size, the loudspeakers in
 * each, and the bands the modes take over there. Empty without `modes`.
 */
export function roomModesInfo(
  speakers: readonly SpeakerPlacement[],
  opts: SplOptions,
): { room: ShoeboxRoom; speakerIds: string[]; schroederHz: number; bandsHz: SpeakerBandHz[] }[] {
  const env = { ...opts, metresPerMm: paperMmToRealMm(1, opts.scaleDenominator) / 1000 };
  return modalRooms(speakers, env).map(({ room, of }) => ({
    room,
    speakerIds: of.map((i) => speakers[i].id ?? ""),
    schroederHz: schroederHz(opts.modes?.rt60S ?? 0, room.lxM * room.lyM * room.lzM),
    bandsHz: SPEAKER_BANDS_HZ.filter((hz) => modalBandOf(room, hz, env) && modalBand(speakers, [{ room, of }], hz, env).parts.length > 0),
  }));
}

/**
 * The energy of all loudspeakers at `count` samples — the sum behind the top view, the
 * section and a single point alike.
 *
 * As energy it is one pass per loudspeaker. With phase it goes band by band: every source's
 * amplitude and path length at every sample, then for each pair what their path difference
 * leaves of the interference in that band. A source is a loudspeaker or, with
 * `reflectWalls`, its mirror image in a wall: the image is the loudspeaker heard at the
 * point's own mirror image, so distance and direction come out right by themselves. A delay
 * is extra path, reversed polarity a sign. That is sources² × bands × samples, which is why
 * it is a switch and not the way the map is always drawn.
 */
function sumEnergy(
  speakers: readonly SpeakerPlacement[],
  quantity: SplQuantity,
  env: SplModel & { walls?: readonly FloorplanWall[]; metresPerMm: number },
  count: number,
  relative: RelativePoint,
  compacted = false,
): Float64Array {
  // With phase the cost is pairs of sources at every sample. A sheet is mostly outside the
  // room: the samples no loudspeaker reaches at all are taken out first, so the pairs are
  // only worked out where there is something to add.
  if (env.coherent && !compacted && env.walls?.length) {
    const reached = new Uint8Array(count);
    const seen = new Float64Array(3);
    const where = new Float64Array(3);
    for (const speaker of speakers) {
      const aim = speakerAim(speaker, env.walls, env.metresPerMm);
      for (let i = 0; i < count; i++) {
        if (reached[i]) continue;
        relative(speaker, i, where);
        if (aim(where[0], where[1], where[2], seen)) reached[i] = 1;
      }
    }
    let n = 0;
    for (let i = 0; i < count; i++) n += reached[i];
    if (n < count * 0.8) {
      const index = new Uint32Array(n);
      for (let i = 0, j = 0; i < count; i++) if (reached[i]) index[j++] = i;
      const part = sumEnergy(speakers, quantity, env, n, (speaker, j, out) => relative(speaker, index[j], out), true);
      const all = new Float64Array(count);
      for (let j = 0; j < n; j++) all[index[j]] = part[j];
      return all;
    }
  }
  const energy = new Float64Array(count);
  const at = new Float64Array(3);
  const air = airOf(env.air);
  const bandsHz: SpeakerBandHz[] = isBroadband(quantity) ? [...SPEAKER_BANDS_HZ] : [quantity];
  const modalIn = new Map<SpeakerBandHz, Set<number>>();
  const addReverb = () => {
    if (!env.reverb) return;
    let room = 0;
    for (const hz of bandsHz) {
      // Loudspeakers summed over a room's modes in this band have their room in that sum.
      const inModes = modalIn.get(hz);
      const sounding = inModes?.size ? speakers.filter((_, i) => !inModes.has(i)) : speakers;
      room += reverbEnergy(sounding, SPEAKER_BANDS_HZ.indexOf(hz), env.reverb) * 10 ** (weightingDb(quantity, hz) / 10);
    }
    // Only where direct sound arrives at all: behind a wall is another room.
    if (room > 0) for (let i = 0; i < count; i++) if (energy[i] > 0) energy[i] += room;
  };

  if (!env.coherent) {
    for (const speaker of speakers) {
      if (standsOnFloor(speaker)) {
        addOnFloor(speaker, quantity, env, count, relative, air, energy);
        continue;
      }
      const sample = speakerSampler(speaker, quantity, env.walls, env.metresPerMm, air);
      for (let i = 0; i < count; i++) {
        relative(speaker, i, at);
        energy[i] += sample(at[0], at[1], at[2]);
      }
    }
    addReverb();
    return energy;
  }

  // The coherence table is read in place below: this loop is the whole cost of the map.
  const table = coherenceTableOf(env.narrow);
  const tableEnd = COHERENCE_STEPS * COHERENCE_REACH;
  // The path of every loudspeaker to every sample, with its delay as extra metres.
  // …and where every sample lies in its frame: the same in every band. A distance below
  // zero marks a sample behind a wall.
  const paths: Float32Array[] = [];
  const frames = speakers.map((speaker) => {
    const aim = speakerAim(speaker, env.walls, env.metresPerMm);
    const t = new Float32Array(count);
    const p = new Float32Array(count);
    const dist = new Float32Array(count);
    const path = new Float32Array(count);
    const extra = ((speaker.delayMs ?? 0) / 1000) * air.c;
    const seen = new Float64Array(3);
    for (let i = 0; i < count; i++) {
      relative(speaker, i, at);
      path[i] = Math.hypot(at[0] * env.metresPerMm, at[1] * env.metresPerMm, at[2]) + extra;
      if (aim(at[0], at[1], at[2], seen)) {
        t[i] = seen[0];
        p[i] = seen[1];
        dist[i] = seen[2];
      } else dist[i] = -1;
    }
    paths.push(path);
    return { t, p, dist };
  });
  const images = speakers.map((speaker) => imagesOf(speaker, env));
  const rooms = modalRooms(speakers, env);
  const plain = new Float64Array(count);
  const inBand = new Float64Array(count);

  for (const hz of bandsHz) {
    const weight = 10 ** (weightingDb(quantity, hz) / 10);
    const perMetre = (hz / air.c) * COHERENCE_STEPS;
    const sources: { amp: Float32Array; path: Float32Array; sign: number; of: number; image: boolean }[] = [];
    const modal = modalBand(speakers, rooms, hz, env);
    if (modal.inRoom.size) modalIn.set(hz, modal.inRoom);
    speakers.forEach((speaker, index) => {
      const sign = speaker.invert ? -1 : 1;
      const level = speakerLevel(speaker, hz, air);
      const { t, p, dist } = frames[index];
      const amp = new Float32Array(count);
      let any = false;
      for (let i = 0; i < count; i++) {
        if (dist[i] < 0) continue;
        const e = level(t[i], p[i], dist[i]);
        if (e > 0) { amp[i] = Math.sqrt(e); any = true; }
      }
      if (any) sources.push({ amp, path: paths[index], sign, of: index, image: false });
      if (hz > REFLECTION_MAX_HZ || images[index].length === 0 || modal.inRoom.has(index)) return;

      // Mirror images: no shadow table, the image's sound has not crossed the wall.
      const open = speakerSampler(speaker, hz, undefined, env.metresPerMm, air);
      const extra = ((speaker.delayMs ?? 0) / 1000) * air.c;
      const m = new Float64Array(3);
      for (const image of images[index]) {
        const iAmp = new Float32Array(count);
        const iPath = new Float32Array(count);
        let hit = false;
        for (let i = 0; i < count; i++) {
          // A bounce only reaches where the loudspeaker itself is heard: a listener behind
          // another wall is in another room, whatever the mirror says.
          if (!(amp[i] > 0)) continue;
          relative(speaker, i, at);
          if (!image.map(at[0], at[1], at[2], m)) continue;
          const e = open(m[0], m[1], m[2]);
          if (e > 0) {
            iAmp[i] = Math.sqrt(e) * image.factor;
            iPath[i] = Math.hypot(m[0] * env.metresPerMm, m[1] * env.metresPerMm, m[2]) + extra;
            hit = true;
          }
        }
        if (hit) sources.push({ amp: iAmp, path: iPath, sign, of: index, image: true });
      }
    });

    plain.fill(0);
    for (const src of sources) for (let i = 0; i < count; i++) plain[i] += src.amp[i] * src.amp[i];
    inBand.set(plain);
    const allPairs = sources.length <= FULL_PAIRS_MAX;
    for (let s = 0; s < sources.length; s++) {
      const a = sources[s];
      for (let o = s + 1; o < sources.length; o++) {
        const b = sources[o];
        if (!allPairs && (a.image || b.image) && a.of !== b.of) continue;
        const sign = 2 * a.sign * b.sign;
        const aAmp = a.amp, bAmp = b.amp, aPath = a.path, bPath = b.path;
        for (let i = 0; i < count; i++) {
          const both = aAmp[i] * bAmp[i];
          if (!(both > 0)) continue;
          let x = (aPath[i] - bPath[i]) * perMetre;
          if (x < 0) x = -x;
          if (x >= tableEnd) continue;
          const j = x | 0;
          inBand[i] += sign * both * (table[j] + (table[j + 1] - table[j]) * (x - j));
        }
      }
    }
    for (let i = 0; i < count; i++) inBand[i] = Math.max(inBand[i], plain[i] * NOTCH_FLOOR);
    // The modes are the room's whole answer; close to a loudspeaker its direct sound is
    // more than the modes summed here hold, so whichever is higher stands.
    for (const part of modal.parts) {
      const { ref, room, energyAt } = part;
      const x0 = (ref.positionMm.x - room.xMm) * env.metresPerMm;
      const y0 = (ref.positionMm.y - room.yMm) * env.metresPerMm;
      for (let i = 0; i < count; i++) {
        relative(ref, i, at);
        const e = energyAt(x0 + at[0] * env.metresPerMm, y0 + at[1] * env.metresPerMm, ref.mountHeightM + at[2]);
        if (e > inBand[i]) inBand[i] = e;
      }
    }
    for (let i = 0; i < count; i++) energy[i] += weight * inBand[i];
  }
  addReverb();
  return energy;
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
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  // Where a listening area's floor rises, the listening plane goes up with it.
  let rise: Float32Array | null = null;
  if (opts.slopes?.length) {
    rise = new Float32Array(cols * rows);
    for (let i = 0; i < rise.length; i++) rise[i] = floorRiseM(opts.slopes, origin.x + (i % cols) * pitch, origin.y + Math.floor(i / cols) * pitch);
  }
  const energy = sumEnergy(speakers, quantity, { ...opts, metresPerMm }, cols * rows, (speaker, i, out) => {
    out[0] = origin.x + (i % cols) * pitch - speaker.positionMm.x;
    out[1] = origin.y + Math.floor(i / cols) * pitch - speaker.positionMm.y;
    out[2] = opts.earHeightM + (rise ? rise[i] : 0) - speaker.mountHeightM;
  });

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
  opts: SplModel & { scaleDenominator: number; heightM: number; pitchM: number; walls?: readonly FloorplanWall[] },
): SplSection {
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  const [a, b] = lineMm;
  const lengthMm = Math.hypot(b.x - a.x, b.y - a.y);
  const lengthM = lengthMm * metresPerMm;
  const heightM = Math.max(0, opts.heightM);
  const pitchM = Math.max(0.01, opts.pitchM);
  const cols = Math.max(1, Math.ceil(lengthM / pitchM) + 1);
  const rows = Math.max(1, Math.ceil(heightM / pitchM) + 1);
  const ux = lengthMm > 0 ? (b.x - a.x) / lengthMm : 1;
  const uy = lengthMm > 0 ? (b.y - a.y) / lengthMm : 0;
  const stepMm = metresPerMm > 0 ? pitchM / metresPerMm : 0;
  const energy = sumEnergy(speakers, quantity, { ...opts, metresPerMm }, cols * rows, (speaker, i, out) => {
    const c = i % cols;
    out[0] = a.x + ux * c * stepMm - speaker.positionMm.x;
    out[1] = a.y + uy * c * stepMm - speaker.positionMm.y;
    out[2] = heightM - Math.floor(i / cols) * pitchM - speaker.mountHeightM;
  });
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
  /** How the area is spread over the levels: 3 dB steps, quietest first, each with its
   *  share of the whole area. The honest long form of the ±3 dB figure. */
  distribution: { fromDb: number; fraction: number }[];
}

/** Width of a step of the distribution, dB — the colour key's step. */
export const DISTRIBUTION_STEP_DB = 3;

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
      spreadDb: 0, within3DbFraction: 0, distribution: [],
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
  const first = Math.floor(min / DISTRIBUTION_STEP_DB);
  const counts = new Array<number>(Math.floor(max / DISTRIBUTION_STEP_DB) - first + 1).fill(0);
  for (const level of served) counts[Math.floor(level / DISTRIBUTION_STEP_DB) - first]++;
  return {
    distribution: counts.map((n, i) => ({ fromDb: (first + i) * DISTRIBUTION_STEP_DB, fraction: n / samples })),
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
