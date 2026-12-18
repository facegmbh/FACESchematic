/**
 * Data outlets against the patch panels of the schematic (SPEC-cat-verkabelung.md, Tasks 98
 * and 99): what a panel offers, the outlets in the panel list, the length of a run measured
 * along a shared trunk or estimated before a cable is drawn, the rows of the pulling list.
 */
import { describe, expect, it } from "vitest";
import type { ConnectionEdge, DeviceData, FloorplanCable, FloorplanPage, SchematicNode } from "../types";
import { computePatchPanelSchedule } from "../patchPanelSchedule";
import { datenLaengen, laengenM, mitDosen, panelsAus, streckenAus } from "../catPanels";
import { datenPruefung, datenStrecken, panelReihe } from "../catVerkabelung";
import { kabelLaenge, type KabelKontext } from "../floorplanCables";
import { kabelzugZeilen } from "../kabelzugliste";

function panelNode(id: string, label: string, portCount: number): SchematicNode {
  const ports = Array.from({ length: portCount }, (_, i) => ({
    id: `p${i + 1}`, label: `Port ${i + 1}`, signalType: "custom", direction: "passthrough", inheritsSignal: true, rearConnectorType: "rj45", frontConnectorType: "rj45",
  }));
  return { id, type: "device", position: { x: 0, y: 0 }, data: { label, deviceType: "patch-panel", ports, offCanvas: true } } as unknown as SchematicNode;
}
const kamera = { id: "cam", type: "device", position: { x: 0, y: 0 }, data: { label: "Kamera", deviceType: "generic", ports: [{ id: "eth", label: "LAN", signalType: "ethernet", direction: "bidirectional", connectorType: "rj45" }] } } as unknown as SchematicNode;

const nodes = [panelNode("pp1", "PP1", 24), panelNode("pp2", "PP2", 12), kamera];
// Port 3 of PP1 is wired at the rear in the schematic.
const edges = [{ id: "e1", source: "cam", sourceHandle: "eth", target: "pp1", targetHandle: "p3-rear", data: {} }] as unknown as ConnectionEdge[];

const gerade = (id: string, x1: number, y1: number, x2: number, y2: number, rest: Partial<FloorplanCable> = {}): FloorplanCable => ({
  id, punkteMm: [{ x: x1, y: y1 }, { x: x2, y: y2 }], verlegung: "decke", ...rest,
});

