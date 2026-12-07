import { describe, it, expect, beforeEach } from "vitest";
import { useSchematicStore, speakerDeviceLookup } from "../store";
import { channelSettingOf, isChannelBridged, liftLineSettings, resolveLine } from "../speakerLines";
import { migrateSchematic, CURRENT_SCHEMA_VERSION } from "../migrations";
import type { DeviceData, FloorplanLine, FloorplanPage, Port, SchematicNode } from "../types";

const out = (id: string): Port => ({ id, label: id, direction: "output", signalType: "speaker-level" });
const amp = (id: string, ampChannels?: DeviceData["ampChannels"]): SchematicNode => ({
  id, type: "device", position: { x: 0, y: 0 },
  data: { label: id, deviceType: "amplifier", ports: [out(`${id}-1`), out(`${id}-2`)], ampChannels } as DeviceData,
} as SchematicNode);
const plan = (id: string, lines: FloorplanLine[]) => ({ id, type: "floorplan", lines, symbols: [], groups: [] } as unknown as FloorplanPage);
const settingOf = (nodes: SchematicNode[], port: string) => channelSettingOf(nodes, "A", port);

describe("mode, tap and bridging are the amplifier channel's", () => {
  it("moves what wired lines carry onto the amplifier, the first plan's word standing", () => {
    const pages = [
      plan("eg", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1", mode: "100v", tapW: 20 }, { lineNo: "7", mode: "70v" }]),
      plan("og", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1", mode: "lo-z" }, { lineNo: "2", ampNodeId: "A", ampPortId: "A-2", bridged: true, name: "Sub" }]),
    ];
    const lifted = liftLineSettings(pages, [amp("A")]);
    expect(settingOf(lifted.nodes, "A-1")).toEqual({ mode: "100v", tapW: 20 });
    expect(settingOf(lifted.nodes, "A-2")).toEqual({ bridged: true });
    // Wired lines keep number, channel and name; a line wired to nothing keeps its own mode.
    expect(lifted.pages[0].lines).toEqual([{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }, { lineNo: "7", mode: "70v" }]);
    expect(lifted.pages[1].lines).toEqual([{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }, { lineNo: "2", ampNodeId: "A", ampPortId: "A-2", name: "Sub" }]);
  });

  it("leaves alone what is already as it should be", () => {
    const pages = [plan("eg", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }])];
    const nodes = [amp("A", { "A-1": { mode: "70v" } })];
    const lifted = liftLineSettings(pages, nodes);
    expect(lifted.pages).toBe(pages);
    expect(lifted.nodes).toBe(nodes);
    // What the amplifier says stands against a line's stale copy.
    const stale = liftLineSettings([plan("eg", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1", mode: "100v" }])], nodes);
    expect(settingOf(stale.nodes, "A-1")).toEqual({ mode: "70v" });
    expect(stale.pages[0].lines![0].mode).toBeUndefined();
  });

  it("reads a wired line as its channel is run", () => {
    const nodes = [amp("A", { "A-1": { mode: "100v", tapW: 10 } })];
    expect(resolveLine({ lineNo: "1", ampNodeId: "A", ampPortId: "A-1", mode: "lo-z", bridged: true, name: "Bar" }, nodes))
      .toEqual({ lineNo: "1", ampNodeId: "A", ampPortId: "A-1", name: "Bar", mode: "100v", tapW: 10 });
    const loose: FloorplanLine = { lineNo: "7", mode: "70v" };
    expect(resolveLine(loose, nodes)).toBe(loose);
    expect(speakerDeviceLookup({ customTemplates: [], nodes }).resolveLine!({ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }).tapW).toBe(10);
  });

  it("migrates a file from before", () => {
    const file = { version: 52, nodes: [amp("A")], edges: [], pages: [plan("eg", [{ lineNo: "3", ampNodeId: "A", ampPortId: "A-1", bridged: true }])] };
    const migrated = migrateSchematic(JSON.parse(JSON.stringify(file)));
    expect(migrated.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.nodes[0].data.ampChannels).toEqual({ "A-1": { bridged: true } });
    expect(migrated.pages[0].lines[0]).toEqual({ lineNo: "3", ampNodeId: "A", ampPortId: "A-1" });
  });
});

describe("setting a channel in the editor", () => {
  const lineOf = (pageId: string) => (useSchematicStore.getState().pages.find((p) => p.id === pageId) as FloorplanPage).lines![0];
  const channel = (port: string) => settingOf(useSchematicStore.getState().nodes, port);
  beforeEach(() => {
    useSchematicStore.setState({
      nodes: [amp("A")], edges: [],
      pages: [plan("eg", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }]), plan("og", [{ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }])],
    });
  });

  it("on the amplifier: both plans follow", () => {
    useSchematicStore.getState().setAmpChannel("A", "A-1", { mode: "100v", tapW: 30 });
    expect(channel("A-1")).toEqual({ mode: "100v", tapW: 30 });
    const nodes = useSchematicStore.getState().nodes;
    expect(resolveLine(lineOf("eg"), nodes).mode).toBe("100v");
    expect(resolveLine(lineOf("og"), nodes).tapW).toBe(30);
    // Clearing the last key leaves nothing behind.
    useSchematicStore.getState().setAmpChannel("A", "A-1", { mode: undefined, tapW: undefined });
    expect((useSchematicStore.getState().nodes[0].data as DeviceData).ampChannels).toBeUndefined();
  });

  it("on a plan's line: it lands on the amplifier, not on the line", () => {
    useSchematicStore.getState().updateFloorplanLine("og", "1", { bridged: true });
    expect(channel("A-1")).toEqual({ bridged: true });
    expect(lineOf("og")).toEqual({ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" });
    useSchematicStore.getState().updateFloorplanLine("eg", "1", { bridged: undefined, name: "Saal" });
    expect(channel("A-1")).toBeUndefined();
    expect(lineOf("eg").name).toBe("Saal");
  });

  it("a bridge is the pair's: set on either port, both carry it, and leaving Lo-Z undoes it", () => {
    useSchematicStore.getState().setAmpChannel("A", "A-1", { mode: "100v", tapW: 20 });
    useSchematicStore.getState().setAmpChannel("A", "A-2", { bridged: true });
    expect(channel("A-2")).toEqual({ bridged: true });
    // The other half is taken to Lo-Z with it — only Lo-Z bridges.
    expect(channel("A-1")).toEqual({ bridged: true, mode: "lo-z" });
    expect(resolveLine(lineOf("eg"), useSchematicStore.getState().nodes).bridged).toBe(true);
    useSchematicStore.getState().setAmpChannel("A", "A-1", { mode: "70v", bridged: undefined });
    expect(channel("A-1")).toEqual({ mode: "70v" });
    expect(channel("A-2")).toBeUndefined();
  });

  it("reads a bridge set on the other half only, as files from before have it", () => {
    const nodes = [amp("A", { "A-2": { bridged: true } })];
    expect(isChannelBridged(nodes[0].data as DeviceData, "A-1")).toBe(true);
    expect(resolveLine({ lineNo: "1", ampNodeId: "A", ampPortId: "A-1" }, nodes).bridged).toBe(true);
    // A Hi-Z channel does not bridge, whatever its flag says.
    expect(isChannelBridged(amp("B", { "B-2": { bridged: true, mode: "100v" } }).data as DeviceData, "B-1")).toBe(false);
  });

  it("wiring a line that was set up before takes its mode along", () => {
    useSchematicStore.setState({ pages: [plan("eg", [{ lineNo: "5", mode: "70v", tapW: 15 }])] });
    useSchematicStore.getState().updateFloorplanLine("eg", "5", { ampNodeId: "A", ampPortId: "A-2" });
    expect(channel("A-2")).toEqual({ mode: "70v", tapW: 15 });
    expect(lineOf("eg")).toEqual({ lineNo: "5", ampNodeId: "A", ampPortId: "A-2" });
  });
});
