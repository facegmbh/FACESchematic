/**
 * Rooms out of the architect's plan (SPEC-raeume.md, Tasks 104 and 105). The second half is
 * driven against the real ground floor the wall import was calibrated on: the numbers are
 * what that drawing yields, and they are the hit rate the feature is judged by.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractPdfGeometry, guessWallLayer, type PdfPageGeometry } from "../pdfWalls";
import { flaecheVon, raeumeErkennen, raumStempel, vereinfache, wandRichtungDeg, type ErkannterRaum, type StempelText, type WandStrecke } from "../raumErkennung";

const FIXTURE = join(__dirname, "..", "..", "e2e", "CBC-Osnabrück_CEI_5010A-EG_260814.pdf");

/** A stamp the way the architect sets it: lines of one size under each other. */
function stempel(x: number, y: number, zeilen: (string | string[])[], h = 10): StempelText[] {
  return zeilen.flatMap((z, i) => (Array.isArray(z) ? z : [z]).map((str, j) => ({ str, x: x + j * 40, y: y + i * 14, h, w: str.length * 5 })));
}

describe("room stamps", () => {
  it("reads number, name, area and room height", () => {
    const s = raumStempel(stempel(100, 100, ["0.03", "Küche", ["F:", "30,49 m"], ["RH:", "2,79 m"]]));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ nummer: "0.03", name: "Küche", flaecheM2: 30.49, hoeheM: 2.79 });
    expect(s[0].ort.x).toBeGreaterThan(100);
    expect(s[0].ort.y).toBeGreaterThan(100);
  });

  it("takes other spellings, a height that is not given, and a name of two lines", () => {
    expect(raumStempel(stempel(0, 0, ["E.12", "Lager", "Getränke", "A = 12,5 m²", "LH: 2,50 m"]))[0]).toMatchObject({ nummer: "E.12", name: "Lager Getränke", flaecheM2: 12.5, hoeheM: 2.5 });
    expect(raumStempel(stempel(0, 0, ["0.03", "Raum", ["F:", "2,68 m"], ["RH:", "n.g."]]))[0]).toMatchObject({ name: "Raum", flaecheM2: 2.68, hoeheM: undefined });
    expect(raumStempel(stempel(0, 0, ["1.04", "Büro"]))[0]).toMatchObject({ nummer: "1.04", name: "Büro" });
    expect(raumStempel(stempel(0, 0, ["WC", "3,20 qm"]))[0]).toMatchObject({ name: "WC", flaecheM2: 3.2 });
  });

  it("leaves alone what only looks like one", () => {
    // A legend, a level mark, a dimension, a remark, turned text.
    expect(raumStempel(stempel(0, 0, ["S = Sanitär", "H = Heizung", "E = Elektro"]))).toEqual([]);
    expect(raumStempel(stempel(0, 0, ["UKDE = 2.79", "OKFB = ±0.00"]))).toEqual([]);
    expect(raumStempel(stempel(0, 0, ["2,79", "1,04"]))).toEqual([]);
    expect(raumStempel(stempel(0, 0, ["Automatiktür", "mit Fluchtweg-", "funktion"]))).toEqual([]);
    expect(raumStempel(stempel(0, 0, ["0.03", "Küche", "F: 30,49 m2"]).map((t) => ({ ...t, rotationDeg: 87 })))).toEqual([]);
  });

  it("keeps two stamps apart that stand side by side", () => {
    const s = raumStempel([...stempel(0, 0, ["0.01", "Flur", "F: 8,00 m2"]), ...stempel(300, 0, ["0.02", "Bad", "F: 5,00 m2"])]);
    expect(s.map((r) => r.name).sort()).toEqual(["Bad", "Flur"]);
  });
});

