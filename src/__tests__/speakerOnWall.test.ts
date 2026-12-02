import { describe, it, expect } from "vitest";
import { datasheetAcoustics, offTheWallMm, totalSplDb, type SpeakerPlacement } from "../speakerSpl";
import type { FloorplanWall } from "../types";

/** 1:100 — a millimetre on the sheet is 0.1 m. */
const M_PER_MM = 0.1;
const wall = (id: string, ...pts: [number, number][]): FloorplanWall => ({ id, pointsMm: pts.map(([x, y]) => ({ x, y })) } as FloorplanWall);

/** The top wall of a room as a plan imported from a PDF has it: in two runs that are not
 *  quite in line — the second lies two hundredths of a millimetre lower. */
const walls = [wall("w1", [100, 100], [160, 100]), wall("w2", [160, 100.02], [220, 100.02])];
const speaker = (x: number): SpeakerPlacement => ({
  // Drawn on the wall, facing into the room below it.
  positionMm: { x, y: 100.01 }, mountHeightM: 2.5, aim: "horizontal", rotationDeg: 90, tiltDeg: 0, voltageV: 10,
  acoustics: datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 }),
});
const opts = { scaleDenominator: 100, earHeightM: 1.2, walls };
const seat = { x: 160, y: 150 };

describe("a loudspeaker drawn on a wall", () => {
  it("was heard or not by which side of the line its symbol happened to lie on", () => {
    // What the report was: one step to the right, over the joint, and the room went silent.
    expect(Number.isFinite(totalSplDb([speaker(150)], seat, "A", opts))).toBe(true);
    expect(totalSplDb([speaker(170)], seat, "A", opts)).toBe(-Infinity);
  });

  it("sounds from in front of the wall, on the side it faces", () => {
    for (const x of [150, 170]) {
      const at = offTheWallMm(speaker(x), walls, M_PER_MM);
      expect(at.x).toBeCloseTo(x, 6);
      // 5 cm clear of the wall line under it.
      expect(at.y).toBeCloseTo((x < 160 ? 100 : 100.02) + 0.5, 6);
    }
  });

  it("gives the same level on both sides of the joint", () => {
    const level = (x: number) => {
      const sp = speaker(x);
      return totalSplDb([{ ...sp, positionMm: offTheWallMm(sp, walls, M_PER_MM) }], seat, "A", opts);
    };
    expect(Number.isFinite(level(150))).toBe(true);
    expect(Math.abs(level(150) - level(170))).toBeLessThan(0.5);
  });

  it("steps through a wall drawn as two lines", () => {
    const thick = [wall("back", [100, 99], [220, 99]), wall("front", [100, 101.4], [220, 101.4])];
    // The symbol sits between the two faces; the room is beyond the front one.
    expect(offTheWallMm(speaker(150), thick, M_PER_MM).y).toBeCloseTo(101.9, 6);
  });

  it("leaves alone what does not hang on a wall", () => {
    const free = { ...speaker(150), positionMm: { x: 150, y: 130 } };
    expect(offTheWallMm(free, walls, M_PER_MM)).toBe(free.positionMm);
    // Aimed at the floor: no side to choose.
    const ceiling = { ...speaker(150), aim: "down" as const };
    expect(offTheWallMm(ceiling, walls, M_PER_MM)).toBe(ceiling.positionMm);
    // Pointing along the wall: none either.
    const along = { ...speaker(150), rotationDeg: 0 };
    expect(offTheWallMm(along, walls, M_PER_MM)).toBe(along.positionMm);
    // Standing clear in front of it already.
    const clear = { ...speaker(150), positionMm: { x: 150, y: 102 } };
    expect(offTheWallMm(clear, walls, M_PER_MM)).toBe(clear.positionMm);
  });
});
