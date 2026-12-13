/**
 * The lists on sheets and in the PDF (SPEC-verteiler-listen.md, Task 83).
 */
import { describe, expect, it } from "vitest";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { alleListen, stromkreisliste, type ListenZeile } from "../verteiler/listen";
import { gewaehlteListen, listenBlaetter, listenBlattZahl, listeUmbrechen, spaltenBreiten } from "../verteiler/listenBlaetter";
import { verteilerPdfDoc } from "../verteilerPdf";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const INFO = { firma: "FACE Communication Equipment GmbH", projekt: "Beispiel UV", datum: "2026-11-29" };
const raw = (doc: { output: (t: "arraybuffer") => ArrayBuffer }) => new TextDecoder("latin1").decode(doc.output("arraybuffer"));
const z = (n: number): ListenZeile[] => Array.from({ length: n }, (_, i) => ({ zellen: [String(i)] }));

describe("breaking a list into sheets", () => {
  it("fills sheet after sheet", () => {
    expect(listeUmbrechen(z(25), 10).map((s) => s.length)).toEqual([10, 10, 5]);
    expect(listeUmbrechen([], 10)).toEqual([]);
  });

  it("moves a heading on with the rows under it", () => {
    const rows = [...z(9), { gruppe: "FI 2", zellen: [] }, ...z(3)];
    const seiten = listeUmbrechen(rows, 10);
    expect(seiten.map((s) => s.length)).toEqual([9, 4]);
    expect(seiten[1][0].gruppe).toBe("FI 2");
  });
});

describe("column widths", () => {
  it("give the open column the rest, and shrink the fixed ones on a narrow sheet", () => {
    const liste = stromkreisliste(verteilerBeispiel());
    const breit = spaltenBreiten(liste, 269);
    expect(breit.reduce((a, b) => a + b, 0)).toBeCloseTo(269);
    expect(breit[1]).toBeCloseTo(269 - 197);
    const schmal = spaltenBreiten(liste, 182);
    expect(schmal.reduce((a, b) => a + b, 0)).toBeCloseTo(182);
    expect(schmal[1]).toBeCloseTo(30);
    for (const b of schmal) expect(b).toBeGreaterThan(0);
  });
});

describe("the list sheets of the Prüfstein", () => {
  const page = verteilerBeispiel();

  it("number on from the plan and show every row", () => {
    const zahl = listenBlattZahl(page);
    const plan = verteilerBlaetter(page, INFO, undefined, zahl);
    const blaetter = listenBlaetter(page, INFO, plan.length + 1, plan[0].gesamt);
    expect(blaetter).toHaveLength(zahl);
    expect(blaetter.map((b) => b.nr)).toEqual(Array.from({ length: zahl }, (_, i) => plan.length + 1 + i));
    expect(blaetter.at(-1)!.rahmen.texte.some((t) => t.text === `${plan[0].gesamt} / ${plan[0].gesamt}`)).toBe(true);
    for (const liste of alleListen(page)) {
      const eigene = blaetter.filter((b) => b.liste === liste.id);
      expect(eigene.length).toBeGreaterThan(0);
      // Every sheet repeats the column heads.
      for (const b of eigene) expect(b.rahmen.texte.filter((t) => t.text === liste.spalten[0].titel && t.bold)).toHaveLength(1);
      const gruppen = liste.zeilen.filter((r) => r.gruppe !== undefined).length;
      const kaesten = eigene.reduce((n, b) => n + b.rahmen.kaesten.filter((k) => k.h === 5 && k.w > 0 && k.y > 15 && k.y < 180).length, 0);
      const erwartet = (liste.zeilen.length - gruppen + eigene.length) * liste.spalten.length + gruppen;
      expect(kaesten, liste.id).toBe(erwartet);
    }
  });

  it("leaves out what is switched off", () => {
    const ohne = { ...page, listen: { klemmen: false, kabel: false } };
    expect(gewaehlteListen(ohne).map((l) => l.id)).toEqual(["stromkreise", "aktoren"]);
    expect(listenBlattZahl({ ...page, listen: { stromkreise: false, klemmen: false, kabel: false, aktoren: false } })).toBe(0);
  });

  it("follow the plan in the PDF, as text", async () => {
    const doc = await verteilerPdfDoc(page, { info: INFO, schrift: false });
    const gesamt = verteilerBlaetter(page, INFO).length + listenBlattZahl(page);
    expect(doc.getNumberOfPages()).toBe(gesamt);
    const pdf = raw(doc);
    for (const want of ["(Stromkreisliste", "(Klemmenplan", "(Kabelplan", "(Belegungsplan Aktoren", `(${gesamt} / ${gesamt})`]) expect(pdf, want).toContain(want);
    expect(pdf).not.toContain("NaN");
    const aus = await verteilerPdfDoc({ ...page, listen: { stromkreise: false, klemmen: false, kabel: false, aktoren: false } }, { info: INFO, schrift: false });
    expect(aus.getNumberOfPages()).toBe(verteilerBlaetter(page, INFO).length);
  });
});

describe("the Stromkreisliste for the door", () => {
  it("is A4 portrait, the list alone, numbered for itself", async () => {
    const { stromkreislistePdfDoc } = await import("../verteilerPdf");
    const page = verteilerBeispiel();
    const doc = await stromkreislistePdfDoc(page, { info: INFO, schrift: false });
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(210);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(297);
    const pdf = raw(doc);
    const n = doc.getNumberOfPages();
    expect(pdf).toContain("(Stromkreisliste");
    expect(pdf).toContain(`(${n} / ${n})`);
    expect(pdf).not.toContain("(Klemmenplan");
    expect(pdf).not.toContain("NaN");
  });
});
