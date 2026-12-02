import { describe, it, expect } from "vitest";
import {
  collectSpeakers,
  defaultSpeakerAim,
  effectiveSpeakerMount,
  planSplKey,
  sharedMount,
  splModel,
  lineInputOf,
  speakerDrive,
  speakerMountWith,
  type SpeakerDeviceInfo,
} from "../speakerPlacement";
import { datasheetAcoustics, maxVoltageV, speakerVoltageV, splAtDb } from "../speakerSpl";
import { SPEAKER_BANDS_HZ, type FloorplanLine, type FloorplanSymbol, type SpeakerAcousticSpec } from "../types";

const acoustics = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });

describe("defaultSpeakerAim", () => {
  it("aims what lies in or hangs from the ceiling at the floor", () => {
    expect(defaultSpeakerAim({ shape: "circle", footprint: "height" })).toBe("down"); // ceiling speaker
    expect(defaultSpeakerAim({ shape: "square", footprint: "height" })).toBe("down"); // ceiling box
    expect(defaultSpeakerAim({ shape: "circle" })).toBe("down"); // pendant
  });

  it("takes the acoustic data's word for a model whose template does not say how it lies", () => {
    expect(defaultSpeakerAim(undefined, "down")).toBe("down");
    expect(defaultSpeakerAim({ shape: "square" }, "down")).toBe("down");
    // What the template does say still counts first.
    expect(defaultSpeakerAim({ shape: "circle" }, "horizontal")).toBe("down");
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

  it("lets a box drawn on a wall sound from in front of it, and keeps where it is drawn", () => {
    // 1:100. The wall runs along y = 20; the box sits on it and faces down the sheet.
    const walls = [{ id: "w", pointsMm: [{ x: 0, y: 20 }, { x: 100, y: 20 }] }] as never;
    const on = collectSpeakers({ ...page([sym({ deviceNodeId: "box", rotationDeg: 90 })]), walls, scaleDenominator: 100 }, resolve).speakers[0];
    expect(on.positionMm.y).toBeCloseTo(20.5, 6);
    expect(on.symbolMm).toEqual({ x: 10, y: 20 });
    // Without walls nothing moves.
    const free = collectSpeakers(page([sym({ deviceNodeId: "box", rotationDeg: 90 })]), resolve).speakers[0];
    expect(free.positionMm).toEqual({ x: 10, y: 20 });
    expect(free.symbolMm).toBeUndefined();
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

  it("names loudspeakers driven above their rating and those on datasheet figures", () => {
    const small: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 6, tapsW: [6, 3] } };
    const custom: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 6 } }; // no taps: the line's figure is taken as it is
    const result = collectSpeakers(
      page([sym({ id: "ok", deviceNodeId: "small", lineNo: "1" }), sym({ id: "hot", deviceNodeId: "custom", lineNo: "1" })], [{ lineNo: "1", mode: "100v", tapW: 20 }]),
      (id) => (id === "small" ? small : custom),
    );
    // The model with taps falls back to its 6 W tap; the one without is run at the 20 W asked for.
    expect(result.overRated).toEqual(["hot"]);
    expect(result.fromDatasheet).toEqual(["ok", "hot"]);
  });

  it("takes a loudspeaker that has no device on the schematic, found through its symbol", () => {
    const viaLayer: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 30 } };
    const result = collectSpeakers(
      page([sym({ id: "loose", deviceNodeId: undefined })]),
      (_id, symbol) => (symbol?.id === "loose" ? viaLayer : undefined),
    );
    expect(result.speakers.map((s) => s.id)).toEqual(["loose"]);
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

describe("mounting a loudspeaker", () => {
  const ceiling = { shape: "circle" as const, footprint: "height" as const };
  const boxSymbol = { shape: "square" as const };

  it("falls back to the model's way of hanging for whatever the symbol does not say", () => {
    expect(effectiveSpeakerMount(undefined, ceiling)).toMatchObject({ aim: "down", mountHeightM: 3, tiltDeg: 0 });
    expect(effectiveSpeakerMount(undefined, boxSymbol)).toMatchObject({ aim: "horizontal", mountHeightM: 2.5, tiltDeg: 0 });
    expect(effectiveSpeakerMount({ tiltDeg: 20 }, boxSymbol)).toMatchObject({ aim: "horizontal", mountHeightM: 2.5, tiltDeg: 20 });
    // No trim, no delay, normal polarity unless the symbol says so.
    expect(effectiveSpeakerMount(undefined, ceiling)).toMatchObject({ gainDb: 0, delayMs: 0, invert: false });
    expect(effectiveSpeakerMount({ gainDb: -6, delayMs: 4, invert: true }, ceiling)).toMatchObject({ gainDb: -6, delayMs: 4, invert: true });
    // Turned to face the floor, a box hangs at ceiling height unless told otherwise.
    expect(effectiveSpeakerMount({ aim: "down" }, boxSymbol)).toMatchObject({ aim: "down", mountHeightM: 3, tiltDeg: 0 });
    expect(effectiveSpeakerMount({ aim: "down", mountHeightM: 4 }, boxSymbol).mountHeightM).toBe(4);
  });

  it("changes one thing and keeps the rest", () => {
    expect(speakerMountWith(undefined, { mountHeightM: 6 })).toEqual({ mountHeightM: 6 });
    expect(speakerMountWith({ mountHeightM: 6 }, { tiltDeg: 15 })).toEqual({ mountHeightM: 6, tiltDeg: 15 });
  });

  it("goes back to the default when a field is emptied, and to nothing when all are", () => {
    expect(speakerMountWith({ mountHeightM: 6, tiltDeg: 15 }, { tiltDeg: undefined })).toEqual({ mountHeightM: 6 });
    expect(speakerMountWith({ mountHeightM: 6 }, { mountHeightM: undefined })).toBeUndefined();
    expect(speakerMountWith({ aim: "down" }, { aim: undefined })).toBeUndefined();
  });

  it("keeps heights and tilts within what a room can be", () => {
    expect(speakerMountWith(undefined, { mountHeightM: 80 })).toEqual({ mountHeightM: 30 });
    expect(speakerMountWith(undefined, { mountHeightM: -2 })).toEqual({ mountHeightM: 0 });
    expect(speakerMountWith(undefined, { tiltDeg: 120 })).toEqual({ tiltDeg: 90 });
    expect(speakerMountWith(undefined, { tiltDeg: -120 })).toEqual({ tiltDeg: -90 });
  });

  it("does not store a trim of 0 dB, a delay of 0 ms or normal polarity", () => {
    expect(speakerMountWith({ gainDb: -3 }, { gainDb: 0 })).toBeUndefined();
    expect(speakerMountWith(undefined, { delayMs: 0, invert: false })).toBeUndefined();
    expect(speakerMountWith(undefined, { delayMs: 5000, gainDb: 90 })).toEqual({ delayMs: 1000, gainDb: 20 });
  });

  it("shows what several loudspeakers have in common", () => {
    const a = { aim: "down" as const, mountHeightM: 3, tiltDeg: 0, gainDb: 0, delayMs: 0, invert: false, muted: false };
    const b = { ...a, mountHeightM: 4.5, delayMs: 3 };
    expect(sharedMount([a, a])).toMatchObject(a);
    expect(sharedMount([a, b])).toMatchObject({ ...a, mountHeightM: undefined, delayMs: undefined });
    expect(Object.values(sharedMount([])).every((v) => v === undefined)).toBe(true);
  });

  it("makes it 8.5 dB quieter under a ceiling speaker raised from 3 m to 6 m", () => {
    const device: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 30 }, planSymbol: ceiling };
    const at = (speaker: FloorplanSymbol["speaker"]) => {
      const symbol: FloorplanSymbol = { id: "s", groupId: "g", deviceNodeId: "n", positionMm: { x: 50, y: 50 }, label: "1", speaker };
      const { speakers } = collectSpeakers({ symbols: [symbol], groups: [{ id: "g" }] }, () => device);
      return splAtDb(speakers[0], { x: 50, y: 50 }, 4, { scaleDenominator: 100, earHeightM: 1.2 });
    };
    // Ears at 1.2 m: 1.8 m below the loudspeaker at 3 m, 4.8 m below it at 6 m.
    expect(at(speakerMountWith(undefined, { mountHeightM: 6 })) - at(undefined)).toBeCloseTo(-8.53, 2); // 8.52 dB of distance, the rest is 3 m of air
  });
});

