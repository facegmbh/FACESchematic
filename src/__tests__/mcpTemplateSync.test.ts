/**
 * update_devices_from_template: devices already on the schematic follow their template.
 * Asked for 01.12.2026 on Arnolds Hof — the Audac speakers gained an output in the library,
 * and the ones already drawn (one of them given an output by hand) should get it too.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { DeviceData, DeviceTemplate, SchematicNode } from "../types";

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

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
  ({ handlers } = await import("../mcpBridge"));
});

const IN = { id: "tp-in", label: "Speaker In", signalType: "speaker-level", direction: "input" } as const;
const OUT = { id: "tp-out", label: "Speaker Out", signalType: "speaker-level", direction: "output" } as const;
const template = (ports: DeviceTemplate["ports"]): DeviceTemplate =>
  ({ id: "tpl-spk", label: "Wand-LS", deviceType: "speaker", manufacturer: "Audac", modelNumber: "ATEO4M", ports }) as DeviceTemplate;

function speaker(id: string, ports: DeviceData["ports"]): SchematicNode {
  return { id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType: "speaker", templateId: "tpl-spk", ports } as DeviceData } as SchematicNode;
}

beforeEach(() => {
  useSchematicStore.setState({
    customTemplates: [template([{ ...IN }, { ...OUT }])],
    nodes: [
      // Placed before the template had an output.
      speaker("a2", [{ id: "a2-in", label: "Speaker In", signalType: "speaker-level", direction: "input", templatePortId: "tp-in" }]),
      // Given an output by hand, already wired on to a2.
      speaker("a1", [
        { id: "a1-in", label: "Speaker In", signalType: "speaker-level", direction: "input", templatePortId: "tp-in" },
        { id: "a1-out", label: "Speaker Out", signalType: "speaker-level", direction: "output" },
      ]),
    ],
    edges: [{ id: "e1", source: "a1", sourceHandle: "a1-out", target: "a2", targetHandle: "a2-in" }] as never,
  });
});

describe("update_devices_from_template", () => {
  it("gives every device of the template the new port and keeps the wiring", () => {
    const res = handlers.update_devices_from_template({ templateId: "tpl-spk" }) as {
      results: { updated: number; devices: { deviceId: string; portsAdded: string[]; portsRemoved: string[] }[] }[];
    };
    expect(res.results[0].updated).toBe(2);
    const byId = Object.fromEntries(res.results[0].devices.map((d) => [d.deviceId, d]));
    expect(byId.a2.portsAdded).toEqual(["Speaker Out"]);
    // The hand-made output is recognised by its name: nothing added, nothing removed.
    expect(byId.a1.portsAdded).toEqual([]);
    expect(byId.a1.portsRemoved).toEqual([]);

    const nodes = useSchematicStore.getState().nodes;
    const a1 = nodes.find((n) => n.id === "a1")!.data as DeviceData;
    const a2 = nodes.find((n) => n.id === "a2")!.data as DeviceData;
    expect(a2.ports.map((p) => p.label)).toEqual(["Speaker In", "Speaker Out"]);
    expect(a1.ports.find((p) => p.label === "Speaker Out")!.id).toBe("a1-out");
    expect(useSchematicStore.getState().edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("takes devices instead of a template id, and says what it cannot do", () => {
    const res = handlers.update_devices_from_template({ deviceIds: ["a2"] }) as { results: { templateId: string; updated: number }[] };
    expect(res.results).toEqual([expect.objectContaining({ templateId: "tpl-spk", updated: 2 })]);
    expect(() => handlers.update_devices_from_template({})).toThrow(/templateId or deviceIds/);
    expect(() => handlers.update_devices_from_template({ templateId: "nope" })).toThrow(/No template/);
  });
});
