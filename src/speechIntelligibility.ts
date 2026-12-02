/**
 * Speech intelligibility: an estimate of the STI at a seat, from what the level map already
 * knows — each loudspeaker's direct sound and when it arrives, the room's reverberation and
 * the background noise (SPEC-lautsprecher-pegel.md, "STI").
 *
 * The modulation transfer function per octave band and modulation frequency F:
 *
 *     m(F) = | Σᵢ dᵢ·e^(−j2πF·tᵢ) + R / (1 + j2πF·T/13.8) | / (Σᵢ dᵢ + R + N)
 *
 * `dᵢ` and `tᵢ` are a loudspeaker's direct energy and arrival time, `R` the reverberant
 * energy, `T` the reverberation time, `N` the noise. From there as IEC 60268-16 does it:
 * apparent signal-to-noise ratio, clipped to ±15 dB, averaged over 14 modulation
 * frequencies, weighted over the seven bands from 125 Hz to 8 kHz (male speech).
 *
 * An estimate: one reverberation time for all bands, no masking between bands, no hearing
 * threshold, and the signal is the pink noise the map is drawn with, not a speech spectrum.
 * Good for "is this room a problem" and for comparing two layouts; an acceptance test is a
 * measurement.
 */

import { SPEAKER_BANDS_HZ, type FloorplanWall } from "./types";
import { paperMmToRealMm, type Vec2 } from "./floorplan";
import { A_WEIGHTING_DB, floorRiseM, isShadowed, reverbEnergy, speedOfSoundMs, splAtDb, type SpeakerPlacement, type SplOptions } from "./speakerSpl";

const STI_BANDS_HZ = [125, 250, 500, 1000, 2000, 4000, 8000] as const;
const MODULATION_HZ = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5];
/** Band weights and redundancy corrections, male speech (IEC 60268-16). */
const ALPHA = [0.085, 0.127, 0.23, 0.233, 0.309, 0.224, 0.173];
const BETA = [0.085, 0.078, 0.065, 0.011, 0.047, 0.095];
/** The noise's spectrum when only its dB(A) is known: falling 5 dB per octave, as room
 *  noise from ventilation and people roughly does. */
const NOISE_SLOPE_DB = -5;

/** Energy of the background noise in each STI band, from its A-weighted level. */
export function noiseBandEnergies(noiseDbA: number | undefined): number[] {
  if (noiseDbA === undefined || !Number.isFinite(noiseDbA)) return STI_BANDS_HZ.map(() => 0);
  const shape = STI_BANDS_HZ.map((_, k) => NOISE_SLOPE_DB * k);
  const weighted = STI_BANDS_HZ.reduce((sum, hz, k) => sum + 10 ** ((shape[k] + A_WEIGHTING_DB[hz]) / 10), 0);
  const offset = noiseDbA - 10 * Math.log10(weighted);
  return shape.map((db) => 10 ** ((db + offset) / 10));
}

/** The STI from the modulation transfer in every band (`m[band][modulation]`). */
export function stiFromModulation(m: readonly (readonly number[])[]): number {
  const mti = m.map((row) => {
    let sum = 0;
    for (const value of row) {
      const clipped = Math.min(1 - 1e-9, Math.max(1e-9, value));
      const snr = Math.min(15, Math.max(-15, 10 * Math.log10(clipped / (1 - clipped))));
      sum += (snr + 15) / 30;
    }
    return sum / row.length;
  });
  let sti = 0;
  for (let k = 0; k < mti.length; k++) sti += ALPHA[k] * mti[k];
  for (let k = 0; k + 1 < mti.length; k++) sti -= BETA[k] * Math.sqrt(mti[k] * mti[k + 1]);
  return Math.min(1, Math.max(0, sti));
}

export type StiOptions = SplOptions & { noiseDbA?: number };