describe("trim, delay, polarity and the maximum level", () => {
  const device: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 30 }, planSymbol: { shape: "circle", footprint: "height" } };
  const collect = (speaker: FloorplanSymbol["speaker"], splMap?: { atMax?: boolean }, info = device) => {
    const symbol: FloorplanSymbol = { id: "s", groupId: "g", deviceNodeId: "n", positionMm: { x: 50, y: 50 }, label: "1", speaker };
    return collectSpeakers({ symbols: [symbol], groups: [{ id: "g" }], splMap }, () => info).speakers[0];
  };

  it("turns the trim into voltage and hands delay and polarity on", () => {
    const plain = collect(undefined);
    const trimmed = collect({ gainDb: -6, delayMs: 12, invert: true });
    expect(20 * Math.log10(trimmed.voltageV / plain.voltageV)).toBeCloseTo(-6, 6);
    expect(trimmed.delayMs).toBe(12);
    expect(trimmed.invert).toBe(true);
    expect(plain.delayMs).toBeUndefined();
    expect(plain.invert).toBeUndefined();
  });

  it("leaves a hidden loudspeaker out of the map without a word", () => {
    const symbols: FloorplanSymbol[] = [
      { id: "a", groupId: "g", deviceNodeId: "n", positionMm: { x: 50, y: 50 }, label: "1" },
      { id: "b", groupId: "g", deviceNodeId: "n", positionMm: { x: 80, y: 50 }, label: "2", speaker: { muted: true } },
    ];
    // Even one without data is not reported while it is hidden.
    const got = collectSpeakers({ symbols, groups: [{ id: "g" }] }, (_, s) => (s?.id === "b" ? { isSpeaker: true } : device));
    expect(got.speakers.map((s) => s.id)).toEqual(["a"]);
    expect(got.muted).toEqual(["b"]);
    expect(got.withoutData).toEqual([]);
    expect(speakerMountWith({ muted: true }, { muted: false })).toBeUndefined();
  });

  it("puts a crossover in front of the loudspeaker's data", () => {
    const sub = collect({ lowPassHz: 100 });
    const k = (hz: number) => [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].indexOf(hz);
    // Hardly touched below the crossover, 24 dB per octave above it.
    expect(sub.acoustics.sensitivityDb[k(63)]).toBeGreaterThan(90 - 1.5);
    expect(sub.acoustics.sensitivityDb[k(250)]).toBeLessThan(90 - 28);
    expect(sub.acoustics.sensitivityDb[k(1000)]).toBeLessThan(90 - 75);
    const top = collect({ highPassHz: 100 });
    expect(top.acoustics.sensitivityDb[k(63)]).toBeLessThan(90 - 15);
    expect(top.acoustics.sensitivityDb[k(1000)]).toBeCloseTo(90, 2);
    // The same data object for the same filter, the untouched one without.
    expect(collect({ lowPassHz: 100 }).acoustics).toBe(sub.acoustics);
    expect(collect(undefined).acoustics).toBe(acoustics);
    // Typed out of range it is held, and an emptied field is gone.
    expect(speakerMountWith(undefined, { lowPassHz: 5 })).toEqual({ lowPassHz: 20 });
    expect(speakerMountWith({ lowPassHz: 100 }, { lowPassHz: undefined })).toBeUndefined();
  });

  it("reads the highest voltage out of the data's maximum level", () => {
    // 108 dB maximum over 90 dB sensitivity in every band: 18 dB of level, and the band is
    // a tenth of the signal — 28 dB above 2.83 V.
    const withMax = { ...acoustics, maxSplDb: acoustics.sensitivityDb.map((s) => s + 18) };
    expect(maxVoltageV(withMax)).toBeCloseTo(2.83 * 10 ** (28 / 20), 3);
    expect(maxVoltageV(acoustics)).toBeUndefined();
  });

  it("draws at that voltage when the map is set to the maximum, and at the tap otherwise", () => {
    // 12 dB over the sensitivity: rated at 36 V — a low-impedance rating, not a line's.
    const withMax = { ...device, acoustics: { ...acoustics, maxSplDb: acoustics.sensitivityDb.map((s) => s + 12) } };
    expect(collect(undefined, { atMax: true }, withMax).voltageV).toBeCloseTo(2.83 * 10 ** (22 / 20), 3);
    expect(collect(undefined, undefined, withMax).voltageV).toBeCloseTo(speakerVoltageV({ powerW: 30 }), 6);
    // No maximum in the data: the tap stands.
    expect(collect(undefined, { atMax: true }).voltageV).toBeCloseTo(speakerVoltageV({ powerW: 30 }), 6);
  });

  it("hands the map's switches to the level functions only as far as they apply", () => {
    expect(splModel({})).toEqual({});
    expect(splModel({ narrow: true, reflectWalls: true, reflectFloor: true })).toEqual({}); // all need the phase
    expect(splModel({ coherent: true, reflectFloor: true })).toEqual({ coherent: true, reflectFloor: true });
    expect(splModel({ coherent: true, narrow: true, reflectWalls: true })).toEqual({ coherent: true, narrow: true, reflectWalls: true });
    expect(splModel({ room: { enabled: false, rt60S: 1.2, volumeM3: 500 } })).toEqual({});
    expect(splModel({ room: { enabled: true, rt60S: 1.2, volumeM3: 500 } })).toEqual({ reverb: { rt60S: 1.2, volumeM3: 500 } });
  });

  it("hands on the air only when it is not the standard one, and the areas that rise", () => {
    expect(splModel({ air: { celsius: 20, humidityPercent: 60 } })).toEqual({});
    expect(splModel({ air: { celsius: 5, humidityPercent: 30 } })).toEqual({ air: { celsius: 5, humidityPercent: 30 } });
    const pointsMm = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    const flat = { id: "la-1", pointsMm };
    const stand = { id: "la-2", pointsMm, slope: { fromM: 0, toM: 3, directionDeg: 90 } };
    const level = { id: "la-3", pointsMm, slope: { fromM: 0, toM: 0, directionDeg: 0 } };
    expect(splModel({}, [flat, stand, level])).toEqual({ slopes: [{ pointsMm, fromM: 0, toM: 3, directionDeg: 90 }] });
  });
});

