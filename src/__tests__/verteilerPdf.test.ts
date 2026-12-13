/**
 * The Verteilerplan as PDF (SPEC-verteilerplan.md, Task 63): a page per sheet, vectors and
 * text, Klärpunkte only when asked for. Helvetica here — Inter needs the font files.
 */
import { describe, expect, it } from "vitest";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { verteilerPdfDoc, verteilerPdfName } from "../verteilerPdf";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen } from "../verteiler/model";
import { listenBlattZahl } from "../verteiler/listenBlaetter";

const INFO = { firma: "FACE Communication Equipment GmbH", projekt: "Beispiel UV", datum: "2026-11-29" };
const raw = (doc: { output: (t: "arraybuffer") => ArrayBuffer }) => new TextDecoder("latin1").decode(doc.output("arraybuffer"));

describe("the Verteilerdokumentation as PDF", () => {
  it("has a page per sheet, A4 landscape, with the plan's texts as text", async () => {
    const page = verteilerBeispiel();
    const doc = await verteilerPdfDoc(page, { info: INFO, schrift: false });
    expect(doc.getNumberOfPages()).toBe(verteilerBlaetter(page, INFO).length + listenBlattZahl(page));
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(297);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(210);
    const pdf = raw(doc);
    for (const want of ["(Verteilerdokumentation)", "(-F1.1)", "(-Q3)", "(-K1.1.1)", "(Herren WC)", `(2 / ${11 + listenBlattZahl(page)})`, "(L1 v. Q1)"]) expect(pdf, want).toContain(want);
    expect(pdf).toMatch(/\(\/\d+\.\d\)/); // cross references
    expect(pdf).not.toContain("NaN");
  });

  it("draws conductors and symbols as vectors, not as an image", async () => {
    const doc = await verteilerPdfDoc({ ...verteilerBeispiel(), deckblatt: false }, { info: INFO, schrift: false });
    const pdf = raw(doc);
    expect(pdf).not.toContain("/Subtype /Image");
    // Bézier curves of the Schaltzeichen and the dash patterns of N and PE.
    expect(pdf).toMatch(/ c\n/);
    expect(pdf).toMatch(/\[[\d.]+ [\d. ]+\] 0\.? d/);
  });

  it("draws a REG device as its front view: lines, filled areas, terminal names as text", async () => {
    const ansicht = {
      w: 36,
      h: 90,
      linien: [[0, 0, 36, 0, 36, 90, 0, 90, 0, 0]],
      flaechen: [[10, 40, 20, 40, 15, 50]],
      texte: [{ x: 9, y: 8, s: 2.5, t: "Klemme-A", r: -90, klemme: true }, { x: 18, y: 60, s: 2, t: "AKS-0216.03", a: "middle" as const }],
    };
    const verteiler = {
      teBreite: 2,
      ansicht,
      klemmen: [
        { name: "Klemme-A", seite: "oben" as const, pos: 1, funktion: "kanal-ein" as const, kanal: "A", x: 9 },
        { name: "A'", seite: "oben" as const, pos: 2, funktion: "kanal-aus" as const, kanal: "A", x: 16 },
      ],
      kanaele: [{ nr: "A", art: "schliesser" as const }],
    };
    let page = createVerteilerPage("v", "UV");
    const ls = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "ls", pole: "1P", kennwerte: {} }]);
    page = elementeHinzufuegen(ls.page, ls.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "t", kanaele: [{ nr: "A", abgaenge: [] }] }]).page;
    const doc = await verteilerPdfDoc({ ...page, deckblatt: false }, { info: INFO, schrift: false, vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler }) });
    const pdf = raw(doc);
    for (const want of ["(Klemme-A)", "(AKS-0216.03)"]) expect(pdf, want).toContain(want);
    expect(pdf).not.toContain("NaN");
    expect(pdf).not.toContain("/Subtype /Image");
  });

  it("leaves the Klärpunkte out unless asked for", async () => {
    const base = verteilerBeispiel();
    const page = { ...base, elemente: base.elemente.map((e, i) => (i === 3 ? { ...e, stufe: "?" as const } : e)) };
    expect(raw(await verteilerPdfDoc(page, { info: INFO, schrift: false }))).not.toContain("([?])");
    expect(raw(await verteilerPdfDoc(page, { info: INFO, schrift: false, klaerpunkte: true }))).toContain("([?])");
  });

  it("follows the paper and the representation", async () => {
    const a3 = await verteilerPdfDoc({ ...verteilerBeispiel(), paperId: "iso-a3", darstellung: "einpolig" }, { info: INFO, schrift: false });
    expect(Math.round(a3.internal.pageSize.getWidth())).toBe(420);
    expect(raw(a3)).toContain("L3/N v. Q1)");
  });

  it("names the file after drawing number and board", () => {
    expect(verteilerPdfName({ ...verteilerBeispiel(), label: "UV EG" })).toBe("1002 - UV EG - Verteilerdokumentation.pdf");
  });
});
