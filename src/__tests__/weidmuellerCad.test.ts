/**
 * Weidmüller's CAD front views on the terminal templates (SPEC-verteiler-aufbau.md): the
 * drawing's width must agree with the datasheet, fills a missing one, and pins reaching into
 * the neighbouring terminal are cut off. Synthetic drawings only — Weidmüller's files stay
 * outside the repo.
 */
import { describe, expect, it } from "vitest";
import { cadEinarbeiten, ohneZapfen, SCHIENE_MM, TEILE, weidmuellerVorlagen } from "../../tools/weidmuellerTeile";
import { klemmeProblem } from "../mcp/templateValidation";

/** A DXF of LINE entities: each [x1, y1, x2, y2]. */
function dxf(linien: number[][]): string {
  const ents = linien.map(([a, b, c, d]) => `0\nLINE\n8\n0\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}`).join("\n");
  return `0\nSECTION\n2\nENTITIES\n${ents}\n0\nENDSEC\n0\nEOF\n`;
}
const rechteck = (x: number, w: number, h: number) => [[x, 0, x + w, 0], [x + w, 0, x + w, h], [x + w, h, x, h], [x, h, x, 0]];
const teil = (nr: string) => TEILE.find((p) => p.spec.bestellNr === nr)!;

describe("CAD front views of the Weidmüller parts", () => {
  it("takes the view when its width agrees with the datasheet", () => {
    const p = cadEinarbeiten(teil("2668900000"), dxf(rechteck(0, 5.1, 104.6)));
    expect(p.cad).toBe(true);
    expect(p.spec.breiteMm).toBe(5.1);
    expect(p.spec.ansicht?.w).toBe(5.1);
    expect(p.quelle).toMatch(/Ansicht aus Weidmüller-CAD$/);
  });

  it("takes a drawing one reader step (0.05 mm) wider, and keeps the datasheet's width", () => {
    const p = cadEinarbeiten(teil("2668950000"), dxf([...rechteck(0, 5.1, 104.6), [-0.05, 40, 0, 40]]));
    expect(p.spec.ansicht?.w).toBe(5.15);
    expect(p.spec.breiteMm).toBe(5.1);
    expect(klemmeProblem(p.spec)).toBeNull();
  });

  it("refuses a drawing that disagrees with the datasheet", () => {
    expect(() => cadEinarbeiten(teil("2668900000"), dxf(rechteck(0, 6.1, 104.6)))).toThrow(/CAD-Ansicht ist 6.1 mm breit, .* sagt 5.1 mm/);
  });

  it("fills a missing width from the drawing and closes the Klärpunkt", () => {
    const offen = teil("2669060000");
    expect(offen.spec.breiteMm).toBeUndefined();
    expect(offen.spec.klaerung).toBeTruthy();
    const p = cadEinarbeiten(offen, dxf(rechteck(0, 2, 100)));
    expect(p.spec.breiteMm).toBe(2);
    expect(p.spec.klaerung).toBeUndefined();
    expect(p.quelle).toMatch(/Ansicht und Breite aus Weidmüller-CAD$/);
  });

  it("cuts the end plate's pins off: 2 mm on the rail, though the drawing is 5 mm wide", () => {
    const zeichnung = dxf([...rechteck(3, 2, 102.9), ...rechteck(0, 3, 4).map((l) => [l[0], l[1] + 30, l[2], l[3] + 30])]);
    const p = cadEinarbeiten(teil("2668960000"), zeichnung);
    expect(p.spec.ansicht?.w).toBe(2);
    expect(p.spec.ansicht?.linien.flat().filter((_, i) => i % 2 === 0).every((x) => x >= 0 && x <= 2)).toBe(true);
    // The same drawing without the pin note would disagree with the datasheet.
    expect(() => cadEinarbeiten({ ...teil("2668960000"), zapfenLinksMm: undefined }, zeichnung)).toThrow(/5 mm breit/);
    expect(ohneZapfen({ w: 5, h: 1, linien: [[0, 0, 3, 0], [3, 0, 5, 0]], flaechen: [], texte: [] }, 0)).toEqual({ w: 5, h: 1, linien: [[0, 0, 3, 0], [3, 0, 5, 0]], flaechen: [], texte: [] });
  });

  it("every width the CAD drawings gave is in the table, so the library has them without the files", () => {
    const offen = TEILE.filter((p) => p.spec.klaerung).map((p) => p.typ);
    expect(offen).toEqual(["AEP ITB 2.5"]);
    expect(teil("2690440000").spec.breiteMm).toBe(6.1);
    expect(teil("2669100000").spec.breiteMm).toBe(6.1);
  });

  it("the library takes the views and checks them as templates", () => {
    const t = weidmuellerVorlagen((nr) => (nr === "2668970000" ? dxf(rechteck(0, 3, 104.7)) : undefined));
    expect(t.find((x) => x.id === "weidmueller-2668970000")?.klemme?.ansicht?.w).toBe(3);
    expect(t.filter((x) => x.klemme?.ansicht)).toHaveLength(1);
    expect(() => weidmuellerVorlagen((nr) => (nr === "2668970000" ? dxf(rechteck(0, 4, 104.7)) : undefined))).toThrow(/APP ITB 2.5 BB BL/);
  });

  it("a stored klemme refuses a view of another width than breiteMm", () => {
    const ansicht = { w: 5.1, h: 100, linien: [[0, 0, 5.1, 0]], flaechen: [], texte: [] };
    expect(klemmeProblem({ art: "klemme", serien: ["X"], breiteMm: 5.1, etagen: ["L"], ansicht })).toBeNull();
    expect(klemmeProblem({ art: "klemme", serien: ["X"], breiteMm: 6.1, etagen: ["L"], ansicht })).toMatch(/Ansicht ist 5.1 mm breit, breiteMm sagt 6.1 mm/);
    expect(klemmeProblem({ art: "klemme", serien: ["X"], breiteMm: 5.1, etagen: ["L"], ansicht: { w: 5.1 } })).toMatch(/braucht w, h, linien/);
  });

  it("the rail's middle comes with the view, read off the side view per family", () => {
    const p = cadEinarbeiten(teil("2668950000"), dxf(rechteck(0, 5.1, 104.6)));
    expect(p.spec.schieneMm).toBe(57.85);
    // Every part with a known seat is one of the table's; parts of one family share it.
    expect(SCHIENE_MM["2668900000"]).toBe(SCHIENE_MM["2669020000"]);
    expect(SCHIENE_MM["2669100000"]).toBe(SCHIENE_MM["2669120000"]);
    // Not taken when it would lie outside the drawing.
    expect(cadEinarbeiten(teil("2668950000"), dxf(rechteck(0, 5.1, 40))).spec.schieneMm).toBeUndefined();
  });

  it("a stored klemme takes schieneMm only with a view and inside it", () => {
    const ansicht = { w: 5.1, h: 100, linien: [[0, 0, 5.1, 0]], flaechen: [], texte: [] };
    const k = { art: "klemme", serien: ["X"], breiteMm: 5.1, etagen: ["L"] };
    expect(klemmeProblem({ ...k, ansicht, schieneMm: 57 })).toBeNull();
    expect(klemmeProblem({ ...k, schieneMm: 57 })).toMatch(/schieneMm braucht eine ansicht/);
    expect(klemmeProblem({ ...k, ansicht, schieneMm: 120 })).toMatch(/innerhalb ihrer Höhe/);
  });
});
