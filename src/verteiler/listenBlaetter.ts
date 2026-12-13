/**
 * The Verteiler's lists on sheets (SPEC-verteiler-listen.md, Task 83): each list of listen.ts
 * as a table in the plan's frame and title block, over as many sheets as it needs. The column
 * heads repeat on every sheet, and a heading never stands alone at the foot of one.
 */
import type { VerteilerPage } from "../types";
import { blattMasse, KOPF_H, letzteAenderung, RAND, rahmenBand, SCHRIFTFELD_H, type BlattInfo } from "./blaetter";
import type { VerteilerBand } from "./layout";
import { alleListen, listeGewaehlt, type Liste, type ListenId, type ListenZeile } from "./listen";

export interface ListenBlatt {
  nr: number;
  gesamt: number;
  art: "liste";
  liste: ListenId;
  breite: number;
  hoehe: number;
  /** Frame, title block and the table, in sheet millimetres. */
  rahmen: VerteilerBand;
}

const SEITE_KOPF = 7;
export const LISTE_ZEILE_H = 5;
const REST_MIN = 30;

function flaeche(page: VerteilerPage) {
  const { w, h } = blattMasse(page);
  const x1 = RAND.links + 4;
  const x2 = w - RAND.rechts - 4;
  const y1 = RAND.oben + KOPF_H + SEITE_KOPF;
  const y2 = h - RAND.unten - SCHRIFTFELD_H - 3;
  return { w, h, x1, x2, y1, y2, breite: x2 - x1, hoehe: y2 - y1 };
}

/** The columns' widths on a sheet this wide: the open column takes the rest, and on a narrow
 *  sheet the fixed ones shrink so that it keeps room. */
export function spaltenBreiten(liste: Liste, breite: number): number[] {
  const fest = liste.spalten.reduce((a, s) => a + s.breite, 0);
  const offen = liste.spalten.filter((s) => s.breite === 0).length;
  if (!offen) return liste.spalten.map((s) => (s.breite * breite) / fest);
  const f = fest > breite - REST_MIN * offen ? (breite - REST_MIN * offen) / fest : 1;
  const rest = (breite - fest * f) / offen;
  return liste.spalten.map((s) => (s.breite === 0 ? rest : s.breite * f));
}

/** Rows cut into sheets of `proSeite` rows: a heading moves on with the rows under it. */
export function listeUmbrechen(zeilen: ListenZeile[], proSeite: number): ListenZeile[][] {
  const n = Math.max(2, proSeite);
  const seiten: ListenZeile[][] = [];
  let cur: ListenZeile[] = [];
  for (const z of zeilen) {
    if (cur.length >= n) {
      seiten.push(cur);
      cur = [];
    }
    cur.push(z);
    if (cur.length === n && z.gruppe !== undefined) {
      cur.pop();
      seiten.push(cur);
      cur = [z];
    }
  }
  if (cur.length) seiten.push(cur);
  return seiten;
}

