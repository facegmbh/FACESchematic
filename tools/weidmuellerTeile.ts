/**
 * Task 67/68: the Weidmüller Klippon Connect AITB parts (SPEC-verteiler-aufbau.md) — facts off
 * Weidmüller's datasheets: type, order number, width, levels. The datasheets themselves stay
 * outside the repo. Where no datasheet gave a width, or sources disagree, the part says so
 * under `klaerung` and carries no width: nothing here is estimated.
 * Used by tools/weidmuellerBibliothek.ts (import file, release list) and by the tests.
 */
import { checkStoredTemplate } from "../src/mcp/templateValidation";
import { parseJsonImport } from "../src/import/parseJson";
import type { DeviceTemplate, ReihenklemmeSpec } from "../src/types";

const MUSTER = "Weidmüller-Datenblatt AITB in der Musterleiste 8000122099 (10/2023)";
const S25 = ["AITB 2.5 BB"];
const S4 = ["AITB 4 BB"];
const S16 = ["AITB 16 BB"];
const ALLE = [...S25, ...S4, ...S16];

export interface Teil {
  typ: string;
  name: string;
  spec: ReihenklemmeSpec & { bestellNr: string };
  /** Where width and order number come from. */
  quelle: string;
  hoeheMm?: number;
  tiefeMm?: number;
}

const teil = (typ: string, name: string, quelle: string, spec: Teil["spec"], mass?: { h: number; t: number }): Teil => ({
  typ,
  name,
  spec,
  quelle,
  ...(mass ? { hoeheMm: mass.h, tiefeMm: mass.t } : {}),
});

const AITB4_OFFEN = "Breite fehlt: kein Datenblatt dieser Variante lag vor. Die AITB 4 BB L-L-PE (2669080000) hat 6,1 mm.";

