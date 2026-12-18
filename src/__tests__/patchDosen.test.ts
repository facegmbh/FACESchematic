/**
 * Data outlets laid on a patch panel in the floor plan, seen from the Patchfeld page: number n
 * is the n-th visible port of the panel, and such a port is taken.
 */
import { describe, expect, it } from "vitest";
import type { ConnectionEdge, FloorplanPage, SchematicNode } from "../types";
import { dosenAnPorts } from "../patchDosen";
import { getPanelOccupancy, resolvePortDisplay } from "../patchCircuits";
import { computePatchPanelSchedule } from "../patchPanelSchedule";
import { panelsAus } from "../catPanels";
import { datenStrecken } from "../catVerkabelung";

function panelNode(id: string, label: string, portCount: number, hidden: string[] = []): SchematicNode {
  const ports = Array.from({ length: portCount }, (_, i) => ({
    id: `p${i + 1}`, label: `Port ${i + 1}`, signalType: "custom", direction: "passthrough", inheritsSignal: true, rearConnectorType: "rj45", frontConnectorType: "rj45",
  }));
  return { id, type: "device", position: { x: 0, y: 0 }, data: { label, deviceType: "patch-panel", ports, offCanvas: true, hiddenPorts: hidden } } as unknown as SchematicNode;
}
const sw = { id: "sw", type: "device", position: { x: 0, y: 0 }, data: { label: "Switch", deviceType: "network-switch", ports: [{ id: "lan5", label: "LAN 5", signalType: "ethernet", direction: "bidirectional", connectorType: "rj45" }] } } as unknown as SchematicNode;

const plan = {
  id: "fp1", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6,
  groups: [{ id: "g1", label: "Datendose 2-fach" }],
  symbols: [
    { id: "d1", groupId: "g1", label: "D1", positionMm: { x: 10, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p1" }, { panelNodeId: "pp1", portId: "p2" }] } },
    { id: "d2", groupId: "g1", label: "", positionMm: { x: 20, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p4" }] } },
    { id: "d3", groupId: "g1", label: "D3", positionMm: { x: 30, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "weg", portId: "p1" }] } },
  ],
  cables: [],
} as unknown as FloorplanPage;

describe("dosenAnPorts", () => {
  it("puts number n on the n-th port of the panel", () => {
    const m = dosenAnPorts([panelNode("pp1", "PP1", 8)], [plan]).get("pp1")!;
    expect([...m.keys()]).toEqual(["p1", "p2", "p4"]);
    expect(m.get("p1")).toMatchObject({ nummer: "PP1.01", dose: "D1", plan: "EG", symbolId: "d1" });
    expect(m.get("p4")).toMatchObject({ nummer: "PP1.04", dose: "Datendose 2-fach" });
  });

  it("keeps an outlet on its port when a port before it is hidden; the number follows the port", () => {
    const nodes = [panelNode("pp1", "PP1", 8, ["p2"])];
    const m = dosenAnPorts(nodes, [plan]).get("pp1")!;
    // Port 2 is hidden: the outlet on it has no number, the one on port 4 stays there as number 3.
    expect([...m.keys()]).toEqual(["p1", "p4"]);
    expect(m.get("p4")?.nummer).toBe("PP1.03");
    const strecken = datenStrecken([plan], panelsAus(computePatchPanelSchedule(nodes, [])));
    expect(strecken.map((s) => [s.nummer, s.portId])).toEqual([["PP1.01", "p1"], ["PP1.03", "p4"]]);
  });

  it("ignores panels that are gone and numbers beyond the panel", () => {
    const m = dosenAnPorts([panelNode("pp1", "PP1", 2)], [plan]);
    expect([...m.keys()]).toEqual(["pp1"]);
    expect([...m.get("pp1")!.keys()]).toEqual(["p1", "p2"]);
  });
});

describe("Patchfeld-Ansicht mit Dosen", () => {
  const nodes = [panelNode("pp1", "PP1", 8), sw];
  const dosen = dosenAnPorts(nodes, [plan]);
  const occ = getPanelOccupancy(nodes, []);

  it("shows a port taken by an outlet instead of spare", () => {
    const d = resolvePortDisplay("pp1", "p1", occ, nodes, [], () => "—", dosen.get("pp1")?.get("p1"));
    expect(d?.kind).toBe("dose");
    expect(d?.rear).toMatchObject({ cableLabel: "PP1.01", farLabel: "D1", farPortLabel: "EG" });
    expect(d?.front).toBeUndefined();
  });

  it("keeps the outlet at the rear when the front is wired in the schematic", () => {
    const edges = [{ id: "e1", source: "pp1", sourceHandle: "p1-front", target: "sw", targetHandle: "lan5", data: { signalType: "ethernet" } }] as unknown as ConnectionEdge[];
    const o = getPanelOccupancy(nodes, edges);
    const d = resolvePortDisplay("pp1", "p1", o, nodes, edges, () => "N01", dosen.get("pp1")?.get("p1"));
    expect(d?.kind).toBe("wired");
    expect(d?.rear?.cableLabel).toBe("PP1.01");
    expect(d?.front).toMatchObject({ cableLabel: "N01", farLabel: "Switch" });
  });

  it("puts a station's switch on the front and its device beyond the outlet on the rear", () => {
    const cam = { id: "cam", type: "device", position: { x: 0, y: 0 }, data: { label: "Kamera", deviceType: "ip-camera", ports: [{ id: "lan", label: "LAN", signalType: "ethernet", direction: "bidirectional", connectorType: "rj45" }] } } as unknown as SchematicNode;
    const ns = [...nodes, cam];
    const edges = [{ id: "e1", source: "cam", sourceHandle: "lan", target: "sw", targetHandle: "lan5", data: { signalType: "ethernet", patchHops: [{ panelNodeId: "pp1", portId: "p1" }] } }] as unknown as ConnectionEdge[];
    const o = getPanelOccupancy(ns, edges);
    const d = resolvePortDisplay("pp1", "p1", o, ns, edges, () => "N01", dosen.get("pp1")?.get("p1"));
    expect(d?.kind).toBe("hop");
    expect(d?.front?.farLabel).toBe("Switch");
    expect(d?.rear?.farLabel).toBe("Kamera");
    expect(d?.rear?.farPortLabel).toContain("PP1.01");
    // The panel list: the outlet holds the rear, the port is not "wired in the schematic".
    const rows = computePatchPanelSchedule(ns, edges);
    expect(panelsAus(rows)[0].imSchema.has("p1")).toBe(false);
  });

  it("leaves spare ports spare", () => {
    expect(resolvePortDisplay("pp1", "p3", occ, nodes, [], () => "—", dosen.get("pp1")?.get("p3"))).toBeNull();
  });
});

describe("patchableConnections", () => {
  it("leaves out power, direct attachments and a stub's second leg", async () => {
    const { patchableConnections } = await import("../patchCircuits");
    const stub = { id: "st", type: "stub-label", position: { x: 0, y: 0 }, data: {} } as unknown as SchematicNode;
    const e = (id: string, data: object, source = "sw") => ({ id, source, target: "pp1", data }) as unknown as ConnectionEdge;
    const list = patchableConnections(
      [e("a", { signalType: "ethernet" }), e("b", { signalType: "power-l1" }), e("c", { signalType: "hdmi", directAttach: true }), e("d", { signalType: "ethernet", linkedConnectionId: "x" }, "st"), e("f", {})],
      [sw, stub],
    );
    expect(list.map((x) => x.id)).toEqual(["a"]);
  });
});