/** A text cut to what fits a column at this size (Inter/Helvetica: about 0.55 em per char). */
function passend(s: string, breite: number, size: number): string {
  const max = Math.max(1, Math.floor((breite - 2) / (size * 0.55)));
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** The lists chosen for the PDF that have rows. */
export function gewaehlteListen(page: VerteilerPage, band?: VerteilerBand, verbraucher?: Map<string, string>): Liste[] {
  return alleListen(page, band, verbraucher).filter((l) => listeGewaehlt(page, l.id));
}

/** The drawing area of a sheet without frame and title block: a plain head, a foot line. */
function freieFlaeche(page: VerteilerPage) {
  const { w, h } = blattMasse(page);
  const x1 = 14;
  const x2 = w - 12;
  const y1 = 30;
  const y2 = h - 14;
  return { w, h, x1, x2, y1, y2, breite: x2 - x1, hoehe: y2 - y1 };
}

function seitenVon(page: VerteilerPage, liste: Liste, f = flaeche(page)): ListenZeile[][] {
  return listeUmbrechen(liste.zeilen, Math.floor(f.hoehe / LISTE_ZEILE_H) - 1);
}

/** How many sheets the chosen lists take. */
export function listenBlattZahl(page: VerteilerPage, band?: VerteilerBand): number {
  return gewaehlteListen(page, band).reduce((n, l) => n + seitenVon(page, l).length, 0);
}

/** A sheet with a plain head instead of the plan's frame: title and Verteiler on the left,
 *  company and project on the right, date and sheet number at the foot. */
function freierKopf(page: VerteilerPage, info: BlattInfo, titel: string, nr: number, gesamt: number, f: ReturnType<typeof freieFlaeche>): VerteilerBand {
  const band: VerteilerBand = { breite: f.w, hoehe: f.h, symbole: [], leiter: [], schienen: [], punkte: [], texte: [], kaesten: [], striche: [], bilder: [], ansichten: [], spalten: [] };
  const t = (x: number, y: number, text: string | undefined, size: number, anchor: "start" | "end" = "start", bold = false) => {
    if (text) band.texte.push({ x, y, text, size, anchor, bold: bold || undefined });
  };
  t(f.x1, 16, titel, 5, "start", true);
  t(f.x1, 22, [page.label, page.zeichnungsnummer].filter(Boolean).join(" · "), 3.2);
  t(f.x2, 15, info.firma, 3, "end", true);
  t(f.x2, 19.5, info.projekt, 2.8, "end");
  t(f.x2, 23.5, info.adresse?.split("\n").filter(Boolean).join(", "), 2.6, "end");
  band.striche.push({ x1: f.x1, y1: 26, x2: f.x2, y2: 26, durchgezogen: true });
  t(f.x1, f.h - 8, letzteAenderung(page, info), 2.6);
  t(f.x2, f.h - 8, `${nr} / ${gesamt}`, 2.6, "end");
  return band;
}

export interface ListenBlattOptionen {
  erste?: number;
  gesamt?: number;
  /** Without the plan's frame and title block, with a plain head (the sheet for the door). */
  frei?: boolean;
}

/** One list on its sheets, numbered from `erste`, of `gesamt` sheets (default: its own). */
export function listeAufBlaettern(page: VerteilerPage, info: BlattInfo, liste: Liste, { erste = 1, gesamt, frei = false }: ListenBlattOptionen = {}): ListenBlatt[] {
  const f = frei ? freieFlaeche(page) : flaeche(page);
  const breiten = spaltenBreiten(liste, f.breite);
  const seiten = seitenVon(page, liste, f);
  const n = gesamt ?? seiten.length;
  return seiten.map((teil, s) => {
    const nr = erste + s;
    const titel = seiten.length > 1 && !frei ? `${liste.titel} (${s + 1}/${seiten.length})` : liste.titel;
    const rahmen = frei ? freierKopf(page, info, titel, nr, n, f) : rahmenBand(page, info, nr, n);
    if (!frei) rahmen.texte.push({ x: f.x1, y: RAND.oben + KOPF_H + 4.5, text: titel, size: 3, anchor: "start", bold: true });
    const zeile = (y: number, werte: string[], kopf: boolean, z?: ListenZeile) => {
      let x = f.x1;
      werte.forEach((v, i) => {
        rahmen.kaesten.push({ x, y, w: breiten[i], h: LISTE_ZEILE_H, leer: true });
        const size = kopf ? 2.2 : 2.5;
        const rechts = liste.spalten[i].rechts;
        rahmen.texte.push({
          x: rechts ? x + breiten[i] - 1.2 : x + 1.2, y: y + LISTE_ZEILE_H - 1.4, text: passend(v, breiten[i], size), size,
          anchor: rechts ? "end" : "start", bold: kopf || undefined, elementId: z?.elementId, abgangId: z?.abgangId,
        });
        x += breiten[i];
      });
    };
    zeile(f.y1, liste.spalten.map((c) => c.titel), true);
    teil.forEach((z, i) => {
      const y = f.y1 + (i + 1) * LISTE_ZEILE_H;
      if (z.gruppe !== undefined) {
        rahmen.kaesten.push({ x: f.x1, y, w: f.breite, h: LISTE_ZEILE_H, leer: true });
        rahmen.texte.push({ x: f.x1 + 1.2, y: y + LISTE_ZEILE_H - 1.4, text: passend(z.gruppe, f.breite, 2.6), size: 2.6, anchor: "start", bold: true, elementId: z.elementId });
      } else zeile(y, z.zellen, false, z);
    });
    return { nr, gesamt: n, art: "liste" as const, liste: liste.id, breite: f.w, hoehe: f.h, rahmen };
  });
}

/** The chosen lists' sheets, numbered from `erste`, of `gesamt` sheets in the document. */
export function listenBlaetter(page: VerteilerPage, info: BlattInfo, erste: number, gesamt: number, band?: VerteilerBand): ListenBlatt[] {
  const out: ListenBlatt[] = [];
  for (const liste of gewaehlteListen(page, band, info.verbraucher)) out.push(...listeAufBlaettern(page, info, liste, { erste: erste + out.length, gesamt }));
  return out;
}