/** The STI at a point of the listening plane; null where no loudspeaker reaches. */
export function stiAt(speakers: readonly SpeakerPlacement[], pointMm: Vec2, opts: StiOptions): number | null {
  const metresPerMm = paperMmToRealMm(1, opts.scaleDenominator) / 1000;
  const speed = opts.air ? speedOfSoundMs(opts.air.celsius) : speedOfSoundMs(20);
  const earM = opts.earHeightM + floorRiseM(opts.slopes, pointMm.x, pointMm.y);
  // The wall check and the arrival time are the same in every band.
  const heard = speakers.filter((sp) => !isShadowed(sp.positionMm, pointMm, opts.walls));
  if (heard.length === 0) return null;
  const arrivals = heard.map((sp) =>
    Math.hypot((pointMm.x - sp.positionMm.x) * metresPerMm, (pointMm.y - sp.positionMm.y) * metresPerMm, earM - sp.mountHeightM) / speed + (sp.delayMs ?? 0) / 1000,
  );
  const first = Math.min(...arrivals);
  const open = { ...opts, walls: undefined };
  const noise = noiseBandEnergies(opts.noiseDbA);
  let any = false;
  const m = STI_BANDS_HZ.map((hz, k) => {
    const band = SPEAKER_BANDS_HZ.indexOf(hz);
    const direct = heard.map((sp) => 10 ** (splAtDb(sp, pointMm, band, open) / 10));
    const sum = direct.reduce((a, b) => a + b, 0);
    if (sum > 0) any = true;
    const room = opts.reverb && sum > 0 ? reverbEnergy(speakers, band, opts.reverb) : 0;
    const total = sum + room + noise[k];
    return MODULATION_HZ.map((f) => {
      if (!(total > 0)) return 0;
      let re = 0, im = 0;
      for (let i = 0; i < direct.length; i++) {
        const turn = 2 * Math.PI * f * (arrivals[i] - first);
        re += direct[i] * Math.cos(turn);
        im -= direct[i] * Math.sin(turn);
      }
      if (room > 0 && opts.reverb) {
        const x = (2 * Math.PI * f * opts.reverb.rt60S) / 13.8;
        re += room / (1 + x * x);
        im -= (room * x) / (1 + x * x);
      }
      return Math.hypot(re, im) / total;
    });
  });
  return any ? stiFromModulation(m) : null;
}

/** Seats an area's STI is taken from, about: each one costs every loudspeaker in seven
 *  bands. */
const AREA_SEATS = 120;

/** The STI over a listening area: mean, worst and best seat. Null when nothing reaches it. */
export function listeningAreaSti(
  speakers: readonly SpeakerPlacement[],
  pointsMm: readonly Vec2[],
  opts: StiOptions & { walls?: readonly FloorplanWall[] },
): { mean: number; min: number; max: number } | null {
  if (pointsMm.length < 3 || speakers.length === 0) return null;
  const x0 = Math.min(...pointsMm.map((p) => p.x));
  const y0 = Math.min(...pointsMm.map((p) => p.y));
  const w = Math.max(...pointsMm.map((p) => p.x)) - x0;
  const h = Math.max(...pointsMm.map((p) => p.y)) - y0;
  if (!(w > 0) || !(h > 0)) return null;
  const pitch = Math.sqrt((w * h) / AREA_SEATS);
  let sum = 0, n = 0, min = Infinity, max = -Infinity;
  for (let y = y0 + pitch / 2; y < y0 + h; y += pitch) {
    for (let x = x0 + pitch / 2; x < x0 + w; x += pitch) {
      if (!inside(x, y, pointsMm)) continue;
      const sti = stiAt(speakers, { x, y }, opts);
      if (sti === null) continue;
      sum += sti; n++;
      if (sti < min) min = sti;
      if (sti > max) max = sti;
    }
  }
  return n > 0 ? { mean: sum / n, min, max } : null;
}

function inside(x: number, y: number, polygon: readonly Vec2[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The word IEC 60268-16 puts to an STI. */
export function stiRating(sti: number): "bad" | "poor" | "fair" | "good" | "excellent" {
  return sti < 0.3 ? "bad" : sti < 0.45 ? "poor" : sti < 0.6 ? "fair" : sti < 0.75 ? "good" : "excellent";
}
