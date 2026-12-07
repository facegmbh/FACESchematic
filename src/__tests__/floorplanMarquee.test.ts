import { describe, expect, it } from "vitest";
import { symbolsInRect } from "../floorplan";

const page = {
  symbolSizeMm: 6,
  groups: [{ id: "g1" }, { id: "g2", hidden: true }],
  symbols: [
    { id: "a", groupId: "g1", positionMm: { x: 20, y: 20 } },
    { id: "b", groupId: "g1", positionMm: { x: 60, y: 20 } },
    { id: "c", groupId: "g2", positionMm: { x: 22, y: 22 } },
  ],
} as unknown as Parameters<typeof symbolsInRect>[2];

describe("symbolsInRect", () => {
  it("picks the symbols the rectangle covers, whichever way it was dragged", () => {
    expect(symbolsInRect({ x: 10, y: 10 }, { x: 30, y: 30 }, page)).toEqual(["a"]);
    expect(symbolsInRect({ x: 70, y: 30 }, { x: 10, y: 10 }, page)).toEqual(["a", "b"]);
  });

  it("counts a symbol the rectangle only touches at its edge", () => {
    expect(symbolsInRect({ x: 0, y: 0 }, { x: 17.5, y: 30 }, page)).toEqual(["a"]);
    expect(symbolsInRect({ x: 0, y: 0 }, { x: 16, y: 30 }, page)).toEqual([]);
  });

  it("leaves out symbols on a switched-off layer", () => {
    expect(symbolsInRect({ x: 0, y: 0 }, { x: 100, y: 100 }, page)).not.toContain("c");
  });
});
