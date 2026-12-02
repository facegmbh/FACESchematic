import { describe, it, expect } from "vitest";
import { fixedCoverageFields, fixedDetectionOf, matchesDetection } from "../coverageLock";
import type { DeviceData, DeviceTemplate, FloorplanSymbol, SchematicNode } from "../types";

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
    expect(matchesDetection({ shape: "sector", apertureDeg: 90 }, spec)).toBe(true);
    expect(matchesDetection({ shape: "sector", apertureDeg: 60 }, spec)).toBe(false);
    expect(matchesDetection({ shape: "circle" }, spec)).toBe(false);
    expect(fixedCoverageFields(spec)).toEqual({ shape: "sector", apertureDeg: 90, widthM: undefined });
    expect(fixedCoverageFields({ shape: "rect", rangeM: 25, widthM: 2 })).toEqual({ shape: "rect", apertureDeg: undefined, widthM: 2 });
    expect(matchesDetection({ shape: "rect", widthM: 3 }, { shape: "rect", rangeM: 25, widthM: 2 })).toBe(false);
  });
});