describe("planSplKey", () => {
  const device: SpeakerDeviceInfo = { isSpeaker: true, acoustics, load: { rmsPowerW: 30 }, planSymbol: { shape: "circle", footprint: "height" } };
  const page = (over: Record<string, unknown> = {}) => ({
    widthMm: 420, heightMm: 297, scaleDenominator: 100, walls: [],
    symbols: [{ id: "s", groupId: "g", deviceNodeId: "n", positionMm: { x: 100, y: 100 }, label: "1" }],
    groups: [{ id: "g" }],
    simulationOf: "fp-1",
    splMap: { visible: true, quantity: 1000, earHeightM: 1.2, opacity: 0.55, gridMm: 2.5 },
    ...over,
  }) as never as Parameters<typeof planSplKey>[0];

  it("gives the map's loudspeakers, the top of its scale and the colour key's rows", () => {
    const key = planSplKey(page(), () => device)!;
    expect(key.speakers).toHaveLength(1);
    // 90 dB at 2.83 V, 30 W into 8 Ω is +14.8 dB, one band of ten is -10 dB, 1.8 m below
    // is -5.1 dB: 89.7 dB → 90.
    expect(key.topDb).toBe(90);
    expect(key.steps.map((s) => s.label)).toEqual([
      "87 … 90 dB", "84 … 87 dB", "81 … 84 dB", "78 … 81 dB", "72 … 78 dB", "66 … 72 dB",
    ]);
  });

  it("marks the levels as A-weighted when the map shows the broadband level", () => {
    const key = planSplKey(page({ splMap: { visible: true, quantity: "A", earHeightM: 1.2, opacity: 0.55, gridMm: 2.5 } }), () => device)!;
    expect(key.steps.every((s) => s.label.endsWith("dB(A)"))).toBe(true);
  });

  it("is nothing while the map is off, on an execution plan, or without a loudspeaker in it", () => {
    expect(planSplKey(page({ splMap: undefined }), () => device)).toBeNull();
    expect(planSplKey(page({ splMap: { visible: false, quantity: 1000, earHeightM: 1.2, opacity: 0.5, gridMm: 2.5 } }), () => device)).toBeNull();
    expect(planSplKey(page({ hidePlanning: true }), () => device)).toBeNull();
    expect(planSplKey(page(), () => ({ isSpeaker: true }))).toBeNull();
    // A floorplan carries no level map: that is the Simulationsplan's.
    expect(planSplKey(page({ simulationOf: undefined }), () => device)).toBeNull();
  });
});

