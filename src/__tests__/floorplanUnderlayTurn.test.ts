import { describe, it, expect } from "vitest";
import {
  computeCalibration,
  fillSheetPlacement,
  formatTurnDeg,
  normalizeTurnDeg,
  rescaleUnderlayForScale,
  sheetSizeMm,
  straightenTurnDeg,
  turnedUnderlayBoundsMm,
  underlayPointToSheet,
} from "../floorplan";
import type { FloorplanUnderlay } from "../types";

/** Turning the floorplan underlay: a scan is rarely square, and a plan sometimes comes in
 *  on its side. The drawing turns about its middle, the way the sheet shows it. */

const underlay = (over: Partial<FloorplanUnderlay> = {}): FloorplanUnderlay => ({
  src: "data:image/png;base64,",
  kind: "image",
  naturalWidthPx: 1000,
  naturalHeightPx: 500,
  positionMm: { x: 0, y: 0 },
  sizeMm: { w: 100, h: 50 },
  ...over,
});

const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe("normalizeTurnDeg", () => {
  it("brings any angle into (-180, 180]", () => {
    expect(normalizeTurnDeg(270)).toBe(-90);
    expect(normalizeTurnDeg(-180)).toBe(180);
    expect(normalizeTurnDeg(450)).toBe(90);
    expect(normalizeTurnDeg(-0)).toBe(0);
    expect(Object.is(normalizeTurnDeg(-360), 0)).toBe(true);
  });

  it("rounds to a hundredth so repeated turns do not drift", () => {
    expect(normalizeTurnDeg(89.999999)).toBe(90);
    expect(normalizeTurnDeg(1.23456)).toBe(1.23);
  });

  it("treats garbage as no turn", () => {
    expect(normalizeTurnDeg(Number.NaN)).toBe(0);
    expect(normalizeTurnDeg(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("formatTurnDeg", () => {
  it("writes a decimal comma in German", () => {
    expect(formatTurnDeg(-2.5, "de")).toBe("-2,5");
    expect(formatTurnDeg(-2.5, "en")).toBe("-2.5");
    expect(formatTurnDeg(90, "de")).toBe("90");
  });
});

describe("underlayPointToSheet", () => {
  it("is plain placement when the plan is not turned", () => {
    close(underlayPointToSheet(underlay({ positionMm: { x: 10, y: 20 } }), { x: 5, y: 7 }), { x: 15, y: 27 });
  });

  it("turns about the middle, clockwise on the sheet", () => {
    const u = underlay({ rotationDeg: 90 });
    // Middle stays where it is.
    close(underlayPointToSheet(u, { x: 50, y: 25 }), { x: 50, y: 25 });
    // A quarter turn clockwise brings the drawing's top-left corner to the top right.
    close(underlayPointToSheet(u, { x: 0, y: 0 }), { x: 75, y: -25 });
    close(underlayPointToSheet(u, { x: 100, y: 50 }), { x: 25, y: 75 });
  });
});

describe("turnedUnderlayBoundsMm", () => {
  it("swaps width and height at a quarter turn, about the same middle", () => {
    const box = turnedUnderlayBoundsMm(underlay({ rotationDeg: -90 }));
    close(box.positionMm, { x: 25, y: -25 });
    expect(box.sizeMm.w).toBeCloseTo(50, 6);
    expect(box.sizeMm.h).toBeCloseTo(100, 6);
  });

  it("encloses every corner at an odd angle", () => {
    const u = underlay({ positionMm: { x: 30, y: 40 }, rotationDeg: 7 });
    const box = turnedUnderlayBoundsMm(u);
    for (const corner of [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]) {
      const p = underlayPointToSheet(u, corner);
      expect(p.x).toBeGreaterThanOrEqual(box.positionMm.x - 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(box.positionMm.y - 1e-9);
      expect(p.x).toBeLessThanOrEqual(box.positionMm.x + box.sizeMm.w + 1e-9);
      expect(p.y).toBeLessThanOrEqual(box.positionMm.y + box.sizeMm.h + 1e-9);
    }
  });
});

describe("straightenTurnDeg", () => {
  it("levels a line that is a few degrees off horizontal", () => {
    const rad = (3 * Math.PI) / 180;
    expect(straightenTurnDeg({ x: 0, y: 0 }, { x: 100 * Math.cos(rad), y: 100 * Math.sin(rad) })).toBeCloseTo(-3, 2);
  });

  it("plumbs a line that is nearer vertical, whichever way it was clicked", () => {
    const rad = (88 * Math.PI) / 180;
    const down = { x: 100 * Math.cos(rad), y: 100 * Math.sin(rad) };
    expect(straightenTurnDeg({ x: 0, y: 0 }, down)).toBeCloseTo(2, 2);
    expect(straightenTurnDeg(down, { x: 0, y: 0 })).toBeCloseTo(2, 2);
  });

  it("leaves a straight line and a double click alone", () => {
    expect(straightenTurnDeg({ x: 0, y: 0 }, { x: 50, y: 0 })).toBe(0);
    expect(straightenTurnDeg({ x: 0, y: 0 }, { x: 0, y: -50 })).toBe(0);
    expect(straightenTurnDeg({ x: 4, y: 4 }, { x: 4, y: 4 })).toBe(0);
  });

  it("makes the clicked line straight once applied", () => {
    const u = underlay({ rotationDeg: 0 });
    const a = { x: 10, y: 10 }, b = { x: 90, y: 14 };
    const turned = { ...u, rotationDeg: normalizeTurnDeg(straightenTurnDeg(a, b)) };
    // The same two drawing points, after the turn, lie level.
    const pa = underlayPointToSheet(turned, a), pb = underlayPointToSheet(turned, b);
    expect(pa.y - pb.y).toBeCloseTo(0, 1);
  });
});

describe("calibrating a turned plan", () => {
  it("scales about the picked points without disturbing the turn", () => {
    const u = underlay({ positionMm: { x: 20, y: 30 }, rotationDeg: 12 });
    const pickA = { x: 40, y: 40 }, pickB = { x: 80, y: 50 };
    const realMm = 5000;
    const cal = computeCalibration(u, pickA, pickB, realMm, 50)!;
    const after = { ...u, positionMm: cal.positionMm, sizeMm: cal.sizeMm };
    // Any point of the drawing moves straight away from the picks' midpoint by the factor.
    const mid = { x: 60, y: 45 };
    for (const local of [{ x: 0, y: 0 }, { x: 33, y: 17 }, { x: 100, y: 50 }]) {
      const before = underlayPointToSheet(u, local);
      const now = underlayPointToSheet(after, { x: local.x * cal.factor, y: local.y * cal.factor });
      close(now, { x: mid.x + (before.x - mid.x) * cal.factor, y: mid.y + (before.y - mid.y) * cal.factor });
    }
  });
});

describe("rescaleUnderlayForScale", () => {
  it("keeps the turned plan's top-left corner where it lies on the sheet", () => {
    const u = underlay({ positionMm: { x: 20, y: 30 }, rotationDeg: 30 });
    const corner = underlayPointToSheet(u, { x: 0, y: 0 });
    const next = rescaleUnderlayForScale(u, 50, 100);
    expect(next.sizeMm.w).toBeCloseTo(50, 6);
    close(underlayPointToSheet({ ...u, ...next }, { x: 0, y: 0 }), corner);
  });

  it("is unchanged for a plan that is not turned", () => {
    const u = underlay({ positionMm: { x: 20, y: 30 } });
    expect(rescaleUnderlayForScale(u, 50, 100).positionMm).toEqual({ x: 20, y: 30 });
  });
});

describe("fillSheetPlacement", () => {
  const page = { paperId: "iso-a3", orientation: "landscape" as const };

  it("fits a plan turned on its side by the box it covers", () => {
    const sheet = sheetSizeMm(page);
    const placed = fillSheetPlacement(page, { naturalWidthPx: 1000, naturalHeightPx: 500, rotationDeg: 90 });
    const box = turnedUnderlayBoundsMm({ ...placed, rotationDeg: 90 });
    // Standing upright, the plan is as tall as the sheet and centred.
    expect(box.sizeMm.h).toBeCloseTo(sheet.h, 6);
    expect(box.sizeMm.w).toBeLessThanOrEqual(sheet.w + 1e-9);
    expect(box.positionMm.y).toBeCloseTo(0, 6);
    expect(box.positionMm.x + box.sizeMm.w / 2).toBeCloseTo(sheet.w / 2, 6);
  });
});
