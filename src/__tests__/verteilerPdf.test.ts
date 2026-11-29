/**
 * The Verteilerplan as PDF (SPEC-verteilerplan.md, Task 63): a page per sheet, vectors and
 * text, Klärpunkte only when asked for. Helvetica here — Inter needs the font files.
 */
import { describe, expect, it } from "vitest";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { verteilerPdfDoc, verteilerPdfName } from "../verteilerPdf";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const INFO = { firma: "FACE Communication Equipment GmbH", projekt: "Beispiel UV", datum: "2026-11-29" };
const raw = (doc: { output: (t: "arraybuffer") => ArrayBuffer }) => new TextDecoder("latin1").decode(doc.output("arraybuffer"));

describe("the Verteilerdokumentation as PDF", () => {
  it("has a page per sheet, A4 landscape, with the plan's texts as text", async () => {
    const page = verteilerBeispiel();
    const doc = await verteilerPdfDoc(page, { info: INFO, schrift: false });
    expect(doc.getNumberOfPages()).toBe(verteilerBlaetter(page, INFO).length);
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(297);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(210);
    const pdf = raw(doc);
    for (const want of ["(Verteilerdokumentation)", "(-F1.1)", "(-Q3)", "(-K1.1.1)", "(Herren WC)", "(2 / 11)", "(L1 v. Q1)"]) expect(pdf, want).toContain(want);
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
