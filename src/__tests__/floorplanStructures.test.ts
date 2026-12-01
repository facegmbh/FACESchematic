import { describe, it, expect } from "vitest";
import { structureStyle, buildLegendStructureRows, isStructureVisible, legendStructureDetail, legendShowsStructures, offsetPolyline, structureCaption, structureGeometry, structureLengthM, structureWidthMm, LEGEND_STRUCTURE_ROW_MM } from "../floorplanStructures";
import { legendHeightMm } from "../floorplan";
import type { FloorplanStructure } from "../types";

const truss = (over: Partial<FloorplanStructure> = {}): FloorplanStructure => ({
  id: "s1", kind: "truss", pointsMm: [{ x: 0, y: 0 }, { x: 240, y: 0 }], ...over,
});

describe("structures on the plan", () => {
  it("takes a truss's width from its type, a beam's from its own or the default", () => {
    expect(structureWidthMm(truss())).toBe(290); // F34 by default
    expect(structureWidthMm(truss({ trussType: "F44" }))).toBe(400);
    expect(structureWidthMm(truss({ trussType: "F23", widthMm: 250 }))).toBe(250);
    expect(structureWidthMm({ kind: "beam" })).toBe(240);
  });

  it("measures the run in metres on site and writes it the way a plan does", () => {
    // 240 mm on paper at 1:50 is 12 m.
    expect(structureLengthM(truss(), 50)).toBeCloseTo(12);
    expect(structureLengthM(truss({ pointsMm: [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 80 }] }), 50)).toBeCloseTo(7);
    expect(structureCaption(truss({ heightM: 4.5 }), 50, "Traverse")).toBe("Traverse F34 · 12,00 m · UK 4,50 m");
    expect(structureCaption({ ...truss(), kind: "beam", label: "HEB 300" }, 50, "Balken")).toBe("HEB 300 · Balken · 12,00 m");
  });

  it("switches off on its own or with its layer", () => {
    const groups = [{ id: "g1", hidden: true }, { id: "g2" }];
    expect(isStructureVisible({ groupId: "g1" }, groups)).toBe(false);
    expect(isStructureVisible({ groupId: "g2" }, groups)).toBe(true);
    expect(isStructureVisible({ hidden: true }, groups)).toBe(false);
    expect(isStructureVisible({ groupId: "gone" }, groups)).toBe(true);
  });

  it("offsets a run with mitred corners, so the edges meet", () => {
    const l = offsetPolyline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 1);
    // Going right then down: the left side is above, then to the right of the run.
    expect(l[0]).toEqual({ x: 0, y: -1 });
    expect(l[1].x).toBeCloseTo(11);
    expect(l[1].y).toBeCloseTo(-1);
    expect(l[2].x).toBeCloseTo(11);
  });

  it("draws a truss as two chords with one diagonal per bay, a beam dashed without lacing", () => {
    // 12 m F34 at 1:50: 5.8 mm wide on paper, so about 41 bays of ~5.8 mm.
    const g = structureGeometry(truss(), 50);
    expect(g.halfWidthMm).toBeCloseTo(2.9);
    expect(g.dashed).toBe(false);
    expect(g.lacing.length).toBe(Math.round(240 / 5.8));
    expect(g.caps).toHaveLength(2);
    // The diagonals alternate sides: each starts where the previous one ended.
    expect(g.lacing[1][0].y).toBeCloseTo(g.lacing[0][1].y);
    const beam = structureGeometry({ ...truss(), kind: "beam" }, 50);
    expect(beam.dashed).toBe(true);
    expect(beam.lacing).toHaveLength(0);
  });

  it("sets the caption above a horizontal run and turns it to read along a vertical one", () => {
    const g = structureGeometry(truss(), 50);
    expect(g.caption.angleDeg).toBe(0);
    expect(g.caption.at.y).toBeLessThan(0);
    const v = structureGeometry(truss({ pointsMm: [{ x: 0, y: 100 }, { x: 0, y: 0 }] }), 50);
    expect(Math.abs(v.caption.angleDeg)).toBe(90);
  });

  it("lists them in the legend, one row per truss type and one for beams, unless switched off", () => {
    // Asked for 01.12.2026: "Bauteile auch in der Legende anzeigen, optional".
    const page = {
      scaleDenominator: 50,
      groups: [{ id: "off", hidden: true }],
      legend: {} as never as { showStructures?: boolean },
      structures: [
        truss({ id: "a", trussType: "F44" }),
        truss({ id: "b" }), // F34, 12 m
        truss({ id: "c", pointsMm: [{ x: 0, y: 0 }, { x: 0, y: 120 }] }), // F34, 6 m
        { ...truss({ id: "d" }), kind: "beam" as const },
        truss({ id: "e", trussType: "F23", groupId: "off" }), // its layer is off: not listed
      ],
    };
    const rows = buildLegendStructureRows(page as never);
    expect(rows.map((r) => r.key)).toEqual(["truss:F34", "truss:F44", "beam"]);
    expect(rows[0].count).toBe(2);
    expect(rows[0].totalLengthM).toBeCloseTo(18);
    expect(legendStructureDetail(rows[0], "gesamt")).toBe("gesamt 18,00 m");
    expect(buildLegendStructureRows({ ...page, legend: { showStructures: false } } as never)).toEqual([]);
    expect(legendShowsStructures({ ...page, structures: [] } as never)).toBe(false);
  });

  it("makes the legend box taller by one row height per structure row", () => {
    const legend = { visible: true, positionMm: { x: 0, y: 0 }, widthMm: 80, showImages: false, onlyUsedGroups: false };
    expect(legendHeightMm([], legend, null, 0, 0, 6, 3) - legendHeightMm([], legend, null, 0, 0, 6, 0)).toBeCloseTo(3 * LEGEND_STRUCTURE_ROW_MM);
  });

  it("leaves out the caption parts switched off, and defaults the style by kind", () => {
    // Asked for 01.12.2026: "Beschriftung abschalten können … Optionen zur Darstellung".
    const s = truss({ heightM: 4.5, label: "Front" });
    expect(structureCaption({ ...s, captionLength: false }, 50, "Traverse")).toBe("Front · Traverse F34 · UK 4,50 m");
    expect(structureCaption({ ...s, captionType: false, captionHeight: false }, 50, "Traverse")).toBe("Front · 12,00 m");
    expect(structureCaption({ ...s, label: undefined, captionType: false, captionLength: false, captionHeight: false }, 50, "Traverse")).toBe("");
    expect(structureStyle(truss()).dashed).toBe(false);
    expect(structureStyle({ kind: "beam" }).dashed).toBe(true);
    expect(structureStyle({ kind: "beam", lineStyle: "solid" }).dashed).toBe(false);
    expect(structureStyle({ kind: "truss", fillColor: "#ff0000" }).fill).toEqual({ color: "#ff0000", opacity: 0.25 });
    expect(structureStyle({ kind: "truss", showCaption: false }).caption.show).toBe(false);
  });

  it("puts the caption below the run when asked, and outlines the run for the fill", () => {
    const above = structureGeometry(truss(), 50);
    const below = structureGeometry(truss({ captionSide: "below" }), 50);
    expect(above.caption.at.y).toBeLessThan(0);
    expect(below.caption.at.y).toBeGreaterThan(0);
    expect(above.outline).toHaveLength(4);
  });
});

