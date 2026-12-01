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

  it("every passive speaker has a way out to the next one on the line", () => {
    // Reported 01.12.2026 on Arnolds Hof: "Die Audac haben keinen Out".
    const passive = templates.filter((t) => t.speakerLoad && t.modelNumber !== "CELO8S");
    expect(passive.length).toBeGreaterThan(80);
    for (const t of passive) {
      const outs = t.ports.filter((p) => p.direction === "output" && p.signalType === "speaker-level");
      expect(outs, t.modelNumber).toHaveLength(1);
    }
    // A model with its own link connector names it; the others loop through at the terminal.
    expect(byModel("VEXO208I").ports.map((p) => p.label)).toEqual(["Speaker In", "Speaker Link"]);
    const ateo = byModel("ATEO4M").ports;
    expect(ateo.map((p) => p.label)).toEqual(["Speaker In", "Speaker Out"]);
    expect(ateo[1].notes).toMatch(/Eingangsklemme/);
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

  it("carry Audac's own top view where the technical drawing has one, at the model's width", () => {
    const withView = templates.filter((t) => t.planSymbol?.view);
    expect(withView.length).toBeGreaterThanOrEqual(70);
    for (const t of withView) {
      const v = t.planSymbol!.view!;
      // The view is cut out by size, so its width is the model's within a few percent.
      expect(Math.abs(v.w - t.widthMm!), t.label).toBeLessThanOrEqual(Math.max(4, t.widthMm! * 0.05));
      expect(v.linien.length, t.label).toBeGreaterThan(0);
      for (const l of v.linien) expect(l.length % 2, t.label).toBe(0);
    }
    // A ceiling loudspeaker seen from below, a box from above with its depth off the drawing.
    expect(byModel("CENA506").planSymbol?.view).toMatchObject({ w: 179.4, h: 179.4 });
    expect(byModel("VEXO112").planSymbol?.view?.w).toBeCloseTo(369.4, 0);
    // No view of its own in the drawing: the WX wall speakers show only front, side and back.
    expect(byModel("WX502MK2").planSymbol?.view).toBeUndefined();
    // The drawing fixes the symbol's size: ATEO4M is 173 mm deep with its bracket.
    const g = groupFor("ATEO4M");
    expect(symbolFootprintMm({ ...g, symbolView: byModel("ATEO4M").planSymbol!.view }, byModel("ATEO4M"), 10)!.hMm).toBeCloseTo(17.3, 1);
  });

  it("put the ceiling cut-out on the plan legend", () => {
    expect(byModel("CENA506").installCable).toBe("Ausschnitt: Ø 150 mm");
  });
});
