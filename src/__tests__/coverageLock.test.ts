import { describe, it, expect } from "vitest";
import { coverageLabelOnSheet, coverageOnSheet, coverageWallStops, fixedCoverageFields, fixedDetectionOf, fixesRange, matchesDetection } from "../coverageLock";
import { coveragePointsOnSheet, lensCoverageFor } from "../floorplan";
import type { DeviceData, DeviceTemplate, FloorplanCoverage, FloorplanSymbol, FloorplanWall, SchematicNode } from "../types";

const pir = { id: "tpl-pir", detection: { shape: "sector", rangeM: 12, apertureDeg: 90 } } as unknown as DeviceTemplate;
const node = (id: string, templateId?: string): SchematicNode =>
  ({ id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType: "motion-detector", templateId, ports: [] } as DeviceData } as SchematicNode);
const symbols = [
  { id: "s-pir", deviceNodeId: "n-pir" },
  { id: "s-free", deviceNodeId: "n-free" },
  { id: "s-loose" },
] as FloorplanSymbol[];
const nodes = [node("n-pir", "tpl-pir"), node("n-free")];

describe("what a device fixes about its coverage", () => {
  it("holds an area on a detector to its model's figures", () => {
    expect(fixedDetectionOf({ symbolId: "s-pir" }, { symbols }, nodes, [pir])).toEqual(pir.detection);
  });

  it("leaves every other area free", () => {
    expect(fixedDetectionOf({}, { symbols }, nodes, [pir])).toBeUndefined();
    expect(fixedDetectionOf({ symbolId: "s-free" }, { symbols }, nodes, [pir])).toBeUndefined();
    expect(fixedDetectionOf({ symbolId: "s-loose" }, { symbols }, nodes, [pir])).toBeUndefined();
    expect(fixedDetectionOf({ symbolId: "gone" }, { symbols }, nodes, [pir])).toBeUndefined();
  });

  it("holds a wedge on a box loudspeaker to the loudspeaker's own angle", () => {
    // 6 dB down 40° to the right and 50° to the left at every frequency.
    const cut = Array.from({ length: 72 }, (_, i) => (i * 5 <= 180 ? (-6 * i * 5) / 40 : (-6 * (360 - i * 5)) / 50));
    const acoustics = { sensitivityDb: Array(9).fill(90), polarH: Array(9).fill(cut), polarV: Array(9).fill(cut), source: "gll" } as never;
    const box = () => ({ isSpeaker: true, acoustics, planSymbol: { shape: "square" as const } });
    expect(fixedDetectionOf({ symbolId: "s-free" }, { symbols }, nodes, [], box)).toMatchObject({ shape: "sector", apertureDeg: 90 });
    // Aimed at the floor there is no wedge on the sheet to hold.
    const ceiling = () => ({ isSpeaker: true, acoustics, planSymbol: { shape: "circle" as const, footprint: "height" as const } });
    expect(fixedDetectionOf({ symbolId: "s-free" }, { symbols }, nodes, [], ceiling)).toBeUndefined();
    // Without data nothing is known, so nothing is held.
    expect(fixedDetectionOf({ symbolId: "s-free" }, { symbols }, nodes, [], () => ({ isSpeaker: true }))).toBeUndefined();
  });

  it("tells a typed angle from the maker's and puts the maker's back", () => {
    const spec = pir.detection!;
    expect(matchesDetection({ shape: "sector", apertureDeg: 90, rangeM: 12 }, spec)).toBe(true);
    expect(matchesDetection({ shape: "sector", apertureDeg: 60, rangeM: 12 }, spec)).toBe(false);
    expect(matchesDetection({ shape: "circle" }, spec)).toBe(false);
    expect(fixedCoverageFields(spec)).toEqual({ shape: "sector", apertureDeg: 90, widthM: undefined, rangeM: 12 });
    expect(fixedCoverageFields({ shape: "rect", rangeM: 25, widthM: 2 })).toEqual({ shape: "rect", apertureDeg: undefined, widthM: 2, rangeM: 25 });
    expect(matchesDetection({ shape: "rect", widthM: 3 }, { shape: "rect", rangeM: 25, widthM: 2 })).toBe(false);
  });

  it("holds a detector's reach as well, but not a loudspeaker's", () => {
    const spec = pir.detection!;
    expect(fixesRange(spec)).toBe(true);
    expect(matchesDetection({ shape: "sector", apertureDeg: 90, rangeM: 12 }, spec)).toBe(true);
    expect(matchesDetection({ shape: "sector", apertureDeg: 90, rangeM: 6 }, spec)).toBe(false);
    expect(fixesRange({ shape: "sector", rangeM: 0, apertureDeg: 90 })).toBe(false);
    expect(fixesRange(undefined)).toBe(false);
  });
});

const lensCam = { id: "tpl-cam", cameraLens: { hfovDeg: 105, megapixels: 4.67, aspectRatio: 16 / 9 } } as unknown as DeviceTemplate;
const camNode = (id: string, templateId?: string): SchematicNode =>
  ({ id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType: "ip-camera", templateId, ports: [] } as DeviceData } as SchematicNode);

