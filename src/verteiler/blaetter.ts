/**
 * The Verteilerplan on sheets (SPEC-verteilerplan.md, Task 60): the continuous band of
 * layout.ts cut into sheets the way the Vorbild is laid out —
 *  - a frame with the column grid 1–8 along the top (EN 61082-1) and the title block at the
 *    bottom: company with logo, project with address, title, drawn/approved by, last change,
 *    drawing number, sheet x / n;
 *  - cuts only between two columns, never through a circuit or a group's loops; a hand-set
 *    break (layout.umbruchVor) forces one;
 *  - a busbar running over the edge of a sheet ends with "/4.1" (sheet 4, column 1), and its
 *    continuation starts with "/3.8"; a busbar resuming after a group is referenced the same
 *    way, as -F1's main busbar resumes at -F2 several sheets later;
 *  - a cover sheet first, unless switched off.
 * Pure, like the layout: screen and PDF draw the same sheets.
 */

import type { CompanyProfile, TitleBlock, VerteilerPage } from "../types";
import {
  layoutVerteiler,
  type LLeiter,
  type LSchiene,
  type LText,
  type Pt,
  type VerteilerBand,
} from "./layout";

export interface BlattInfo {
  firma?: string;
  projekt?: string;
  adresse?: string;
  /** data: URL */
  logo?: string;
  erstelltVon?: string;
  genehmigtVon?: string;
  /** Fallback for the page's own date, e.g. today. */
  datum: string;
  /** What hangs on each outgoing cable on the floor plans, by Abgang id — a column of the
   *  Stromkreisliste (verbraucherTexte in verbraucher.ts). Comes from outside the page. */
  verbraucher?: Map<string, string>;
}

/**
 * What the title block shows without anyone typing it: the project's own title block first,
 * then what the app knows — the company profile (name, address, logo), the Odoo project the
 * drawing is saved to, the drawing's name, who is signed in. A value set on the page wins
 * over all of it (blaetter.ts reads page fields first).
 */
export function blattInfoAus(q: {
  titleBlock: Pick<TitleBlock, "company" | "showName" | "venue" | "logo" | "designer" | "engineer" | "date">;
  firma?: CompanyProfile;
  odooProjekt?: string;
  zeichnung?: string;
  angemeldet?: string;
  heute: string;
}): BlattInfo {
  const tb = q.titleBlock;
  const firma = q.firma?.name ? [q.firma.name, ...q.firma.addressLines].filter(Boolean).join("\n") : undefined;
  const zeichnung = q.zeichnung && q.zeichnung !== "Untitled Schematic" ? q.zeichnung : undefined;
  return {
    firma: tb.company || firma,
    projekt: tb.showName || q.odooProjekt || zeichnung,
    adresse: tb.venue || undefined,
    logo: tb.logo || q.firma?.logo || undefined,
    erstelltVon: tb.designer || q.angemeldet || undefined,
    genehmigtVon: tb.engineer || undefined,
    datum: tb.date || q.heute,
  };
}

export interface VerteilerBlatt {
  nr: number;
  gesamt: number;
  art: "deckblatt" | "plan";
  breite: number;
  hoehe: number;
  /** Everything on the sheet, in sheet millimetres, frame and title block included. */
  inhalt: VerteilerBand;
  /** The part of the band on this sheet (plan sheets). */
  bandVon: number;
  bandBis: number;
}

const PAPER: Record<string, { w: number; h: number }> = {
  "iso-a4": { w: 297, h: 210 },
  "iso-a3": { w: 420, h: 297 },
};

export const RAND = { links: 10, rechts: 10, oben: 7, unten: 7 };
export const KOPF_H = 5;
export const SCHRIFTFELD_H = 20;
/** Room on either side of the band for the cross references. */
const VERWEIS_RAUM = 12;
const SPALTEN = 8;

export function blattMasse(page: VerteilerPage): { w: number; h: number } {
  const p = PAPER[page.paperId] ?? PAPER["iso-a4"];
  return page.orientation === "portrait" ? { w: p.h, h: p.w } : p;
}

function leer(band: VerteilerBand): VerteilerBand {
  return { ...band, breite: 0, symbole: [], leiter: [], schienen: [], punkte: [], texte: [], kaesten: [], striche: [], bilder: [], ansichten: [], spalten: [] };
}

/** Column number 1–8 of a sheet x. */
export function spalteBei(x: number, w: number): number {
  const x1 = RAND.links;
  const x2 = w - RAND.rechts;
  return Math.min(SPALTEN, Math.max(1, Math.floor(((x - x1) / (x2 - x1)) * SPALTEN) + 1));
}

