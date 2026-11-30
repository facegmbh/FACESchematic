/**
 * Picking a camera in the plan list shows only its area, for the moment.
 *
 * With twenty overlapping wedges on a car park, nobody can see what one camera covers.
 * The focus switches every other area off on screen; the plan itself is not touched.
 */
import { describe, it, expect } from "vitest";
import { coveragesOnScreen, activeCoverageFocus, symbolsWithCoverage } from "../floorplan";
import type { FloorplanCoverage, FloorplanPage } from "../types";

function area(id: string, extra: Partial<FloorplanCoverage> = {}): FloorplanCoverage {
  return { id, shape: "sector", positionMm: { x: 0, y: 0 }, rangeM: 10, apertureDeg: 90, ...extra };
}

function page(extra: Partial<FloorplanPage> = {}) {
  return {
    symbols: [
      { id: "k1", groupId: "cam", positionMm: { x: 10, y: 10 }, label: "K1" },
      { id: "k2", groupId: "cam", positionMm: { x: 50, y: 10 }, label: "K2" },
      { id: "bm1", groupId: "pir", positionMm: { x: 90, y: 10 }, label: "BM1" },
    ],
    groups: [
      { id: "cam", label: "Kameras" },
      { id: "pir", label: "Melder", hidden: true },
    ],
    coverages: [
      area("a1", { symbolId: "k1", groupId: "cam" }),
      area("a2", { symbolId: "k2", groupId: "cam" }),
      area("a3", { symbolId: "bm1", groupId: "pir" }),
      area("free"),
    ],
    ...extra,
  } as unknown as FloorplanPage;
}

const ids = (list: FloorplanCoverage[]) => list.map((c) => c.id);

describe("coveragesOnScreen", () => {
  it("draws every visible area when nothing is focused", () => {
    expect(ids(coveragesOnScreen(page()))).toEqual(["a1", "a2", "free"]);
    expect(ids(coveragesOnScreen(page(), []))).toEqual(["a1", "a2", "free"]);
  });

  it("keeps only the focused camera's areas — the free-standing one goes too", () => {
    expect(ids(coveragesOnScreen(page(), ["k1"]))).toEqual(["a1"]);
  });

  it("shows several focused devices side by side", () => {
    expect(ids(coveragesOnScreen(page(), ["k1", "k2"]))).toEqual(["a1", "a2"]);
  });

  it("shows a focused area even when its layer or the plan switches areas off", () => {
    expect(ids(coveragesOnScreen(page(), ["bm1"]))).toEqual(["a3"]);
    expect(ids(coveragesOnScreen(page({ hideCoverages: true }), ["k2"]))).toEqual(["a2"]);
    const own = page();
    own.coverages[0].hidden = true;
    expect(ids(coveragesOnScreen(own, ["k1"]))).toEqual(["a1"]);
  });

  it("falls back to the normal view once the focused symbol is gone", () => {
    expect(ids(coveragesOnScreen(page(), ["deleted"]))).toEqual(["a1", "a2", "free"]);
    expect(activeCoverageFocus(page(), ["deleted", "k2"])).toEqual(["k2"]);
  });

  it("still honours the plan-wide switch without a focus", () => {
    expect(coveragesOnScreen(page({ hideCoverages: true }))).toEqual([]);
  });
});

describe("symbolsWithCoverage", () => {
  it("lists only symbols on the page that carry an area", () => {
    const p = page();
    p.coverages.push(area("dangling", { symbolId: "gone" }));
    expect([...symbolsWithCoverage(p)].sort()).toEqual(["bm1", "k1", "k2"]);
  });
});
