/**
 * Task 71 (SPEC-verteiler-aufbau.md, „PDF“, „Stückliste“): the sheets that follow the plan in
 * the same document — the Aufbauplan at a scale, rail by rail, then the bill of materials —
 * each with the plan's frame and title block. Pure, like blaetter.ts.
 *
 * - The scale is the smallest of 1:1, 1:1,5, 1:2, 1:2,5, 1:3, 1:4, 1:5, 1:7,5, 1:10 at which the
 *   widest rail fits the sheet; rails are never cut, a sheet takes as many as fit.
 * - The Stückliste lists each part once: position, quantity, packs, type, designation, maker,
 *   order number and the Odoo product where the template is linked to one.
 */
import type { DeviceTemplate, VerteilerPage } from "../types";
import { aufbauBerechnen, type AufbauErgebnis } from "./aufbau";
import { aufbauZeilen, type AufbauForm } from "./aufbauSvg";
import { blattMasse, KOPF_H, RAND, rahmenBand, SCHRIFTFELD_H, type BlattInfo } from "./blaetter";
import type { StuecklistenZeile } from "./klemmenAusAbgaengen";
import type { VerteilerBand } from "./layout";

export const MASSSTAEBE = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10] as const;

export interface AufbauBlatt {
  nr: number;
  gesamt: number;
  art: "aufbau" | "stueckliste";
  breite: number;
  hoehe: number;
  /** Frame, title block and, on the Stückliste, the table: drawn like the plan's sheets. */
  rahmen: VerteilerBand;
  /** The Aufbauplan's shapes in sheet millimetres (Aufbau sheets). */
  formen: AufbauForm[];
  /** 2.5 for 1:2,5. */
  massstab?: number;
}

export interface FolgeOptionen {
  vorlagen: readonly DeviceTemplate[];
  /** The Odoo product a template is linked to, by template id. */
  odooArtikel?: (vorlageId: string) => string | undefined;
}

const SEITE_KOPF = 7;
const ZEILE_H = 5;

/** The drawing area of a follow-up sheet. */
function flaeche(page: VerteilerPage) {
  const { w, h } = blattMasse(page);
  const x1 = RAND.links + 4;
  const x2 = w - RAND.rechts - 4;
  const y1 = RAND.oben + KOPF_H + SEITE_KOPF;
  const y2 = h - RAND.unten - SCHRIFTFELD_H - 3;
  return { w, h, x1, x2, y1, y2, breite: x2 - x1, hoehe: y2 - y1 };
}

const massstabText = (s: number) => `1:${String(s).replace(".", ",")}`;

/** Shapes moved and scaled into sheet millimetres: x' = ox + x/s, sizes and strokes /s. */
export function formenSkalieren(formen: AufbauForm[], s: number, ox: number, oy: number): AufbauForm[] {
  const X = (x: number) => ox + x / s;
  const Y = (y: number) => oy + y / s;
  return formen.map((f): AufbauForm => {
    switch (f.t) {
      case "rect":
        return { ...f, x: X(f.x), y: Y(f.y), w: f.w / s, h: f.h / s, sw: Math.max(0.08, (f.sw ?? 0.2) / s), dash: f.dash?.map((d) => d / s) };
      case "line":
        return { ...f, x1: X(f.x1), y1: Y(f.y1), x2: X(f.x2), y2: Y(f.y2), sw: Math.max(0.08, f.sw / s), dash: f.dash?.map((d) => d / s) };
      case "text":
        return { ...f, x: X(f.x), y: Y(f.y), size: f.size / s };
      case "ansicht":
        return { ...f, x: X(f.x), y: Y(f.y), m: (f.m ?? 1) / s };
      case "g":
        return { ...f, kinder: formenSkalieren(f.kinder, s, ox, oy) };
    }
  });
}

interface Plan {
  massstab: number;
  /** Per sheet the shapes in drawing millimetres, already stacked from y = 0. */
  seiten: AufbauForm[][];
}