/** Where the band is cut: sheet start offsets in band x. */
function schnitte(band: VerteilerBand, page: VerteilerPage, nutzbar: number): number[] {
  // The first sheet starts left of the supply, whatever space the first column was given.
  const starts = [8];
  const umbruch = new Set(page.layout.umbruchVor ?? []);
  let firstOnSheet = true;
  for (const c of band.spalten) {
    const o = starts[starts.length - 1];
    const tooWide = c.x2 - o > nutzbar;
    if (!firstOnSheet && (tooWide || umbruch.has(c.elementId))) {
      starts.push(c.x1 - 1);
      firstOnSheet = true;
    }
    firstOnSheet = false;
  }
  return starts;
}

/** Clip an axis-parallel polyline to [a, b] in x; it may fall apart into pieces. */
function clip(pts: Pt[], a: number, b: number): Pt[][] {
  const parts: Pt[][] = [];
  let cur: Pt[] = [];
  const inside = (p: Pt) => p.x >= a - 1e-6 && p.x <= b + 1e-6;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const lo = Math.max(a, Math.min(p.x, q.x));
    const hi = Math.min(b, Math.max(p.x, q.x));
    if (lo > hi + 1e-6) {
      if (cur.length) parts.push(cur);
      cur = [];
      continue;
    }
    let s = p;
    let e = q;
    if (p.y === q.y && p.x !== q.x) {
      const dir = q.x > p.x ? 1 : -1;
      s = { x: dir > 0 ? lo : hi, y: p.y };
      e = { x: dir > 0 ? hi : lo, y: p.y };
    } else if (!inside(p)) continue;
    if (!cur.length || cur[cur.length - 1].x !== s.x || cur[cur.length - 1].y !== s.y) {
      if (cur.length) parts.push(cur);
      cur = [s];
    }
    cur.push(e);
  }
  if (cur.length > 1) parts.push(cur);
  return parts.filter((pp) => pp.length > 1);
}

function textFeld(inhalt: VerteilerBand, x: number, y: number, text: string, size = 1.8, anchor: LText["anchor"] = "start", bold = false) {
  if (text) inhalt.texte.push({ x, y, text, size, anchor, bold: bold || undefined });
}

/** The newest issue of the plan, if it has any. */
function letzteRevision(page: VerteilerPage) {
  const r = page.revisionen ?? [];
  return r.length ? r[r.length - 1] : undefined;
}

/** "Letzte Änderung": set by hand, else the newest revision's date, else the export day. */
export function letzteAenderung(page: VerteilerPage, info: BlattInfo): string {
  return datumText(page.letzteAenderung || letzteRevision(page)?.date || info.datum);
}

