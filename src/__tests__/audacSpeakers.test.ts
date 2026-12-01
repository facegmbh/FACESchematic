/**
 * Audac loudspeakers with their top view to scale (asked for 01.12.2026: "alle Audac
 * Lautsprecher aufnehmen und mit Draufsicht Maß symbolen versehen").
 */
import { describe, it, expect } from "vitest";
import { DEVICE_TEMPLATES } from "../deviceLibrary";
import { templates } from "../devices/audac-speakers";
import { planSymbolFor, symbolFootprintMm } from "../floorplan";

const byModel = (model: string) => templates.find((t) => t.modelNumber === model)!;

/** The group a plan makes for the model, as FloorplanRenderer and the MCP bridge do. */
const groupFor = (model: string) => {
  const s = planSymbolFor({ ...byModel(model), templateId: byModel(model).id });
  return { shape: s.shape, trueSize: s.trueSize, footprint: s.footprint };
};

describe("Audac loudspeakers", () => {
  it("cover every loudspeaker page on audac.eu, each template once in the library", () => {
    const pages = new Set(templates.map((t) => t.referenceUrl));
    expect(pages.size).toBe(90);
    const ids = templates.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(DEVICE_TEMPLATES.filter((t) => t.id === id), id).toHaveLength(1);
    const models = templates.map((t) => t.modelNumber);
    expect(new Set(models).size).toBe(models.length);
  });

  it("all carry their dimensions and ask for a true-size top view", () => {
    for (const t of templates) {
      for (const v of [t.widthMm, t.heightMm, t.depthMm]) expect(v, t.label).toBeGreaterThan(0);
      expect(t.planSymbol?.trueSize, t.label).toBe(true);
      if (t.weightKg !== undefined) expect(t.weightKg, t.label).toBeGreaterThan(0);
    }
  });

  it("draw a ceiling loudspeaker round at its diameter, a wall box at width × depth", () => {
    // 1:50 — CENA506 is Ø 180 mm → 3.6 mm on paper, round.
    const cena = symbolFootprintMm(groupFor("CENA506"), byModel("CENA506"), 50)!;
    expect(cena).toMatchObject({ wMm: 3.6, hMm: 3.6, round: true });
    // VEXO112 hangs on a wall: 369 wide, 390 deep.
    const vexo = symbolFootprintMm(groupFor("VEXO112"), byModel("VEXO112"), 50)!;
    expect(vexo.round).toBe(false);
    expect(vexo.wMm).toBeCloseTo(7.38);
    expect(vexo.hMm).toBeCloseTo(7.8);
    // A pendant seen from above is its diameter, not its height.
    const alti = symbolFootprintMm(groupFor("ALTI6"), byModel("ALTI6"), 50)!;
    expect(alti).toMatchObject({ wMm: 4.6, hMm: 4.6, round: true });
  });

  it("passive models carry load data; 100 V taps highest first, 16 Ω versions without", () => {
    for (const t of templates.filter((x) => x.speakerLoad)) {
      const taps = t.speakerLoad!.tapsW ?? [];
      for (let i = 1; i < taps.length; i++) expect(taps[i - 1], t.label).toBeGreaterThan(taps[i]);
      expect(t.ports.some((p) => p.signalType === "speaker-level" && p.direction === "input"), t.label).toBe(true);
    }
    expect(byModel("CENA506").speakerLoad).toEqual({ impedanceOhm: 8, rmsPowerW: 10, tapsW: [6, 3], profile: "FR" });
    expect(byModel("CENA510D").speakerLoad).toEqual({ impedanceOhm: 16, rmsPowerW: 10, profile: "FR" });
    expect(byModel("BASSO118").speakerLoad?.profile).toBe("SW");
    expect(byModel("BASSO118").deviceType).toBe("subwoofer");
    // Active ones have their own amplifier and hang on an audio line instead.
    expect(byModel("VEXO112A").speakerLoad).toBeUndefined();
    expect(byModel("VEXO112A").ports.some((p) => p.signalType === "power")).toBe(true);
  });

  it("put the ceiling cut-out on the plan legend", () => {
    expect(byModel("CENA506").installCable).toBe("Ausschnitt: Ø 150 mm");
  });
});
