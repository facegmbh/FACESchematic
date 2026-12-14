import { describe, it, expect } from "vitest";
import { angeschlossenerSwitchPort, netzIndex } from "../netzTopologie";
import { computePoeBudget } from "../networkReport";
import { computeSubnetConflicts, findReachableDhcpServers } from "../networkValidation";
import type { ConnectionEdge, DeviceData, Port, SchematicNode } from "../types";

const eth = (id: string, extra: Partial<Port> = {}): Port => ({ id, label: id, direction: "bidirectional", signalType: "ethernet", ...extra });
const durch = (id: string): Port => ({ id, label: id, direction: "passthrough", signalType: "ethernet" });
const dev = (id: string, deviceType: string, ports: Port[], extra: Partial<DeviceData> = {}): SchematicNode =>
  ({ id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType, ports, ...extra } as DeviceData } as SchematicNode);
const edge = (id: string, source: string, sourceHandle: string, target: string, targetHandle: string, extra: Partial<ConnectionEdge["data"]> = {}): ConnectionEdge =>
  ({ id, source, sourceHandle, target, targetHandle, data: { signalType: "ethernet", ...extra } } as ConnectionEdge);
const stub = (id: string, link: string, side: "source" | "target"): SchematicNode =>
  ({ id, type: "stub-label", position: { x: 0, y: 0 }, data: { signalType: "ethernet", linkedConnectionId: link, side } } as unknown as SchematicNode);

// Camera → wall plate → patch panel → switch, the panel→switch leg stubbed.
const anlage = () => {
  const nodes: SchematicNode[] = [
    dev("cam", "ip-camera", [eth("lan", { poeDrawW: 12 })]),
    dev("dose", "wall-plate", [durch("d1")]),
    dev("pp", "patch-panel", [durch("p1"), durch("p2")]),
    dev("sw", "network-switch", [eth("s1"), eth("s2"), eth("s3")], { poeBudgetW: 60 }),
    stub("st-a", "L1", "source"),
    stub("st-b", "L1", "target"),
  ];
  const edges: ConnectionEdge[] = [
    edge("e1", "cam", "lan", "dose", "d1-rear"),
    edge("e2", "dose", "d1-front", "pp", "p1-rear"),
    edge("e3a", "pp", "p1-front", "st-a", "l", { linkedConnectionId: "L1" }),
    edge("e3b", "st-b", "r", "sw", "s1", { linkedConnectionId: "L1" }),
  ];
  return { nodes, edges };
};

describe("topology helper (E)", () => {
  it("finds the switch port through wall plate, patch panel and a stub", () => {
    const { nodes, edges } = anlage();
    expect(angeschlossenerSwitchPort(nodes, edges, "cam", "lan")).toEqual({
      switchNodeId: "sw",
      switchPortId: "s1",
      ueber: [{ panelNodeId: "dose", portId: "d1" }, { panelNodeId: "pp", portId: "p1" }],
    });
    const idx = netzIndex(nodes, edges);
    expect(idx.verbindungen).toHaveLength(1);
    expect(idx.verbindungen[0].kanten.sort()).toEqual(["e1", "e2", "e3a", "e3b"]);
    // Seen from the switch, the camera is at the far end, the panels in reverse order.
    expect(idx.gegenstellen("sw", "s1")[0]).toMatchObject({ ende: { nodeId: "cam", portId: "lan" }, ueber: [{ panelNodeId: "pp" }, { panelNodeId: "dose" }] });
  });

  it("takes patch hops of a connection drawn straight to the switch", () => {
    const nodes = [dev("cam", "ip-camera", [eth("lan")]), dev("sw", "network-switch", [eth("s1")])];
    const edges = [edge("e", "cam", "lan", "sw", "s1", { patchHops: [{ panelNodeId: "PP1", portId: "7" }] })];
    expect(angeschlossenerSwitchPort(nodes, edges, "cam", "lan")?.ueber).toEqual([{ panelNodeId: "PP1", portId: "7" }]);
  });

  it("a cable that stops at a panel reaches no switch", () => {
    const nodes = [dev("cam", "ip-camera", [eth("lan")]), dev("pp", "patch-panel", [durch("p1")])];
    const edges = [edge("e", "cam", "lan", "pp", "p1-rear")];
    expect(angeschlossenerSwitchPort(nodes, edges, "cam", "lan")).toBeUndefined();
    expect(netzIndex(nodes, edges).verbindungen).toEqual([]);
  });

  it("does not read the edge's signal to decide: a Dante port drawn from the switch side still counts", () => {
    const nodes = [dev("dsp", "dsp", [{ id: "d", label: "Dante", direction: "bidirectional", signalType: "dante", poeDrawW: 5 }]), dev("sw", "network-switch", [eth("s1")], { poeBudgetW: 30 })];
    const edges = [edge("e", "sw", "s1", "dsp", "d", { signalType: "ethernet" })];
    expect(angeschlossenerSwitchPort(nodes, edges, "dsp", "d")?.switchPortId).toBe("s1");
    expect(computePoeBudget(nodes, edges)[0].loadW).toBe(5);
  });
});

