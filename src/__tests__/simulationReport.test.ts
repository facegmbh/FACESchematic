import { describe, it, expect } from "vitest";
import { buildSimulationReport } from "../simulationReport";
import type { PlanSplKey } from "../speakerPlacement";
import type { SpeakerPlacement } from "../speakerSpl";
import { DEFAULT_SPL_MAP, SPEAKER_BANDS_HZ, type FloorplanSymbol, type SpeakerAcousticSpec } from "../types";

const flat = Array.from({ length: 72 }, () => 0);
const omni: SpeakerAcousticSpec = {
  sensitivityDb: SPEAKER_BANDS_HZ.map(() => 90),
  polarH: SPEAKER_BANDS_HZ.map(() => flat),
  polarV: SPEAKER_BANDS_HZ.map(() => flat),
  source: "gll",
};
/** 1:50 — 20 paper mm per metre. */
const at = (xM: number, yM = 0) => ({ x: xM * 20, y: yM * 20 });
const symbol = (id: string, label: string, xM: number, more: Partial<FloorplanSymbol> = {}): FloorplanSymbol => ({ id, groupId: "g", positionMm: at(xM, 2), label, ...more });
const placed = (s: FloorplanSymbol): SpeakerPlacement => ({ id: s.id, positionMm: s.positionMm, mountHeightM: 3, aim: "down", rotationDeg: 0, tiltDeg: 0, voltageV: 10, acoustics: omni });

function setup(over: Partial<PlanSplKey["cfg"]> = {}, model: PlanSplKey["model"] = {}) {
  const symbols = [symbol("b", "1.2", 6), symbol("a", "1.1", 2, { speaker: { mountHeightM: 3, aim: "down", delayMs: 4, invert: true, lowPassHz: 100 } }), symbol("c", "1.10", 9)];
  const speakers = symbols.map(placed);
  const key: PlanSplKey = {
    cfg: { ...DEFAULT_SPL_MAP, visible: true, ...over },
    collected: { speakers, withoutData: ["x"], assumedPower: [], overRated: [], fromDatasheet: [], muted: [] },
    speakers,
    model,
    topDb: 90,
    steps: [],
  };
  const page = {
    scaleDenominator: 50,
    symbols,
    groups: [{ id: "g", label: "Decke" }],
    listeningAreas: [{ id: "la", name: "Saal", pointsMm: [at(0, 0), at(10, 0), at(10, 4), at(0, 4)], targetDb: 80 }],
    splProbes: [{ id: "mp-1", positionMm: at(4, 2) }],
  };
  return buildSimulationReport(page, key, () => ({ isSpeaker: true, planSymbol: { shape: "circle" } }), (s) => (s.id === "c" ? "Audac CENA812" : "Audac CENA506"));
}
const table = (report: ReturnType<typeof setup>, title: string) => report.tables.find((tb) => tb.title === title)!;

describe("simulation report", () => {
  it("states what the figures assume", () => {
    const report = setup({ quantity: 1000, earHeightM: 1.7 }, { coherent: true, narrow: true, reflectFloor: true });
    const settings = Object.fromEntries(report.settings);
    expect(settings.Shows).toBe("1 kHz");
    expect(settings.Sum).toBe("with phase, third-octave · floor");
    expect(settings["Listening height"]).toBe("1.70 m");
    expect(settings.Loudspeakers).toBe("3 · 1 without acoustic data");
    expect(settings.Room).toBeUndefined();
  });

  it("lists every listening area with its figures and its target", () => {
    const areas = table(setup(), "Listening areas");
    expect(areas.head).toEqual(["Area", "mean dB(A)", "min", "max", "within ±3 dB", "Target dB(A)"]);
    expect(areas.rows).toHaveLength(1);
    expect(areas.rows[0][0]).toBe("Saal");
    expect(Number(areas.rows[0][1])).toBeGreaterThan(60);
    expect(areas.rows[0][5]).toBe("80");
  });

  it("adds the STI once the room or its noise is known", () => {
    const report = setup({ noiseDbA: 45 }, { reverb: { rt60S: 1.2, volumeM3: 400 } });
    const areas = table(report, "Listening areas");
    expect(areas.head.slice(-2)).toEqual(["STI", "STI min"]);
    expect(Number(areas.rows[0][6])).toBeGreaterThan(0.2);
    expect(Number(areas.rows[0][6])).toBeLessThan(1);
    const probes = table(report, "Measuring points");
    expect(probes.head[0]).toBe("Point");
    expect(probes.head).toHaveLength(2 + SPEAKER_BANDS_HZ.length + 1);
    expect(probes.rows[0][0]).toBe("M1");
    expect(Object.fromEntries(report.settings).Noise).toBe("45 dB(A)");
  });

  it("counts the models and lists the loudspeakers in the order of their numbers", () => {
    const report = setup();
    expect(table(report, "Parts").rows).toEqual([["2", "Audac CENA506"], ["1", "Audac CENA812"]]);
    const list = table(report, "Loudspeakers");
    expect(list.rows.map((r) => r[0])).toEqual(["1.1", "1.2", "1.10"]);
    // No., model, height, direction, tilt, W, gain, delay, polarity, crossover.
    expect(list.rows[0]).toEqual(["1.1", "Audac CENA506", "3.00", "down", "0", "1.0", "", "4.00", "−", "LP 100"]);
  });
});
