/**
 * Task 71 (SPEC-verteiler-aufbau.md, „PDF“, „Stückliste“): the Aufbauplan and the Stückliste
 * follow the plan's sheets in the same PDF, with the same frame and title block, numbered on.
 */
import { describe, expect, it } from "vitest";
import { folgeBlaetter, folgeBlattZahl, formenSkalieren, MASSSTAEBE } from "../verteiler/aufbauBlaetter";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { verteilerPdfDoc } from "../verteilerPdf";
import type { DeviceTemplate, VerteilerAufbau, VerteilerPage } from "../types";
import { weidmuellerVorlagen } from "../../tools/weidmuellerTeile";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";
import { listenBlattZahl } from "../verteiler/listenBlaetter";

const INFO = { firma: "FACE Communication Equipment GmbH", projekt: "Beispiel UV", datum: "2026-11-30" };
const raw = (doc: { output: (t: "arraybuffer") => ArrayBuffer }) => new TextDecoder("latin1").decode(doc.output("arraybuffer"));
const BIB: DeviceTemplate[] = weidmuellerVorlagen();
const ODOO = (id: string) => (id === "weidmueller-2668950000" ? "[2668950000] AITB 2.5 BB NDT-L-PE" : undefined);

const GROSS: VerteilerAufbau = {
  gehaeuse: "Großverteiler 5 × 24 TE",
  reihen: [...Array(5).fill({ teLaenge: 24, art: "geraete" }), ...Array(3).fill({ teLaenge: 12, art: "klemmen" })],
  reserveProzent: 20,
  platz: {},
};
const mitAufbau = (aufbau: VerteilerAufbau = GROSS): VerteilerPage => ({ ...verteilerBeispiel(), aufbau });
const texte = (b: { rahmen: { texte: { text: string }[] } }) => b.rahmen.texte.map((t) => t.text);

