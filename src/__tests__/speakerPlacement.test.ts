import { describe, it, expect } from "vitest";
import { collectSpeakers, defaultSpeakerAim, speakerDrive, type SpeakerDeviceInfo } from "../speakerPlacement";
import { datasheetAcoustics, speakerVoltageV } from "../speakerSpl";
import type { FloorplanLine, FloorplanSymbol } from "../types";

const acoustics = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });

describe("defaultSpeakerAim", () => {
  it("aims what lies in or hangs from the ceiling at the floor", () => {
    expect(defaultSpeakerAim({ shape: "circle", footprint: "height" })).toBe("down"); // ceiling speaker
    expect(defaultSpeakerAim({ shape: "square", footprint: "height" })).toBe("down"); // ceiling box
    expect(defaultSpeakerAim({ shape: "circle" })).toBe("down"); // pendant
  });

  it("aims a box along its heading", () => {
    expect(defaultSpeakerAim({ shape: "square" })).toBe("horizontal");
    expect(defaultSpeakerAim(undefined)).toBe("horizontal");
  });
});

describe("speakerDrive", () => {
  const viro = { impedanceOhm: 8, rmsPowerW: 60 };
  const cali = { rmsPowerW: 60, tapsW: [60, 30, 15] };
  const line = (over: Partial<FloorplanLine> = {}): FloorplanLine => ({ lineNo: "1", ...over });

  it("takes the line's tap on a 100 V line", () => {
    expect(speakerDrive(cali, line({ mode: "100v", tapW: 15 }))).toEqual({ powerW: 15, basis: "tap" });
  });

  it("takes the nearest tap the model has when the line asks for one it has not", () => {
    expect(speakerDrive(cali, line({ mode: "100v", tapW: 20 }))).toEqual({ powerW: 15, basis: "tap" });
  });

  it("takes the highest tap when the line names none, and when there is no line yet", () => {
    expect(speakerDrive(cali, line({ mode: "100v" }))).toEqual({ powerW: 60, basis: "tap" });
    expect(speakerDrive(cali, undefined)).toEqual({ powerW: 60, basis: "tap" });
  });

  it("takes the rated power on a low-impedance line and for a model without taps", () => {
    expect(speakerDrive(viro, line({ mode: "lo-z" }))).toEqual({ powerW: 60, basis: "rated" });
    expect(speakerDrive(viro, undefined)).toEqual({ powerW: 60, basis: "rated" });
    expect(speakerDrive({ ...cali, impedanceOhm: 16 }, line({ mode: "lo-z" }))).toEqual({ powerW: 60, basis: "rated" });
  });

  it("assumes 1 W and says so when the model states no power at all", () => {
    expect(speakerDrive(undefined, undefined)).toEqual({ powerW: 1, basis: "assumed" });
    expect(speakerDrive({ impedanceOhm: 8 }, line({ mode: "lo-z" }))).toEqual({ powerW: 1, basis: "assumed" });
  });
});

describe("collectSpeakers", () => {
  const sym = (over: Partial<FloorplanSymbol>): FloorplanSymbol => ({
    id: "s1", groupId: "g1", deviceNodeId: "n1", positionMm: { x: 10, y: 20 }, label: "1.1", ...over,
  });
  const devices: Record<string, SpeakerDeviceInfo> = {
    ceiling: { isSpeaker: true, acoustics, load: { rmsPowerW: 60, tapsW: [60, 30, 15] }, planSymbol: { shape: "circle", footprint: "height" } },
    box: { isSpeaker: true, acoustics, load: { impedanceOhm: 8, rmsPowerW: 60 }, planSymbol: { shape: "square" } },
    bare: { isSpeaker: true, load: { rmsPowerW: 30 } },
    amp: { isSpeaker: false },
  };
  const resolve = (id: string) => devices[id];
  const page = (symbols: FloorplanSymbol[], lines: FloorplanLine[] = []) => ({
    symbols, lines, groups: [{ id: "g1" }, { id: "hidden", hidden: true }],
  });

  it("turns a ceiling speaker on a 100 V line into a placement", () => {
    const { speakers } = collectSpeakers(
      page([sym({ deviceNodeId: "ceiling", lineNo: "1" })], [{ lineNo: "1", mode: "100v", tapW: 15 }]),
      resolve,
    );
    expect(speakers).toHaveLength(1);
    expect(speakers[0]).toMatchObject({
      id: "s1", positionMm: { x: 10, y: 20 }, aim: "down", mountHeightM: 3, tiltDeg: 0, rotationDeg: 0,
    });
    // 15 W through the transformer into the driver; no impedance stated counts as 8 Ω.
    expect(speakers[0].voltageV).toBeCloseTo(speakerVoltageV({ powerW: 15, impedanceOhm: 8 }), 6);
    expect(speakers[0].acoustics).toBe(acoustics);
  });

  it("aims a box along the symbol and hangs it at head height by default", () => {
    const { speakers } = collectSpeakers(page([sym({ deviceNodeId: "box", rotationDeg: 135 })]), resolve);
    expect(speakers[0]).toMatchObject({ aim: "horizontal", mountHeightM: 2.5, rotationDeg: 135 });
    expect(speakers[0].voltageV).toBeCloseTo(speakerVoltageV({ powerW: 60, impedanceOhm: 8 }), 6);
  });

  it("lets the symbol say how it is really mounted", () => {
    const { speakers } = collectSpeakers(
      page([sym({ deviceNodeId: "box", speaker: { mountHeightM: 4.2, tiltDeg: 25, aim: "down" } })]),
      resolve,
    );
    expect(speakers[0]).toMatchObject({ aim: "down", mountHeightM: 4.2, tiltDeg: 25 });
  });

  it("names loudspeakers without acoustic data instead of drawing them", () => {
    const result = collectSpeakers(page([sym({ id: "a", deviceNodeId: "bare" }), sym({ id: "b", deviceNodeId: "box" })]), resolve);
    expect(result.speakers.map((s) => s.id)).toEqual(["b"]);
    expect(result.withoutData).toEqual(["a"]);
  });

  it("names loudspeakers whose power had to be assumed", () => {
    const noPower: SpeakerDeviceInfo = { isSpeaker: true, acoustics };
    const result = collectSpeakers(page([sym({ id: "x", deviceNodeId: "np" })]), (id) => (id === "np" ? noPower : undefined));
    expect(result.assumedPower).toEqual(["x"]);
    expect(result.speakers[0].voltageV).toBeCloseTo(2.828, 3);
  });

  it("leaves out what is not a loudspeaker, has no device, or sits on a hidden layer", () => {
    const result = collectSpeakers(
      page([
        sym({ id: "amp", deviceNodeId: "amp" }),
        sym({ id: "free", deviceNodeId: undefined }),
        sym({ id: "gone", deviceNodeId: "deleted" }),
        sym({ id: "off", deviceNodeId: "box", groupId: "hidden" }),
      ]),
      resolve,
    );
    expect(result.speakers).toEqual([]);
    expect(result.withoutData).toEqual([]);
  });
});
