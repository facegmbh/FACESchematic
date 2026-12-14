import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSchematicStore } from "../store";
import { leeresNetzwerk, vlanAusProfil } from "../netzwerk";
import { mitStand, netzwerkExport } from "../netzExport";
import type { ConnectionEdge, DeviceData, NetzwerkEinstellungen, NetzwerkExportPort, Port, SchematicNode } from "../types";

/**
 * Acceptance „Mikulla nachgezeichnet“ (SPEC-netzwerk-vlan.md): the fixture of Odoo's
 * face_netzplan (tests/test_netzplan.py, MIKULLA and mikulla_drawing(), origin/prelive
 * 14.12.2026) drawn as a real schematic. The export block must carry the same ports as the
 * hand-made block Odoo's test imports — so Odoo comes to the same sums.
 */
// [floor, room, device, ports, vlan, poe, status, note] — copied from test_netzplan.py.
const MIKULLA: [string | null, string, string, number, string, "yes" | "no" | "open", "fixed" | "reserve", string | null][] = [
  [null, "Büro A. Mikulla", "Fernseher", 2, "steuerung", "no", "fixed", null],
  [null, "Büro A. Mikulla", "Videobar", 1, "steuerung", "no", "reserve", "Ports/PoE je nach Modell"],
  [null, "Büro A. Mikulla", "Sprechstelle", 1, "kamera", "yes", "fixed", null],
  [null, "Besprechungsraum", "Fernseher", 2, "steuerung", "no", "fixed", null],
  [null, "Besprechungsraum", "Videobar", 1, "steuerung", "open", "reserve", "Ports/PoE je nach Modell"],
  ["1. OG", "Besprechungsraum 1. OG", "Display", 1, "steuerung", "no", "fixed", null],
  ["1. OG", "Besprechungsraum 1. OG", "Videobar", 1, "steuerung", "open", "reserve", "Ports/PoE je nach Modell"],
  ["1. OG", "Besprechungsraum 1. OG", "Sprechstelle", 1, "kamera", "yes", "fixed", null],
  [null, "Aufenthaltsraum", "Display", 1, "steuerung", "no", "fixed", null],
  [null, "Technikraum (Serverschrank)", "SymBox / FACE Control Server", 1, "steuerung", "no", "fixed", "direkt im Schrank gepatcht"],
  [null, "Technikraum (Serverschrank)", "SymBox / FACE Control Server", 1, "dante_primary", "no", "fixed", "direkt im Schrank gepatcht"],
  [null, "Technikraum (Serverschrank)", "Alarmanlage", 2, "steuerung", "open", "fixed", "direkt im Schrank gepatcht"],
  [null, "Flur", "Fernseher", 2, "steuerung", "no", "fixed", null],
  [null, "Ausstellung", "Touch-Display", 2, "steuerung", "no", "fixed", null],
  ["2. OG", "Konferenz 2. OG", "Audiotechnik", 6, "dante_primary", "open", "fixed", null],
  ["2. OG", "Konferenz 2. OG", "Konferenztechnik", 4, "steuerung", "open", "fixed", "Projektor, Wireless Conferencing, Ferneinwahl-PC u. a."],
  ["2. OG", "Konferenz 2. OG", "Sprechstelle", 1, "kamera", "yes", "fixed", null],
  ["2. OG", "Flur 2. OG", "Kamera", 1, "kamera", "yes", "fixed", null],
  [null, "verteilt", "Kamera", 6, "kamera", "yes", "fixed", "Standorte noch festlegen"],
  [null, "verteilt", "Sprechanlage", 3, "kamera", "yes", "fixed", null],
];
const FLOORS: Record<string, number> = { "1. OG": 1, "2. OG": 2 };

/** mikulla_drawing()'s port list, as Odoo's test builds it by hand. */
function odooFixturePorts() {
  return MIKULLA.flatMap(([floor, room, device, count, code, poe, status, note], i) =>
    Array.from({ length: count }, (_, k) => ({
      nodeId: `n${i}`, portId: `p${k}`, geraet: device, raum: room,
      geschoss: floor ? FLOORS[floor] : undefined, vlanKey: code, poeW: poe === "yes" ? 7 : 0,
      poeUnbekannt: poe === "open", netzStatus: (status === "reserve" ? "reserve" : "fest") as NetzwerkExportPort["netzStatus"],
      switchNodeId: "sw1", ueberPatchfeld: note && note.includes("direkt") ? [] : ["pp1"],
      notiz: note ?? undefined,
    })));
}