describe("a camera with a fixed lens", () => {
  const camSymbols = [{ id: "s-cam", deviceNodeId: "n-cam" }, { id: "s-zoom", deviceNodeId: "n-zoom" }] as FloorplanSymbol[];
  const camNodes = [camNode("n-cam", "tpl-cam"), camNode("n-zoom")];

  it("holds angle and sensor, leaves the purpose and the zoom camera free", () => {
    const fixed = fixedDetectionOf({ symbolId: "s-cam" }, { symbols: camSymbols }, camNodes, [lensCam])!;
    expect(fixed).toMatchObject({ shape: "sector", apertureDeg: 105, lens: lensCam.cameraLens });
    expect(fixesRange(fixed)).toBe(false);
    expect(fixedDetectionOf({ symbolId: "s-zoom" }, { symbols: camSymbols }, camNodes, [lensCam])).toBeUndefined();

    const start = lensCoverageFor(lensCam.cameraLens!);
    expect(matchesDetection(start, fixed)).toBe(true);
    expect(matchesDetection({ ...start, optics: { ...start.optics!, dori: "identify" } }, fixed)).toBe(true);
    expect(matchesDetection({ ...start, optics: { ...start.optics!, megapixels: 8 } }, fixed)).toBe(false);
    expect(matchesDetection({ ...start, apertureDeg: 60 }, fixed)).toBe(false);
    expect(matchesDetection({ ...start, optics: undefined }, fixed)).toBe(false);
    // "Manufacturer's value" keeps the purpose the planner picked.
    expect(fixedCoverageFields(fixed, { optics: { megapixels: 8, dori: "identify" } })).toMatchObject({
      apertureDeg: 105,
      optics: { megapixels: 4.67, aspectRatio: 16 / 9, dori: "identify" },
    });
  });
});

describe("areas end at the wall in front of them", () => {
  // 1:100 — 1 paper mm is 0.1 m. A PIR at (0, 0) looking right, a wall 50 mm (5 m) away.
  const wall = (material: FloorplanWall["material"]): FloorplanWall => ({ id: "w", material, thicknessMm: 100, pointsMm: [{ x: 50, y: -200 }, { x: 50, y: 200 }] });
  const page = (walls: FloorplanWall[]) => ({ symbols: [{ id: "s-pir", deviceNodeId: "n-pir", positionMm: { x: 0, y: 0 } }, { id: "s-cam", deviceNodeId: "n-cam", positionMm: { x: 0, y: 0 } }, { id: "s-ap", deviceNodeId: "n-ap", positionMm: { x: 0, y: 0 } }] as FloorplanSymbol[], walls, scaleDenominator: 100, groups: [], symbolSizeMm: 0 });
  const allNodes = [node("n-pir", "tpl-pir"), camNode("n-cam", "tpl-cam"), { ...node("n-ap"), data: { label: "ap", deviceType: "access-point", ports: [] } } as SchematicNode];
  const pirArea: FloorplanCoverage = { id: "c", symbolId: "s-pir", shape: "sector", positionMm: { x: 0, y: 0 }, rangeM: 12, apertureDeg: 90 };

  it("knows which devices stop at walls, and that a camera sees through glass", () => {
    const stops = coverageWallStops(page([wall("concrete")]), allNodes, [pir, lensCam]);
    expect(stops.has("s-pir")).toBe(true);
    expect(stops.has("s-cam")).toBe(true);
    expect(stops.has("s-ap")).toBe(false);
    const glass = coverageWallStops(page([wall("glass")]), allNodes, [pir, lensCam]);
    expect(glass.get("s-pir")).toHaveLength(1);
    expect(glass.has("s-cam")).toBe(false);
    expect(coverageWallStops(page([{ ...wall("concrete"), hidden: true }]), allNodes, [pir]).size).toBe(0);
  });

  it("cuts the drawn area at the wall and keeps the caption in the room", () => {
    const p = page([wall("concrete")]);
    const whole = coveragePointsOnSheet(pirArea, p);
    expect(Math.max(...whole.map((q) => q.x))).toBeCloseTo(120, 0);
    const cut = coverageOnSheet(pirArea, p, p.walls);
    expect(Math.max(...cut.map((q) => q.x))).toBeLessThanOrEqual(50 + 1e-6);
    expect(Math.max(...cut.map((q) => q.x))).toBeGreaterThan(49);
    const label = coverageLabelOnSheet(pirArea, p, p.walls);
    expect(label.x).toBeLessThan(50);
    expect(label.x).toBeGreaterThan(45);
    // Nothing in the way: drawn whole, caption past the far edge as before.
    expect(coverageOnSheet(pirArea, p, undefined)).toEqual(whole);
    expect(coverageLabelOnSheet(pirArea, p, []).x).toBeCloseTo(122, 0);
  });
});
