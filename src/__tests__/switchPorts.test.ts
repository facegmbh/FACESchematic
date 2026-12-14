import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSchematicStore } from "../store";
import { leeresNetzwerk, vlanAendern, vlanAusProfil } from "../netzwerk";
import { switchKontext, switchPortsAbleiten, switchTabelle, vlanAnzeige, vlanNummern } from "../switchPorts";
import { festeIpsBereich, gbit, japMbps, japRolle, netzLesen, netzPruefung } from "../netzPruefung";
import type { ConnectionEdge, DeviceData, NetzwerkEinstellungen, Port, SchematicNode } from "../types";

const eth = (id: string, extra: Partial<Port> = {}): Port => ({ id, label: id, direction: "bidirectional", signalType: "ethernet", ...extra });
const dante = (id: string, key = "dante_primary"): Port => ({ id, label: id, direction: "bidirectional", signalType: "dante", networkConfig: { vlanKey: key } });
const dev = (id: string, deviceType: string, ports: Port[], extra: Partial<DeviceData> = {}): SchematicNode =>
  ({ id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType, ports, ...extra } as DeviceData } as SchematicNode);
const edge = (id: string, source: string, sourceHandle: string, target: string, targetHandle: string): ConnectionEdge =>
  ({ id, source, sourceHandle, target, targetHandle, data: { signalType: "ethernet" } } as ConnectionEdge);
const port = (nodes: SchematicNode[], nodeId: string, portId: string) =>
  (nodes.find((n) => n.id === nodeId)!.data as DeviceData).ports.find((p) => p.id === portId)!;

function tabelle(...codes: string[]): NetzwerkEinstellungen {
  let netz = leeresNetzwerk();
  for (const c of codes) netz = { ...netz, vlans: [...netz.vlans, vlanAusProfil(netz, c)] };
  return netz;
}

// Core switch SW1 with the controller, SW2 behind it with a Dante DSP.
function zweiSwitches() {
  const nodes = [
    dev("SW1", "network-switch", [eth("u1"), eth("u2"), eth("u3")]),
    dev("SW2", "network-switch", [eth("v1"), eth("v2"), eth("v3")]),
    dev("CP", "control-processor", [eth("lan", { networkConfig: { vlanKey: "steuerung" } })]),
    dev("DSP", "dsp", [dante("d1")]),
  ];
  const edges = [edge("l", "SW1", "u1", "SW2", "v1"), edge("a", "CP", "lan", "SW1", "u2"), edge("b", "DSP", "d1", "SW2", "v2")];
  return { nodes, edges, netz: tabelle("steuerung", "dante_primary", "management") };
}