/** Frame, column grid and title block. */
function rahmen(inhalt: VerteilerBand, w: number, h: number, page: VerteilerPage, info: BlattInfo, nr: number, gesamt: number, schriftfeld: boolean) {
  const x1 = RAND.links;
  const x2 = w - RAND.rechts;
  const y1 = RAND.oben;
  const y2 = h - RAND.unten;
  const box = (x: number, y: number, bw: number, bh: number) => inhalt.kaesten.push({ x, y, w: bw, h: bh, leer: true });
  box(x1, y1, x2 - x1, y2 - y1);
  const cw = (x2 - x1) / SPALTEN;
  for (let i = 0; i < SPALTEN; i++) {
    box(x1 + i * cw, y1, cw, KOPF_H);
    textFeld(inhalt, x1 + (i + 0.5) * cw, y1 + KOPF_H - 1.2, String(i + 1), 2.2, "middle");
  }
  if (!schriftfeld) return;
  // Title block across the whole width, as the Vorbild has it.
  const ty = y2 - SCHRIFTFELD_H;
  const logoW = 52;
  const firmaW = 70;
  const projektW = 62;
  const rx = x1 + logoW + firmaW + projektW;
  box(x1, ty, x2 - x1, SCHRIFTFELD_H);
  box(x1, ty, logoW, SCHRIFTFELD_H);
  if (info.logo) inhalt.bilder!.push({ x: x1 + 2, y: ty + 2, w: logoW - 4, h: SCHRIFTFELD_H - 4, src: info.logo });
  box(x1 + logoW, ty, firmaW, SCHRIFTFELD_H);
  textFeld(inhalt, x1 + logoW + 1, ty + 2, "Firma", 1.3);
  (info.firma ?? "").split("\n").slice(0, 4).forEach((l, i) => textFeld(inhalt, x1 + logoW + 1, ty + 5.5 + i * 3.4, l, 2.6));
  box(x1 + logoW + firmaW, ty, projektW, SCHRIFTFELD_H);
  textFeld(inhalt, x1 + logoW + firmaW + 1, ty + 2, "Projekt", 1.3);
  [info.projekt ?? "", ...(info.adresse ?? "").split("\n")].filter(Boolean).slice(0, 4)
    .forEach((l, i) => textFeld(inhalt, x1 + logoW + firmaW + 1, ty + 5.5 + i * 3.4, l, 2.6));
  // Right block: title, then two rows of fields.
  const rw = x2 - rx;
  box(rx, ty, rw, 6);
  textFeld(inhalt, rx + 1.5, ty + 4.6, page.titel, 2.8);
  const f1 = rw * 0.36;
  const f2 = rw * 0.36;
  const f3 = rw - f1 - f2;
  box(rx, ty + 6, f1, 7);
  box(rx + f1, ty + 6, f2, 7);
  box(rx + f1 + f2, ty + 6, f3, 7);
  const nrW = f1 + f2 * 0.55;
  box(rx, ty + 13, nrW, 7);
  box(rx + nrW, ty + 13, f1 + f2 - nrW, 7);
  box(rx + f1 + f2, ty + 13, f3, 7);
  const feld = (x: number, y: number, label: string, value: string) => {
    textFeld(inhalt, x + 1, y + 1.9, label, 1.3, "start", true);
    textFeld(inhalt, x + 1.5, y + 5.6, value, 2.8);
  };
  feld(rx, ty + 6, "Erstellt durch", page.erstelltVon ?? info.erstelltVon ?? "");
  feld(rx + f1, ty + 6, "Genehmigt von", page.genehmigtVon ?? info.genehmigtVon ?? "");
  feld(rx + f1 + f2, ty + 6, "Letzte Änderung", letzteAenderung(page, info));
  feld(rx, ty + 13, "Zeichnungsnummer", page.zeichnungsnummer ?? "");
  feld(rx + nrW, ty + 13, "Index", letzteRevision(page)?.index ?? "");
  feld(rx + f1 + f2, ty + 13, "Blatt", `${nr} / ${gesamt}`);
}

/** 2026-03-20 → 20.03.2026; anything else as written. */
export function datumText(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.trim());
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d;
}

function deckblatt(page: VerteilerPage, info: BlattInfo, w: number, h: number, gesamt: number): VerteilerBlatt {
  const inhalt = leer({ breite: w, hoehe: h } as VerteilerBand);
  inhalt.breite = w;
  inhalt.hoehe = h;
  rahmen(inhalt, w, h, page, info, 1, gesamt, false);
  const mid = w / 2;
  const x1 = RAND.links;
  const x2 = w - RAND.rechts;
  textFeld(inhalt, mid, 40, "Verteilerdokumentation", 9, "middle", true);
  if (info.logo) inhalt.bilder!.push({ x: mid - 30, y: 50, w: 60, h: 28, src: info.logo });
  inhalt.striche.push({ x1, y1: 90, x2, y2: 90, durchgezogen: true });
  const rows: [string, string][] = [
    ["Projektbezeichnung", [info.projekt, page.label].filter(Boolean).join("\n")],
    ["Projektadresse", info.adresse ?? ""],
    ["Zeichnungsnummer", page.zeichnungsnummer ?? ""],
    ["Index", letzteRevision(page)?.index ?? ""],
    ["Letzte Änderung", letzteAenderung(page, info)],
    ["Firma", info.firma ?? ""],
  ];
  let y = 102;
  for (const [label, value] of rows) {
    const lines = value.split("\n").filter(Boolean).slice(0, 3);
    if (label === "Index" && !lines.length) continue;
    textFeld(inhalt, mid - 3, y, label, 3.6, "end");
    (lines.length ? lines : [""]).forEach((l, i) => textFeld(inhalt, mid + 3, y + i * 5, l, 3.6));
    y += Math.max(1, lines.length) * 5 + 3;
  }
  revisionsTabelle(inhalt, page, x1 + 8, x2 - 8, h - RAND.unten - 3);
  return { nr: 1, gesamt, art: "deckblatt", breite: w, hoehe: h, inhalt, bandVon: 0, bandBis: 0 };
}

/** The issues of the plan, as every handed-over plan lists them: a table at the foot of the
 *  cover sheet, newest at the bottom; only the newest that fit. */