/** Scale and sheets of the Aufbauplan. */
function planen(page: VerteilerPage, ergebnis: AufbauErgebnis, vorlage: (id: string) => DeviceTemplate | undefined): Plan {
  const f = flaeche(page);
  const z = aufbauZeilen(page, ergebnis, vorlage);
  // The enclosure's name is in every sheet's heading; the drawing's own head stays off.
  const hoechste = Math.max(...z.zeilen.map((r) => r.hoehe), z.fuss.hoehe);
  const massstab = MASSSTAEBE.find((s) => z.breite / s <= f.breite && hoechste / s <= f.hoehe) ?? MASSSTAEBE[MASSSTAEBE.length - 1];
  const platz = f.hoehe * massstab;
  const seiten: AufbauForm[][] = [];
  let seite: AufbauForm[] = [];
  let y = 0;
  const neu = () => {
    seiten.push(seite);
    seite = [];
    y = 0;
  };
  const setzen = (formen: AufbauForm[], hoehe: number) => {
    if (y > 0 && y + hoehe > platz) neu();
    seite.push(...verschieben(formen, y));
    y += hoehe;
  };
  for (const r of z.zeilen) setzen(r.formen, r.hoehe);
  if (z.fuss.hoehe) setzen(z.fuss.formen, z.fuss.hoehe);
  if (seite.length) neu();
  return { massstab, seiten };
}

/** Shapes moved down by dy, nothing else changed. */
function verschieben(formen: AufbauForm[], dy: number): AufbauForm[] {
  if (!dy) return formen;
  return formen.map((f): AufbauForm => {
    switch (f.t) {
      case "line":
        return { ...f, y1: f.y1 + dy, y2: f.y2 + dy };
      case "g":
        return { ...f, kinder: verschieben(f.kinder, dy) };
      default:
        return { ...f, y: f.y + dy };
    }
  });
}

// ── Stückliste ────────────────────────────────────────────────────────────────────────

const SPALTEN: { titel: string; breite: number; rechts?: boolean }[] = [
  { titel: "Pos.", breite: 10, rechts: true },
  { titel: "Menge", breite: 14, rechts: true },
  { titel: "Pack.", breite: 18, rechts: true },
  { titel: "Typ", breite: 42 },
  { titel: "Bezeichnung", breite: 0 },
  { titel: "Hersteller", breite: 24 },
  { titel: "Best.-Nr.", breite: 24 },
  { titel: "Odoo-Artikel", breite: 48 },
];

/** "Weidmüller AITB 2.5 BB L-L – Etagenklemme 2,5 mm², zwei Phasen" → the part after the dash. */
function bezeichnung(t: DeviceTemplate | undefined): string {
  if (!t) return "";
  const i = t.label.indexOf(" – ");
  return i >= 0 ? t.label.slice(i + 3) : t.label;
}