describe("switch port automatic (C)", () => {
  it("access for an end device, trunk with the VLANs behind it towards the core", () => {
    const { nodes, edges, netz } = zweiSwitches();
    const out = switchPortsAbleiten(nodes, edges, netz).nodes;
    expect(port(out, "SW1", "u2").switchPort).toMatchObject({ modus: "access", untagged: "steuerung", poe: "auto", beschreibung: "CP" });
    expect(port(out, "SW2", "v2").switchPort).toMatchObject({ modus: "access", untagged: "dante_primary" });
    // SW2's uplink carries Dante tagged, native management; SW1's side the same, without uplink.
    expect(port(out, "SW2", "v1").switchPort).toMatchObject({ modus: "trunk", uplink: true, untagged: "management", tagged: ["dante_primary"] });
    expect(port(out, "SW1", "u1").switchPort).toMatchObject({ modus: "trunk", untagged: "management", tagged: ["dante_primary"] });
    expect(port(out, "SW1", "u1").switchPort?.uplink).toBeUndefined();
    // Steuerung lives only at the core: not on the link.
    expect(port(out, "SW2", "v1").switchPort?.tagged).not.toContain("steuerung");
    // Free ports: off, or Steuerung as a reserve.
    expect(port(out, "SW1", "u3").switchPort).toEqual({ modus: "aus" });
    const reserve = switchPortsAbleiten(nodes, edges, { ...netz, freiePorts: "steuerung" }).nodes;
    expect(port(reserve, "SW1", "u3").switchPort).toMatchObject({ modus: "access", untagged: "steuerung" });
  });

  it("PoE on where the far end draws; an access point becomes a trunk native in its Wi-Fi VLAN", () => {
    const nodes = [
      dev("SW", "network-switch", [eth("s1"), eth("s2")]),
      dev("CAM", "ip-camera", [eth("lan", { poeDrawW: 8, networkConfig: { vlanKey: "kamera" } })]),
      dev("AP", "access-point", [eth("lan", { poeDrawW: 12, networkConfig: { vlanKey: "management", tagged: ["kamera"] } })]),
    ];
    const edges = [edge("a", "CAM", "lan", "SW", "s1"), edge("b", "AP", "lan", "SW", "s2")];
    const out = switchPortsAbleiten(nodes, edges, tabelle("steuerung", "kamera", "management")).nodes;
    expect(port(out, "SW", "s1").switchPort).toMatchObject({ modus: "access", untagged: "kamera", poe: "an" });
    expect(port(out, "SW", "s2").switchPort).toMatchObject({ modus: "trunk", untagged: "steuerung", tagged: ["kamera", "management"], poe: "an" });
  });

  it("a router is the core; nothing is derived before the table is in use", () => {
    const nodes = [
      dev("SW", "network-switch", [eth("s1")]),
      dev("GW", "network-router", [eth("r1")]),
    ];
    const edges = [edge("l", "SW", "s1", "GW", "r1")];
    const ctx = switchKontext(nodes, edges, tabelle("steuerung"));
    expect(ctx.tiefe.get("GW")).toBe(0);
    expect(ctx.eltern.get("SW")).toBe("GW");
    expect(switchPortsAbleiten(nodes, edges, leeresNetzwerk()).geaendert).toBe(false);
  });

  it("an AMP switch is not derived and counts as one device in Steuerung", () => {
    const nodes = [
      dev("SW", "network-switch", [eth("s1")]),
      dev("JAPSW", "network-switch", [eth("j1"), eth("j2")], { switchConfig: { japAmp: true, japFamilie: "netgear" } }),
    ];
    const out = switchPortsAbleiten(nodes, [edge("l", "SW", "s1", "JAPSW", "j1")], tabelle("steuerung", "jap_vlan")).nodes;
    expect(port(out, "SW", "s1").switchPort).toMatchObject({ modus: "access", untagged: "steuerung" });
    expect(port(out, "JAPSW", "j1").switchPort).toBeUndefined();
  });
});

describe("acceptance: Uplinks", () => {
  it("Dante only at switch 2: its uplink trunk carries Dante; removed by hand, the check reports an error", () => {
    const { nodes, edges, netz } = zweiSwitches();
    const out = switchPortsAbleiten(nodes, edges, netz).nodes;
    expect(netzPruefung(out, edges, netz).filter((b) => b.stufe === "fehler")).toEqual([]);

    const ohne = out.map((n) => n.id !== "SW2" ? n : ({
      ...n,
      data: { ...n.data, ports: (n.data as DeviceData).ports.map((p) => p.id === "v1" ? { ...p, switchPort: { ...p.switchPort!, tagged: [], manuell: true } } : p) },
    } as SchematicNode));
    // The automatic leaves the hand-set port alone …
    expect(port(switchPortsAbleiten(ohne, edges, netz).nodes, "SW2", "v1").switchPort?.tagged).toEqual([]);
    // … and the check names it.
    const befunde = netzPruefung(ohne, edges, netz);
    expect(befunde).toContainEqual(expect.objectContaining({ stufe: "fehler", code: "uplink-ohne-vlan", nodeId: "SW2", portId: "v1", vlanKey: "dante_primary" }));
  });
});

describe("acceptance: Nummer der IT", () => {
  it("Steuerung becomes VLAN 120: access ports and trunks show 120 without a port being touched", () => {
    const { nodes, edges } = zweiSwitches();
    let netz = tabelle("steuerung", "dante_primary", "management");
    const out = switchPortsAbleiten(nodes, edges, { ...netz, freiePorts: "steuerung" }).nodes;
    netz = vlanAendern({ ...netz, freiePorts: "steuerung" }, "steuerung", { nummer: 120, quelle: "it" });
    // The ports still name the key; nothing to re-derive.
    expect(switchPortsAbleiten(out, edges, netz).geaendert).toBe(false);
    const zeilen = switchTabelle(switchKontext(out, edges, netz), "SW1");
    expect(vlanAnzeige(netz, zeilen.find((z) => z.portId === "u2")!.untagged)).toBe("Steuerung (120)");
    expect(vlanNummern(netz, ["steuerung", "dante_primary"])).toBe("120, 20");
  });
});

