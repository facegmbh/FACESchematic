/**
 * The 19″ Keystone-Modulträger on the Patchfeld page: comes empty, each slot takes its own
 * module, a connection runs through a slot and comes out of it again, and a slot an outlet
 * of the floor plan lies on is never given to a connection as well.
 *
 * The store reads editor preferences from localStorage at import time, so a minimal
 * in-memory localStorage is installed before the store is imported.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import fixture from "../testSchematic/schematic.json";
import { getBundledTemplates } from "../templateApi";
import { KEYSTONE_MODULE, istDSerie, mitModul, modulVon } from "../keystoneModule";
import type { DeviceData, FloorplanPage, Port, SchematicFile } from "../types";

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
  if (!globalThis.crypto?.randomUUID) {
    (globalThis as { crypto?: unknown }).crypto = { randomUUID: () => "test-" + Math.random().toString(36).slice(2) };
  }
  ({ useSchematicStore } = await import("../store"));
});

beforeEach(() => {
  useSchematicStore.getState().importFromJSON(structuredClone(fixture as unknown as SchematicFile));
});

const traeger = () => getBundledTemplates().find((t) => t.label === "Keystone-Modulträger 19″ 1 HE 24-fach")!;

const leer: Port = { id: "p1", label: "Platz 1", signalType: "custom", direction: "passthrough", inheritsSignal: true };

describe("Keystone-Module", () => {
  it("puts a module on both faces with its signal", () => {
    const p = mitModul(leer, "rj45");
    expect(p).toMatchObject({ rearConnectorType: "rj45", frontConnectorType: "rj45", signalType: "ethernet" });
    expect(p.inheritsSignal).toBeUndefined();
    expect(modulVon(p)).toBe("rj45");
  });

  it("takes a module out again and keeps id and label", () => {
    const p = mitModul(mitModul(leer, "hdmi"), "");
    expect(p).toEqual(leer);
    expect(modulVon(p)).toBe("");
  });

  it("drops genders a former connector had", () => {
    const xlr = { ...mitModul(leer, "xlr-3"), rearGender: "female", frontGender: "female" } as Port;
    const p = mitModul(xlr, "lc");
    expect(p.rearGender).toBeUndefined();
    expect(p).toMatchObject({ frontConnectorType: "lc", signalType: "fiber" });
  });

  it("knows the connectors that come in a D-size housing", () => {
    expect(istDSerie("xlr-3")).toBe(true);
    expect(istDSerie("ethercon")).toBe(true);
    expect(istDSerie("rj45")).toBe(false);
    expect(istDSerie("bnc")).toBe(false);
    expect(KEYSTONE_MODULE.every((m) => m.connector && m.signal)).toBe(true);
  });
});

describe("Keystone-Modulträger im Projekt", () => {
  it("is in the library as an empty 24-slot patch panel", () => {
    const tpl = traeger();
    expect(tpl.deviceType).toBe("patch-panel");
    expect(tpl.ports).toHaveLength(24);
    expect(tpl.ports.every((p) => p.direction === "passthrough" && modulVon(p) === "")).toBe(true);
  });

  it("takes a module, runs a connection through it and lets it go again", () => {
    const store = useSchematicStore.getState();
    const id = store.addOffCanvasPanel(traeger());
    const data = () => useSchematicStore.getState().nodes.find((n) => n.id === id)!.data as DeviceData;
    const slot = data().ports[0];
    store.updateDevice(id, { ...data(), ports: data().ports.map((p) => (p.id === slot.id ? mitModul(p, "xlr-3") : p)) });
    expect(modulVon(data().ports[0])).toBe("xlr-3");

    // edge-7: FOH Console XLR out → Amp XLR in.
    const hop = { panelNodeId: id, portId: slot.id };
    expect(useSchematicStore.getState().addEdgePatchHop("edge-7", hop)).toBe(true);
    useSchematicStore.getState().removePatchHop(id, slot.id);
    const e = useSchematicStore.getState().edges.find((x) => x.id === "edge-7")!;
    expect(e.data?.patchHops).toBeUndefined();
  });

  it("takes out only the slot asked for when a connection runs through two panels", () => {
    const store = useSchematicStore.getState();
    const a = store.addOffCanvasPanel(traeger());
    const b = store.addOffCanvasPanel(traeger());
    for (const id of [a, b]) {
      const d = useSchematicStore.getState().nodes.find((n) => n.id === id)!.data as DeviceData;
      useSchematicStore.getState().updateDevice(id, { ...d, ports: d.ports.map((p) => mitModul(p, "xlr-3")) });
    }
    const port = (id: string) => (useSchematicStore.getState().nodes.find((n) => n.id === id)!.data as DeviceData).ports[3].id;
    expect(useSchematicStore.getState().addEdgePatchHop("edge-7", { panelNodeId: a, portId: port(a) })).toBe(true);
    expect(useSchematicStore.getState().addEdgePatchHop("edge-7", { panelNodeId: b, portId: port(b) })).toBe(true);
    useSchematicStore.getState().removePatchHop(a, port(a));
    const e = useSchematicStore.getState().edges.find((x) => x.id === "edge-7")!;
    expect(e.data?.patchHops).toEqual([{ panelNodeId: b, portId: port(b) }]);
  });

  it("never gives a slot an outlet lies on to a connection", () => {
    const store = useSchematicStore.getState();
    const id = store.addOffCanvasPanel(traeger());
    const d = useSchematicStore.getState().nodes.find((n) => n.id === id)!.data as DeviceData;
    useSchematicStore.getState().updateDevice(id, { ...d, ports: d.ports.map((p) => mitModul(p, "xlr-3")) });
    const plan = {
      id: "fp-x", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6,
      groups: [{ id: "g", label: "Datendose" }],
      symbols: [{ id: "d1", groupId: "g", label: "D1", positionMm: { x: 0, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: id, nr: 2 }] } }],
      cables: [],
    } as unknown as FloorplanPage;
    useSchematicStore.setState({ pages: [...useSchematicStore.getState().pages, plan] });
    expect(useSchematicStore.getState().addEdgePatchHop("edge-7", { panelNodeId: id, portId: d.ports[1].id })).toBe(false);
    expect(useSchematicStore.getState().addEdgePatchHop("edge-7", { panelNodeId: id, portId: d.ports[2].id })).toBe(true);
  });
});
