/**
 * Turning and nudging from the keyboard (asked for 30.11.2026).
 *
 * R turns the selection by the plan's step (1–100°), Shift+R the other way, Alt+R by 1°.
 * The arrow keys move it by 1 mm, with Shift by 10 mm. ⌘R and Ctrl+R stay the browser's.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  clampRotateStep,
  DEFAULT_ROTATE_STEP_DEG,
  nudgeForKey,
  rotateStepOf,
  turnedBy,
  turnForKey,
  type PlanKey,
} from "../floorplan";

const key = (k: string, code: string, mods: Partial<PlanKey> = {}): PlanKey =>
  ({ key: k, code, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

describe("turn step", () => {
  it("defaults to 15° and stays within 1–100°", () => {
    expect(rotateStepOf({})).toBe(DEFAULT_ROTATE_STEP_DEG);
    expect(rotateStepOf({ rotateStepDeg: 22.5 })).toBe(22.5);
    expect(clampRotateStep(0)).toBe(1);
    expect(clampRotateStep(250)).toBe(100);
    expect(clampRotateStep(Number.NaN)).toBe(DEFAULT_ROTATE_STEP_DEG);
  });

  it("keeps a turned rotation within one full turn", () => {
    expect(turnedBy(undefined, 15)).toBe(15);
    expect(turnedBy(350, 15)).toBe(5);
    expect(turnedBy(5, -15)).toBe(350);
    expect(turnedBy(0, 360)).toBe(0);
  });
});

describe("turn keys", () => {
  it("R turns by the step, Shift+R back, Alt+R by one degree", () => {
    expect(turnForKey(key("r", "KeyR"), 30)).toBe(30);
    expect(turnForKey(key("R", "KeyR", { shiftKey: true }), 30)).toBe(-30);
    // Alt+R types "®" on a Mac — the physical key counts.
    expect(turnForKey(key("®", "KeyR", { altKey: true }), 30)).toBe(1);
    expect(turnForKey(key("‰", "KeyR", { altKey: true, shiftKey: true }), 30)).toBe(-1);
  });

  it("leaves ⌘R, Ctrl+R and other keys alone", () => {
    expect(turnForKey(key("r", "KeyR", { metaKey: true }), 30)).toBeNull();
    expect(turnForKey(key("r", "KeyR", { ctrlKey: true }), 30)).toBeNull();
    expect(turnForKey(key("t", "KeyT"), 30)).toBeNull();
  });
});

describe("arrow keys", () => {
  it("move by 1 mm, with Shift by 10 mm", () => {
    expect(nudgeForKey(key("ArrowLeft", "ArrowLeft"))).toEqual({ x: -1, y: 0 });
    expect(nudgeForKey(key("ArrowRight", "ArrowRight"))).toEqual({ x: 1, y: 0 });
    expect(nudgeForKey(key("ArrowUp", "ArrowUp", { shiftKey: true }))).toEqual({ x: 0, y: -10 });
    expect(nudgeForKey(key("ArrowDown", "ArrowDown", { shiftKey: true }))).toEqual({ x: 0, y: 10 });
  });

  it("ignore modified arrows and other keys", () => {
    expect(nudgeForKey(key("ArrowLeft", "ArrowLeft", { metaKey: true }))).toBeNull();
    expect(nudgeForKey(key("a", "KeyA"))).toBeNull();
  });
});

describe("store: one undo step per key press", () => {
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
  });

  it("turns each symbol from its own rotation and undoes them together", () => {
    const st = () => useSchematicStore.getState();
    const pid = st().addFloorplanPage("Keys");
    const gid = st().addFloorplanGroup(pid, { label: "Kameras" });
    const a = st().addFloorplanSymbol(pid, { groupId: gid, positionMm: { x: 10, y: 10 }, rotationDeg: 350 });
    const b = st().addFloorplanSymbol(pid, { groupId: gid, positionMm: { x: 20, y: 10 } });
    const sym = (id: string) => (st().pages.find((p) => p.id === pid) as import("../types").FloorplanPage).symbols.find((s) => s.id === id)!;
    const undoBefore = st().undoSize;
    st().patchFloorplanSymbols(pid, { [a]: { rotationDeg: turnedBy(sym(a).rotationDeg, 15) }, [b]: { rotationDeg: turnedBy(sym(b).rotationDeg, 15) } });
    expect(sym(a).rotationDeg).toBe(5);
    expect(sym(b).rotationDeg).toBe(15);
    expect(st().undoSize).toBe(undoBefore + 1);
  });
});
