import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSchematicStore } from "../store";
import { migrateSchematic, CURRENT_SCHEMA_VERSION } from "../migrations";
import {
  geraeteOrte,
  leeresNetzwerk,
  raumGeschoss,
  standardVlansErgaenzen,
  vlanAendern,
  vlanNummernAbgleichen,
  vorbelegen,
} from "../netzwerk";
import type { ConnectionEdge, DeviceData, DeviceTemplate, FloorplanPage, NetzwerkEinstellungen, Port, SchematicNode } from "../types";

const eth = (id: string, extra: Partial<Port> = {}): Port => ({ id, label: id, direction: "bidirectional", signalType: "ethernet", ...extra });
const dev = (id: string, deviceType: string, ports: Port[], extra: Partial<DeviceData> = {}, parentId?: string): SchematicNode => ({
  id, type: "device", position: { x: 0, y: 0 }, ...(parentId ? { parentId } : {}),
  data: { label: id, deviceType, ports, ...extra } as DeviceData,
} as SchematicNode);
const room = (id: string, geschoss?: number, parentId?: string): SchematicNode => ({
  id, type: "room", position: { x: 0, y: 0 }, ...(parentId ? { parentId } : {}),
  data: { label: id, ...(geschoss !== undefined ? { geschoss } : {}) },
} as SchematicNode);
const portOf = (nodes: SchematicNode[], nodeId: string, portId: string) =>
  (nodes.find((n) => n.id === nodeId)!.data as DeviceData).ports.find((p) => p.id === portId)!;
const steuerungsTabelle = (): NetzwerkEinstellungen => standardVlansErgaenzen(leeresNetzwerk(), []);

