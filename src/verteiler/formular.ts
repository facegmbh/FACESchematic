/**
 * What the Verteiler editor needs besides the model: presets for the "+" buttons, where a
 * new element goes given the selection, and the terminal list as the one line a fitter
 * types ("6, 8, 11"). Pure functions, so the panel stays thin and this stays tested.
 */

import type { VerteilerAbgang, VerteilerElement, VerteilerElementArt, VerteilerKlemme, VerteilerPage } from "../types";
import { alleAbgaenge, EINSPEISUNG, findElement, naechsteKlemme, type NeuesElement, phasenZahl } from "./model";

/** What the "+" buttons create — the common case of a German sub-distribution. */
export const VORLAGEN = {
  hauptschalter: { art: "hauptschalter", pole: "3P", bezeichnung: "Hauptschalter", kennwerte: { nennstromA: 63 } },
  sls: { art: "sls", pole: "3P", bezeichnung: "SLS", kennwerte: { charakteristik: "E", nennstromA: 35 } },
  zaehler: { art: "zaehler", pole: "3P+N", bezeichnung: "Zähler", kennwerte: {} },
  spd: { art: "spd", pole: "3P+N", bezeichnung: "Überspannungsschutz", kennwerte: {} },
  vorsicherung: { art: "sicherung", pole: "3P", bezeichnung: "Vorsicherung", kennwerte: { charakteristik: "gL", nennstromA: 40 } },
  fi: { art: "fi", pole: "3P+N", bezeichnung: "RCD", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" } },
  ls: { art: "ls", pole: "1P", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 16 } },
  ls3: { art: "ls", pole: "3P", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 16 } },
  fils: { art: "fils", pole: "1P+N", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 16, differenzstromMa: 30, fiTyp: "A" } },
  schuetz: { art: "schuetz", pole: "1P", bezeichnung: "Schütz", kennwerte: { nennstromA: 25 } },
  shelly: { art: "aktor", system: "shelly", pole: "1P", bezeichnung: "Shelly", kennwerte: {}, kanaele: [{ nr: "1", abgaenge: [] }] },
  knx: {
    art: "aktor", system: "knx", pole: "1P", bezeichnung: "KNX Schaltaktor", kennwerte: {},
    kanaele: ["A", "B", "C", "D"].map((nr) => ({ nr, abgaenge: [] })),
  },
  schalter: { art: "schalter", pole: "1P", bezeichnung: "Schalter", kennwerte: {} },
  stromstoss: { art: "stromstoss", pole: "1P", bezeichnung: "Stromstoßschalter", kennwerte: { nennstromA: 16 } },
  zeitschalter: { art: "zeitschalter", pole: "1P", bezeichnung: "Zeitschaltuhr", kennwerte: {} },
  netzteil: { art: "netzteil", pole: "1P", bezeichnung: "Netzteil", kennwerte: {} },
  sonstiges: { art: "sonstiges", pole: "1P", bezeichnung: "", kennwerte: {} },
} satisfies Record<string, NeuesElement>;

/** Elements that go behind the selected one, in series: what a circuit's breaker feeds. */
export const IN_SERIE: VerteilerElementArt[] = ["schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges"];

/** Elements that feed a busbar of their own: circuits hang behind them, not in series. */
const VERTEILEND: VerteilerElementArt[] = ["sicherung", "fi", "sls", "hauptschalter", "zaehler"];

/**
 * Where a new element of `art` goes, given what is selected:
 *  - a group (FI, Vorsicherung) or a circuit goes behind the selected distributing element,
 *    or next to the selected one of its kind;
 *  - a contactor, Aktor or switch goes behind the selected element (in series);
 *  - with nothing selected, everything goes behind the Einspeisung.
 */
export function zielFuer(page: VerteilerPage, selectedId: string | null, art: VerteilerElementArt): { parentId: string; index?: number } {
  const sel = selectedId ? findElement(page, selectedId) : undefined;
  if (!sel) return { parentId: EINSPEISUNG };
  const inSerie = IN_SERIE.includes(art);
  if (inSerie) return { parentId: sel.id };
  if (VERTEILEND.includes(sel.art) && !(sel.art === art && art !== "fi" && art !== "sicherung")) {
    // A circuit behind an FI; an FI behind a Vorsicherung; a second Vorsicherung next to the first.
    if (art === "sicherung" && sel.parentId === EINSPEISUNG && sel.art === "sicherung") return nachbar(page, sel);
    if (art === "fi" && sel.art === "fi") return nachbar(page, sel);
    return { parentId: sel.id };
  }
  return nachbar(page, sel);
}

function nachbar(page: VerteilerPage, sel: VerteilerElement): { parentId: string; index: number } {
  const siblings = page.elemente.filter((e) => e.parentId === sel.parentId);
  return { parentId: sel.parentId, index: siblings.indexOf(sel) + 1 };
}

const FARBEN = ["br", "sw", "gr"];

/** "6, 8, 11" → the phase terminals with their core colours, then N and PE. A single-phase
 *  circuit writes every phase terminal as L1 (the layout puts its real phase there). */
export function klemmenAusText(text: string, dreiphasig: boolean, { n = true, pe = true } = {}): VerteilerKlemme[] {
  const nummern = text.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
  const out: VerteilerKlemme[] = nummern.map((nr, i) => ({
    nr,
    leiter: dreiphasig ? (["L1", "L2", "L3"] as const)[Math.min(i, 2)] : "L1",
    farbe: FARBEN[i],
  }));
  if (n) out.push({ nr: "", leiter: "N" });
  if (pe) out.push({ nr: "", leiter: "PE" });
  return out;
}

/** The phase terminal numbers of an Abgang as the editor shows them. */
export function klemmenText(a: Pick<VerteilerAbgang, "klemmen">): string {
  return a.klemmen.filter((k) => k.leiter !== "N" && k.leiter !== "PE").map((k) => k.nr).join(", ");
}

/** A new cable behind `e`: on the strip used last, the next free terminal, NYM-J 3×1,5 (5×1,5
 *  behind a three-phase element). */
export function neuerAbgang(page: VerteilerPage, e: VerteilerElement, ziel = ""): Omit<VerteilerAbgang, "id"> & { id: "" } {
  const leisten = alleAbgaenge(page).map((r) => r.abgang.klemmleiste).filter((l): l is string => !!l);
  const klemmleiste = leisten.at(-1) ?? "-X1";
  const drei = phasenZahl(e.pole) === 3;
  const start = Number(naechsteKlemme(page, klemmleiste));
  const nummern = drei ? [start, start + 1, start + 2].map(String) : [String(start)];
  return {
    id: "",
    ziel: ziel || e.bezeichnung || "",
    klemmleiste,
    klemmen: klemmenAusText(nummern.join(", "), drei),
    leitung: { typ: "NYM-J", adern: drei ? 5 : 3, querschnittMm2: 1.5 },
  };
}