describe("acceptance: PoE through a patch panel", () => {
  it("camera → patch panel → switch loads the switch's budget", () => {
    const nodes = [
      dev("cam", "ip-camera", [eth("lan", { poeDrawW: 12 })]),
      dev("pp", "patch-panel", [durch("p1")]),
      dev("sw", "network-switch", [eth("s1")], { poeBudgetW: 60 }),
    ];
    const edges = [edge("e1", "cam", "lan", "pp", "p1-rear"), edge("e2", "pp", "p1-front", "sw", "s1")];
    const [row] = computePoeBudget(nodes, edges);
    expect(row).toMatchObject({ nodeId: "sw", loadW: 12, remainingW: 48 });
  });

  it("also through wall plate, panel and stub, and with a device-level draw", () => {
    const { nodes, edges } = anlage();
    expect(computePoeBudget(nodes, edges)[0].loadW).toBe(12);
    const ohnePortWert = nodes.map((n) => n.id === "cam" ? dev("cam", "ip-camera", [eth("lan")], { poeDrawW: 7 }) : n);
    expect(computePoeBudget(ohnePortWert, edges)[0].loadW).toBe(7);
  });
});

describe("subnet and DHCP across panels", () => {
  it("flags a subnet mismatch between a device and its far end", () => {
    const nodes = [
      dev("a", "display", [eth("lan", { networkConfig: { ip: "10.0.10.5", subnetMask: "255.255.255.0" } })]),
      dev("pp", "patch-panel", [durch("p1")]),
      dev("b", "control-processor", [eth("lan", { networkConfig: { ip: "10.0.20.5", subnetMask: "255.255.255.0" } })]),
    ];
    const edges = [edge("e1", "a", "lan", "pp", "p1-rear"), edge("e2", "pp", "p1-front", "b", "lan")];
    expect(computeSubnetConflicts(nodes, edges).map((c) => c.nodeId).sort()).toEqual(["a", "b"]);
  });

  it("reaches a DHCP server through a patch panel, not across VLAN keys", () => {
    const nodes = [
      dev("a", "display", [eth("lan", { networkConfig: { dhcp: true, vlanKey: "steuerung" } })]),
      dev("pp", "patch-panel", [durch("p1")]),
      dev("r", "network-router", [eth("lan", { networkConfig: { vlanKey: "steuerung" } })], { dhcpServer: { enabled: true } }),
    ];
    const edges = [edge("e1", "a", "lan", "pp", "p1-rear"), edge("e2", "pp", "p1-front", "r", "lan")];
    expect(findReachableDhcpServers("a", nodes, edges).map((s) => s.nodeId)).toEqual(["r"]);
    const anders = nodes.map((n) => n.id === "r" ? dev("r", "network-router", [eth("lan", { networkConfig: { vlanKey: "kamera", vlan: 10 } })], { dhcpServer: { enabled: true } }) : n);
    // Same number, other key: the key decides.
    (anders[0].data as DeviceData).ports[0].networkConfig!.vlan = 10;
    expect(findReachableDhcpServers("a", anders, edges)).toEqual([]);
  });
});