describe("old drawings (acceptance: „Alte Zeichnungen“)", () => {
  it("a drawing with VLAN numbers on ports loads with vlanKey and a VLAN table", () => {
    const file = {
      version: 53,
      nodes: [
        dev("A", "control-processor", [eth("a1", { networkConfig: { vlan: 10, ip: "10.0.10.5" } }), eth("a2", { networkConfig: { vlan: 20 } })]),
        dev("B", "display", [eth("b1", { networkConfig: { vlan: 10 } })]),
        dev("C", "display", [eth("c1", { networkConfig: { ip: "10.0.10.9" } })]),
      ],
      edges: [],
    };
    const m = migrateSchematic(JSON.parse(JSON.stringify(file)));
    expect(m.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(m.netzwerk.vlans).toEqual([
      { key: "vlan10", profil: "steuerung", name: "VLAN 10", nummer: 10, quelle: "vorschlag" },
      { key: "vlan20", profil: "steuerung", name: "VLAN 20", nummer: 20, quelle: "vorschlag" },
    ]);
    expect(portOf(m.nodes, "A", "a1").networkConfig).toEqual({ vlan: 10, vlanKey: "vlan10", ip: "10.0.10.5" });
    expect(portOf(m.nodes, "A", "a2").networkConfig?.vlanKey).toBe("vlan20");
    expect(portOf(m.nodes, "B", "b1").networkConfig?.vlanKey).toBe("vlan10");
    // A port without a number stays without key: migration maps, it does not assign.
    expect(portOf(m.nodes, "C", "c1").networkConfig).toEqual({ ip: "10.0.10.9" });
  });

  it("a drawing without VLANs gets an empty block", () => {
    const m = migrateSchematic({ version: 53, nodes: [dev("A", "display", [eth("a1")])], edges: [] });
    expect(m.netzwerk).toEqual({ vlans: [] });
  });

  it("on load the number follows the key, not the other way round", () => {
    const file = {
      version: CURRENT_SCHEMA_VERSION,
      netzwerk: { vlans: [{ key: "steuerung", profil: "steuerung", name: "Steuerung", nummer: 120, quelle: "it" }] },
      nodes: [dev("A", "display", [eth("a1", { networkConfig: { vlanKey: "steuerung", vlan: 10 } })])],
      edges: [],
    };
    const m = migrateSchematic(JSON.parse(JSON.stringify(file)));
    expect(portOf(m.nodes, "A", "a1").networkConfig?.vlan).toBe(120);
  });
});

describe("pre-assignment (Vorbelegung)", () => {
  const nodes = (): SchematicNode[] => [
    dev("dsp", "dsp", [
      { id: "d1", label: "Dante Pri", direction: "bidirectional", signalType: "dante", danteNetz: "primary" },
      { id: "d2", label: "Dante Sec", direction: "bidirectional", signalType: "dante", danteNetz: "secondary" },
      eth("ctl"),
    ]),
    dev("enc", "avoip-encoder", [eth("e1")]),
    dev("cam", "ip-camera", [eth("c1")]),
    dev("sw", "network-switch", [eth("s1"), eth("s2")]),
    dev("pp", "patch-panel", [{ id: "p1", label: "1", direction: "passthrough", signalType: "ethernet" }]),
    dev("tv", "display", [eth("t1", { addressable: false }), { id: "hdmi", label: "HDMI", direction: "input", signalType: "hdmi" }]),
  ];

  it("does nothing while the table is empty", () => {
    const n = nodes();
    const r = vorbelegen(n, leeresNetzwerk());
    expect(r.geaendert).toBe(false);
    expect(r.nodes).toBe(n);
  });

  it("puts each port where it belongs, creating missing VLANs from the profile", () => {
    const r = vorbelegen(nodes(), steuerungsTabelle());
    const key = (n: string, p: string) => portOf(r.nodes, n, p).networkConfig?.vlanKey;
    expect(key("dsp", "d1")).toBe("dante_primary");
    expect(key("dsp", "d2")).toBe("dante_secondary");
    expect(key("dsp", "ctl")).toBe("steuerung");
    expect(key("enc", "e1")).toBe("jap");
    expect(key("cam", "c1")).toBe("kamera");
    // Infrastructure and unticked / non-network ports get nothing.
    expect(key("sw", "s1")).toBeUndefined();
    expect(key("pp", "p1")).toBeUndefined();
    expect(key("tv", "t1")).toBeUndefined();
    expect(key("tv", "hdmi")).toBeUndefined();
    // Secondary and JAP were not in the standard table: created from their profiles.
    const sec = r.netz.vlans.find((v) => v.key === "dante_secondary")!;
    expect(sec).toMatchObject({ profil: "dante_secondary", nummer: 21, quelle: "vorschlag" });
    expect(r.netz.vlans.find((v) => v.key === "jap")?.nummer).toBe(40);
    expect(portOf(r.nodes, "dsp", "d2").networkConfig?.vlan).toBe(21);
  });

  it("JAP in VLAN-switching goes to jap_vlan with the AMP subnet", () => {
    const r = vorbelegen(nodes(), { ...steuerungsTabelle(), japBetrieb: "vlan" });
    expect(portOf(r.nodes, "enc", "e1").networkConfig?.vlanKey).toBe("jap_vlan");
    expect(r.netz.vlans.find((v) => v.key === "jap_vlan")).toMatchObject({ nummer: 100, subnetz: "172.27.0.0/16" });
  });

  it("never overwrites a key that is set, and can be limited to some ports", () => {
    const n = nodes();
    (n[0].data as DeviceData).ports[2].networkConfig = { vlanKey: "management" };
    const r = vorbelegen(n, steuerungsTabelle(), new Set(["dsp:ctl", "cam"]));
    expect(portOf(r.nodes, "dsp", "ctl").networkConfig?.vlanKey).toBe("management");
    expect(portOf(r.nodes, "dsp", "d1").networkConfig?.vlanKey).toBeUndefined();
    expect(portOf(r.nodes, "cam", "c1").networkConfig?.vlanKey).toBe("kamera");
  });

  it("standard VLANs: Steuerung, Dante Primary, Kamera, Management, plus JAP when there is JAP", () => {
    expect(standardVlansErgaenzen(leeresNetzwerk(), []).vlans.map((v) => `${v.key}:${v.nummer}`))
      .toEqual(["steuerung:10", "dante_primary:20", "kamera:30", "management:99"]);
    expect(standardVlansErgaenzen(leeresNetzwerk(), nodes()).vlans.map((v) => v.key)).toContain("jap");
  });
});

describe("the key rule: ports follow the table", () => {
  it("changing a number changes every port, without touching a port", () => {
    const r = vorbelegen([dev("A", "display", [eth("a")]), dev("B", "touch-panel", [eth("b")])], steuerungsTabelle());
    const netz = vlanAendern(r.netz, "steuerung", { nummer: 120, quelle: "it" });
    const a = vlanNummernAbgleichen(r.nodes, netz);
    expect(portOf(a.nodes, "A", "a").networkConfig).toEqual({ vlanKey: "steuerung", vlan: 120 });
    expect(portOf(a.nodes, "B", "b").networkConfig).toEqual({ vlanKey: "steuerung", vlan: 120 });
    expect(vlanNummernAbgleichen(a.nodes, netz).nodes).toBe(a.nodes);
  });

  it("values from the IT stay locked unless asked for", () => {
    let netz = vlanAendern(steuerungsTabelle(), "steuerung", { nummer: 120, subnetz: "192.168.120.0/24", quelle: "it" });
    netz = vlanAendern(netz, "steuerung", { nummer: 11, name: "Mediensteuerung" });
    expect(netz.vlans[0]).toMatchObject({ key: "steuerung", nummer: 120, subnetz: "192.168.120.0/24", name: "Mediensteuerung" });
    netz = vlanAendern(netz, "steuerung", { nummer: 121, quelle: "face" }, true);
    expect(netz.vlans[0]).toMatchObject({ nummer: 121, quelle: "face" });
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

describe("in the editor", () => {
  vi.stubGlobal("localStorage", memoryStorage());
  const tpl = (deviceType: string, ports: Port[]): DeviceTemplate => ({ deviceType, label: deviceType, ports });
  beforeEach(() => {
    useSchematicStore.getState().newSchematic();
  });

  it("a placed device gets its VLAN only once the table is in use", () => {
    const s = useSchematicStore.getState;
    s().addDevice(tpl("display", [eth("x")]), { x: 0, y: 0 });
    const erstes = s().nodes.find((n) => n.type === "device")!;
    expect((erstes.data as DeviceData).ports[0].networkConfig?.vlanKey).toBeUndefined();

    s().addStandardVlans();
    expect((s().nodes.find((n) => n.id === erstes.id)!.data as DeviceData).ports[0].networkConfig).toEqual({ vlanKey: "steuerung", vlan: 10 });

    s().addDevice(tpl("ip-camera", [eth("x")]), { x: 300, y: 0 });
    const kamera = s().nodes.find((n) => n.type === "device" && (n.data as DeviceData).deviceType === "ip-camera")!;
    expect((kamera.data as DeviceData).ports[0].networkConfig).toEqual({ vlanKey: "kamera", vlan: 30 });
  });

  it("a connected port gets its VLAN; a cleared one stays cleared", () => {
    const s = useSchematicStore.getState;
    s().addNetzwerkVlan("steuerung");
    const nodes = [dev("A", "display", [eth("a", { networkConfig: { vlanKey: "x-weg" } }), eth("b")]), dev("SW", "network-switch", [eth("s1")])];
    useSchematicStore.setState({ nodes: nodes.map((n) => structuredClone(n)) });
    s().setPortVlan(["A:a"], undefined);
    expect(portOf(s().nodes, "A", "a").networkConfig?.vlanKey).toBeUndefined();
    const edge: ConnectionEdge = { id: "e1", source: "A", sourceHandle: "b", target: "SW", targetHandle: "s1", data: { signalType: "ethernet" } };
    useSchematicStore.setState({ edges: [edge] });
    expect(portOf(s().nodes, "A", "b").networkConfig?.vlanKey).toBe("steuerung");
    expect(portOf(s().nodes, "A", "a").networkConfig?.vlanKey).toBeUndefined();
    expect(portOf(s().nodes, "SW", "s1").networkConfig?.vlanKey).toBeUndefined();
  });

  it("the number at the port follows a table change, and undo brings both back", () => {
    const s = useSchematicStore.getState;
    s().addStandardVlans();
    s().addDevice(tpl("display", [eth("x")]), { x: 0, y: 0 });
    const id = s().nodes.find((n) => n.type === "device")!.id;
    const port = () => (s().nodes.find((n) => n.id === id)!.data as DeviceData).ports[0];
    s().updateNetzwerkVlan("steuerung", { nummer: 120 });
    expect(port().networkConfig).toEqual({ vlanKey: "steuerung", vlan: 120 });
    s().undo();
    expect(s().netzwerk.vlans.find((v) => v.key === "steuerung")?.nummer).toBe(10);
    expect(port().networkConfig?.vlan).toBe(10);
  });

  it("a VLAN in use cannot be removed", () => {
    const s = useSchematicStore.getState;
    s().addStandardVlans();
    s().addDevice(tpl("display", [eth("x")]), { x: 0, y: 0 });
    expect(s().removeNetzwerkVlan("steuerung")).toBe(false);
    expect(s().removeNetzwerkVlan("management")).toBe(true);
    expect(s().netzwerk.vlans.map((v) => v.key)).toEqual(["steuerung", "dante_primary", "kamera"]);
  });

  it("the table travels in the file", () => {
    const s = useSchematicStore.getState;
    s().addStandardVlans();
    s().setNetzwerkEinstellungen({ japBetrieb: "vlan", routing: "eingeschraenkt" });
    const file = s().exportToJSON();
    expect(file.netzwerk?.vlans).toHaveLength(4);
    s().newSchematic();
    expect(s().netzwerk).toEqual({ vlans: [] });
    s().importFromJSON(JSON.parse(JSON.stringify(file)));
    expect(s().netzwerk.japBetrieb).toBe("vlan");
    expect(s().netzwerk.vlans).toHaveLength(4);
  });
});

describe("storey of a device (F)", () => {
  it("a room's storey, inherited by nested rooms", () => {
    const nodes = [room("haus", 1), room("buero", undefined, "haus"), room("keller", -1, "haus")];
    expect(raumGeschoss(nodes, "buero")).toBe(1);
    expect(raumGeschoss(nodes, "keller")).toBe(-1);
    expect(raumGeschoss(nodes, undefined)).toBeUndefined();
  });

  it("the floor-plan symbol wins over the schematic room; the plan's name stands in for a storey", () => {
    const nodes = [room("og", 1), dev("A", "display", [eth("a")], {}, "og"), dev("B", "display", [eth("b")], {}, "og"), dev("C", "display", [eth("c")])];
    const plan = { id: "p", type: "floorplan", label: "Erdgeschoss", symbols: [{ id: "s", deviceNodeId: "A", positionMm: { x: 0, y: 0 } }], groups: [] } as unknown as FloorplanPage;
    const orte = geraeteOrte(nodes, [plan]);
    expect(orte.get("A")?.geschoss).toBe(0);
    expect(orte.get("B")?.geschoss).toBe(1);
    expect(orte.get("C")?.geschoss).toBeUndefined();
  });
});
