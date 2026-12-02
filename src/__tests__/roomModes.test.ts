import { describe, it, expect } from "vitest";
import { axialModesHz, modalField, roomAround, schroederHz, type ShoeboxRoom } from "../roomModes";
import type { FloorplanWall } from "../types";

const C = 343.2;
const room: ShoeboxRoom = { xMm: 0, yMm: 0, lxM: 7, lyM: 5, lzM: 3 };
const src = (xM: number, yM: number, zM: number, more: Partial<{ sign: number; delayS: number; amp: number }> = {}) => ({ xM, yM, zM, amp: 1, sign: 1, delayS: 0, ...more });
const db = (e: number) => 10 * Math.log10(e);

describe("room modes", () => {
  it("finds the room around a point from the walls beside it", () => {
    // 1:50 — 20 paper mm per metre. A room of 7 m × 5 m with its corner at (10, 10).
    const wall = (pts: [number, number][]): FloorplanWall => ({ id: "w", material: "concrete", thicknessMm: 240, pointsMm: pts.map(([x, y]) => ({ x, y })) }) as FloorplanWall;
    const walls = [wall([[10, 10], [150, 10], [150, 110], [10, 110], [10, 10]])];
    const found = roomAround({ x: 40, y: 30 }, walls, 0.05, 3)!;
    expect(found.xMm).toBe(10);
    expect(found.yMm).toBe(10);
    expect(found.lxM).toBeCloseTo(7, 6);
    expect(found.lyM).toBeCloseTo(5, 6);
    expect(found.lzM).toBe(3);
    // A side without a wall is no room; neither is one without a ceiling height.
    expect(roomAround({ x: 40, y: 30 }, [wall([[10, 10], [150, 10]])], 0.05, 3)).toBeNull();
    expect(roomAround({ x: 40, y: 30 }, walls, 0.05, undefined)).toBeNull();
  });

  it("lists the axial modes from the room's size", () => {
    const modes = axialModesHz(room, C, 60);
    expect(modes[0]).toMatchObject({ axis: "x", order: 1 });
    expect(modes[0].hz).toBeCloseTo(C / 14, 6);
    expect(modes.map((m) => `${m.axis}${m.order}`)).toEqual(["x1", "y1", "x2", "z1"]);
    expect(schroederHz(1, 250)).toBeCloseTo(126.5, 1);
  });

  it("agrees with the reverberant level of the same room where the modes overlap", () => {
    // Sabine: the reverberant energy is 16π / A of the free-field energy at 1 m.
    const rt60 = 0.6;
    const expected = db((16 * Math.PI) / ((0.161 * 105) / rt60));
    // Averaged over where the loudspeaker stands and where the listener sits, both away
    // from the faces.
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const somewhere = (): [number, number, number] => [1 + rnd() * 5, 1 + rnd() * 3, 0.8 + rnd() * 1.4];
    let sum = 0, n = 0;
    for (let s = 0; s < 6; s++) {
      const field = modalField(room, [src(...somewhere())], 180, 250, C, rt60)!;
      for (let i = 0; i < 300; i++) { sum += field(...somewhere()); n++; }
    }
    expect(Math.abs(db(sum / n) - expected)).toBeLessThan(1);
  });

  it("puts a hole in the middle of the room at its first resonance", () => {
    // 24.5 Hz between the short walls 7 m apart: pressure at the walls, none half way.
    const field = modalField(room, [src(0.2, 0.2, 0.1)], 23, 26, C, 1)!;
    expect(db(field(6.8, 2.5, 1.2)) - db(field(3.5, 2.5, 1.2))).toBeGreaterThan(12);
  });

  it("drives the room harder from a corner than from the middle", () => {
    const seat: [number, number, number] = [5.5, 3.6, 1.2];
    const corner = modalField(room, [src(0.2, 0.2, 0.1)], 44, 88, C, 0.8)!(...seat);
    const middle = modalField(room, [src(3.5, 2.5, 1.5)], 44, 88, C, 0.8)!(...seat);
    expect(db(corner) - db(middle)).toBeGreaterThan(6);
  });

  it("takes polarity and delay into the sum", () => {
    const at: [number, number, number] = [5, 3, 1.2];
    const one = modalField(room, [src(0.3, 0.3, 0.1)], 44, 88, C, 0.8)!(...at);
    const two = modalField(room, [src(0.3, 0.3, 0.1), src(0.3, 0.3, 0.1)], 44, 88, C, 0.8)!(...at);
    const against = modalField(room, [src(0.3, 0.3, 0.1), src(0.3, 0.3, 0.1, { sign: -1 })], 44, 88, C, 0.8)!(...at);
    const delayed = modalField(room, [src(0.3, 0.3, 0.1), src(0.3, 0.3, 0.1, { delayS: 0.008 })], 44, 88, C, 0.8)!(...at);
    expect(db(two) - db(one)).toBeCloseTo(6.02, 1);
    expect(against).toBeLessThan(one * 1e-6);
    expect(delayed).toBeLessThan(two);
  });

  it("is silent outside the room and gives up on a hall", () => {
    const field = modalField(room, [src(1, 1, 1)], 44, 88, C, 1)!;
    expect(field(7.5, 2, 1)).toBe(0);
    expect(modalField({ ...room, lxM: 60, lyM: 40, lzM: 12 }, [src(1, 1, 1)], 88, 177, C, 2)).toBeNull();
  });
});
