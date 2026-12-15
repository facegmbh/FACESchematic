/**
 * Dragging on a floor plan is one gesture: one undo step and one save for the whole drag,
 * not one per pointer move — each of those cloned and wrote every page, underlay raster
 * included, and made moving a symbol lag.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { FloorplanPage } from "../types";

class MemStorage {
  m = new Map<string, string>();
  writes = 0;
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.writes++; this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

let store: typeof import("../store");
const mem = new MemStorage();
beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = mem;
  store = await import("../store");
  store.useSchematicStore.getState().resumeAutosave();
});

const pos = (id: string) =>
  (store.useSchematicStore.getState().pages.find((p) => p.id === "fp") as FloorplanPage).symbols.find((s) => s.id === id)!.positionMm;

beforeEach(() => {
  const page = {
    id: "fp", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6,
    groups: [{ id: "g", label: "Datendose" }],
    symbols: [
      { id: "a", groupId: "g", label: "A", positionMm: { x: 10, y: 10 } },
      { id: "b", groupId: "g", label: "B", positionMm: { x: 20, y: 10 } },
    ],
    cables: [],
  } as unknown as FloorplanPage;
  store.useSchematicStore.setState({ pages: [page] });
});

describe("Ziehen im Grundriss", () => {
  it("is one undo step and one save for the whole drag", () => {
    const s = store.useSchematicStore.getState();
    const undoVorher = store.useSchematicStore.getState().undoSize;
    const writesVorher = mem.writes;
    store.beginGesture();
    for (let k = 1; k <= 20; k++) s.patchFloorplanSymbols("fp", { a: { positionMm: { x: 10 + k, y: 10 } }, b: { positionMm: { x: 20 + k, y: 10 } } });
    expect(mem.writes).toBe(writesVorher);
    store.endGesture();
    expect(mem.writes).toBeGreaterThan(writesVorher);
    expect(pos("a")).toEqual({ x: 30, y: 10 });
    expect(store.useSchematicStore.getState().undoSize).toBe(undoVorher + 1);
    store.useSchematicStore.getState().undo();
    expect(pos("a")).toEqual({ x: 10, y: 10 });
    expect(pos("b")).toEqual({ x: 20, y: 10 });
  });

  it("after the gesture every change is its own step again", () => {
    const s = store.useSchematicStore.getState();
    store.beginGesture();
    s.updateFloorplanSymbol("fp", "a", { positionMm: { x: 11, y: 10 } });
    store.endGesture();
    const undo = store.useSchematicStore.getState().undoSize;
    s.updateFloorplanSymbol("fp", "a", { positionMm: { x: 12, y: 10 } });
    s.updateFloorplanSymbol("fp", "a", { positionMm: { x: 13, y: 10 } });
    expect(store.useSchematicStore.getState().undoSize).toBe(undo + 2);
  });

  it("a pointerup anywhere ends it", () => {
    if (typeof window === "undefined") return;
    store.beginGesture();
    window.dispatchEvent(new Event("pointerup"));
    const undo = store.useSchematicStore.getState().undoSize;
    store.useSchematicStore.getState().updateFloorplanSymbol("fp", "a", { positionMm: { x: 40, y: 10 } });
    store.useSchematicStore.getState().updateFloorplanSymbol("fp", "a", { positionMm: { x: 41, y: 10 } });
    expect(store.useSchematicStore.getState().undoSize).toBe(undo + 2);
  });
});