export const REVISIONEN_DECKBLATT = 5;
function revisionsTabelle(inhalt: VerteilerBand, page: VerteilerPage, x1: number, x2: number, unten: number) {
  const alle = page.revisionen ?? [];
  if (!alle.length) return;
  const rows = alle.slice(-REVISIONEN_DECKBLATT);
  const rh = 5;
  const top = unten - (rows.length + 1) * rh;
  const breiten = [16, 22, 0, 32, 32];
  breiten[2] = x2 - x1 - breiten.reduce((a, b) => a + b, 0);
  const box = (x: number, y: number, w: number) => inhalt.kaesten.push({ x, y, w, h: rh, leer: true });
  const zeile = (y: number, werte: string[], bold: boolean) => {
    let x = x1;
    werte.forEach((v, i) => {
      box(x, y, breiten[i]);
      textFeld(inhalt, x + 1.2, y + rh - 1.4, v, bold ? 2.2 : 2.6, "start", bold);
      x += breiten[i];
    });
  };
  zeile(top, ["Index", "Datum", "Änderung", "Name", "Geprüft"], true);
  rows.forEach((r, i) => zeile(top + (i + 1) * rh, [r.index, datumText(r.date), r.description, r.author ?? "", r.checkedBy ?? ""], false));
}

/** A sheet's frame, column grid and title block alone, for the sheets that follow the plan
 *  (Aufbauplan, Stückliste — aufbauBlaetter.ts). */
export function rahmenBand(page: VerteilerPage, info: BlattInfo, nr: number, gesamt: number): VerteilerBand {
  const { w, h } = blattMasse(page);
  const inhalt = leer({ breite: w, hoehe: h } as VerteilerBand);
  inhalt.breite = w;
  inhalt.hoehe = h;
  rahmen(inhalt, w, h, page, info, nr, gesamt, true);
  return inhalt;
}

/**
 * The plan's sheets. `folge` counts the sheets that come after them in the same document
 * (Aufbauplan and Stückliste), so "Blatt x / n" counts the whole document.
 */
