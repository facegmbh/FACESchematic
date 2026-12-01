import { describe, it, expect } from "vitest";
import {
  defaultListeningArea,
  insertVertex,
  listeningAreaStats,
  movePolygon,
  moveVertex,
  nearestEdge,
  removeVertex,
} from "../listeningAreas";
import { datasheetAcoustics, type SpeakerPlacement } from "../speakerSpl";

const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];

describe("editing an area's outline", () => {
  it("moves the whole area", () => {
    expect(movePolygon(square, { x: 5, y: -2 })).toEqual([{ x: 5, y: -2 }, { x: 105, y: -2 }, { x: 105, y: 58 }, { x: 5, y: 58 }]);
    expect(square[0]).toEqual({ x: 0, y: 0 }); // the original is left alone
  });

  it("moves one corner", () => {
    expect(moveVertex(square, 2, { x: 120, y: 80 })[2]).toEqual({ x: 120, y: 80 });
    expect(moveVertex(square, 2, { x: 120, y: 80 })[1]).toEqual({ x: 100, y: 0 });
    expect(moveVertex(square, 9, { x: 1, y: 1 })).toEqual(square);
  });

  it("finds the edge nearest to a point, and the point on it", () => {
    // Just below the top edge, a third along.
    expect(nearestEdge(square, { x: 33, y: 4 })).toEqual({ index: 0, pointMm: { x: 33, y: 0 }, distanceMm: 4 });
    // Left of the closing edge (last corner back to the first).
    expect(nearestEdge(square, { x: -3, y: 30 })).toEqual({ index: 3, pointMm: { x: 0, y: 30 }, distanceMm: 3 });
    // Past a corner the nearest point is the corner itself.
    expect(nearestEdge(square, { x: 110, y: -10 })!.pointMm).toEqual({ x: 100, y: 0 });
    expect(nearestEdge([], { x: 0, y: 0 })).toBeNull();
  });

  it("puts a new corner into an edge", () => {
    const five = insertVertex(square, 0, { x: 50, y: -10 });
    expect(five).toHaveLength(5);
    expect(five[1]).toEqual({ x: 50, y: -10 });
    expect(five[2]).toEqual({ x: 100, y: 0 });
    // Into the closing edge: after the last corner.
    expect(insertVertex(square, 3, { x: -10, y: 30 })[4]).toEqual({ x: -10, y: 30 });
  });

  it("takes a corner out, but never the third-last", () => {
    expect(removeVertex(square, 1)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }]);
    const triangle = removeVertex(square, 1);
    expect(removeVertex(triangle, 0)).toEqual(triangle);
  });
});

describe("defaultListeningArea", () => {
  const sheet = { x: 10, y: 10, w: 400, h: 277 };

  it("spans the loudspeakers with a metre around them", () => {
    // 1:100 — a metre is 10 mm on the sheet.
    const area = defaultListeningArea([{ x: 100, y: 80 }, { x: 200, y: 140 }], sheet, 100);
    expect(area).toEqual([{ x: 90, y: 70 }, { x: 210, y: 70 }, { x: 210, y: 150 }, { x: 90, y: 150 }]);
  });

  it("gives a single loudspeaker a room around it", () => {
    // 3 m each way: enough to be an area, small enough to be on the sheet.
    const area = defaultListeningArea([{ x: 100, y: 80 }], sheet, 100);
    expect(area).toEqual([{ x: 70, y: 50 }, { x: 130, y: 50 }, { x: 130, y: 110 }, { x: 70, y: 110 }]);
  });

  it("stays on the sheet", () => {
    const area = defaultListeningArea([{ x: 12, y: 12 }, { x: 405, y: 280 }], sheet, 100);
    expect(area[0]).toEqual({ x: 10, y: 10 });
    expect(area[2]).toEqual({ x: 410, y: 287 });
  });

  it("takes the middle of the sheet when the plan has no loudspeakers yet", () => {
    const area = defaultListeningArea([], sheet, 100);
    expect(area[0]).toEqual({ x: 110, y: 79.25 });
    expect(area[2]).toEqual({ x: 310, y: 217.75 });
  });
});

describe("listeningAreaStats", () => {
  const acoustics = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 180 });
  const ceiling = (x: number, y: number): SpeakerPlacement => ({
    positionMm: { x, y }, mountHeightM: 3, aim: "down", rotationDeg: 0, tiltDeg: 0, voltageV: 2.83, acoustics,
  });
  const opts = { scaleDenominator: 100, earHeightM: 1.2 };
  // 4 × 4 m around a loudspeaker at (100, 100).
  const around = [{ x: 80, y: 80 }, { x: 120, y: 80 }, { x: 120, y: 120 }, { x: 80, y: 120 }];

  it("gives the figures of the map inside the area", () => {
    const stats = listeningAreaStats([ceiling(100, 100)], around, 1000, opts)!;
    // Straight below: 90 − 10 − 20·log(1.8) = 74.9 dB, the loudest spot.
    expect(stats.maxDb).toBeCloseTo(74.9, 1);
    expect(stats.minDb).toBeLessThan(stats.maxDb - 3);
    expect(stats.meanDb).toBeGreaterThan(stats.minDb);
    expect(stats.meanDb).toBeLessThan(stats.maxDb);
    expect(stats.spreadDb).toBeCloseTo(stats.maxDb - stats.minDb, 6);
    expect(stats.within3DbFraction).toBeGreaterThan(0);
    expect(stats.within3DbFraction).toBeLessThanOrEqual(1);
  });

  it("samples a small area as finely as a large one", () => {
    const small = [{ x: 98, y: 98 }, { x: 102, y: 98 }, { x: 102, y: 102 }, { x: 98, y: 102 }]; // 40 × 40 cm
    const large = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 280 }, { x: 0, y: 280 }];
    const a = listeningAreaStats([ceiling(100, 100)], small, 1000, opts)!;
    const b = listeningAreaStats([ceiling(100, 100)], large, 1000, opts)!;
    expect(a.samples).toBeGreaterThan(300);
    expect(b.samples).toBeGreaterThan(300);
    expect(b.samples).toBeLessThan(6000);
  });

  it("gets more even with a second loudspeaker", () => {
    const wide = [{ x: 80, y: 80 }, { x: 180, y: 80 }, { x: 180, y: 120 }, { x: 80, y: 120 }];
    const one = listeningAreaStats([ceiling(100, 100)], wide, 1000, opts)!;
    const two = listeningAreaStats([ceiling(100, 100), ceiling(160, 100)], wide, 1000, opts)!;
    expect(two.spreadDb).toBeLessThan(one.spreadDb);
    expect(two.minDb).toBeGreaterThan(one.minDb);
  });

  it("has nothing for an outline that is no area, or without loudspeakers", () => {
    expect(listeningAreaStats([ceiling(100, 100)], around.slice(0, 2), 1000, opts)).toBeNull();
    expect(listeningAreaStats([], around, 1000, opts)).toBeNull();
  });
});
