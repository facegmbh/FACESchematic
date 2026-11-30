/**
 * Task 67/68: the Weidmüller Klippon Connect AITB parts (SPEC-verteiler-aufbau.md) — facts off
 * Weidmüller's datasheets: type, order number, width, levels. The datasheets themselves stay
 * outside the repo. Where no datasheet gave a width, or sources disagree, the part says so
 * under `klaerung` and carries no width: nothing here is estimated.
 * Weidmüller's CAD package of a part (six DXF views) gives its front view; where one is
 * given, the drawing's width must agree with the datasheet's, or fills it in where none was.
 * Used by tools/weidmuellerBibliothek.ts (import file, release list) and by the tests.
 */
import { checkStoredTemplate } from "../src/mcp/templateValidation";
import { ansichtAusDxf } from "../src/verteiler/dxfAnsicht";
import { parseJsonImport } from "../src/import/parseJson";
import type { DeviceTemplate, GeraeteAnsicht, ReihenklemmeSpec } from "../src/types";

const MUSTER = "Weidmüller-Datenblatt AITB in der Musterleiste 8000122099 (10/2023)";
const S25 = ["AITB 2.5 BB"];
const S4 = ["AITB 4 BB"];
const S16 = ["AITB 16 BB"];
/** Without busbar shaft: for an N of its own (behind a switch that switches it). */
const S25_OHNE = ["AITB 2.5"];
const ALLE = [...S25, ...S4, ...S16];

export interface Teil {
  typ: string;
  name: string;
  spec: ReihenklemmeSpec & { bestellNr: string };
  /** Where width and order number come from. */
  quelle: string;
  hoeheMm?: number;
  tiefeMm?: number;
  /** The front view came from Weidmüller's CAD package. */
  cad?: boolean;
  /** Pins on the left of the CAD front view that reach into the neighbouring terminal, in mm:
   *  they are cut off the view, so the drawing is as wide as the part on the rail. Set only
   *  after looking at the drawing. */
  zapfenLinksMm?: number;
}

const teil = (typ: string, name: string, quelle: string, spec: Teil["spec"], mass?: { h: number; t: number }, x: Pick<Teil, "zapfenLinksMm"> = {}): Teil => ({
  typ,
  name,
  spec,
  quelle,
  ...(mass ? { hoeheMm: mass.h, tiefeMm: mass.t } : {}),
  ...x,
});