/** A text cut to what fits a column at this size (Inter/Helvetica: about 0.55 em per char). */
function passend(s: string, breite: number, size: number): string {
  const max = Math.max(1, Math.floor((breite - 2) / (size * 0.55)));
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function stuecklistenZeilen(liste: StuecklistenZeile[], vorlage: (id: string) => DeviceTemplate | undefined, odoo?: (id: string) => string | undefined): string[][] {
  return liste.map((z, i) => {
    const t = z.vorlageId ? vorlage(z.vorlageId) : undefined;
    return [
      String(i + 1),
      String(z.menge),
      z.packungen !== undefined && z.vpe ? `${z.packungen} × ${z.vpe}` : "",
      z.typ,
      bezeichnung(t) + (z.klaerung && z.art !== "sammelschiene" ? " (Breite offen)" : ""),
      t?.manufacturer ?? "",
      z.bestellNr ?? "",
      (z.vorlageId && odoo?.(z.vorlageId)) || "",
    ];
  });
}

// ── All follow-up sheets ──────────────────────────────────────────────────────────────

/** How many sheets the Aufbauplan and the Stückliste take; 0 without an enclosure set up. */
export function folgeBlattZahl(page: VerteilerPage, opts: FolgeOptionen): number {
  return page.aufbau ? folgeBlaetter(page, { datum: "" }, 1, 1, opts).length : 0;
}

/**
 * The Aufbauplan sheets and the Stückliste, numbered from `erste`, of `gesamt` sheets in the
 * document. Only for a page whose enclosure is set up (`page.aufbau`): the proposal of an
 * enclosure nobody chose does not go into a handed-over plan.
 */
export function folgeBlaetter(page: VerteilerPage, info: BlattInfo, erste: number, gesamt: number, opts: FolgeOptionen): AufbauBlatt[] {
  if (!page.aufbau) return [];
  const byId = new Map(opts.vorlagen.filter((t) => t.id).map((t) => [t.id!, t]));
  const vorlage = (id: string) => byId.get(id);
  const ergebnis = aufbauBerechnen(page, opts.vorlagen);
  const f = flaeche(page);
  const out: AufbauBlatt[] = [];
  const nr = () => erste + out.length;

  const plan = planen(page, ergebnis, vorlage);
  for (const seite of plan.seiten) {
    const rahmen = rahmenBand(page, info, nr(), gesamt);
    const titel = ["Aufbauplan", page.aufbau.gehaeuse, `Maßstab ${massstabText(plan.massstab)}`].filter(Boolean).join(" · ");
    rahmen.texte.push({ x: f.x1, y: RAND.oben + KOPF_H + 4.5, text: titel, size: 3, anchor: "start", bold: true });
    out.push({ nr: nr(), gesamt, art: "aufbau", breite: f.w, hoehe: f.h, rahmen, formen: formenSkalieren(seite, plan.massstab, f.x1, f.y1), massstab: plan.massstab });
  }

  // The Stückliste: a table over as many sheets as it needs, notes under it.
  const zeilen = stuecklistenZeilen(ergebnis.stueckliste, vorlage, opts.odooArtikel);
  const breiten = SPALTEN.map((s) => s.breite);
  breiten[4] = f.breite - breiten.reduce((a, b) => a + b, 0);
  const hinweise: string[] = [];
  const schiene = ergebnis.stueckliste.find((z) => z.zuschnittMm?.length);
  if (schiene) hinweise.push(`${schiene.typ}: Zuschnitt ${schiene.zuschnittMm!.map((x) => String(x).replace(".", ",")).join(" · ")} mm aus ${schiene.menge} Stab.`);
  const offen = ergebnis.stueckliste.filter((z) => z.klaerung && z.art !== "sammelschiene");
  if (offen.length) hinweise.push(`Breite offen, im Aufbauplan ohne Platz gerechnet: ${offen.map((z) => z.typ).join(", ")}.`);
  hinweise.push(`Reserve ${page.aufbau.reserveProzent} % je Klemmleiste ist enthalten.`);
  const proSeite = Math.max(1, Math.floor((f.hoehe - ZEILE_H - hinweise.length * 4.5 - 4) / ZEILE_H));
  const seiten = Math.max(1, Math.ceil(zeilen.length / proSeite));
  for (let s = 0; s < seiten; s++) {
    const rahmen = rahmenBand(page, info, nr(), gesamt);
    rahmen.texte.push({ x: f.x1, y: RAND.oben + KOPF_H + 4.5, text: seiten > 1 ? `Stückliste Klemmen und Zubehör (${s + 1}/${seiten})` : "Stückliste Klemmen und Zubehör", size: 3, anchor: "start", bold: true });
    const zeile = (y: number, werte: string[], kopf: boolean) => {
      let x = f.x1;
      werte.forEach((v, i) => {
        rahmen.kaesten.push({ x, y, w: breiten[i], h: ZEILE_H, leer: true });
        const size = kopf ? 2.2 : 2.5;
        const t = passend(v, breiten[i], size);
        rahmen.texte.push({ x: SPALTEN[i].rechts ? x + breiten[i] - 1.2 : x + 1.2, y: y + ZEILE_H - 1.4, text: t, size, anchor: SPALTEN[i].rechts ? "end" : "start", bold: kopf });
        x += breiten[i];
      });
    };
    zeile(f.y1, SPALTEN.map((c) => c.titel), true);
    const teil = zeilen.slice(s * proSeite, (s + 1) * proSeite);
    teil.forEach((werte, i) => zeile(f.y1 + (i + 1) * ZEILE_H, werte, false));
    if (s === seiten - 1) {
      let y = f.y1 + (teil.length + 1) * ZEILE_H + 5;
      for (const h of hinweise) {
        rahmen.texte.push({ x: f.x1, y, text: h, size: 2.4, anchor: "start" });
        y += 4.5;
      }
    }
    out.push({ nr: nr(), gesamt, art: "stueckliste", breite: f.w, hoehe: f.h, rahmen, formen: [] });
  }
  return out;
}