describe("splModel: ceiling and modes", () => {
  it("hands on the ceiling height only where something needs it", () => {
    expect(splModel({ coherent: true, reflectWalls: true }, [], 3)).toEqual({ coherent: true, reflectWalls: true });
    expect(splModel({ coherent: true, reflectCeiling: true }, [], 3)).toEqual({ coherent: true, ceilingM: 3, reflectCeiling: true });
    // Without phase neither means anything.
    expect(splModel({ reflectCeiling: true, modes: true }, [], 3)).toEqual({});
  });

  it("lets the modes ring down with the room's reverb time, a second without one", () => {
    expect(splModel({ coherent: true, modes: true }, [], 3.2)).toEqual({ coherent: true, ceilingM: 3.2, modes: { rt60S: 1 } });
    expect(splModel({ coherent: true, modes: true, room: { enabled: false, rt60S: 0.6, volumeM3: 200 } }, [], 3.2).modes).toEqual({ rt60S: 0.6 });
  });
});

describe("data stated at the 100 V terminals", () => {
  const flatCut = Array.from({ length: 72 }, () => 0);
  /** Sensitivity 66 dB at 2.83 V, rated input `ratedV` (the band's maximum lies that far
   *  above it, less the 10 dB a band holds of the broadband signal). */
  const spec = (ratedV: number): SpeakerAcousticSpec => ({
    sensitivityDb: SPEAKER_BANDS_HZ.map(() => 66),
    maxSplDb: SPEAKER_BANDS_HZ.map(() => 66 + 20 * Math.log10(ratedV / 2.83) - 10),
    polarH: SPEAKER_BANDS_HZ.map(() => flatCut),
    polarV: SPEAKER_BANDS_HZ.map(() => flatCut),
    source: "gll",
  });
  const ceiling = { impedanceOhm: 8, rmsPowerW: 10, tapsW: [6, 3] };

  it("recognises it by a rated input far above what the driver takes", () => {
    expect(lineInputOf(spec(100), ceiling)).toEqual({ volts: 100, powerW: 6 });
    expect(lineInputOf(spec(70), ceiling)).toEqual({ volts: 70, powerW: 6 });
    // The low-impedance sibling that shares the data: its own rating is the reference.
    expect(lineInputOf(spec(100), { impedanceOhm: 16, rmsPowerW: 10 })).toEqual({ volts: 100, powerW: 10 });
    // Rated at what the driver takes: ordinary data, also for a box that takes 1500 W.
    expect(lineInputOf(spec(9), ceiling)).toBeUndefined();
    expect(lineInputOf(spec(110), { impedanceOhm: 8, rmsPowerW: 1500 })).toBeUndefined();
    expect(lineInputOf(spec(100), undefined)).toBeUndefined();
    expect(lineInputOf({ ...spec(100), maxSplDb: undefined }, ceiling)).toBeUndefined();
  });

  it("drives the loudspeaker with the line voltage for its tap", () => {
    const page = (tapW?: number) => ({
      symbols: [{ id: "s", groupId: "g", positionMm: { x: 0, y: 0 }, label: "1", lineNo: "1" }],
      groups: [{ id: "g" }],
      lines: [{ lineNo: "1", mode: "100v" as const, ...(tapW ? { tapW } : {}) }],
    });
    const resolve = () => ({ isSpeaker: true, acoustics: spec(100), load: ceiling });
    // Highest tap: the full 100 V. Half the power: 3 dB less voltage.
    expect(collectSpeakers(page(), resolve).speakers[0].voltageV).toBeCloseTo(100, 6);
    expect(collectSpeakers(page(3), resolve).speakers[0].voltageV).toBeCloseTo(100 / Math.SQRT2, 6);
    // Ordinary data: 6 W into 8 Ω.
    const plain = () => ({ isSpeaker: true, acoustics: spec(9), load: ceiling });
    expect(collectSpeakers(page(), plain).speakers[0].voltageV).toBeCloseTo(Math.sqrt(48), 6);
  });
});
