/**
 * get_floorplan_simulation: Claude reads a Simulationsplan in figures — the same numbers
 * the panel shows (SPEC-lautsprecher-pegel.md).
 */
import { describe, it, expect, beforeAll } from "vitest";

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
let handlers: typeof import("../mcpBridge")["handlers"];
let plan = "";
let sim = "";

type Result = {
  pageId: string; simulationOf: string; mapShownInEditor: boolean;
  map: { quantity: string; sum: string; reflects: string[]; listeningHeightM: number; noiseDbA: number | null };
  speakers: { label: string; model: string; state: string; xM: number; yM: number; mountHeightM: number; aim: string; powerW: number; powerFrom: string; lowPassHz: number | null; acousticData: { sensitivityDb: Record<string, number | null> } | null }[];
  listeningAreas: { name: string | null; meanDb: number | null; minDb: number; maxDb: number; targetDb: number | null; sti?: { mean: number } | null }[];
  measuringPoints: { name: string; aDb: number; bandsDb: Record<string, number | null> }[];
  points: { xM: number; yM: number; levelDb: number; aDb: number }[];
};

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
  ({ handlers } = await import("../mcpBridge"));
  const { templates } = await import("../devices/audac-speakers");
  const st = () => useSchematicStore.getState();
  plan = st().addFloorplanPage("Saal", "generic");
  st().setFloorplanScale(plan, 100);
  const cena = templates.find((t) => t.modelNumber === "CENA506")!;
  const ceiling = st().addFloorplanGroup(plan, { label: "Decke", templateId: cena.id });
  const noModel = st().addFloorplanGroup(plan, { label: "Lautsprecher ohne Modell" });
  st().addFloorplanSymbol(plan, { groupId: ceiling, positionMm: { x: 200, y: 150 } });
  st().addFloorplanSymbol(plan, { groupId: ceiling, positionMm: { x: 240, y: 150 }, speaker: { mountHeightM: 4, lowPassHz: 2000 } });
  st().addFloorplanSymbol(plan, { groupId: noModel, positionMm: { x: 260, y: 150 } });
  sim = st().addSimulationPage(plan);
  st().addFloorplanListeningArea(sim, { name: "Saal", pointsMm: [{ x: 180, y: 130 }, { x: 260, y: 130 }, { x: 260, y: 170 }, { x: 180, y: 170 }] });
  st().updateFloorplanListeningArea(sim, st().pages.find((p) => p.id === sim)!.type === "floorplan" ? (st().pages.find((p) => p.id === sim) as { listeningAreas: { id: string }[] }).listeningAreas[0].id : "", { targetDb: 80 });
  st().addFloorplanSplProbe(sim, { positionMm: { x: 220, y: 150 } });
});

describe("get_floorplan_simulation", () => {
  it("reports assumptions, loudspeakers, areas and measuring points", async () => {
    const res = (await handlers.get_floorplan_simulation({ pageId: sim })) as Result;
    expect(res.simulationOf).toBe(plan);
    expect(res.map.quantity).toBe("dB(A), broadband");
    expect(res.map.sum).toBe("energy");
    expect(res.map.listeningHeightM).toBe(1.2);

    expect(res.speakers.map((s) => s.state)).toEqual(["in-map", "in-map", "no-acoustic-data"]);
    const [a, b] = res.speakers;
    expect(a.model).toBe("Audac CENA506");
    expect(a.aim).toBe("down");
    expect(a.mountHeightM).toBe(3);
    expect(b.mountHeightM).toBe(4);
    expect(b.lowPassHz).toBe(2000);
    expect(a.powerFrom).toBe("tap");
    expect(a.powerW).toBeGreaterThan(0);
    expect(a.acousticData!.sensitivityDb["1000"]).toBeGreaterThan(50);
    // Metres from the drawing area's corner, as every other floorplan tool reports places.
    expect(b.xM - a.xM).toBeCloseTo(4, 2);

    const [area] = res.listeningAreas;
    expect(area.name).toBe("Saal");
    expect(area.targetDb).toBe(80);
    expect(area.minDb).toBeLessThanOrEqual(area.meanDb!);
    expect(area.maxDb).toBeGreaterThanOrEqual(area.meanDb!);
    expect(area.sti).toBeUndefined();

    const [probe] = res.measuringPoints;
    expect(probe.name).toBe("M1");
    expect(probe.aDb).toBeGreaterThan(30);
    expect(Object.keys(probe.bandsDb)).toHaveLength(9);
  });

  it("reads the level at any point asked for, and the STI once noise is known", async () => {
    useSchematicStore.getState().updateFloorplanSplMap(sim, { noiseDbA: 45 });
    const under = (await handlers.get_floorplan_simulation({ pageId: sim })) as Result;
    const a = under.speakers[0];
    const res = (await handlers.get_floorplan_simulation({ pageId: sim, points: [{ xM: a.xM, yM: a.yM }, { xM: a.xM - 6, yM: a.yM }] })) as Result;
    expect(res.points).toHaveLength(2);
    expect(res.points[0].levelDb).toBeGreaterThan(res.points[1].levelDb);
    expect(res.map.noiseDbA).toBe(45);
    expect(res.listeningAreas[0].sti!.mean).toBeGreaterThan(0.3);
    await expect(handlers.get_floorplan_simulation({ pageId: sim, points: [{ xM: 1 }] })).rejects.toThrow(/xM and yM/);
  });

  it("says where the simulation is when asked for the floorplan", async () => {
    await expect(handlers.get_floorplan_simulation({ pageId: plan })).rejects.toThrow(new RegExp(`not a Simulationsplan.*${sim}`));
    const list = handlers.list_floorplans({}) as { pages: { pageId: string; simulationOf?: string }[] };
    expect(list.pages.find((p) => p.pageId === sim)!.simulationOf).toBe(plan);
    expect(list.pages.find((p) => p.pageId === plan)!.simulationOf).toBeUndefined();
  });
});
