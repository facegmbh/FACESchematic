import { describe, it, expect } from "vitest";
import { ceilingLayout, ceilingSpacingM, coverageAngleDeg, gridOver } from "../speakerLayout";
import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "../types";

/** A cone that is 6 dB down `halfDeg` off its axis, falling evenly. */
function cone(halfDeg: number): SpeakerAcousticSpec {
  const cut = Array.from({ length: 72 }, (_, i) => { const a = Math.min(i * 5, 360 - i * 5); return (-6 * a) / halfDeg; });
  return { sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90), polarH: SPEAKER_BANDS_HZ.map(() => cut), polarV: SPEAKER_BANDS_HZ.map(() => cut), source: "gll" };
}
const rect = (w: number, h: number) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];

describe("ceiling loudspeaker layout", () => {
  it("reads the angle covered on the listening plane off the directivity", () => {
    // 6 dB down 45° off the axis, and the longer way on top: 34° is where the two make 6 dB.
    expect(coverageAngleDeg(cone(45))).toBe(68);
    expect(coverageAngleDeg(cone(20))).toBe(38);
    expect(coverageAngleDeg(undefined)).toBe(90);
    // All round the same: 60° off the axis the way is twice as long.
    expect(coverageAngleDeg(cone(1e6))).toBe(120);
  });

  it("spaces by the circle a loudspeaker covers at ear height", () => {
    // 90°, 1.8 m above the ears: a radius of 1.8 m.
    expect(ceilingSpacingM(90, 1.8, "edge")).toBeCloseTo(3.6, 6);
    expect(ceilingSpacingM(90, 1.8, "overlap")).toBeCloseTo(1.8 * Math.SQRT2, 6);
    expect(ceilingSpacingM(90, 1.8, "dense")).toBeCloseTo(1.8, 6);
    expect(ceilingSpacingM(90, 0, "dense")).toBeGreaterThanOrEqual(0.3);
  });

  it("spreads a grid evenly, half a spacing from the edge", () => {
    const grid = gridOver(rect(120, 80), 40);
    expect(grid).toHaveLength(6);
    expect(grid[0]).toEqual({ x: 20, y: 20 });
    expect(grid[5]).toEqual({ x: 100, y: 60 });
    // A room smaller than the spacing still gets one, in its middle.
    expect(gridOver(rect(30, 20), 100)).toEqual([{ x: 15, y: 10 }]);
    expect(gridOver(rect(30, 20), 0)).toEqual([]);
  });

  it("leaves out what falls outside the outline", () => {
    // An L: the top right quarter is missing.
    const l = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 80, y: 40 }, { x: 80, y: 80 }, { x: 0, y: 80 }];
    expect(gridOver(l, 20)).toHaveLength(12);
  });

  it("lays out a room from height, ear height and model", () => {
    // 1:50, a room of 9 m × 6 m, speakers at 3 m, ears at 1.2 m, 68° on the plane: 1.72 m apart.
    const layout = ceilingLayout({ polygonMm: rect(180, 120), scaleDenominator: 50, mountHeightM: 3, earHeightM: 1.2, acoustics: cone(45), density: "overlap" });
    expect(layout.coverageDeg).toBe(68);
    expect(layout.spacingM).toBeCloseTo(1.8 * Math.tan((34 * Math.PI) / 180) * Math.SQRT2, 6);
    expect(layout.pointsMm).toHaveLength(15);
    // Higher up, fewer.
    expect(ceilingLayout({ polygonMm: rect(180, 120), scaleDenominator: 50, mountHeightM: 5, earHeightM: 1.2, acoustics: cone(45), density: "overlap" }).pointsMm.length).toBeLessThan(15);
  });
});
