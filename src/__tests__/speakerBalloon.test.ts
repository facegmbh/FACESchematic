import { describe, it, expect } from "vitest";
import { directivityDb } from "../speakerSpl";
import { sanitizeSpeakerAcoustics } from "../speakerAcousticsData";
import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "../types";

const flat = Array.from({ length: 72 }, () => 0);
/** A balloon on a 10° × 30° grid whose level is `f(θ, φ)`. */
function withBalloon(f: (theta: number, phi: number) => number): SpeakerAcousticSpec {
  const grid: number[] = [];
  for (let t = 0; t <= 180; t += 10) for (let p = 0; p < 360; p += 30) grid.push(f(t, p));
  return {
    sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90),
    polarH: SPEAKER_BANDS_HZ.map(() => flat),
    polarV: SPEAKER_BANDS_HZ.map(() => flat),
    balloon: { thetaStepDeg: 10, phiStepDeg: 30, db: SPEAKER_BANDS_HZ.map(() => grid) },
    source: "gll",
  };
}

describe("full balloon", () => {
  it("is read instead of the cuts, on its grid points and between them", () => {
    // Loud only upwards (φ = 90°), falling with θ: what two flat cuts could never say.
    const spec = withBalloon((t, p) => (p === 90 ? 0 : -t / 10));
    expect(directivityDb(spec, 4, 50, 90)).toBe(0);
    expect(directivityDb(spec, 4, 50, 0)).toBe(-5);
    // Halfway between φ = 60° and 90°, halfway between θ = 40° and 50°.
    expect(directivityDb(spec, 4, 45, 75)).toBeCloseTo((-4.5 + 0) / 2, 9);
  });

  it("goes round past 330° and holds at 180° off the axis", () => {
    const spec = withBalloon((t, p) => (p === 0 ? 0 : p === 330 ? -6 : -20) - t / 100);
    expect(directivityDb(spec, 0, 20, 345)).toBeCloseTo(-3 - 0.2, 9);
    expect(directivityDb(spec, 0, 20, -15)).toBeCloseTo(-3 - 0.2, 9);
    expect(directivityDb(spec, 0, 180, 0)).toBeCloseTo(-1.8, 9);
  });

  it("survives the data file check, and a broken grid falls back to the cuts", () => {
    const spec = withBalloon((t) => -t / 10);
    expect(sanitizeSpeakerAcoustics(JSON.parse(JSON.stringify(spec)))?.balloon?.db[0].length).toBe(19 * 12);
    const broken = { ...spec, balloon: { ...spec.balloon!, phiStepDeg: 25 } };
    const read = sanitizeSpeakerAcoustics(JSON.parse(JSON.stringify(broken)));
    expect(read).toBeDefined();
    expect(read?.balloon).toBeUndefined();
  });
});