/** The same building as a schematic: rooms with storeys, devices, a patch panel and a switch in the rack. */
function mikullaZeichnung() {
  const nodes: SchematicNode[] = [];
  const edges: ConnectionEdge[] = [];
  const raeume = new Map<string, string>();
  const raum = (label: string, geschoss?: number, parentId?: string, rack = false) => {
    const id = `r${nodes.length}`;
    nodes.push({ id, type: "room", position: { x: 0, y: 0 }, ...(parentId ? { parentId } : {}), data: { label, ...(geschoss !== undefined ? { geschoss } : {}), ...(rack ? { isEquipmentRack: true } : {}) } } as SchematicNode);
    raeume.set(label, id);
    return id;
  };
  for (const [floor, room] of MIKULLA) if (!raeume.has(room)) raum(room, floor ? FLOORS[floor] : undefined);
  const rack = raum("Technikraum", undefined, raeume.get("Technikraum (Serverschrank)"), true);
  const swPorts: Port[] = Array.from({ length: 48 }, (_, i) => ({ id: `s${i + 1}`, label: `${i + 1}`, direction: "bidirectional", signalType: "ethernet" }));
  swPorts.push({ id: "up", label: "SFP+ 1", direction: "bidirectional", signalType: "fiber", linkSpeed: "10G" });
  nodes.push({ id: "sw1", type: "device", parentId: rack, position: { x: 0, y: 0 }, data: { label: "Switch 1", deviceType: "network-switch", ports: swPorts, poeBudgetW: 370 } as DeviceData } as SchematicNode);
  const ppPorts: Port[] = Array.from({ length: 48 }, (_, i) => ({ id: `pp${i + 1}`, label: `${i + 1}`, direction: "passthrough", signalType: "ethernet" }));
  nodes.push({ id: "pp1", type: "device", parentId: rack, position: { x: 0, y: 0 }, data: { label: "Patchfeld 1", deviceType: "patch-panel", ports: ppPorts } as DeviceData } as SchematicNode);

  let swFrei = 1;
  let ppFrei = 1;
  MIKULLA.forEach(([, room, device, count, code, poe, status, note], i) => {
    const ports: Port[] = Array.from({ length: count }, (_, k) => ({
      id: `p${k}`, label: `LAN ${k + 1}`, direction: "bidirectional",
      signalType: code.startsWith("dante") ? "dante" : "ethernet",
      networkConfig: { vlanKey: code },
      ...(poe === "yes" ? { poeDrawW: 7 } : {}),
      ...(poe === "open" ? { poeUnbekannt: true } : {}),
      ...(note ? { notes: note } : {}),
    }));
    nodes.push({
      id: `n${i}`, type: "device", parentId: raeume.get(room), position: { x: 0, y: 0 },
      data: { label: device, deviceType: device === "Kamera" ? "ip-camera" : "display", ports, ...(status === "reserve" ? { netzStatus: "reserve" } : {}) } as DeviceData,
    } as SchematicNode);
    for (const p of ports) {
      const sw = `s${swFrei++}`;
      if (note?.includes("direkt")) {
        edges.push({ id: `e-n${i}-${p.id}`, source: `n${i}`, sourceHandle: p.id, target: "sw1", targetHandle: sw, data: { signalType: "ethernet" } } as ConnectionEdge);
      } else {
        const pp = `pp${ppFrei++}`;
        edges.push({ id: `e-n${i}-${p.id}`, source: `n${i}`, sourceHandle: p.id, target: "pp1", targetHandle: `${pp}-rear`, data: { signalType: "ethernet" } } as ConnectionEdge);
        edges.push({ id: `e-${pp}`, source: "pp1", sourceHandle: `${pp}-front`, target: "sw1", targetHandle: sw, data: { signalType: "ethernet" } } as ConnectionEdge);
      }
    }
  });
  let netz: NetzwerkEinstellungen = leeresNetzwerk();
  for (const c of ["steuerung", "dante_primary", "kamera", "management"]) netz = { ...netz, vlans: [...netz.vlans, vlanAusProfil(netz, c)] };
  return { nodes, edges, netz: { ...netz, routing: "any_to_any" as const, wlanNativIn: "steuerung" } };
}