export const TEILE: Teil[] = [
  // Etagenklemmen 2,5 mm²
  teil("AITB 2.5 BB NDT-L-PE", "Etagenklemme 2,5 mm², N über Trennschlitten an der Sammelschiene", MUSTER,
    { art: "klemme", serien: S25, bestellNr: "2668950000", breiteMm: 5.1, etagen: ["NT", "L", "PE"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  teil("AITB 2.5 BB N-L-PE", "Etagenklemme 2,5 mm², N fest an der Sammelschiene", "Weidmüller-Datenblatt 2668940000",
    { art: "klemme", serien: S25, bestellNr: "2668940000", breiteMm: 5.1, etagen: ["N", "L", "PE"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  teil("AITB 2.5 BB L-L", "Etagenklemme 2,5 mm², zwei Phasen", MUSTER,
    { art: "klemme", serien: S25, bestellNr: "2668900000", breiteMm: 5.1, etagen: ["L", "L"], querschnittMm2: 2.5, sammelschiene: true, vpe: 50 }, { h: 103, t: 50.1 }),
  // Etagenklemmen 4 mm²
  teil("AITB 4 BB NDT-L-PE", "Etagenklemme 4 mm², N über Trennschlitten an der Sammelschiene", "Bestellnummer aus dem Weidmüller-Katalog",
    { art: "klemme", serien: S4, bestellNr: "2669100000", etagen: ["NT", "L", "PE"], querschnittMm2: 4, sammelschiene: true, klaerung: AITB4_OFFEN }),
  teil("AITB 4 BB N-L-PE", "Etagenklemme 4 mm², N fest an der Sammelschiene", "Bestellnummer aus dem Weidmüller-Katalog",
    { art: "klemme", serien: S4, bestellNr: "2669090000", etagen: ["N", "L", "PE"], querschnittMm2: 4, sammelschiene: true, klaerung: AITB4_OFFEN }),
  teil("AITB 4 BB L-L-PE", "Etagenklemme 4 mm², zwei Phasen und PE", "Weidmüller-Datenblatt 2669080000 (02/2022)",
    { art: "klemme", serien: S4, bestellNr: "2669080000", breiteMm: 6.1, etagen: ["L", "L", "PE"], querschnittMm2: 4, sammelschiene: true }, { h: 110.2, t: 53.2 }),
  teil("AITB 4 BB L-L", "Etagenklemme 4 mm², zwei Phasen", "Bestellnummer aus dem Weidmüller-Katalog",
    { art: "klemme", serien: S4, bestellNr: "2669070000", etagen: ["L", "L"], querschnittMm2: 4, sammelschiene: true, klaerung: AITB4_OFFEN }),
  // Einspeiseklemmen 16 mm²
  teil("AITB 16 BB 2C", "Einspeiseklemme 16 mm², beige (L)", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668740000", breiteMm: 10, etagen: ["L"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB 2C BL", "Einspeiseklemme 16 mm², blau (N)", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668750000", breiteMm: 10, etagen: ["N"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB 2C PE", "Schutzleiterklemme 16 mm², grün-gelb", MUSTER,
    { art: "einspeisung", serien: S16, bestellNr: "2668760000", breiteMm: 10, etagen: ["PE"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 84.6, t: 52.9 }),
  teil("AITB 16 BB NLO", "Einspeiseklemme Sammelschiene 16 mm², blau", MUSTER,
    { art: "einspeisung", serien: [...S16, ...S25, ...S4], bestellNr: "2669140000", breiteMm: 12, etagen: ["N"], querschnittMm2: 16, sammelschiene: true, vpe: 20 }, { h: 91.15, t: 52.9 }),
  // Abschlussplatten
  teil("AEP ITB 2.5 BB", "Abschlussplatte AITB 2.5 BB", "Weidmüller-Datenblatt 2668960000 (07/2022 und 05/2025)",
    { art: "abschlussplatte", serien: S25, bestellNr: "2668960000", breiteMm: 2, vpe: 20 }, { h: 102.9, t: 50.21 }),
  teil("AEP ITB 4 BB", "Abschlussplatte AITB 4 BB", "Weidmüller-eShop 2669110000",
    { art: "abschlussplatte", serien: S4, bestellNr: "2669110000", breiteMm: 3, vpe: 20, klaerung: "Breite nur aus dem eShop gelesen, nicht aus dem Datenblatt." }),
  teil("AEP ITB 16 BB 2C", "Abschlussplatte Einspeiseklemme 16 mm², beige", "Weidmüller-eShop 2668840000",
    { art: "abschlussplatte", serien: S16, bestellNr: "2668840000", breiteMm: 2.1, vpe: 20 }),
  teil("AEP ITB 16 BB 2C BL", "Abschlussplatte Einspeiseklemme 16 mm², blau", "Bestellnummer aus Weidmüllers Musterleiste",
    { art: "abschlussplatte", serien: S16, bestellNr: "2668850000", vpe: 20, klaerung: "Breite fehlt: das vorliegende Datenblatt nennt keine Maße." }),
  // Halteplatten der Sammelschiene, alle 20 cm
  teil("APP ITB 2.5 BB BL", "Halteplatte Sammelschiene, alle 20 cm, blau", "Weidmüller-Datenblatt 2668970000 (07/2022 und 02/2022)",
    { art: "halteplatte", serien: S25, bestellNr: "2668970000", breiteMm: 3, vpe: 20 }, { h: 102.9, t: 50.21 }),
  teil("APP ITB 4 BB BL", "Halteplatte Sammelschiene AITB 4, blau", "Zubehör im Weidmüller-Datenblatt 2669080000",
    { art: "halteplatte", serien: S4, bestellNr: "2669120000", vpe: 20, klaerung: "Breite fehlt: kein Datenblatt dieser Platte lag vor." }),
  // Endwinkel
  teil("AEB ITB 2.5/4 BB BL", "Endwinkel AITB 2.5/4 BB, blau", "Weidmüller-eShop und -Datenblätter 2690440000",
    { art: "endwinkel", serien: [...S25, ...S4], bestellNr: "2690440000", vpe: 20, klaerung: "Quellen widersprechen sich: eShop und englisches Datenblatt 5,1 mm, deutsches Datenblatt und Ahlsell 6,1 mm." }),
  teil("AEB ITB 16 BB BL", "Endwinkel Einspeiseklemme 16 mm², blau", "Weidmüller-eShop und -Datenblätter 2669130000",
    { art: "endwinkel", serien: S16, bestellNr: "2669130000", breiteMm: 12, vpe: 20 }, { h: 91.15, t: 52.9 }),
  teil("AEB 35 SCL/1 V0", "Endwinkel TS 35, beige, schraubenlos", "Weidmüller-Datenblatt 2661280000 (08/2021)",
    { art: "endwinkel", serien: ALLE, bestellNr: "2661280000", breiteMm: 6, vpe: 20 }, { h: 52.6, t: 36.5 }),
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
    { art: "markierer", serien: S25, bestellNr: "2007110000", vpe: 800 }),
  teil("DEK 5/6 MM WS", "Klemmenmarkierer 5 × 6 mm, weiß", "Zubehör im Weidmüller-Datenblatt 2669080000",
    { art: "markierer", serien: S4, bestellNr: "2007120000", vpe: 600 }),
  teil("WS-A 8/10 MM WS", "Klemmenmarkierer 8 × 10 mm, weiß", MUSTER,
    { art: "markierer", serien: S16, bestellNr: "2619890000", vpe: 350 }),
];

export const ART_NAME: Record<string, string> = {
  klemme: "Klemme", einspeisung: "Einspeiseklemme", abschlussplatte: "Abschlussplatte", halteplatte: "Halteplatte",
  endwinkel: "Endwinkel", querbruecke: "Querbrücke", sammelschiene: "Sammelschiene", markierer: "Markierer",
};

/** The parts as templates, each checked as the import and the library check it; throws on any problem. */
export function weidmuellerVorlagen(): DeviceTemplate[] {
  const templates: DeviceTemplate[] = [];
  const fehler: string[] = [];
  for (const p of TEILE) {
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

