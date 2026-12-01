import { describe, it, expect } from "vitest";
import { applyRoomStacking, canRestackRoom, restackRoom, roomZIndexes } from "../roomStacking";
import type { SchematicNode } from "../types";

/** Rooms moved to the front or back by right-click (asked for 01.12.2026). */

function room(id: string, x: number, y: number, w: number, h: number, extra: Partial<SchematicNode> & { stackOrder?: number } = {}): SchematicNode {
  const { stackOrder, ...rest } = extra;
  return {
    id,
    type: "room",
    position: { x, y },
    style: { width: w, height: h },
    data: { label: id, ...(stackOrder !== undefined ? { stackOrder } : {}) },
    zIndex: -1,
    ...rest,
  } as SchematicNode;
}
const device = (id: string, parentId?: string): SchematicNode =>
  ({ id, type: "device", position: { x: 10, y: 10 }, data: { label: id, deviceType: "x", ports: [] }, ...(parentId ? { parentId } : {}) }) as SchematicNode;

// A and B overlap, C overlaps B only, D stands apart.
const A = room("A", 0, 0, 200, 200);
const B = room("B", 100, 100, 200, 200);
const C = room("C", 250, 250, 200, 200);
const D = room("D", 1000, 0, 100, 100);

describe("room stacking", () => {
  it("keeps today's look: later in the list is in front, every room under the devices", () => {
    const z = roomZIndexes([A, B, device("d1"), C]);
    expect(z.get("C")).toBe(-1);
    expect(z.get("B")).toBe(-2);
    expect(z.get("A")).toBe(-3);
  });

  it("brings a room to the front and sends it to the back", () => {
    const front = applyRoomStacking(restackRoom([A, B, C], "A", "front")!);
    expect(roomZIndexes(front).get("A")).toBe(-1);
    const back = applyRoomStacking(restackRoom([A, B, C], "C", "back")!);
    expect(roomZIndexes(back).get("C")).toBe(-3);
    // z is written onto the nodes React Flow renders.
    expect(back.find((n) => n.id === "C")!.zIndex).toBe(-3);
  });

  it("moves one step past the next room it actually overlaps", () => {
    // A is under B and C; one step forward puts it over B (which it overlaps), still under C?
    // C does not overlap A, so A over B is all one can see — and that is the step.
    const next = applyRoomStacking(restackRoom([A, B, C], "A", "forward")!);
    const z = roomZIndexes(next);
    expect(z.get("A")!).toBeGreaterThan(z.get("B")!);
    // B one step back goes under A, the only room under it that overlaps it.
    const back = roomZIndexes(applyRoomStacking(restackRoom([A, B, C], "B", "backward")!));
    expect(back.get("B")!).toBeLessThan(back.get("A")!);
  });

  it("says when a step would change nothing one can see", () => {
    expect(canRestackRoom([A, B, C], "C", "front")).toBe(false); // already on top
    expect(canRestackRoom([A, B, C], "C", "backward")).toBe(true); // over B
    expect(canRestackRoom([A, B, C, D], "D", "back")).toBe(false); // overlaps nothing
    expect(canRestackRoom([A, B, C], "A", "back")).toBe(false);
    expect(restackRoom([A, B, C], "C", "forward")).toBeNull();
  });

  it("orders rooms within the same room only — a room inside another is always above it", () => {
    const outer = room("O", 0, 0, 500, 500);
    const inner1 = room("I1", 10, 10, 100, 100, { parentId: "O" } as Partial<SchematicNode>);
    const inner2 = room("I2", 50, 50, 100, 100, { parentId: "O" } as Partial<SchematicNode>);
    const nodes = [outer, inner1, inner2];
    // The outer room overlaps both but is their parent, not a sibling.
    expect(canRestackRoom(nodes, "I1", "forward")).toBe(true);
    expect(canRestackRoom(nodes, "O", "front")).toBe(false);
    const z = roomZIndexes(applyRoomStacking(restackRoom(nodes, "I1", "front")!));
    expect(z.get("I1")!).toBeGreaterThan(z.get("I2")!);
  });

  it("keeps a saved order across a reload", () => {
    const saved = restackRoom([A, B, C], "A", "front")!;
    expect((saved.find((n) => n.id === "A")!.data as { stackOrder?: number }).stackOrder).toBeDefined();
    // Reloaded: zIndex as stored, order from data.
    const reloaded = saved.map((n) => ({ ...n, zIndex: -1 }));
    expect(roomZIndexes(reloaded).get("A")).toBe(-1);
  });
});