const vergleichbar = (p: Partial<NetzwerkExportPort>) =>
  JSON.stringify([p.nodeId, p.portId, p.geraet, p.raum, p.geschoss ?? null, p.vlanKey, p.poeW, !!p.poeUnbekannt, p.netzStatus, p.switchNodeId, p.ueberPatchfeld, p.notiz ?? null]);

describe("acceptance: Mikulla nachgezeichnet", () => {
  vi.stubGlobal("localStorage", memoryStorage());
  beforeEach(() => useSchematicStore.getState().newSchematic());

  it("the saved file's export block carries the ports of Odoo's fixture, and the same sums", () => {
    const { nodes, edges, netz } = mikullaZeichnung();
    useSchematicStore.setState({ nodes, edges, netzwerk: netz });
    const file = useSchematicStore.getState().exportToJSON();
    const ex = file.netzwerk!.export!;

    // Port for port what Odoo's test feeds the import (tagged, port label, device type etc. extra).
    expect(ex.ports.map(vergleichbar).sort()).toEqual(odooFixturePorts().map(vergleichbar).sort());

    // The sums test_01_mikulla_aus_zeichnung checks.
    expect(ex.ports).toHaveLength(40);
    const jeVlan = (k: string) => ex.ports.filter((p) => p.vlanKey === k).length;
    expect([jeVlan("steuerung"), jeVlan("dante_primary"), jeVlan("kamera")]).toEqual([20, 7, 13]);
    expect(ex.ports.filter((p) => p.poeW > 0)).toHaveLength(13);
    expect(ex.ports.filter((p) => p.poeUnbekannt)).toHaveLength(14);
    expect(ex.ports.filter((p) => p.netzStatus === "reserve")).toHaveLength(3);
    const zeilenOhneGeschoss = new Set(ex.ports.filter((p) => p.geschoss === undefined).map((p) => p.nodeId));
    expect(zeilenOhneGeschoss.size).toBe(13);

    // One Verteiler: "Technikraum · Switch 1", uplink 10G, PoE budget, its port table.
    expect(ex.switches).toHaveLength(1);
    expect(ex.switches[0]).toMatchObject({ nodeId: "sw1", name: "Switch 1", rack: "Technikraum", poeBudgetW: 370 });
    expect(ex.switches[0].ports.find((p) => p.portId === "s1")).toMatchObject({ modus: "access", untagged: "steuerung", gegenstelle: "Fernseher (LAN 1)" });
    expect(ex.switches[0].ports.find((p) => p.portId === "s3")).toMatchObject({ modus: "access", untagged: "steuerung", gegenstelle: "Videobar" });
  });

  it("the export is derived: not held in the editor, rebuilt on load, stamped only when saved", () => {
    const { nodes, edges, netz } = mikullaZeichnung();
    useSchematicStore.setState({ nodes, edges, netzwerk: netz });
    const s = useSchematicStore.getState;
    const file = s().exportToJSON();
    expect(file.netzwerk!.export!.stand).toBeUndefined();
    // Same content, same file: the "changed since saved" fingerprint stays put.
    expect(JSON.stringify(s().exportToJSON())).toBe(JSON.stringify(file));
    expect(mitStand(file, new Date("2026-12-14T18:00:00Z")).netzwerk!.export!.stand).toBe("2026-12-14T18:00:00.000Z");

    s().importFromJSON(structuredClone(file));
    expect(s().netzwerk.export).toBeUndefined();
    expect(s().exportToJSON().netzwerk!.export!.ports).toHaveLength(40);
  });

  it("no block in a drawing without network", () => {
    expect(netzwerkExport([{ id: "a", type: "device", position: { x: 0, y: 0 }, data: { label: "Amp", deviceType: "amplifier", ports: [] } } as unknown as SchematicNode], [], [], leeresNetzwerk())).toBeUndefined();
  });
});

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}