describe("outlines", () => {
  /** Walls of a box in metres, with an opening in its right wall from y0 to y1. */
  const box = (x: number, y: number, w: number, h: number, tuer?: [number, number]): WandStrecke[] => [
    { a: { x, y }, b: { x: x + w, y } }, { a: { x, y: y + h }, b: { x: x + w, y: y + h } }, { a: { x, y }, b: { x, y: y + h } },
    ...(tuer ? [{ a: { x: x + w, y }, b: { x: x + w, y: tuer[0] } }, { a: { x: x + w, y: tuer[1] }, b: { x: x + w, y: y + h } }] : [{ a: { x: x + w, y }, b: { x: x + w, y: y + h } }]),
  ];
  const o = { mJeEinheit: 1, breite: 20, hoehe: 12 };

  it("does not run through a door: two rooms stay two", () => {
    // 4 × 3 m with a 0,9 m door into a 5 × 3 m room.
    const waende = [...box(1, 1, 4, 3, [2, 2.9]), ...box(5, 1, 5, 3)];
    const r = raeumeErkennen([{ ort: { x: 3, y: 2.5 }, name: "Büro", flaecheM2: 12 }, { ort: { x: 7.5, y: 2.5 }, name: "Lager", flaecheM2: 15 }], waende, o);
    expect(r[0].pruefen).toBeUndefined();
    expect(r[0].flaecheUmrissM2).toBeCloseTo(12, 0);
    expect(r[1].flaecheUmrissM2).toBeCloseTo(15, 0);
    expect(r[0].umriss).toHaveLength(4);
    expect(Math.abs(flaecheVon(r[0].umriss!))).toBeCloseTo(12, 0);
  });

  it("finds a room narrower than a door is wide", () => {
    const r = raeumeErkennen([{ ort: { x: 1.6, y: 3 }, name: "Flur", flaecheM2: 4.8 }], box(1, 1, 1.2, 4), o);
    expect(r[0].pruefen).toBeUndefined();
    expect(r[0].flaecheUmrissM2).toBeCloseTo(4.8, 0);
  });

  it("says when the area does not agree, when two stamps share an outline, and when nothing closes", () => {
    const zimmer = box(1, 1, 4, 3);
    expect(raeumeErkennen([{ ort: { x: 3, y: 2.5 }, name: "Büro", flaecheM2: 20 }], zimmer, o)[0].pruefen).toBe("flaeche");
    const zwei = raeumeErkennen([{ ort: { x: 2, y: 2.5 }, name: "Büro" }, { ort: { x: 4, y: 2.5 }, name: "Kopierer" }], zimmer, o);
    expect(zwei.map((x) => x.pruefen)).toEqual(["doppelt", "doppelt"]);
    // Three walls only: the fill runs to the edge of the sheet.
    const offen = raeumeErkennen([{ ort: { x: 3, y: 2.5 }, name: "Hof", flaecheM2: 12 }], zimmer.slice(0, 3), o)[0];
    expect(offen).toMatchObject({ pruefen: "ohne-umriss" });
    expect(offen.umriss).toBeUndefined();
  });

  it("puts two spaces together when the stamp counts them as one room, and offers the rest", () => {
    // Kitchen 4 × 3 m and scullery 2 × 3 m behind a door, stamped as 18 m²; a store beside them without a stamp.
    // The scullery shares the kitchen's wall with the door: its own left wall is left out.
    const waende = [...box(1, 1, 4, 3, [2, 2.9]), ...box(5, 1, 2, 3).filter((_, i) => i !== 2), ...box(8, 1, 3, 3)];
    const r = raeumeErkennen([{ ort: { x: 3, y: 2.5 }, name: "Küche", flaecheM2: 18 }], waende, o);
    expect(r[0].pruefen).toBeUndefined();
    expect(r[0].flaecheUmrissM2).toBeCloseTo(18, 0);
    expect(r.filter((x) => x.ohneStempel).map((x) => Math.round(x.flaecheUmrissM2!))).toEqual([9]);
    // Stamped as 12 m², the kitchen stays alone and the scullery is offered too.
    const allein = raeumeErkennen([{ ort: { x: 3, y: 2.5 }, name: "Küche", flaecheM2: 12 }], waende, o);
    expect(allein[0].flaecheUmrissM2).toBeCloseTo(12, 0);
    expect(allein.filter((x) => x.ohneStempel).map((x) => Math.round(x.flaecheUmrissM2!)).sort()).toEqual([6, 9]);
  });

  it("follows walls that are not square to the sheet", () => {
    const rad = (7 * Math.PI) / 180;
    const dreh = (p: { x: number; y: number }) => ({ x: 6 + p.x * Math.cos(rad) - p.y * Math.sin(rad), y: 2 + p.x * Math.sin(rad) + p.y * Math.cos(rad) });
    const waende = box(0, 0, 4, 3).map((s) => ({ a: dreh(s.a), b: dreh(s.b) }));
    expect(wandRichtungDeg(waende)).toBeCloseTo(7, 1);
    const r = raeumeErkennen([{ ort: dreh({ x: 2, y: 1.5 }), name: "Schräg", flaecheM2: 12 }], waende, o)[0];
    expect(r.pruefen).toBeUndefined();
    expect(r.umriss).toHaveLength(4);
    expect(Math.abs(flaecheVon(r.umriss!))).toBeCloseTo(12, 0);
  });

  it("drops the points of a ring that lie on a straight line", () => {
    const ring = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0.2 }, { x: 10, y: 6 }, { x: 4, y: 6 }, { x: 0, y: 6 }, { x: 0, y: 3 }];
    expect(vereinfache(ring, 0.5)).toHaveLength(4);
  });
});