/** 1:100, room 3,00 m. The rack stands at the origin; d1 and d2 share one trunk, d3 has no cable. */
function plan(cables: FloorplanCable[]): FloorplanPage {
  return {
    id: "fp1", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6, deckenhoeheM: 3,
    groups: [{ id: "g1", label: "Datendose 2-fach" }, { id: "g2", label: "Rack" }],
    symbols: [
      { id: "r", groupId: "g2", label: "R1", positionMm: { x: 0, y: 0 }, montagehoeheM: 1, deviceNodeId: "pp1" },
      { id: "d1", groupId: "g1", label: "D1", positionMm: { x: 100, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p1" }, { panelNodeId: "pp1", portId: "p2" }] } },
      { id: "d2", groupId: "g1", label: "D2", positionMm: { x: 60, y: 40 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p4" }] } },
      { id: "d3", groupId: "g1", label: "D3", positionMm: { x: 200, y: 100 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p5" }] } },
    ],
    cables,
  } as unknown as FloorplanPage;
}
const strang = gerade("k1", 0, 0, 100, 0, { von: { art: "symbol", symbolId: "r" }, nach: { art: "symbol", symbolId: "d1" } });
const stich = gerade("k2", 60, 0, 60, 40, { nach: { art: "symbol", symbolId: "d2" } });
const t = (s: string) => s;

describe("Panels aus dem Schema", () => {
  it("counts a panel's ports and marks the one wired at the rear", () => {
    const p = panelsAus(computePatchPanelSchedule(nodes, edges));
    expect(p.map((x) => [x.id, x.label, x.ports.length, [...x.imSchema]])).toEqual([["pp1", "PP1", 24, ["p3"]], ["pp2", "PP2", 12, []]]);
  });

  it("offers patch panels only: a wall plate with passthrough ports takes no outlets", () => {
    const dose = { ...panelNode("wp", "Wanddose", 2), data: { ...panelNode("wp", "Wanddose", 2).data, deviceType: "wall-plate" } } as SchematicNode;
    expect(panelsAus(computePatchPanelSchedule([...nodes, dose], edges)).map((x) => x.id)).toEqual(["pp1", "pp2"]);
  });

  it("counts a legacy panel with rear and front ports once: 24 places, not 48", () => {
    const port = (id: string, direction: string) => ({ id, label: id, signalType: "ethernet", direction, connectorType: "rj45" });
    const alt = {
      id: "alt", type: "device", position: { x: 0, y: 0 },
      data: { label: "ALT", deviceType: "patch-panel", ports: [...Array.from({ length: 24 }, (_, i) => port(`i${i + 1}`, "input")), ...Array.from({ length: 24 }, (_, i) => port(`o${i + 1}`, "output"))] },
    } as unknown as SchematicNode;
    const p = panelsAus(computePatchPanelSchedule([alt], []))[0];
    expect(p.ports).toEqual(Array.from({ length: 24 }, (_, i) => `i${i + 1}`));
    // The plan and the Patchfeld page count the same way.
    expect(panelReihe(alt.data as DeviceData)).toEqual(p.ports);
  });
});

describe("Länge einer Strecke", () => {
  it("measures along the trunk: the branch's way starts at the rack, not where it leaves the trunk", () => {
    const page = plan([strang, stich]);
    const ctx: KabelKontext = { pages: [page] };
    const l = datenLaengen(ctx);
    expect(l.get("d1")).toEqual({ m: kabelLaenge(strang, page, ctx).gesamtM, geschaetzt: false });
    // 6 m along the trunk and 4 m of its own, 2,0 m up from the rack and 2,7 m down to the
    // outlet: 14,7 m, 10 % on top, 2 m at the rack.
    expect(l.get("d2")).toEqual({ m: 18.17, geschaetzt: false });
    expect(l.get("d2")!.m).toBeGreaterThan(kabelLaenge(stich, page, ctx).gesamtM);
  });

  it("estimates before a cable is drawn: right-angled to the panel's symbol, with the extras", () => {
    const page = plan([]);
    // d3: 200 mm + 100 mm on the sheet = 30 m, 10 % on top, 2 m at the rack.
    expect(datenLaengen({ pages: [page] }).get("d3")).toEqual({ m: 35, geschaetzt: true });
  });

  it("warns at once when the estimate is over 90 m", () => {
    const page = { ...plan([]), scaleDenominator: 500 };
    const ctx: KabelKontext = { pages: [page] };
    const l = laengenM(datenLaengen(ctx));
    // d3 at 1:500: 150 m · 1,1 + 2 m = 167 m.
    expect(l.get("d3")).toBe(167);
    const b = datenPruefung([page], panelsAus(computePatchPanelSchedule(nodes, [])), l);
    expect(b.map((x) => x.text)).toContain("D3: 167,0 m, über 90 m Installationsstrecke.");
  });
});

describe("Belegungsplan und Zugliste", () => {
  const page = plan([strang, stich]);
  const ctx: KabelKontext = { pages: [page] };
  const rows = computePatchPanelSchedule(nodes, edges);

  it("writes the outlets on the rear side of their ports and leaves a wired port alone", () => {
    const { strecken } = streckenAus(rows, ctx);
    const voll = mitDosen(rows, strecken).filter((r) => r.panelId === "pp1");
    expect(voll.slice(0, 5).map((r) => [r.rearRemoteDevice, r.rearRemoteRoom, r.rearCableId, r.rearCableLength])).toEqual([
      ["D1", "EG", "PP1.01", `${kabelLaenge(strang, page, ctx).gesamtM.toFixed(1).replace(".", ",")} m`],
      ["D1", "EG", "PP1.02", `${kabelLaenge(strang, page, ctx).gesamtM.toFixed(1).replace(".", ",")} m`],
      ["Kamera", rows.find((r) => r.rowId === "pp1:p3")!.rearRemoteRoom, rows.find((r) => r.rowId === "pp1:p3")!.rearCableId, rows.find((r) => r.rowId === "pp1:p3")!.rearCableLength],
      ["D2", "EG", "PP1.04", "18,2 m"],
      ["D3", "EG", "PP1.05", "35,0 m"],
    ]);
    expect(mitDosen(rows, [])).toBe(rows);
  });

  it("lists a row per connector in the pulling list, the drawn cables not once more", () => {
    const daten = streckenAus(rows, ctx);
    const z = kabelzugZeilen(ctx, t, daten);
    expect(z.map((r) => [r.nr, r.typ, r.von, r.nach, r.laengeM, r.bemerkung])).toEqual([
      ["PP1.01", "Cat.7 S/FTP", "PP1", "D1", kabelLaenge(strang, page, ctx).gesamtM, ""],
      ["PP1.02", "Cat.7 S/FTP", "PP1", "D1", kabelLaenge(strang, page, ctx).gesamtM, ""],
      ["PP1.04", "Cat.7 S/FTP", "PP1", "D2", 18.17, ""],
      ["PP1.05", "Cat.7 S/FTP", "PP1", "D3", 35, "estimated"],
    ]);
    // Without the outlets the two drawn cables stand there as cables without a reference.
    expect(kabelzugZeilen(ctx, t)).toHaveLength(2);
    expect(datenStrecken([page], panelsAus(rows))).toHaveLength(4);
  });
});
