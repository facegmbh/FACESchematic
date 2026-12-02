import { describe, it, expect } from "vitest";
import { listeningAreaSti, noiseBandEnergies, stiAt, stiFromModulation, stiRating } from "../speechIntelligibility";
import { A_WEIGHTING_DB, type SpeakerPlacement } from "../speakerSpl";
import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "../types";

const flat = Array.from({ length: 72 }, () => 0);
const omni: SpeakerAcousticSpec = {
  sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90),
  polarH: SPEAKER_BANDS_HZ.map(() => flat),
  polarV: SPEAKER_BANDS_HZ.map(() => flat),
  source: "datasheet",
};
const box = (over: Partial<SpeakerPlacement> = {}): SpeakerPlacement => ({
  positionMm: { x: 0, y: 0 }, mountHeightM: 1.2, aim: "horizontal", rotationDeg: 0, tiltDeg: 0, voltageV: 2.83, acoustics: omni, ...over,
});
/** 1:50 — 20 paper mm per metre. */
const at = (xM: number, yM = 0) => ({ x: xM * 20, y: yM * 20 });
const opts = { scaleDenominator: 50, earHeightM: 1.2 };

describe("STI", () => {
  it("is 1 for perfect modulation and 0 for none", () => {
    const all = (v: number) => Array.from({ length: 7 }, () => Array.from({ length: 14 }, () => v));
    expect(stiFromModulation(all(1))).toBeCloseTo(1, 6);
    expect(stiFromModulation(all(0))).toBeCloseTo(0, 6);
    // m = 0.5 is 0 dB apparent signal-to-noise: half way.
    expect(stiFromModulation(all(0.5))).toBeCloseTo(0.5, 6);
  });

  it("spreads a dB(A) noise level over the bands", () => {
    const bands = noiseBandEnergies(50);
    const hz = [125, 250, 500, 1000, 2000, 4000, 8000] as const;
    const total = bands.reduce((sum, e, k) => sum + e * 10 ** (A_WEIGHTING_DB[hz[k]] / 10), 0);
    expect(10 * Math.log10(total)).toBeCloseTo(50, 6);
    expect(noiseBandEnergies(undefined).every((e) => e === 0)).toBe(true);
  });

  it("is perfect for one loudspeaker in a dead, silent room", () => {
    expect(stiAt([box()], at(5), opts)).toBeCloseTo(1, 3);
  });

  it("falls with the reverberation time and with the distance", () => {
    const room = (rt60S: number) => ({ ...opts, reverb: { rt60S, volumeM3: 1500 } });
    const near = stiAt([box()], at(2), room(1.5))!;
    const far = stiAt([box()], at(15), room(1.5))!;
    const farLong = stiAt([box()], at(15), room(4))!;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(farLong);
    // Far in the reverberant field: the textbook value for T = 1.5 s is about 0.5.
    expect(far).toBeGreaterThan(0.42);
    expect(far).toBeLessThan(0.62);
  });

  it("falls with the noise", () => {
    const quiet = stiAt([box()], at(8), { ...opts, noiseDbA: 30 })!;
    const loud = stiAt([box()], at(8), { ...opts, noiseDbA: 75 })!;
    expect(quiet).toBeGreaterThan(0.95);
    expect(loud).toBeLessThan(quiet - 0.3);
  });

  it("suffers from a second loudspeaker arriving late", () => {
    const one = stiAt([box()], at(5), opts)!;
    // 30 m away and six times the voltage: about as loud as the near one, 70 ms later.
    const echo = stiAt([box(), box({ positionMm: at(5, 30), voltageV: 2.83 * 6 })], at(5), opts)!;
    expect(echo).toBeLessThan(one - 0.05);
  });

  it("reports mean, worst and best seat of an area, and nothing where nothing reaches", () => {
    const area = [at(2, -2), at(12, -2), at(12, 2), at(2, 2)];
    const figures = listeningAreaSti([box()], area, { ...opts, reverb: { rt60S: 1.5, volumeM3: 1500 } })!;
    expect(figures.min).toBeLessThan(figures.mean);
    expect(figures.mean).toBeLessThan(figures.max);
    expect(listeningAreaSti([], area, opts)).toBeNull();
    expect(stiRating(0.29)).toBe("bad");
    expect(stiRating(0.5)).toBe("fair");
    expect(stiRating(0.8)).toBe("excellent");
  });
});