export function verteilerBlaetter(page: VerteilerPage, info: BlattInfo, band: VerteilerBand = layoutVerteiler(page), folge = 0): VerteilerBlatt[] {
  const { w, h } = blattMasse(page);
  const ix1 = RAND.links + VERWEIS_RAUM;
  const ix2 = w - RAND.rechts - VERWEIS_RAUM;
  const nutzbar = ix2 - ix1;
  const starts = schnitte(band, page, nutzbar);
  const ranges = starts.map((s, i) => ({ von: s, bis: i + 1 < starts.length ? starts[i + 1] : Math.max(band.breite, s + 1) }));
  const erste = page.deckblatt ? 2 : 1;
  const gesamt = ranges.length + (page.deckblatt ? 1 : 0) + folge;
  const blattNr = (i: number) => i + erste;
  const blattVon = (x: number) => {
    const i = ranges.findIndex((r) => x >= r.von - 1e-6 && x < r.bis - 1e-6);
    return i < 0 ? ranges.length - 1 : i;
  };
  const sx = (i: number, x: number) => ix1 + (x - ranges[i].von);

  const sheets: VerteilerBlatt[] = ranges.map((r, i) => {
    const inhalt = leer(band);
    inhalt.breite = w;
    inhalt.hoehe = h;
    return { nr: blattNr(i), gesamt, art: "plan", breite: w, hoehe: h, inhalt, bandVon: r.von, bandBis: r.bis };
  });

  // Place everything by its x.
  const at = (x: number) => blattVon(x);
  for (const s of band.symbole) sheets[at(s.x + 1)].inhalt.symbole.push({ ...s, x: sx(at(s.x + 1), s.x) });
  for (const t of band.texte) {
    // A text right-aligned at a symbol belongs to the symbol's sheet.
    const i = at(t.anchor === "end" ? t.x - 0.5 : t.x);
    sheets[i].inhalt.texte.push({ ...t, x: sx(i, t.x) });
  }
  for (const k of band.kaesten) {
    const i = at(k.x + k.w / 2);
    sheets[i].inhalt.kaesten.push({ ...k, x: sx(i, k.x) });
  }
  for (const p of band.punkte) {
    const i = at(p.x);
    sheets[i].inhalt.punkte.push({ ...p, x: sx(i, p.x) });
  }
  for (const l of band.striche) {
    const i = at(l.x1);
    sheets[i].inhalt.striche.push({ ...l, x1: sx(i, l.x1), x2: sx(i, l.x2) });
  }
  for (const a of band.ansichten) {
    const i = at(a.x + (a.ansicht.w * a.m) / 2);
    sheets[i].inhalt.ansichten.push({ ...a, x: sx(i, a.x) });
  }
  for (const c of band.spalten) {
    const i = at(c.x1 + 1);
    sheets[i].inhalt.spalten.push({ ...c, x1: sx(i, c.x1), x2: sx(i, c.x2) });
  }
  for (const l of band.leiter) {
    ranges.forEach((r, i) => {
      for (const part of clip(l.pts, r.von, r.bis)) {
        const last = part[part.length - 1];
        const ends = l.pts[l.pts.length - 1];
        sheets[i].inhalt.leiter.push({
          leiter: l.leiter,
          pts: part.map((p) => ({ x: sx(i, p.x), y: p.y })),
          pfeil: l.pfeil && last.x === ends.x && last.y === ends.y ? true : undefined,
        } as LLeiter);
      }
    });
  }

  // Busbars: clip, and reference where they leave a sheet or resume after a group.
  const verweis = (i: number, x: number, y: number, text: string, anchor: LText["anchor"]) =>
    sheets[i].inhalt.texte.push({ x, y: y + 0.7, text, size: 1.6, anchor });
  const ref = (blatt: number, x: number) => `/${blatt}.${spalteBei(x, w)}`;
  /** Where on which sheet a band x ends up. */
  const ort = (x: number) => {
    const i = Math.min(ranges.length - 1, at(Math.min(x, ranges[ranges.length - 1].bis - 1e-3)));
    return { i, x: sx(i, x) };
  };
  for (const s of band.schienen) {
    ranges.forEach((r, i) => {
      const a = Math.max(s.x1, r.von);
      const b = Math.min(s.x2, r.bis);
      if (b - a < 0.5) return;
      // A busbar running on to the next sheet reaches the sheet's edge, as in the Vorbild.
      const weiter = b < s.x2 - 1e-6;
      const her = a > s.x1 + 1e-6;
      const part: LSchiene = { ...s, x1: her ? ix1 : sx(i, a), x2: weiter ? ix2 : sx(i, b) };
      sheets[i].inhalt.schienen.push(part);
      if (weiter) {
        // Leaves the sheet: name at the end (where there is room beside the one at its start),
        // reference to the next sheet's column.
        if (part.x2 - part.x1 > 40) sheets[i].inhalt.texte.push({ x: part.x2 - 0.6, y: s.y - 0.6, text: s.name, size: 1.8, anchor: "end" });
        verweis(i, part.x2 + 0.8, s.y, ref(blattNr(i + 1), ix1), "start");
      }
      if (her) verweis(i, part.x1 - 0.8, s.y, ref(blattNr(i - 1), ix2), "end");
    });
  }
  // A busbar resuming after a group: both ends point at each other.
  for (const s of band.schienen) {
    if (!s.fortsetzungVon) continue;
    const before = band.schienen.find((b) => b.id === s.fortsetzungVon);
    if (!before) continue;
    const ende = ort(before.x2);
    const anfang = ort(s.x1);
    verweis(ende.i, ende.x + 0.8, before.y, ref(blattNr(anfang.i), anfang.x), "start");
    verweis(anfang.i, anfang.x - 0.8, s.y, ref(blattNr(ende.i), ende.x), "end");
  }

  // Free notes, by their sheet (counted without the cover) and position in sheet mm.
  for (const n of page.notizen) {
    const sheet = sheets[Math.min(sheets.length - 1, Math.max(0, n.blatt - 1))];
    if (!sheet) continue;
    const lines = n.text.split("\n");
    lines.forEach((l, i) => sheet.inhalt.texte.push({ x: n.xMm, y: n.yMm + i * 2.6, text: l, size: 2.2, anchor: "start", notizId: n.id }));
    if (n.rahmen) {
      const wMm = Math.max(...lines.map((l) => l.length)) * 2.2 * 0.55 + 4;
      sheet.inhalt.kaesten.push({ x: n.xMm - 2, y: n.yMm - 3.6, w: wMm, h: lines.length * 2.6 + 3.2, leer: true, notizId: n.id });
    }
  }

  for (const sh of sheets) rahmen(sh.inhalt, w, h, page, info, sh.nr, gesamt, true);
  return page.deckblatt ? [deckblatt(page, info, w, h, gesamt), ...sheets] : sheets;
}