export const TEILE: Teil[] = [
  // Etagenklemmen 2,5 mm²
  teil("AITB 2.5 BB NDT-L-PE", "Etagenklemme 2,5 mm², N über Trennschlitten an der Sammelschiene", MUSTER,
    { art: "klemme", serien: S25, bestellNr: "2668950000", breiteMm: 5.1, etagen: ["NT", "L", "PE"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  teil("AITB 2.5 BB N-L-PE", "Etagenklemme 2,5 mm², N fest an der Sammelschiene", "Weidmüller-Datenblatt 2668940000",
    { art: "klemme", serien: S25, bestellNr: "2668940000", breiteMm: 5.1, etagen: ["N", "L", "PE"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  teil("AITB 2.5 BB L-L", "Etagenklemme 2,5 mm², zwei Phasen", MUSTER,
    { art: "klemme", serien: S25, bestellNr: "2668900000", breiteMm: 5.1, etagen: ["L", "L"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  // Etagenklemmen 2,5 mm² ohne Sammelschiene (Jean-Luc, 30.11., mit CAD-Daten geliefert)
  teil("AITB 2.5 N-L-PE", "Etagenklemme 2,5 mm², N, L und PE, ohne Sammelschiene", "Weidmüller-Datenblatt 2669020000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S25_OHNE, bestellNr: "2669020000", breiteMm: 5.1, etagen: ["N", "L", "PE"], querschnittMm2: 2.5, vpe: 50 }, { h: 104.6, t: 50.2 }),
  teil("AITB 2.5 L-L-PE", "Etagenklemme 2,5 mm², zwei Phasen und PE, ohne Sammelschiene", "Weidmüller-eShop 2669010000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S25_OHNE, bestellNr: "2669010000", breiteMm: 5.1, etagen: ["L", "L", "PE"], querschnittMm2: 2.5, vpe: 50 }, { h: 104.6, t: 50.2 }),
  teil("AITB 2.5 L-L", "Etagenklemme 2,5 mm², zwei Phasen, ohne Sammelschiene", "Weidmüller-eShop 2669000000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S25_OHNE, bestellNr: "2669000000", breiteMm: 5.1, etagen: ["L", "L"], querschnittMm2: 2.5, vpe: 50 }, { h: 104.6, t: 50.2 }),
  teil("AITB 2.5 LDT-L", "Etagenklemme 2,5 mm², zwei Phasen, obere über Trennschlitten, ohne Sammelschiene", "Weidmüller-Datenblatt 2668980000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S25_OHNE, bestellNr: "2668980000", breiteMm: 5.1, etagen: ["L", "L"], querschnittMm2: 2.5 }, { h: 104.6, t: 51.7 }),
  // Etagenklemmen 4 mm²
  teil("AITB 4 BB NDT-L-PE", "Etagenklemme 4 mm², N über Trennschlitten an der Sammelschiene", "Bestellnummer aus dem Weidmüller-Katalog; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S4, bestellNr: "2669100000", breiteMm: 6.1, etagen: ["NT", "L", "PE"], querschnittMm2: 4, sammelschiene: true }),
  teil("AITB 4 BB N-L-PE", "Etagenklemme 4 mm², N fest an der Sammelschiene", "Bestellnummer aus dem Weidmüller-Katalog; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S4, bestellNr: "2669090000", breiteMm: 6.1, etagen: ["N", "L", "PE"], querschnittMm2: 4, sammelschiene: true }),
  teil("AITB 4 BB L-L-PE", "Etagenklemme 4 mm², zwei Phasen und PE", "Weidmüller-Datenblatt 2669080000 (02/2022)",
    { art: "klemme", serien: S4, bestellNr: "2669080000", breiteMm: 6.1, etagen: ["L", "L", "PE"], querschnittMm2: 4, sammelschiene: true }, { h: 110.2, t: 53.2 }),
  teil("AITB 4 BB L-L", "Etagenklemme 4 mm², zwei Phasen", "Bestellnummer aus dem Weidmüller-Katalog; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "klemme", serien: S4, bestellNr: "2669070000", breiteMm: 6.1, etagen: ["L", "L"], querschnittMm2: 4, sammelschiene: true }),
  // Einspeiseklemmen 16 mm²
  teil("AITB 16 BB 2C", "Einspeiseklemme 16 mm², beige (L)", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668740000", breiteMm: 10, etagen: ["L"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB 2C BL", "Einspeiseklemme 16 mm², blau (N)", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668750000", breiteMm: 10, etagen: ["N"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB 2C PE", "Schutzleiterklemme 16 mm², grün-gelb", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668760000", breiteMm: 10, etagen: ["PE"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB NDT BL", "N-Klemme 16 mm², blau, über Trennschlitten an der Sammelschiene", "Weidmüller-Datenblatt 2668770000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "einspeisung", serien: S16, bestellNr: "2668770000", breiteMm: 10, etagen: ["NT"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.85 }),
  teil("AITB 16 BB NLO", "Einspeiseklemme Sammelschiene 16 mm², blau", MUSTER,
    { art: "einspeisung", serien: [...S16, ...S25, ...S4], bestellNr: "2669140000", breiteMm: 12, etagen: ["N"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 91.15, t: 52.9 }),
  // Abschlussplatten
  teil("AEP ITB 2.5 BB", "Abschlussplatte AITB 2.5 BB", "Weidmüller-Datenblatt 2668960000 (07/2022 und 05/2025)",
    { art: "abschlussplatte", serien: S25, bestellNr: "2668960000", breiteMm: 2, vpe: 20 }, { h: 102.9, t: 50.21 },
    // The CAD drawing is 5 mm wide: a 2 mm plate with 3 mm pins into the terminal beside it (seen 30.11.).
    { zapfenLinksMm: 3 }),
  teil("AEP ITB 2.5", "Abschlussplatte AITB 2.5 ohne Sammelschiene", "Zubehör im Weidmüller-Datenblatt, eShop 2669060000",
    { art: "abschlussplatte", serien: S25_OHNE, bestellNr: "2669060000", vpe: 20, klaerung: "Breite fehlt: kein Datenblatt und keine CAD-Zeichnung dieser Platte lag vor." }),
  teil("AEP ITB 4 BB", "Abschlussplatte AITB 4 BB", "Weidmüller-eShop 2669110000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "abschlussplatte", serien: S4, bestellNr: "2669110000", breiteMm: 3, vpe: 20 }, undefined,
    // CAD front view: body from x = 3 mm, 3 mm pins into the terminal beside it (measured 30.11.).
    { zapfenLinksMm: 3 }),
  teil("AEP ITB 16 BB 2C", "Abschlussplatte Einspeiseklemme 16 mm², beige", "Weidmüller-eShop 2668840000",
    { art: "abschlussplatte", serien: S16, bestellNr: "2668840000", breiteMm: 2.1, vpe: 20 }, undefined,
    // CAD front view: body from x = 3 mm, 3 mm pins into the terminal beside it (measured 30.11.).
    { zapfenLinksMm: 3 }),
  teil("AEP ITB 16 BB 2C BL", "Abschlussplatte Einspeiseklemme 16 mm², blau", "Bestellnummer aus Weidmüllers Musterleiste; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "abschlussplatte", serien: S16, bestellNr: "2668850000", breiteMm: 2.1, vpe: 20 }, undefined,
    // CAD front view: body from x = 3 mm, 3 mm pins into the terminal beside it (measured 30.11.).
    { zapfenLinksMm: 3 }),
  // Halteplatten der Sammelschiene, alle 20 cm
  teil("APP ITB 2.5 BB BL", "Halteplatte Sammelschiene, alle 20 cm, blau", "Weidmüller-Datenblatt 2668970000 (07/2022 und 02/2022)",
    { art: "halteplatte", serien: S25, bestellNr: "2668970000", breiteMm: 3, vpe: 20 }, { h: 102.9, t: 50.21 }),
  teil("APP ITB 4 BB BL", "Halteplatte Sammelschiene AITB 4, blau", "Zubehör im Weidmüller-Datenblatt 2669080000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "halteplatte", serien: S4, bestellNr: "2669120000", breiteMm: 3, vpe: 20 }),
  // Endwinkel
  teil("AEB ITB 2.5/4 BB BL", "Endwinkel AITB 2.5/4 BB, blau", "Weidmüller-eShop und -Datenblätter 2690440000; Breite aus Weidmüller-CAD (front), 30.11.",
    { art: "endwinkel", serien: [...S25, ...S4], bestellNr: "2690440000", breiteMm: 6.1, vpe: 20 }),
  teil("AEB ITB 16 BB BL", "Endwinkel Einspeiseklemme 16 mm², blau", "Weidmüller-eShop und -Datenblätter 2669130000",
    { art: "endwinkel", serien: S16, bestellNr: "2669130000", breiteMm: 12, vpe: 20 }, { h: 91.15, t: 52.9 }),
  teil("AEB 35 SCL/1 V0", "Endwinkel TS 35, beige, schraubenlos", "Weidmüller-Datenblatt 2661280000 (08/2021)",
    { art: "endwinkel", serien: [...ALLE, ...S25_OHNE], bestellNr: "2661280000", breiteMm: 6, vpe: 20 }, { h: 52.6, t: 36.5 }),
  // Sammelschiene
  teil("SSCH 10X3X1000 CU/SN", "N-Sammelschiene 10 × 3 mm, 1 m, 140 A", MUSTER,
    { art: "sammelschiene", serien: ALLE, bestellNr: "0348900000", laengeMm: 1000, vpe: 1 }),
  // Querbrücken
  ...([[2, "1527540000", 60], [3, "1527570000", 60], [4, "1527590000", 60], [10, "1527690000", 20]] as const).map(([pole, nr, vpe]) =>
    teil(`ZQV 2.5N/${pole}`, `Querbrücke ${pole}-polig, Raster 5,1 mm`, MUSTER,
      { art: "querbruecke", serien: S25, bestellNr: nr, pole, rasterMm: 5.1, vpe })),
  ...([[2, "1527930000"], [3, "1527940000"], [4, "1527970000"]] as const).map(([pole, nr]) =>
    teil(`ZQV 4N/${pole}`, `Querbrücke ${pole}-polig, Raster 6,1 mm`, "Zubehör im Weidmüller-Datenblatt",
      { art: "querbruecke", serien: S4, bestellNr: nr, pole, rasterMm: 6.1 })),
  teil("ZQV 10N/2", "Querbrücke 2-polig, Einspeiseklemmen 16 mm²", MUSTER,
    { art: "querbruecke", serien: S16, bestellNr: "2497250000", pole: 2, rasterMm: 10, vpe: 25 }),
  // Markierer
  teil("DEK 5/5 MM WS", "Klemmenmarkierer 5 × 5 mm, weiß", MUSTER,
    { art: "markierer", serien: [...S25, ...S25_OHNE], bestellNr: "2007110000", vpe: 800 }),
  teil("DEK 5/6 MM WS", "Klemmenmarkierer 5 × 6 mm, weiß", "Zubehör im Weidmüller-Datenblatt 2669080000",
    { art: "markierer", serien: S4, bestellNr: "2007120000", vpe: 600 }),
  teil("WS-A 8/10 MM WS", "Klemmenmarkierer 8 × 10 mm, weiß", MUSTER,
    { art: "markierer", serien: S16, bestellNr: "2619890000", vpe: 350 }),
];

export const ART_NAME: Record<string, string> = {
  klemme: "Klemme", einspeisung: "Einspeiseklemme", abschlussplatte: "Abschlussplatte", halteplatte: "Halteplatte",
  endwinkel: "Endwinkel", querbruecke: "Querbrücke", sammelschiene: "Sammelschiene", markierer: "Markierer",
};

/** The view without everything left of `mm` (the pins), moved so the body starts at 0. */
export function ohneZapfen(a: GeraeteAnsicht, mm: number): GeraeteAnsicht {
  if (mm <= 0) return a;
  const rund = (v: number) => Math.round(v * 20) / 20;
  const rechts = (l: number[]) => l.every((v, i) => i % 2 === 1 || v >= mm - CAD_TOLERANZ_MM);
  const schieben = (l: number[]) => l.map((v, i) => (i % 2 === 0 ? rund(Math.max(0, v - mm)) : v));
  return {
    w: rund(a.w - mm),
    h: a.h,
    linien: a.linien.filter(rechts).map(schieben),
    flaechen: a.flaechen.filter(rechts).map(schieben),
    texte: a.texte.filter((t) => t.x >= mm).map((t) => ({ ...t, x: rund(t.x - mm) })),
  };
}

/**
 * Where the TS 35 rail's middle lies on each part's front view, mm from its top edge (30.11.).
 * Read off Weidmüller's side view (`left`): the roof of the upper hook and the tip of the
 * lower latch are 35.2–35.8 mm apart, the rail's width plus play; the rail's middle is halfway.
 * Parts of one family share the hook (AITB 2.5 at 40.0 mm, AITB 4 at 41.8 mm). About ±1 mm.
 */
export const SCHIENE_MM: Record<string, number> = {
  // AITB 2.5 (BB and without), APP 2.5, AEP 2.5 BB: hook 40.0, latch 75.7
  "2668950000": 57.85, "2668940000": 57.85, "2668900000": 57.85, "2669020000": 57.85, "2669010000": 57.85,
  "2669000000": 57.85, "2668980000": 57.85, "2668970000": 57.85, "2668960000": 57.85,
  // AITB 4, APP 4, AEP 4: hook 41.8, latch 77.4
  "2669100000": 59.6, "2669090000": 59.6, "2669080000": 59.6, "2669070000": 59.6, "2669120000": 59.6, "2669110000": 59.6,
  // AITB 16: 2C, 2C BL, NDT BL hook 28.5, latch 63.9; 2C PE has a foot of its own (29.4 / 65.2)
  "2668740000": 46.2, "2668750000": 46.2, "2668770000": 46.2, "2668760000": 47.3,
  // NLO and AEB ITB 16: hook 29.2, latch 63.3
  "2669140000": 46.25, "2669130000": 46.25,
  // AEP 16 2C / 2C BL: latch only (63.2), the 16 mm² family's 17.7 mm above it
  "2668840000": 45.5, "2668850000": 45.5,
  // End brackets: AEB ITB 2.5/4 39.5 / 73.7, AEB 35 SCL/1 7.1 / 42.35
  "2690440000": 56.6, "2661280000": 24.7,
};

/** Accepted difference between the drawing's width and the datasheet's (the reader rounds to 0.05 mm). */
const CAD_TOLERANZ_MM = 0.05;

/**
 * A part with its CAD front view: the view comes in, a missing width is taken from the
 * drawing, and a Klärpunkt goes — every Klärpunkt in TEILE is about the width. A drawing
 * that disagrees with the datasheet is an error, not something to choose between.
 */
export function cadEinarbeiten(p: Teil, frontDxf: string): Teil {
  const ansicht = ohneZapfen(ansichtAusDxf(frontDxf), p.zapfenLinksMm ?? 0);
  const s = p.spec;
  // The rail spacing stays the datasheet's; a drawing up to one reader step wider (a rib of
  // 0.05 mm on the NDT-L-PE) is the same part. 1e-9 keeps 5.15 − 5.1 from failing in floats.
  if (s.breiteMm !== undefined && Math.abs(ansicht.w - s.breiteMm) > CAD_TOLERANZ_MM + 1e-9) {
    throw new Error(`${p.typ}: die CAD-Ansicht ist ${ansicht.w} mm breit, ${p.quelle} sagt ${s.breiteMm} mm.`);
  }
  const { klaerung: _, ...ohne } = s;
  const schiene = SCHIENE_MM[s.bestellNr];
  return {
    ...p,
    spec: { ...ohne, breiteMm: s.breiteMm ?? ansicht.w, ansicht, ...(schiene !== undefined && schiene <= ansicht.h ? { schieneMm: schiene } : {}) },
    quelle: `${p.quelle}; Ansicht${s.breiteMm === undefined ? " und Breite" : ""} aus Weidmüller-CAD`,
    cad: true,
  };
}

/** The parts, each with its CAD front view where `frontDxf` has one for its order number. */
export function weidmuellerTeile(frontDxf: (bestellNr: string) => string | undefined = () => undefined): Teil[] {
  const fehler: string[] = [];
  const out = TEILE.map((p) => {
    const dxf = frontDxf(p.spec.bestellNr);
    if (!dxf) return p;
    try {
      return cadEinarbeiten(p, dxf);
    } catch (e) {
      fehler.push((e as Error).message);
      return p;
    }
  });
  if (fehler.length) throw new Error(fehler.join("\n"));
  return out;
}

/** The parts as templates, each checked as the import and the library check it; throws on any problem. */
export function weidmuellerVorlagen(frontDxf?: (bestellNr: string) => string | undefined): DeviceTemplate[] {
  const templates: DeviceTemplate[] = [];
  const fehler: string[] = [];
  for (const p of weidmuellerTeile(frontDxf)) {
    const id = `weidmueller-${p.spec.bestellNr}`;
    const t = {
      id,
      label: `Weidmüller ${p.typ} – ${p.name}`,
      shortName: p.typ,
      deviceType: "terminal-block",
      category: "Infrastructure",
      manufacturer: "Weidmüller",
      modelNumber: p.typ,
      referenceUrl: `https://eshop.weidmueller.com/de/p/${p.spec.bestellNr}`,
      searchTerms: ["weidmüller", "weidmueller", "klippon", "aitb", "reihenklemme", p.spec.bestellNr, p.typ.toLowerCase()],
      ...(p.spec.breiteMm !== undefined ? { widthMm: p.spec.breiteMm } : {}),
      ...(p.hoeheMm !== undefined ? { heightMm: p.hoeheMm, depthMm: p.tiefeMm } : {}),
      ports: [],
      klemme: p.spec,
    };
    const parsed = parseJsonImport(JSON.stringify(t)).templates[0];
    const problem = checkStoredTemplate(parsed.template) ?? (parsed.validation.ok ? null : parsed.validation.errors.join("; "));
    if (problem) fehler.push(`${p.typ}: ${problem}`);
    else if (templates.some((x) => x.id === id)) fehler.push(`${p.typ}: doppelt ${id}`);
    else templates.push({ ...parsed.template, id } as DeviceTemplate);
  }
  if (fehler.length) throw new Error(fehler.join("\n"));
  return templates;
}

