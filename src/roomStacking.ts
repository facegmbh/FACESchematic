/**
 * Which room box lies in front where two overlap — moved by right-click: to the front, one
 * step forward, one step back, to the back (asked for 01.12.2026).
 *
 * Every room stays below every device and line: rooms get z from -1 (the front one) down to
 * -n, devices and lines sit at 0 and up, and a device inside a room is drawn above it anyway
 * (React Flow puts a child at least one above its parent). The order is kept as
 * `RoomData.stackOrder`; a room without one — every room until someone restacks, and a room
 * drawn later — goes by its place in the node list, later in front, as before.
 *
 * A step moves past the next room that actually overlaps this one and shares its parent:
 * stepping past a room elsewhere on the sheet would change nothing anyone can see.
 */
import type { RoomData, SchematicNode } from "./types";

export type RoomStackMove = "front" | "forward" | "backward" | "back";

const isRoom = (n: SchematicNode) => n.type === "room";
const stackOrderOf = (n: SchematicNode) => (n.data as RoomData).stackOrder;

/** Rooms from back to front. */
function stackOf(nodes: SchematicNode[]): SchematicNode[] {
  return nodes
    .map((n, i) => ({ n, i }))
    .filter(({ n }) => isRoom(n))
    .sort((a, b) => {
      const sa = stackOrderOf(a.n) ?? -Infinity, sb = stackOrderOf(b.n) ?? -Infinity;
      return sa !== sb ? (sa < sb ? -1 : 1) : a.i - b.i;
    })
    .map(({ n }) => n);
}

/** z of each room: the front one -1, the back one -n. */
export function roomZIndexes(nodes: SchematicNode[]): Map<string, number> {
  const stack = stackOf(nodes);
  return new Map(stack.map((n, i) => [n.id, i - stack.length]));
}

/** The nodes with each room's z set from the stacking order. Untouched nodes keep identity. */
export function applyRoomStacking(nodes: SchematicNode[]): SchematicNode[] {
  const z = roomZIndexes(nodes);
  return nodes.map((n) => (isRoom(n) && n.zIndex !== z.get(n.id) ? { ...n, zIndex: z.get(n.id) } : n));
}

function size(n: SchematicNode): { w: number; h: number } {
  const style = (n.style ?? {}) as { width?: unknown; height?: unknown };
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN);
  const w = n.width ?? n.measured?.width ?? num(style.width);
  const h = n.height ?? n.measured?.height ?? num(style.height);
  return { w: Number.isFinite(w) ? w : 0, h: Number.isFinite(h) ? h : 0 };
}

/** Two rooms in the same parent whose boxes overlap (touching edges do not). */
function overlap(a: SchematicNode, b: SchematicNode): boolean {
  if ((a.parentId ?? null) !== (b.parentId ?? null)) return false;
  const sa = size(a), sb = size(b);
  return (
    a.position.x < b.position.x + sb.w && b.position.x < a.position.x + sa.w &&
    a.position.y < b.position.y + sb.h && b.position.y < a.position.y + sa.h
  );
}

/** The new back-to-front order, or null when the move would change nothing visible. */
function reorder(nodes: SchematicNode[], roomId: string, move: RoomStackMove): SchematicNode[] | null {
  const stack = stackOf(nodes);
  const at = stack.findIndex((n) => n.id === roomId);
  if (at < 0) return null;
  const room = stack[at];
  const above = stack.slice(at + 1).filter((n) => overlap(room, n));
  const below = stack.slice(0, at).filter((n) => overlap(room, n));
  const rest = stack.filter((n) => n.id !== roomId);
  const insertAfter = (n: SchematicNode) => {
    const k = rest.indexOf(n);
    return [...rest.slice(0, k + 1), room, ...rest.slice(k + 1)];
  };
  switch (move) {
    case "front": return above.length ? [...rest, room] : null;
    case "back": return below.length ? [room, ...rest] : null;
    case "forward": return above.length ? insertAfter(above[0]) : null;
    case "backward": {
      if (!below.length) return null;
      const under = below[below.length - 1];
      const k = rest.indexOf(under);
      return [...rest.slice(0, k), room, ...rest.slice(k)];
    }
  }
}

export function canRestackRoom(nodes: SchematicNode[], roomId: string, move: RoomStackMove): boolean {
  return reorder(nodes, roomId, move) !== null;
}

/** The nodes with every room's `stackOrder` rewritten for the move, or null when it would
 *  change nothing visible. z is not set here — run applyRoomStacking. */
export function restackRoom(nodes: SchematicNode[], roomId: string, move: RoomStackMove): SchematicNode[] | null {
  const order = reorder(nodes, roomId, move);
  if (!order) return null;
  const rank = new Map(order.map((n, i) => [n.id, i]));
  return nodes.map((n) => (isRoom(n) ? { ...n, data: { ...n.data, stackOrder: rank.get(n.id) } } : n));
}
