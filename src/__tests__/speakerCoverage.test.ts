import { describe, it, expect } from "vitest";
import { coverageOutlineMm, halfAngleDeg, speakerCoverage } from "../speakerCoverage";
import { SPEAKER_BANDS_HZ, type FloorplanWall, type SpeakerAcousticSpec } from "../types";
import type { SpeakerPlacement } from "../speakerSpl";

/** 6 dB down `rightDeg` to the right and `leftDeg` to the left of the axis, falling evenly. */
function horn(rightDeg: number, leftDeg = rightDeg): SpeakerAcousticSpec {
  const cut = Array.from({ length: 72 }, (_, i) => (i * 5 <= 180 ? (-6 * i * 5) / rightDeg : (-6 * (360 - i * 5)) / leftDeg));
  return { sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90), polarH: SPEAKER_BANDS_HZ.map(() => cut), polarV: SPEAKER_BANDS_HZ.map(() => cut), source: "gll" };
}
const box = (over: Partial<SpeakerPlacement>): SpeakerPlacement => ({
  positionMm: { x: 100, y: 100 }, mountHeightM: 3, aim: "horizontal", rotationDeg: 0, tiltDeg: 0, voltageV: 10, acoustics: horn(45), ...over,
});
/** 1:100 — a millimetre on the sheet is 0.1 m. */
const M_PER_MM = 0.1;

describe("loudspeaker coverage cone", () => {
  it("reads the half angle off the directivity, each side on its own", () => {
    expect(halfAngleDeg(horn(45), 0)).toBe(45);
    expect(halfAngleDeg(horn(30, 60), 0)).toBe(30);
    expect(halfAngleDeg(horn(30, 60), 180)).toBe(60);
    // Never 6 dB down: all round.
    expect(halfAngleDeg(horn(1e6), 0)).toBe(180);
  });

  it("gives a box the wedge of its horizontal angle, turned with it", () => {
    const shape = speakerCoverage(box({ rotationDeg: 90, acoustics: horn(30, 60) }), 1.2, M_PER_MM);
    expect(shape).toMatchObject({ kind: "wedge", fromDeg: 30, toDeg: 120 });
    // Not tilted: the axis never meets the listening plane, so the default reach of 8 m.
    expect(shape && shape.kind === "wedge" && shape.radiusMm).toBeCloseTo(80, 6);
  });

  it("draws a tilted box as far as its axis reaches the listening plane", () => {
    // 1.8 m above the ears, 45° down: 1.8 m out.
    const near = speakerCoverage(box({ tiltDeg: 45 }), 1.2, M_PER_MM);
    expect(near && near.kind === "wedge" && near.radiusMm).toBeCloseTo(20, 6); // not under 2 m
    const far = speakerCoverage(box({ tiltDeg: 10 }), 1.2, M_PER_MM);
    expect(far && far.kind === "wedge" && far.radiusMm).toBeCloseTo(1.8 / Math.tan((10 * Math.PI) / 180) / M_PER_MM, 6);
  });

  it("gives a ceiling loudspeaker the circle it covers at ear height", () => {
    // 6 dB down 45° off the axis: the cone alone, h·tan 45° — not the longer way on top.
    const shape = speakerCoverage(box({ aim: "down" }), 1.2, M_PER_MM);
    expect(shape?.kind).toBe("footprint");
    const pts = coverageOutlineMm(shape!);
    expect(pts).toHaveLength(72);
    for (const p of pts) expect(Math.hypot(p.x - 100, p.y - 100)).toBeCloseTo(1.8 / M_PER_MM, 6);
    // At the listeners' ears or below there is nothing to draw.
    expect(speakerCoverage(box({ aim: "down", mountHeightM: 1.2 }), 1.2, M_PER_MM)).toBeNull();
  });

  it("puts the fan out in the room for a loudspeaker that throws sideways from the ceiling", () => {
    // Like an EdgeMax: loudest 55° off the axis towards the top of the cabinet, little
    // straight down and nothing behind. The symbol points down the sheet (heading 90°).
    const lobe = Array.from({ length: 72 }, (_, i) => { const a = i * 5; return a <= 180 ? 21 - ((a - 55) / 12) ** 2 : -30; });
    const side = Array.from({ length: 72 }, (_, i) => -Math.min(i * 5, 360 - i * 5) / 3);
    const acoustics: SpeakerAcousticSpec = { sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90), polarH: SPEAKER_BANDS_HZ.map(() => side), polarV: SPEAKER_BANDS_HZ.map(() => lobe.map((v) => v - lobe[0])), source: "gll" };
    const pts = coverageOutlineMm(speakerCoverage(box({ aim: "down", rotationDeg: 90, acoustics }), 1.2, M_PER_MM)!);
    const ys = pts.map((p) => p.y);
    // Well out in front of the loudspeaker — metres, not the circle under it…
    expect(Math.max(...ys)).toBeGreaterThan(100 + 20);
    // …and next to nothing behind it.
    expect(Math.min(...ys)).toBeGreaterThan(100 - 2);
    // At the wall it hangs on, the fan ends: nothing behind the wall line at all, and a
    // side wall 1 m away cuts it off there.
    const walls = [
      { id: "w", pointsMm: [{ x: 0, y: 100 }, { x: 200, y: 100 }] },
      { id: "s", pointsMm: [{ x: 110, y: 90 }, { x: 110, y: 300 }] },
    ] as FloorplanWall[];
    const cut = coverageOutlineMm(speakerCoverage(box({ aim: "down", rotationDeg: 90, acoustics }), 1.2, M_PER_MM, walls)!);
    expect(Math.min(...cut.map((p) => p.y))).toBeGreaterThanOrEqual(100 - 1e-6);
    expect(Math.max(...cut.map((p) => p.x))).toBeLessThanOrEqual(110 + 1e-6);
    expect(Math.max(...cut.map((p) => p.y))).toBeGreaterThan(100 + 20);
  });

  it("outlines a wedge from its apex and hands a footprint on as it is", () => {
    const wedge = coverageOutlineMm({ kind: "wedge", apexMm: { x: 0, y: 0 }, fromDeg: -45, toDeg: 45, radiusMm: 10 });
    expect(wedge[0]).toEqual({ x: 0, y: 0 });
    expect(wedge[1].x).toBeCloseTo(10 * Math.SQRT1_2, 6);
    expect(wedge[1].y).toBeCloseTo(-10 * Math.SQRT1_2, 6);
    expect(wedge[wedge.length - 1].y).toBeCloseTo(10 * Math.SQRT1_2, 6);
    const patch = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }];
    expect(coverageOutlineMm({ kind: "footprint", pointsMm: patch })).toBe(patch);
  });
});
