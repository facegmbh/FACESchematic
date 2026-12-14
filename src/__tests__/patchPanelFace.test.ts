/** The front of a 19″ panel in millimetres, as the Patchfeld page draws it. */
import { describe, expect, it } from "vitest";
import { frontLayout, RACK_W } from "../patchPanelFace";

describe("frontLayout", () => {
  it("draws a 24-port keystone carrier as 1 HE with two screws a side", () => {
    const f = frontLayout(24, { dSerie: false, hoeheU: 1 });
    expect(f.heightMm).toBeCloseTo(44.45);
    expect(f.reihen).toBe(1);
    expect(f.schrauben).toHaveLength(4);
    expect(f.schrauben.filter((s) => s.x < RACK_W / 2).map((s) => s.y)).toEqual([6.35, 38.1]);
    // Holes 465.1 mm apart.
    const xs = [...new Set(f.schrauben.map((s) => s.x))];
    expect(xs[1] - xs[0]).toBeCloseTo(465.1);
  });

  it("spaces ports evenly at 18 mm, centred on the panel", () => {
    const f = frontLayout(24, { dSerie: false });
    const d = f.ports.slice(1).map((p, i) => p.cx - f.ports[i].cx);
    expect(d.every((x) => Math.abs(x - 18) < 1e-9)).toBe(true);
    expect(f.ports[0].cx + f.ports[23].cx).toBeCloseTo(RACK_W);
  });

  it("puts 48 ports in two rows of 24, one rack unit each", () => {
    const f = frontLayout(48, { dSerie: false });
    expect([f.reihen, f.proReihe, f.hoehenEinheiten]).toEqual([2, 24, 2]);
    expect(f.schrauben).toHaveLength(8);
    expect(f.ports[24].cx).toBe(f.ports[0].cx);
  });

  it("gives D-size panels 16 a row at 27 mm", () => {
    const f = frontLayout(32, { dSerie: true, hoeheU: 2 });
    expect([f.reihen, f.proReihe, f.teilung]).toEqual([2, 16, 27]);
  });

  it("keeps a template's own height when it is taller", () => {
    expect(frontLayout(12, { dSerie: false, hoeheU: 2 }).heightMm).toBeCloseTo(88.9);
  });
});
