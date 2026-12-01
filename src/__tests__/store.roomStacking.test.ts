import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { SchematicNode } from "../types";

/** The store side of moving room boxes to the front or back (roomStacking.ts). */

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

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
}, 20_000);

const room = (id: string, x: number, y: number): SchematicNode =>
  ({ id, type: "room", position: { x, y }, style: { width: 200, height: 200 }, data: { label: id }, zIndex: -1 }) as SchematicNode;

const z = (id: string) => useSchematicStore.getState().nodes.find((n) => n.id === id)!.zIndex;

beforeEach(() => {
  useSchematicStore.setState({ nodes: [room("A", 0, 0), room("B", 100, 100)], edges: [] });
});

describe("restackRoom", () => {
  it("brings the back room to the front, undoably, and React Flow's changes keep it there", () => {
    const s = useSchematicStore.getState();
    s.onNodesChange([{ type: "select", id: "A", selected: false }]);
    expect(z("A")).toBeLessThan(z("B")!);

    s.restackRoom("A", "front");
    expect(z("A")).toBe(-1);
    expect(z("B")).toBe(-2);

    // A drag or a selection runs through onNodesChange, which pins rooms low — in order.
    useSchematicStore.getState().onNodesChange([{ type: "position", id: "B", position: { x: 110, y: 100 } }]);
    expect(z("A")).toBe(-1);
    expect(z("B")).toBe(-2);

    useSchematicStore.getState().undo();
    useSchematicStore.getState().onNodesChange([{ type: "select", id: "A", selected: false }]);
    expect(z("A")).toBeLessThan(z("B")!);
  });

  it("does nothing, and adds no undo step, when the move would change nothing visible", () => {
    const before = useSchematicStore.getState().nodes;
    useSchematicStore.getState().restackRoom("B", "front");
    expect(useSchematicStore.getState().nodes).toBe(before);
  });
});