describe("the sheets after the plan", () => {
  it("are none while the enclosure is not set up", () => {
    const page = verteilerBeispiel();
    expect(folgeBlattZahl(page, { vorlagen: BIB })).toBe(0);
    expect(folgeBlaetter(page, INFO, 12, 12, { vorlagen: BIB })).toEqual([]);
  });

  it("number on from the plan, and the plan counts them in its total", () => {
    const page = mitAufbau();
    const folge = folgeBlattZahl(page, { vorlagen: BIB });
    expect(folge).toBeGreaterThanOrEqual(2);
    const plan = verteilerBlaetter(page, INFO, undefined, folge);
    const gesamt = plan[0].gesamt;
    expect(gesamt).toBe(plan.length + folge);
    const anhang = folgeBlaetter(page, INFO, plan.length + 1, gesamt, { vorlagen: BIB });
    expect(anhang.map((b) => b.nr)).toEqual(Array.from({ length: folge }, (_, i) => plan.length + 1 + i));
    expect(anhang.at(-1)!.art).toBe("stueckliste");
    expect(texte(anhang.at(-1)!)).toContain(`${gesamt} / ${gesamt}`);
    expect(texte(anhang[0])).toContain("1002");
  });

  it("draw the rails at the smallest scale the widest fits, and never cut a rail", () => {
    const anhang = folgeBlaetter(mitAufbau(), INFO, 1, 1, { vorlagen: BIB });
    const aufbau = anhang.filter((b) => b.art === "aufbau");
    // 24 TE = 432 mm plus margins on 277 mm of A4: 1:2.
    expect(aufbau[0].massstab).toBe(2);
    expect(texte(aufbau[0])).toContain("Aufbauplan · Großverteiler 5 × 24 TE · Maßstab 1:2");
    const titel = aufbau.flatMap((b) => b.formen.filter((f) => f.t === "text" && /^Reihe \d/.test(f.text)).map((f) => (f as { text: string }).text));
    expect(titel.map((t) => t.split(" ·")[0])).toEqual(["Reihe 1", "Reihe 2", "Reihe 3", "Reihe 4", "Reihe 5", "Reihe 6", "Reihe 7", "Reihe 8"]);
    // Everything inside the drawing area of its sheet.
    for (const b of aufbau) {
      for (const f of b.formen) {
        if (f.t === "rect") {
          expect(f.x).toBeGreaterThanOrEqual(10);
          expect(f.x + f.w).toBeLessThanOrEqual(297 - 10 + 1e-6);
        }
      }
    }
  });

  it("A3 takes a larger scale than A4", () => {
    const a3 = folgeBlaetter({ ...mitAufbau(), paperId: "iso-a3" }, INFO, 1, 1, { vorlagen: BIB });
    expect(a3[0].massstab).toBe(1.5);
    expect(MASSSTAEBE[0]).toBe(1);
  });

  it("scale shapes into sheet millimetres", () => {
    const [r, l, t, a] = formenSkalieren(
      [
        { t: "rect", x: 20, y: 10, w: 100, h: 50, sw: 0.4 },
        { t: "line", x1: 0, y1: 0, x2: 50, y2: 0, stroke: "#000", sw: 0.2, dash: [2, 1] },
        { t: "text", x: 10, y: 20, text: "X", size: 5 },
        { t: "ansicht", x: 40, y: 40, a: { w: 5, h: 100, linien: [], flaechen: [], texte: [] }, color: "#000" },
      ],
      2,
      14,
      30,
    );
    expect(r).toMatchObject({ x: 24, y: 35, w: 50, h: 25, sw: 0.2 });
    expect(l).toMatchObject({ x2: 39, dash: [1, 0.5], sw: 0.1 });
    expect(t).toMatchObject({ x: 19, y: 40, size: 2.5 });
    expect(a).toMatchObject({ x: 34, y: 50, m: 0.5 });
  });

  it("list the parts with order number, quantity, packs and the Odoo product where linked", () => {
    const anhang = folgeBlaetter(mitAufbau(), INFO, 1, 1, { vorlagen: BIB, odooArtikel: ODOO });
    const sl = anhang.filter((b) => b.art === "stueckliste");
    expect(sl).toHaveLength(1);
    const t = texte(sl[0]);
    for (const want of ["Stückliste Klemmen und Zubehör", "Pos.", "Menge", "Best.-Nr.", "Odoo-Artikel", "AITB 2.5 BB NDT-L-PE", "2668950000", "40", "1 × 50", "[2668950000] AITB 2.5 BB NDT-L-PE", "Weidmüller", "AEB 35 SCL/1 V0"]) {
      expect(t.some((x) => x === want || x.startsWith(want)), want).toBe(true);
    }
    expect(t.some((x) => /^SSCH 10X3X1000 CU\/SN: Zuschnitt .* mm aus 1 Stab\.$/.test(x))).toBe(true);
    expect(t).toContain("Reserve 20 % je Klemmleiste ist enthalten.");
    expect(t.some((x) => /^Breite offen, im Aufbauplan ohne Platz gerechnet: AEP ITB 2\.5\.$/.test(x))).toBe(true);
  });
});

describe("the PDF with the Aufbauplan", () => {
  it("has the plan's pages, then the Aufbauplan and the Stückliste, all as vectors and text", async () => {
    const page = mitAufbau();
    const doc = await verteilerPdfDoc(page, { info: INFO, schrift: false, vorlagen: BIB, odooArtikel: ODOO });
    const plan = verteilerBlaetter(page, INFO);
    const folge = folgeBlattZahl(page, { vorlagen: BIB });
    const listen = listenBlattZahl(page);
    expect(doc.getNumberOfPages()).toBe(plan.length + folge + listen);
    const pdf = raw(doc);
    const gesamt = plan.length + folge + listen;
    for (const want of ["(Aufbauplan · Großverteiler 5 × 24 TE · Maßstab 1:2)", "(Stückliste Klemmen und Zubehör)", "(-X3)", "(2668950000)", `(${gesamt} / ${gesamt})`, "([2668950000] AITB 2.5 BB NDT-L-PE)"]) {
      expect(pdf, want).toContain(want);
    }
    expect(pdf).not.toContain("NaN");
    expect(pdf).not.toContain("/Subtype /Image");
  });

  it("without the templates or an enclosure, it stays the plan alone", async () => {
    const ohne = await verteilerPdfDoc(mitAufbau(), { info: INFO, schrift: false });
    expect(ohne.getNumberOfPages()).toBe(verteilerBlaetter(mitAufbau(), INFO).length + listenBlattZahl(mitAufbau()));
    const nicht = await verteilerPdfDoc(verteilerBeispiel(), { info: INFO, schrift: false, vorlagen: BIB });
    expect(nicht.getNumberOfPages()).toBe(verteilerBlaetter(verteilerBeispiel(), INFO).length + listenBlattZahl(verteilerBeispiel()));
  });
});
