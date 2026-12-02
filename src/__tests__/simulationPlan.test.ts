/**
 * The Simulationsplan (SPEC-lautsprecher-pegel.md, Nachtrag 01.12.2026): a plan of its own
 * for the level map that reads building and loudspeakers from its floorplan.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { templates as audacTemplates } from "../devices/audac-speakers";
import { arrangementMatches, isSimulationPage, resolveSimulationPage, simulationPagesOf, simulationSource } from "../simulationPlan";
import type { FloorplanPage, FloorplanSymbol } from "../types";

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

let store: typeof import("../store");
beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  store = await import("../store");
});

const st = () => store.useSchematicStore.getState();
const page = (id: string) => st().pages.find((p) => p.id === id) as FloorplanPage;
const viro5 = audacTemplates.find((t) => t.modelNumber === "VIRO5")!;
const anySpeaker = () => true;

/** A floorplan with two loudspeakers on one layer and a wall. */
function floorplan(name: string) {
  const id = st().addFloorplanPage(name, "loudspeaker");
  st().setFloorplanScale(id, 100);
  const groupId = st().addFloorplanGroup(id, { label: "VIRO5" });
  const add = (x: number, y: number) =>
    st().addFloorplanSymbol(id, { groupId, deviceNodeId: st().addDeviceForFloorplan(viro5, name), positionMm: { x, y } });
  const a = add(100, 100);
  const b = add(200, 100);
  st().addFloorplanWall(id, { material: "drywall", thicknessMm: 100, pointsMm: [{ x: 150, y: 50 }, { x: 150, y: 90 }] });
  return { id, groupId, a, b };
}
const resolved = (simId: string) => resolveSimulationPage(page(simId), st().pages, anySpeaker);