describe("acceptance: JAP-VLAN-Switching", () => {
  const japNetz = (): NetzwerkEinstellungen => ({ ...tabelle("steuerung", "jap_vlan", "management"), japBetrieb: "vlan" });
  const enc = (id: string) => dev(id, "avoip-encoder", [eth("lan", { networkConfig: { vlanKey: "jap_vlan" } })], { model: "MaxColor MC-TX" });

  it("an encoder at a switch without japAmp is an error", () => {
    const nodes = [dev("SW", "network-switch", [eth("s1")]), enc("TX1")];
    const edges = [edge("a", "TX1", "lan", "SW", "s1")];
    expect(netzPruefung(nodes, edges, japNetz())).toContainEqual(expect.objectContaining({ stufe: "fehler", code: "jap-ohne-amp-switch", nodeId: "TX1" }));
  });

  it("at an approved AMP switch: no such error; the AMP switch has no port table", () => {
    const nodes = [dev("JSW", "network-switch", [eth("s1"), eth("up")], { switchConfig: { japAmp: true, japFamilie: "luxul" } }), enc("TX1")];
    const edges = [edge("a", "TX1", "lan", "JSW", "s1")];
    const befunde = netzPruefung(nodes, edges, japNetz());
    expect(befunde.map((b) => b.code)).not.toContain("jap-ohne-amp-switch");
    expect(befunde.map((b) => b.code)).not.toContain("jap-switch-nicht-freigegeben");
    expect(switchPortsAbleiten(nodes, edges, japNetz()).geaendert).toBe(false);
  });

  it("mixed families are an error, an unapproved one a warning", () => {
    const nodes = [
      dev("J1", "network-switch", [eth("s1")], { switchConfig: { japAmp: true, japFamilie: "luxul" } }),
      dev("J2", "network-switch", [eth("s1")], { switchConfig: { japAmp: true, japFamilie: "andere" } }),
    ];
    const codes = netzPruefung(nodes, [], japNetz()).map((b) => `${b.stufe}:${b.code}`);
    expect(codes).toContain("fehler:jap-familien");
    expect(codes).toContain("warnung:jap-switch-nicht-freigegeben");
  });

  it("more than 101 encoders is an error", () => {
    const nodes = Array.from({ length: 102 }, (_, i) => enc(`TX${i}`));
    expect(netzPruefung(nodes, [], japNetz()).map((b) => b.code)).toContain("jap-zu-viele-encoder");
  });
});