describe("rooms from the real plan", () => {
  let geometry: PdfPageGeometry;
  let raeume: ErkannterRaum[];
  let close: () => Promise<void>;

  beforeAll(async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(FIXTURE)), useSystemFonts: true, isEvalSupported: false });
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const config = await doc.getOptionalContentConfig();
    const groups = (config?.getGroups?.() ?? {}) as Record<string, { name?: unknown }>;
    const layerNames = Object.fromEntries(Object.entries(groups).map(([id, g]) => [id, String(g?.name ?? id)]));
    geometry = await extractPdfGeometry(page, pdfjs.OPS as unknown as Record<string, number>, layerNames);
    const layer = guessWallLayer(geometry.layers)!;
    const strecken: WandStrecke[] = geometry.segments.filter((s) => s.layerId === layer);
    raeume = raeumeErkennen(raumStempel(geometry.texts), strecken, { mJeEinheit: ((25.4 / 72) * geometry.scaleDenominator!) / 1000, breite: geometry.widthPt, hoehe: geometry.heightPt });
    if (process.env.RAUM_DUMP) writeFileSync(process.env.RAUM_DUMP, JSON.stringify({ raeume, strecken, w: geometry.widthPt, h: geometry.heightPt }));
    close = () => task.destroy();
  }, 30_000);

  afterAll(async () => { await close(); });

  const raum = (name: string) => raeume.find((r) => r.name === name)!;

  const gestempelt = () => raeume.filter((r) => !r.ohneStempel);

  it("reads the four stamps, and nothing out of legend or remarks", () => {
    expect(gestempelt().map((r) => `${r.nummer} ${r.name}`).sort()).toEqual(["0.01 Gastraum", "0.02 Vorraum", "0.03 Küche", "0.03 Raum"]);
    expect(raum("Gastraum")).toMatchObject({ flaecheM2: 205.6, hoeheM: 3.33 });
    expect(raum("Küche")).toMatchObject({ flaecheM2: 30.49, hoeheM: 2.79 });
    expect(raum("Vorraum")).toMatchObject({ flaecheM2: 2.25, hoeheM: 2.79 });
    // "RH: n.g." — not given.
    expect(raum("Raum")).toMatchObject({ flaecheM2: 2.68, hoeheM: undefined });
  });

  it("closes in all four rooms to within three percent of the stamped area", () => {
    for (const r of gestempelt()) {
      expect(r.pruefen, r.name).toBeUndefined();
      expect(Math.abs(r.flaecheUmrissM2! - r.flaecheM2!) / r.flaecheM2!, r.name).toBeLessThan(0.03);
      expect(r.umriss!.length).toBeGreaterThanOrEqual(4);
    }
    // The dining room runs along the bar and around the entrance: no leak into the kitchen.
    expect(raum("Gastraum").flaecheUmrissM2).toBeCloseTo(207.9, 0);
    // The kitchen's stamp counts the kitchen and the passage behind its automatic door as one
    // room; the lobby is an L around a slanted door. Both are put together from their parts.
    expect(raum("Küche").flaecheUmrissM2).toBeCloseTo(29.6, 0);
    expect(raum("Vorraum").flaecheUmrissM2).toBeCloseTo(2.2, 1);
  });

  it("offers what is closed in without a stamp, the staircase among it", () => {
    const ohne = raeume.filter((r) => r.ohneStempel);
    expect(ohne.length).toBeGreaterThanOrEqual(2);
    expect(ohne.length).toBeLessThanOrEqual(6);
    for (const r of ohne) {
      expect(r.name).toBe("");
      expect(r.flaecheUmrissM2).toBeGreaterThanOrEqual(2);
    }
  });
});