describe("a Simulationsplan", () => {
  it("is made for a floorplan, sits next to it and has the map switched on", () => {
    const plan = floorplan("Saal");
    const sim = st().addSimulationPage(plan.id);
    expect(isSimulationPage(page(sim))).toBe(true);
    expect(page(sim)).toMatchObject({ simulationOf: plan.id, label: "Saal – Simulation", simulation: { view: "plan" } });
    expect(page(sim).splMap?.visible).toBe(true);
    expect(st().activePage).toBe(sim);
    const order = st().pages.map((p) => p.id);
    expect(order.indexOf(sim)).toBe(order.indexOf(plan.id) + 1);

    // A second one for the same floorplan goes behind the first and is told apart by name.
    const second = st().addSimulationPage(plan.id);
    expect(page(second).label).toBe("Saal – Simulation 2");
    expect(st().pages.map((p) => p.id).indexOf(second)).toBe(order.indexOf(plan.id) + 2);
    expect(simulationPagesOf(plan.id, st().pages).map((p) => p.id)).toEqual([sim, second]);
    expect(simulationSource(page(sim), st().pages)?.id).toBe(plan.id);
  });

  it("is not made for anything that is no floorplan, nor for another Simulationsplan", () => {
    const plan = floorplan("Bar");
    const sim = st().addSimulationPage(plan.id);
    expect(st().addSimulationPage(sim)).toBe("");
    expect(st().addSimulationPage("schematic")).toBe("");
    expect(st().addSimulationPage("nope")).toBe("");
  });

  it("stores no building and no symbols of its own", () => {
    const plan = floorplan("Foyer");
    const sim = st().addSimulationPage(plan.id);
    expect(page(sim).symbols).toEqual([]);
    expect(page(sim).groups).toEqual([]);
    expect(page(sim).walls).toEqual([]);
    expect(page(sim).underlay).toBeUndefined();
  });

  it("shows the floorplan's building and loudspeakers as they are now", () => {
    const plan = floorplan("Gastraum");
    const sim = st().addSimulationPage(plan.id);
    let r = resolved(sim);
    expect(r.id).toBe(sim);
    expect(r.scaleDenominator).toBe(100);
    expect(r.walls).toHaveLength(1);
    expect(r.symbols.map((s) => s.positionMm)).toEqual([{ x: 100, y: 100 }, { x: 200, y: 100 }]);
    expect(r.groups.map((g) => g.id)).toEqual([plan.groupId]);

    // Move, turn, add and delete on the floorplan: the Simulationsplan follows.
    st().updateFloorplanSymbol(plan.id, plan.a, { positionMm: { x: 120, y: 130 }, rotationDeg: 45 });
    st().setFloorplanScale(plan.id, 50);
    st().removeFloorplanSymbol(plan.id, plan.b);
    st().addFloorplanWall(plan.id, { material: "drywall", thicknessMm: 240, pointsMm: [{ x: 10, y: 10 }, { x: 10, y: 80 }] });
    r = resolved(sim);
    expect(r.symbols).toHaveLength(1);
    expect(r.symbols[0]).toMatchObject({ id: plan.a, positionMm: { x: 120, y: 130 }, rotationDeg: 45 });
    expect(r.scaleDenominator).toBe(50);
    expect(r.walls).toHaveLength(2);
  });

  it("shows every loudspeaker, whatever layers the floorplan has switched off — and only loudspeakers", () => {
    const plan = floorplan("Lounge");
    const other = st().addFloorplanGroup(plan.id, { label: "Kameras" });
    const cam = st().addFloorplanSymbol(plan.id, { groupId: other, positionMm: { x: 50, y: 50 } });
    st().updateFloorplanGroup(plan.id, plan.groupId, { hidden: true });
    const sim = st().addSimulationPage(plan.id);
    const r = resolveSimulationPage(page(sim), st().pages, (s: FloorplanSymbol) => s.id !== cam);
    expect(r.symbols.map((s) => s.id)).toEqual([plan.a, plan.b]);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].hidden).toBe(false);
    // The floorplan's own layer stays switched off.
    expect(page(plan.id).groups.find((g) => g.id === plan.groupId)!.hidden).toBe(true);
  });

  it("keeps its own map settings, listening areas, view and name", () => {
    const plan = floorplan("Terrasse");
    const sim = st().addSimulationPage(plan.id);
    st().updateFloorplanSplMap(sim, { quantity: 2000, earHeightM: 1.7 });
    st().addFloorplanListeningArea(sim, { pointsMm: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] });
    st().updateFloorplanSimulation(sim, { view: "section", roomHeightM: 3.2 });
    const r = resolved(sim);
    expect(r.splMap).toMatchObject({ visible: true, quantity: 2000, earHeightM: 1.7 });
    expect(r.listeningAreas).toHaveLength(1);
    st().addFloorplanSplProbe(sim, { positionMm: { x: 20, y: 20 } });
    expect(resolved(sim).splProbes).toHaveLength(1);
    expect(page(plan.id).splProbes).toBeUndefined();
    expect(r.simulation).toEqual({ view: "section", roomHeightM: 3.2 });
    // None of it lands on the floorplan.
    expect(page(plan.id).splMap).toBeUndefined();
    expect(page(plan.id).listeningAreas).toBeUndefined();
    // A plain floorplan has no view to switch.
    st().updateFloorplanSimulation(plan.id, { view: "section" });
    expect(page(plan.id).simulation).toBeUndefined();
  });

  it("lets a loudspeaker be aimed and mounted from it, written to the floorplan in one step", () => {
    const plan = floorplan("Empore");
    const sim = st().addSimulationPage(plan.id);
    st().updateFloorplanSymbol(sim, plan.a, { rotationDeg: 90, speaker: { tiltDeg: 20, mountHeightM: 4 } });
    expect(page(plan.id).symbols.find((s) => s.id === plan.a)).toMatchObject({ rotationDeg: 90, speaker: { tiltDeg: 20, mountHeightM: 4 } });
    expect(page(sim).symbols).toEqual([]);
    st().undo();
    expect(page(plan.id).symbols.find((s) => s.id === plan.a)!.rotationDeg).toBeUndefined();
  });

  it("moves and turns loudspeakers from it — on the floorplan, and nothing but that", () => {
    const plan = floorplan("Rang");
    const sim = st().addSimulationPage(plan.id);
    const sym = (id: string) => page(plan.id).symbols.find((s) => s.id === id)!;
    // A drag: one loudspeaker to a new place.
    st().updateFloorplanSymbol(sim, plan.a, { positionMm: { x: 120, y: 140 } });
    expect(sym(plan.a).positionMm).toEqual({ x: 120, y: 140 });
    // R on a selection, and an arrow key: one patch per symbol.
    st().patchFloorplanSymbols(sim, { [plan.a]: { rotationDeg: 15 }, [plan.b]: { positionMm: { x: 205, y: 100 } } });
    expect(sym(plan.a).rotationDeg).toBe(15);
    expect(sym(plan.b).positionMm).toEqual({ x: 205, y: 100 });
    // The same field for several at once.
    st().updateFloorplanSymbols(sim, [plan.a, plan.b], { rotationDeg: 90 });
    expect([sym(plan.a).rotationDeg, sym(plan.b).rotationDeg]).toEqual([90, 90]);
    // Its number, its line and its layer are not the simulation's to change.
    const before = { label: sym(plan.a).label, lineNo: sym(plan.a).lineNo, groupId: sym(plan.a).groupId };
    const steps = st().undoSize;
    st().updateFloorplanSymbol(sim, plan.a, { label: "X", lineNo: "9", groupId: "other" });
    expect({ label: sym(plan.a).label, lineNo: sym(plan.a).lineNo, groupId: sym(plan.a).groupId }).toEqual(before);
    expect(st().undoSize).toBe(steps);
    // The simulation itself still stores no symbols.
    expect(page(sim).symbols).toEqual([]);
  });

  it("does not let a loudspeaker be added or removed from it", () => {
    const plan = floorplan("Galerie");
    const sim = st().addSimulationPage(plan.id);
    expect(st().addFloorplanSymbol(sim, { groupId: plan.groupId, positionMm: { x: 1, y: 1 } })).toBe("");
    st().removeFloorplanSymbol(sim, plan.a);
    expect(page(plan.id).symbols).toHaveLength(2);
  });

  it("saves arrangements as snapshots and jumps between them", () => {
    const plan = floorplan("Varianten");
    const sim = st().addSimulationPage(plan.id);
    const sym = (id: string) => page(plan.id).symbols.find((s) => s.id === id)!;
    const all = [plan.a, plan.b];

    const first = st().saveSimulationSnapshot(sim, all);
    expect(page(sim).simulation!.snapshots!.map((s) => s.name)).toEqual(["Snapshot 1"]);
    // Another arrangement: moved, turned, mounted higher.
    st().updateFloorplanSymbol(sim, plan.a, { positionMm: { x: 130, y: 90 }, rotationDeg: 45, speaker: { mountHeightM: 4, tiltDeg: 20 } });
    const second = st().saveSimulationSnapshot(sim, all, "Wand");
    expect(page(sim).simulation!.snapshots!.map((s) => s.name)).toEqual(["Snapshot 1", "Wand"]);
    expect(arrangementMatches(page(sim).simulation!.snapshots![1].speakers, page(plan.id).symbols)).toBe(true);
    expect(arrangementMatches(page(sim).simulation!.snapshots![0].speakers, page(plan.id).symbols)).toBe(false);

    // Back to the first: place, direction and mounting as they were — "not turned" included.
    st().applySimulationSnapshot(sim, first);
    expect(sym(plan.a).positionMm).toEqual({ x: 100, y: 100 });
    expect(sym(plan.a).rotationDeg).toBeUndefined();
    expect(sym(plan.a).speaker).toBeUndefined();
    expect(arrangementMatches(page(sim).simulation!.snapshots![0].speakers, page(plan.id).symbols)).toBe(true);
    // And forward again; the jump is one step for undo.
    st().applySimulationSnapshot(sim, second);
    expect(sym(plan.a)).toMatchObject({ positionMm: { x: 130, y: 90 }, rotationDeg: 45, speaker: { mountHeightM: 4, tiltDeg: 20 } });
    st().undo();
    expect(sym(plan.a).positionMm).toEqual({ x: 100, y: 100 });
    // Jumping to where one already is changes nothing and is no undo step.
    const steps = st().undoSize;
    st().applySimulationSnapshot(sim, first);
    expect(st().undoSize).toBe(steps);
  });

  it("leaves a loudspeaker alone that a snapshot does not know, and skips one that is gone", () => {
    const plan = floorplan("Nachzügler");
    const sim = st().addSimulationPage(plan.id);
    const snap = st().saveSimulationSnapshot(sim, [plan.a, plan.b]);
    const late = st().addFloorplanSymbol(plan.id, { groupId: plan.groupId, positionMm: { x: 300, y: 300 } });
    st().updateFloorplanSymbol(plan.id, late, { positionMm: { x: 310, y: 300 } });
    st().updateFloorplanSymbol(plan.id, plan.a, { positionMm: { x: 5, y: 5 } });
    st().removeFloorplanSymbol(plan.id, plan.b);
    st().applySimulationSnapshot(sim, snap);
    expect(page(plan.id).symbols.find((s) => s.id === plan.a)!.positionMm).toEqual({ x: 100, y: 100 });
    expect(page(plan.id).symbols.find((s) => s.id === late)!.positionMm).toEqual({ x: 310, y: 300 });
    expect(page(plan.id).symbols).toHaveLength(2);
  });

  it("renames and deletes snapshots, and keeps none behind when the last is gone", () => {
    const plan = floorplan("Aufräumen");
    const sim = st().addSimulationPage(plan.id);
    const a = st().saveSimulationSnapshot(sim, [plan.a]);
    const b = st().saveSimulationSnapshot(sim, [plan.a]);
    st().renameSimulationSnapshot(sim, a, "  Bühne links ");
    st().renameSimulationSnapshot(sim, b, "   ");
    expect(page(sim).simulation!.snapshots!.map((s) => s.name)).toEqual(["Bühne links", "Snapshot 2"]);
    st().removeSimulationSnapshot(sim, a);
    // A new one does not reuse the number of the one still there.
    expect(st().saveSimulationSnapshot(sim, [plan.a])).toBe("snap-3");
    st().removeSimulationSnapshot(sim, b);
    st().removeSimulationSnapshot(sim, "snap-3");
    expect("snapshots" in page(sim).simulation!).toBe(false);
    // Snapshots are the simulation's own: a plain floorplan takes none.
    expect(st().saveSimulationSnapshot(plan.id, [plan.a])).toBe("");
  });

  it("goes with its floorplan when that is deleted, and alone when it is deleted itself", () => {
    const plan = floorplan("Keller");
    const a = st().addSimulationPage(plan.id);
    const b = st().addSimulationPage(plan.id);
    st().removeFloorplanPage(a);
    expect(st().pages.some((p) => p.id === plan.id)).toBe(true);
    expect(st().pages.some((p) => p.id === b)).toBe(true);
    st().setActivePage(b);
    st().removeFloorplanPage(plan.id);
    expect(st().pages.some((p) => p.id === plan.id || p.id === b)).toBe(false);
    expect(st().activePage).toBe("schematic");
    st().undo();
    expect(st().pages.some((p) => p.id === plan.id)).toBe(true);
    expect(st().pages.some((p) => p.id === b)).toBe(true);
  });

  it("resolves to an empty sheet, not an error, when its floorplan is gone", () => {
    const orphan = { ...page(st().addSimulationPage(floorplan("Weg").id)), simulationOf: "gone" };
    expect(resolveSimulationPage(orphan, st().pages, anySpeaker)).toBe(orphan);
    expect(simulationSource(orphan, st().pages)).toBeUndefined();
  });

  it("does not count its loudspeakers a second time", () => {
    const plan = floorplan("Zählung");
    const before = { nodes: st().nodes.length, symbols: st().pages.flatMap((p) => (p.type === "floorplan" ? p.symbols : [])).length };
    st().addSimulationPage(plan.id);
    st().addSimulationPage(plan.id);
    expect(st().nodes.length).toBe(before.nodes);
    expect(st().pages.flatMap((p) => (p.type === "floorplan" ? p.symbols : [])).length).toBe(before.symbols);
  });

  it("finds loudspeakers however the plan was drawn", () => {
    const id = st().addFloorplanPage("Bestand", "generic");
    const lookup = () => store.speakerDeviceLookup({ customTemplates: st().customTemplates, nodes: st().nodes, pages: st().pages });
    const sym = (symbolId: string) => page(id).symbols.find((s) => s.id === symbolId)!;
    const is = (symbolId: string) => Boolean(lookup()(sym(symbolId).deviceNodeId ?? "", sym(symbolId))?.isSpeaker);

    // A symbol without a device, on a layer that stands for a loudspeaker model.
    const byModel = st().addFloorplanGroup(id, { label: "Typ A", templateId: viro5.id });
    const a = st().addFloorplanSymbol(id, { groupId: byModel, positionMm: { x: 10, y: 10 } });
    // A symbol without a device on a layer numbered per amplifier line.
    const byLine = st().addFloorplanGroup(id, { label: "Typ B", numbering: "line" });
    const b = st().addFloorplanSymbol(id, { groupId: byLine, positionMm: { x: 20, y: 10 } });
    // A layer that is simply called what it is.
    const byName = st().addFloorplanGroup(id, { label: "Deckenlautsprecher Flur" });
    const c = st().addFloorplanSymbol(id, { groupId: byName, positionMm: { x: 30, y: 10 } });
    // And what is none: a camera layer.
    const cams = st().addFloorplanGroup(id, { label: "Kameras" });
    const d = st().addFloorplanSymbol(id, { groupId: cams, positionMm: { x: 40, y: 10 } });

    expect([is(a), is(b), is(c), is(d)]).toEqual([true, true, true, false]);
    // The model's layer brings the data file's name and how the model lies along with it.
    const info = lookup()("", sym(a))!;
    expect(info.brand).toBe("audac");
    expect(info.load).toEqual(viro5.speakerLoad);

    const sim = st().addSimulationPage(id);
    const r = resolveSimulationPage(page(sim), st().pages, (s) => Boolean(lookup()(s.deviceNodeId ?? "", s)?.isSpeaker));
    expect(r.symbols.map((s) => s.id)).toEqual([a, b, c]);
  });

  it("is an ordinary floorplan to everything else: a plain page comes back untouched", () => {
    const plan = floorplan("Normal");
    expect(resolveSimulationPage(page(plan.id), st().pages, anySpeaker)).toBe(page(plan.id));
    expect(isSimulationPage(page(plan.id))).toBe(false);
  });
});