describe("network checks (G)", () => {
  it("ports, VLAN table and subnets", () => {
    const netz = tabelle("steuerung", "dante_primary", "kamera", "jap");
    netz.vlans[2] = { ...netz.vlans[2], nummer: 10, subnetz: "10.0.10.0/23" };
    netz.vlans[0] = { ...netz.vlans[0], subnetz: "10.0.10.0/24", festeIps: ".2–.49" };
    const nodes = [
      dev("SW", "network-switch", [eth("s1"), eth("s2"), eth("s3"), eth("s4"), eth("s5")]),
      dev("A", "display", [eth("lan")]),
      dev("TX", "avoip-encoder", [eth("lan", { networkConfig: { vlanKey: "dante_primary" } })]),
      dev("B", "display", [eth("lan", { networkConfig: { vlanKey: "jap" } })]),
      dev("DSP", "dsp", [dante("d1", "steuerung")]),
      dev("C", "display", [eth("lan", { networkConfig: { vlanKey: "steuerung", ip: "10.0.10.80" } })]),
    ];
    const edges = ["A", "TX", "B", "DSP", "C"].map((id, i) => edge(`e${i}`, id, id === "DSP" ? "d1" : "lan", "SW", `s${i + 1}`));
    const codes = netzPruefung(nodes, edges, netz).map((b) => `${b.stufe}:${b.code}`);
    expect(codes).toEqual(expect.arrayContaining([
      "fehler:port-ohne-vlan",
      "fehler:jap-falsches-vlan",
      "fehler:fremdgeraet-jap",
      "fehler:dante-falsches-vlan",
      "fehler:vlan-nummer-doppelt",
      "fehler:subnetz-praefix",
      "fehler:subnetz-ueberlappt",
      "warnung:ip-ausserhalb-bereich",
    ]));
  });

  it("IGMP querier, PoE reserve and JAP load on the uplink", () => {
    const netz = tabelle("steuerung", "dante_primary", "jap", "management");
    const tx = (id: string, model: string) => dev(id, "avoip-encoder", [eth("lan", { networkConfig: { vlanKey: "jap" } })], { model });
    const nodes = [
      dev("CORE", "network-switch", [eth("c1")], { switchConfig: { igmpQuerierFuer: ["jap"] } }),
      dev("SW", "network-switch", [eth("up", { linkSpeed: "1G" }), eth("s1"), eth("s2"), eth("s3")], { poeBudgetW: 20, switchConfig: { igmpQuerierFuer: ["jap"] } }),
      dev("DSP", "dsp", [{ ...dante("d1"), poeDrawW: 18 }]),
      tx("TX1", "MaxColor MC-TX"),
      tx("TX2", "Omega TX"),
    ];
    const edges = [edge("l", "SW", "up", "CORE", "c1"), edge("a", "DSP", "d1", "SW", "s1"), edge("b", "TX1", "lan", "SW", "s2"), edge("c", "TX2", "lan", "SW", "s3")];
    const out = switchPortsAbleiten(nodes, edges, netz).nodes;
    const codes = netzPruefung(out, edges, netz).map((b) => `${b.stufe}:${b.code}`);
    expect(codes).toContain("warnung:kein-querier"); // Dante
    expect(codes).toContain("warnung:zwei-querier"); // JAP
    expect(codes).toContain("warnung:poe-reserve"); // 18 W × 1.2 > 20 W
    expect(codes).toContain("warnung:jap-uplink-last"); // 950 + 500 > 700
  });

  it("nothing to check while the drawing has no VLAN table", () => {
    expect(netzPruefung([dev("A", "display", [eth("lan")])], [], leeresNetzwerk())).toEqual([]);
  });

  it("helpers: encoder role and bandwidth, link speed, ranges", () => {
    expect(japRolle({ label: "x", deviceType: "av-over-ip", ports: [], model: "MC-RX" } as DeviceData)).toBe("decoder");
    expect(japRolle({ label: "x", deviceType: "av-over-ip", ports: [], model: "MC-TX" } as DeviceData)).toBe("encoder");
    expect(japMbps({ label: "x", deviceType: "avoip-encoder", ports: [], model: "Omega" } as DeviceData)).toBe(500);
    expect(gbit("10G")).toBe(10);
    expect(gbit("100M")).toBe(0.1);
    expect(gbit(undefined)).toBe(1);
    const n = netzLesen("10.0.10.0/24")!;
    expect(festeIpsBereich(".2–.49", n)).toEqual([n.basis + 2, n.basis + 49]);
    expect(netzLesen("10.0.10.5/24")).toBeUndefined();
  });
});

describe("in the editor", () => {
  vi.stubGlobal("localStorage", memoryStorage());
  beforeEach(() => useSchematicStore.getState().newSchematic());

  it("the automatic follows the cabling; a port set by hand stays; reset gives it back", () => {
    const s = useSchematicStore.getState;
    const { nodes, edges } = zweiSwitches();
    s().addNetzwerkVlan("steuerung");
    s().addNetzwerkVlan("dante_primary");
    s().addNetzwerkVlan("management");
    useSchematicStore.setState({ nodes: nodes.map((n) => structuredClone(n)) });
    useSchematicStore.setState({ edges });
    expect(port(s().nodes, "SW2", "v1").switchPort).toMatchObject({ modus: "trunk", tagged: ["dante_primary"] });

    s().setSwitchPort("SW2", "v1", { tagged: [] });
    expect(port(s().nodes, "SW2", "v1").switchPort).toMatchObject({ tagged: [], manuell: true });
    // Another change of the drawing does not overwrite it.
    useSchematicStore.setState({ edges: edges.filter((e) => e.id !== "a") });
    expect(port(s().nodes, "SW2", "v1").switchPort?.tagged).toEqual([]);
    expect(port(s().nodes, "SW1", "u2").switchPort).toEqual({ modus: "aus" });

    s().resetSwitchPorts("SW2");
    expect(port(s().nodes, "SW2", "v1").switchPort).toMatchObject({ modus: "trunk", tagged: ["dante_primary"] });
    expect(port(s().nodes, "SW2", "v1").switchPort?.manuell).toBeUndefined();

    s().setSwitchConfig("SW1", { igmpQuerierFuer: ["dante_primary"], jumbo: true });
    expect((s().nodes.find((n) => n.id === "SW1")!.data as DeviceData).switchConfig).toEqual({ igmpQuerierFuer: ["dante_primary"], jumbo: true });
    s().undo();
    expect((s().nodes.find((n) => n.id === "SW1")!.data as DeviceData).switchConfig).toBeUndefined();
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
