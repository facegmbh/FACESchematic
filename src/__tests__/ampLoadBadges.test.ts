import { describe, it, expect } from "vitest";
import { ampLoadBadgeString, ampLoadBadges, linesOfAllPlans } from "../ampLoadBadges";
import type { LoadSpecLookup } from "../speakerLines";
import type { ConnectionEdge, DeviceData, Port, SchematicNode, SchematicPage, SpeakerLoadSpec } from "../types";

const BOX: SpeakerLoadSpec = { impedanceOhm: 8, rmsPowerW: 100, tapsW: [80, 40, 20], profile: "FR" };
const port = (id: string, label: string, direction: Port["direction"]): Port => ({ id, label, direction, signalType: "speaker-level" });
const amp = (id: string, channels: number): SchematicNode => ({
  id, type: "device", position: { x: 0, y: 0 },
  data: { label: id, deviceType: "amplifier", ports: Array.from({ length: channels }, (_, i) => port(`${id}-out${i + 1}`, `CH ${i + 1}`, "output")),
    ampLoad: { channels, ratedW: { ohm4: 300, ohm8: 300, v70: 300, v100: 300 }, totalRatedW: 300 * channels } } as DeviceData,
} as SchematicNode);
const speaker = (id: string): SchematicNode => ({
  id, type: "device", position: { x: 0, y: 0 },
  data: { label: id, deviceType: "speaker", ports: [port(`${id}-in`, "In", "input"), port(`${id}-loop`, "Loop", "output")], speakerLoad: BOX } as DeviceData,
} as SchematicNode);
const wire = (id: string, from: string, fromPort: string, to: string, toPort: string): ConnectionEdge =>
  ({ id, source: from, sourceHandle: fromPort, target: to, targetHandle: toPort, data: { signalType: "speaker-level" } } as ConnectionEdge);
const lookup: LoadSpecLookup = { speakerSpecFor: (n) => (n.data as DeviceData).speakerLoad, ampSpecFor: (n) => (n.data as DeviceData).ampLoad };

/** CH 1 → s1 → s2 → s3 (2.7 Ω), CH 2 → s4 (8 Ω), CH 3 and CH 4 empty. */
const nodes = [amp("A", 4), speaker("s1"), speaker("s2"), speaker("s3"), speaker("s4")];
const edges = [
  wire("e1", "A", "A-out1", "s1", "s1-in"), wire("e2", "s1", "s1-loop", "s2", "s2-in"), wire("e3", "s2", "s2-loop", "s3", "s3-in"),
  wire("e4", "A", "A-out2", "s4", "s4-in"),
];
const plan = (lines: unknown[], simulationOf?: string) => ({ id: simulationOf ? "sim" : "fp", type: "floorplan", simulationOf, lines } as unknown as SchematicPage);

describe("load badges on an amplifier's outputs", () => {
  it("shows the impedance of each loaded Lo-Z channel and nothing on an empty one", () => {
    const badges = ampLoadBadges(nodes, edges, [], lookup).get("A")!;
    expect(badges.map((b) => b.portId)).toEqual(["A-out1", "A-out2"]);
    expect(badges[0].text).toBe("2.7 Ω");
    expect(badges[1].text).toBe("8 Ω");
    expect(badges[1].status).toBe("ok");
    // Three boxes of 8 Ω under the amplifier's 4 Ω: not what it is rated for.
    expect(badges[0].status).not.toBe("ok");
    expect(badges[0].title).toContain("3 LS");
  });

  it("takes mode and tap from the plan that binds the channel", () => {
    const pages = [plan([{ lineNo: "1", ampNodeId: "A", ampPortId: "A-out1", mode: "100v", tapW: 20 }])];
    const badge = ampLoadBadges(nodes, edges, pages, lookup).get("A")![0];
    expect(badge.text).toBe("60 W");
    expect(badge.title).toContain("100 V");
  });

  it("reads lines off the plans, not off their simulations", () => {
    const pages = [plan([{ lineNo: "1", ampNodeId: "A", ampPortId: "A-out1" }, { lineNo: "9" }]), plan([{ lineNo: "2", ampNodeId: "A", ampPortId: "A-out2" }], "fp")];
    expect(linesOfAllPlans(pages).map((l) => l.lineNo)).toEqual(["1"]);
  });

  it("shows a bridge on both ports of the pair, wherever it was set (Arnolds Hof, 07.12.2026)", () => {
    // The speaker on CH 3, the bridge ticked on the empty CH 4.
    const bridgedAmp = { ...amp("A", 4) };
    bridgedAmp.data = { ...(bridgedAmp.data as DeviceData), ampChannels: { "A-out4": { bridged: true } } };
    const badges = ampLoadBadges([bridgedAmp, speaker("s5")], [wire("e5", "A", "A-out3", "s5", "s5-in")], [], lookup).get("A")!;
    const ch3 = badges.find((b) => b.portId === "A-out3")!;
    const ch4 = badges.find((b) => b.portId === "A-out4")!;
    expect(ch3.status).toBe("ok");
    expect(ch3.text).toBe("8 Ω");
    expect(ch3.bridge).toBe("3+4");
    expect(ch3.title).toContain("CH 3+4");
    expect(ch4).toMatchObject({ text: "", bridge: "3+4", status: "empty" });
  });

  it("calls a speaker on the other half of a bridge a wiring that does not exist", () => {
    const bridgedAmp = { ...amp("A", 4) };
    bridgedAmp.data = { ...(bridgedAmp.data as DeviceData), ampChannels: { "A-out3": { bridged: true } } };
    const badges = ampLoadBadges(
      [bridgedAmp, speaker("s5"), speaker("s6")],
      [wire("e5", "A", "A-out3", "s5", "s5-in"), wire("e6", "A", "A-out4", "s6", "s6-in")], [], lookup,
    ).get("A")!;
    expect(badges.map((b) => b.status)).toEqual(["unsupported", "unsupported"]);
    expect(badges.every((b) => b.bridge === "3+4")).toBe(true);
  });

  it("hands a component the same string while nothing changed", () => {
    const state = { nodes, edges, pages: [] as SchematicPage[], customTemplates: [] };
    const first = ampLoadBadgeString(state, "A", () => lookup);
    expect(JSON.parse(first)).toHaveLength(2);
    expect(ampLoadBadgeString(state, "A", () => { throw new Error("recomputed"); })).toBe(first);
    expect(ampLoadBadgeString(state, "s1", () => lookup)).toBe("");
  });
});
