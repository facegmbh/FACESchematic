/**
 * Duplicate, copy and paste on a floorplan (asked for 08.12.2026: "Rechtsklick … an Balken,
 * die man duplizieren will"). One way for every kind of thing on the sheet.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { FloorplanPage } from "../types";

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

let useSchematicStore: typeof import("../store")["useSchematicStore"];
let clip: typeof import("../floorplanClipboard");

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
  clip = await import("../floorplanClipboard");
});

const st = () => useSchematicStore.getState();
const pageById = (id: string) => st().pages.find((p): p is FloorplanPage => p.type === "floorplan" && p.id === id)!;
let planId = "";

beforeEach(() => {
  planId = st().addFloorplanPage("EG");
});

describe("duplicate on a floorplan", () => {
  it("sets a beam down 5 mm beside the original, without its name", () => {
    const [id] = st().addFloorplanStructures(planId, [{ kind: "beam", label: "HEB 300", heightM: 4, pointsMm: [{ x: 10, y: 10 }, { x: 110, y: 10 }] }]);
    const made = clip.duplicateOnFloorplan(pageById(planId), { kind: "structure", id });
    expect(made?.kind).toBe("structure");
    const copy = pageById(planId).structures!.find((s) => s.id === (made as { id: string }).id)!;
    expect(copy.pointsMm).toEqual([{ x: 15, y: 15 }, { x: 115, y: 15 }]);
    expect(copy).toMatchObject({ kind: "beam", heightM: 4 });
    expect(copy.label).toBeUndefined();
    expect(pageById(planId).structures).toHaveLength(2);
  });

  it("does walls, notes, dimensions and covers the same way", () => {
    const wall = st().addFloorplanWall(planId, { pointsMm: [{ x: 0, y: 0 }, { x: 50, y: 0 }], material: "concrete", thicknessMm: 200 });
    const note = st().addFloorplanNote(planId, { positionMm: { x: 20, y: 30 }, text: "Bühne", boxed: true });
    const dim = st().addFloorplanDimension(planId, { fromMm: { x: 0, y: 100 }, toMm: { x: 80, y: 100 } })!;
    const mask = st().addFloorplanMask(planId, { positionMm: { x: 200, y: 200 }, sizeMm: { w: 40, h: 20 } });
    for (const ref of [{ kind: "wall", id: wall }, { kind: "note", id: note }, { kind: "dimension", id: dim }, { kind: "mask", id: mask }] as const) {
      expect(clip.duplicateOnFloorplan(pageById(planId), ref)?.kind).toBe(ref.kind);
    }
    const p = pageById(planId);
    expect(p.walls[1]).toMatchObject({ material: "concrete", thicknessMm: 200, pointsMm: [{ x: 5, y: 5 }, { x: 55, y: 5 }] });
    expect(p.notes[1]).toMatchObject({ text: "Bühne", boxed: true, positionMm: { x: 25, y: 35 } });
    expect(p.dimensions![1]).toMatchObject({ fromMm: { x: 5, y: 105 }, toMm: { x: 85, y: 105 } });
    expect(p.masks[1].positionMm).toEqual({ x: 205, y: 205 });
  });
});

describe("copy and paste", () => {
  it("pastes a step further with each ⌘V, or where the sheet was right-clicked", () => {
    const [id] = st().addFloorplanStructures(planId, [{ kind: "truss", pointsMm: [{ x: 10, y: 10 }, { x: 60, y: 10 }] }]);
    expect(clip.copyOnFloorplan(pageById(planId), { kind: "structure", id })).toBe(true);
    clip.pasteOnFloorplan(pageById(planId));
    clip.pasteOnFloorplan(pageById(planId));
    clip.pasteOnFloorplan(pageById(planId), { x: 200, y: 100 });
    expect(pageById(planId).structures!.map((s) => s.pointsMm[0])).toEqual([
      { x: 10, y: 10 }, { x: 15, y: 15 }, { x: 20, y: 20 }, { x: 200, y: 100 },
    ]);
    // The whole run moves with its first point.
    expect(pageById(planId).structures![3].pointsMm[1]).toEqual({ x: 250, y: 100 });
  });

  it("takes walls onto another plan, but symbols only back onto their own", () => {
    const groupId = st().addFloorplanGroup(planId, { label: "Lautsprecher" });
    const sym = st().addFloorplanSymbol(planId, { groupId, positionMm: { x: 50, y: 50 } });
    const wall = st().addFloorplanWall(planId, { pointsMm: [{ x: 0, y: 0 }, { x: 50, y: 0 }], material: "glass", thicknessMm: 20 });
    const other = st().addFloorplanPage("OG");

    clip.copyOnFloorplan(pageById(planId), { kind: "wall", id: wall });
    expect(clip.pasteOnFloorplan(pageById(other))?.kind).toBe("wall");
    expect(pageById(other).walls).toHaveLength(1);

    clip.copyOnFloorplan(pageById(planId), { kind: "symbols", ids: [sym] });
    expect(clip.pasteOnFloorplan(pageById(other))).toBeNull();
    const back = clip.pasteOnFloorplan(pageById(planId));
    expect(back?.kind).toBe("symbols");
    expect(pageById(planId).symbols).toHaveLength(2);
    // A new number, not the original's.
    expect(pageById(planId).symbols[1].label).not.toBe(pageById(planId).symbols[0].label);
  });

  it("puts listening areas and measuring points only onto a Simulationsplan", () => {
    const sim = st().addSimulationPage(planId);
    const area = st().addFloorplanListeningArea(sim, { name: "Saal", pointsMm: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }] });
    const probe = st().addFloorplanSplProbe(sim, { positionMm: { x: 10, y: 10 }, name: "Platz 1" });
    expect(clip.duplicateOnFloorplan(pageById(sim), { kind: "listening-area", id: area })?.kind).toBe("listening-area");
    expect(clip.duplicateOnFloorplan(pageById(sim), { kind: "probe", id: probe })?.kind).toBe("probe");
    expect(pageById(sim).listeningAreas![1].name).toBeUndefined();
    expect(pageById(sim).splProbes![1].positionMm).toEqual({ x: 15, y: 15 });

    clip.copyOnFloorplan(pageById(sim), { kind: "probe", id: probe });
    expect(clip.pasteOnFloorplan(pageById(planId))).toBeNull();
  });
});
