/**
 * The Verteiler's lists (SPEC-verteiler-listen.md, Task 81): Stromkreisliste, Klemmenplan,
 * Kabelplan and the actuators' Belegungsplan, as rows derived from the page — nothing is
 * kept in them. Screen (VerteilerListen.tsx), PDF (listenBlaetter.ts) and CSV read the same
 * rows. A row points at the plan by "/sheet.column", the reference the plan itself prints
 * where a busbar leaves a sheet.
 */
import type { VerteilerAbgang, VerteilerElement, VerteilerElementArt, VerteilerKlemme, VerteilerPage } from "../types";
import { blattMasse, spalteBei, verteilerBlaetter } from "./blaetter";
import { layoutVerteiler, type VerteilerBand } from "./layout";
import { kennzeichen, phasen, phasenZahl, planOrdnung, unterbaum, vorfahren, type Phase } from "./model";

export type ListenId = "stromkreise" | "klemmen" | "kabel" | "aktoren";
export const LISTEN_IDS: ListenId[] = ["stromkreise", "klemmen", "kabel", "aktoren"];

export interface ListenSpalte {
  titel: string;
  /** Millimetres on the sheet; 0 = takes what is left. */
  breite: number;
  rechts?: boolean;
}

export interface ListenZeile {
  /** A heading over the rows that follow (an FI group, a terminal strip, a cable). */
  gruppe?: string;
  zellen: string[];
  elementId?: string;
  abgangId?: string;
}

export interface Liste {
  id: ListenId;
  titel: string;
  spalten: ListenSpalte[];
  zeilen: ListenZeile[];
}

// ── References and cable numbers ──────────────────────────────────────────────────────

export interface Verweise {
  element: Map<string, string>;
  abgang: Map<string, string>;
}

/** Where every element and every outgoing cable stands in the plan: "/3.2" = sheet 3, column 2. */
export function verweise(page: VerteilerPage, band: VerteilerBand = layoutVerteiler(page)): Verweise {
  const { w } = blattMasse(page);
  const element = new Map<string, string>();
  const abgang = new Map<string, string>();
  for (const b of verteilerBlaetter(page, { datum: "" }, band)) {
    if (b.art !== "plan") continue;
    const ref = (x: number) => `/${b.nr}.${spalteBei(x, w)}`;
    for (const s of b.inhalt.symbole) if (!element.has(s.elementId)) element.set(s.elementId, ref(s.x + 1));
    for (const a of b.inhalt.ansichten) if (!element.has(a.elementId)) element.set(a.elementId, ref(a.x + 1));
    for (const k of b.inhalt.kaesten) if (k.abgangId && !abgang.has(k.abgangId)) abgang.set(k.abgangId, ref(k.x + k.w / 2));
  }
  return { element, abgang };
}

const mitStrich = (s: string) => (s.trim().startsWith("-") ? s.trim() : `-${s.trim()}`);

/**
 * Every outgoing cable's number: the one set by hand (`leitung.nummer`), else -W1, -W2 … in
 * plan order, counting around the numbers taken by hand.
 */
export function kabelnummern(page: VerteilerPage): Map<string, string> {
  const alle = abgaengeMitWeg(page);
  const out = new Map<string, string>();
  const belegt = new Set<string>();
  for (const { abgang } of alle) {
    const n = abgang.leitung?.nummer?.trim();
    if (n) belegt.add(mitStrich(n));
  }
  let i = 0;
  for (const { abgang } of alle) {
    const n = abgang.leitung?.nummer?.trim();
    if (n) {
      out.set(abgang.id, mitStrich(n));
      continue;
    }
    let kz: string;
    do kz = `-W${++i}`;
    while (belegt.has(kz));
    out.set(abgang.id, kz);
  }
  return out;
}

// ── The way to an outgoing cable ──────────────────────────────────────────────────────

const SCHUTZ: ReadonlySet<VerteilerElementArt> = new Set<VerteilerElementArt>(["ls", "fils", "sicherung", "sls"]);
const FI: ReadonlySet<VerteilerElementArt> = new Set<VerteilerElementArt>(["fi", "fils"]);

interface Weg {
  /** The element the cable leaves from (an LS, or the switch or actuator behind it). */
  element: VerteilerElement;
  kanalNr?: string;
  abgang: VerteilerAbgang;
  /** The nearest overcurrent device feeding it, itself included. */
  schutz?: VerteilerElement;
  /** The nearest RCD feeding it, itself included. */
  fi?: VerteilerElement;
}

function schutzUndFi(page: VerteilerPage, e: VerteilerElement): { schutz?: VerteilerElement; fi?: VerteilerElement } {
  const kette = [e, ...vorfahren(page, e.id)];
  return { schutz: kette.find((x) => SCHUTZ.has(x.art)), fi: kette.find((x) => FI.has(x.art)) };
}

/** Every outgoing cable in plan order, with what protects it. */
function abgaengeMitWeg(page: VerteilerPage): Weg[] {
  const out: Weg[] = [];
  for (const e of planOrdnung(page)) {
    const s = schutzUndFi(page, e);
    for (const abgang of e.abgaenge) out.push({ element: e, abgang, ...s });
    for (const k of e.kanaele ?? []) for (const abgang of k.abgaenge) out.push({ element: e, kanalNr: k.nr, abgang, ...s });
  }
  return out;
}

// ── Texts ─────────────────────────────────────────────────────────────────────────────

const zahl = (n: number) => String(n).replace(".", ",");

export function schutzText(e: VerteilerElement | undefined): string {
  if (!e) return "";
  const k = e.kennwerte;
  const wert = `${k.charakteristik ?? ""}${k.nennstromA !== undefined ? zahl(k.nennstromA) : ""}`;
  const fi = e.art === "fils" && k.differenzstromMa ? ` / ${zahl(k.differenzstromMa)} mA` : "";
  return [wert ? `${wert} A${fi}` : "", e.pole].filter(Boolean).join(" · ");
}

export function fiText(e: VerteilerElement | undefined, kz: Map<string, string>): string {
  if (!e) return "ohne FI";
  const k = e.kennwerte;
  const teile = [
    k.nennstromA !== undefined ? `${zahl(k.nennstromA)} A` : "",
    k.differenzstromMa !== undefined ? `${zahl(k.differenzstromMa)} mA` : "",
    k.fiTyp ? `Typ ${k.fiTyp}` : "",
  ].filter(Boolean);
  return [kz.get(e.id) ?? "", e.art === "fils" ? "FI/LS" : "FI", teile.join(" / "), e.bezeichnung ?? ""].filter(Boolean).join(" · ");
}

export function leitungText(a: VerteilerAbgang): string {
  const l = a.leitung;
  if (!l) return "";
  const q = l.adern && l.querschnittMm2 !== undefined ? `${l.adern}×${zahl(l.querschnittMm2)}` : "";
  return [l.typ ?? "", q].filter(Boolean).join(" ");
}

const laengeText = (a: VerteilerAbgang) => (a.leitung?.laengeM !== undefined ? `${zahl(a.leitung.laengeM)} m` : "");

function phaseText(e: VerteilerElement | undefined, ph: Map<string, Phase>): string {
  if (!e) return "";
  const n = phasenZahl(e.pole);
  return n === 1 ? (ph.get(e.id) ?? "") : ["L1", "L2", "L3"].slice(0, n).join(" ");
}

const klemmeName = (k: VerteilerKlemme) => k.nr.trim() || k.leiter;
const STANDARD_FARBE: Partial<Record<VerteilerKlemme["leiter"], string>> = { N: "bl", PE: "gnge" };
const aderFarbe = (k: VerteilerKlemme) => k.farbe ?? STANDARD_FARBE[k.leiter] ?? "";

function klemmenKurz(a: VerteilerAbgang): string {
  if (!a.klemmen.length) return "";
  const namen = a.klemmen.map(klemmeName).join(", ");
  return a.klemmleiste ? `${mitStrich(a.klemmleiste)}: ${namen}` : namen;
}

/** "-K2:3" for a cable leaving an actuator channel, the element's Kennzeichen otherwise. */
function geraetText(w: Weg, kz: Map<string, string>): string {
  const eigen = kz.get(w.element.id) ?? "";
  return w.kanalNr ? `${eigen}:${w.kanalNr}` : eigen;
}

// ── Stromkreisliste ───────────────────────────────────────────────────────────────────

interface Kontext {
  kz: Map<string, string>;
  ph: Map<string, Phase>;
  ref: Verweise;
  kabel: Map<string, string>;
}

function kontext(page: VerteilerPage, band?: VerteilerBand): Kontext {
  return { kz: kennzeichen(page), ph: phasen(page), ref: verweise(page, band), kabel: kabelnummern(page) };
}

function hatAbgang(page: VerteilerPage, e: VerteilerElement): boolean {
  const ids = unterbaum(page, e.id);
  return page.elemente.some((x) => ids.has(x.id) && (x.abgaenge.length > 0 || (x.kanaele ?? []).some((k) => k.abgaenge.length > 0)));
}

/**
 * One row per outgoing cable, the circuits of an RCD under its heading; an LS that feeds
 * nothing yet stands in as "Reserve". The list for the enclosure's door.
 */
export function stromkreisliste(page: VerteilerPage, band?: VerteilerBand, verbraucher?: Map<string, string>, spannungsfall?: Map<string, string>): Liste {
  const c = kontext(page, band);
  const zeilen: ListenZeile[] = [];
  let gruppe: string | undefined;
  const kopf = (fi: VerteilerElement | undefined) => {
    const key = fi?.id ?? "";
    if (key === gruppe) return;
    gruppe = key;
    zeilen.push({ gruppe: fiText(fi, c.kz), zellen: [], elementId: fi?.id });
  };
  const wege = abgaengeMitWeg(page);
  // The column appears once something on a floor plan hangs on one of these circuits.
  const mitVerbrauchern = Boolean(verbraucher?.size);
  // ΔU % appears once one circuit has a length, a cross-section and a current to work it out.
  const mitDeltaU = Boolean(spannungsfall?.size);
  for (const e of planOrdnung(page)) {
    const eigene = wege.filter((w) => w.element.id === e.id);
    for (const w of eigene) {
      kopf(w.fi);
      const ueber = w.kanalNr || (w.schutz && w.schutz.id !== w.element.id) ? geraetText(w, c.kz) : "";
      zeilen.push({
        elementId: w.element.id,
        abgangId: w.abgang.id,
        zellen: [
          w.schutz ? (c.kz.get(w.schutz.id) ?? "") : "",
          w.abgang.ziel || w.schutz?.bezeichnung || "",
          ...(mitVerbrauchern ? [verbraucher!.get(w.abgang.id) ?? ""] : []),
          schutzText(w.schutz),
          phaseText(w.schutz, c.ph),
          ueber,
          c.kabel.get(w.abgang.id) ?? "",
          leitungText(w.abgang),
          laengeText(w.abgang),
          ...(mitDeltaU ? [spannungsfall!.get(w.abgang.id) ?? ""] : []),
          klemmenKurz(w.abgang),
          c.ref.abgang.get(w.abgang.id) ?? c.ref.element.get(w.element.id) ?? "",
        ],
      });
    }
    if ((e.art === "ls" || e.art === "fils") && !hatAbgang(page, e)) {
      kopf(schutzUndFi(page, e).fi);
      zeilen.push({
        elementId: e.id,
        zellen: [c.kz.get(e.id) ?? "", e.bezeichnung || "Reserve", ...(mitVerbrauchern ? [""] : []), schutzText(e), phaseText(e, c.ph), "", "", "", "", ...(mitDeltaU ? [""] : []), "", c.ref.element.get(e.id) ?? ""],
      });
    }
  }
  return {
    id: "stromkreise",
    titel: "Stromkreisliste",
    spalten: [
      { titel: "Nr.", breite: 20 },
      { titel: "Stromkreis", breite: 0 },
      ...(mitVerbrauchern ? [{ titel: "Verbraucher", breite: 0 }] : []),
      { titel: "Schutz", breite: 30 },
      { titel: "Phase", breite: 18 },
      { titel: "Über", breite: 20 },
      { titel: "Kabel", breite: 14 },
      { titel: "Leitung", breite: 30 },
      { titel: "Länge", breite: 14, rechts: true },
      ...(mitDeltaU ? [{ titel: "ΔU %", breite: 13, rechts: true }] : []),
      { titel: "Klemmen", breite: 38 },
      { titel: "Blatt", breite: 13 },
    ],
    zeilen,
  };
}

/** The Stromkreisliste for the enclosure's door: what is behind which breaker, without the
 *  cable columns, so that the names fit an A4 portrait sheet. */
export function tuerliste(liste: Liste): Liste {
  const behalten = ["Nr.", "Stromkreis", "Schutz", "Phase", "Klemmen"].map((titel) => liste.spalten.findIndex((s) => s.titel === titel));
  return {
    ...liste,
    spalten: behalten.map((i) => liste.spalten[i]),
    zeilen: liste.zeilen.map((z) => (z.gruppe !== undefined ? z : { ...z, zellen: behalten.map((i) => z.zellen[i]) })),
  };
}

// ── Klemmenplan ───────────────────────────────────────────────────────────────────────

const OHNE_LEISTE = "ohne Klemmleiste";

/** One row per terminal, strip by strip: the field side on the left, the device side on the right. */
export function klemmenplan(page: VerteilerPage, band?: VerteilerBand): Liste {
  const c = kontext(page, band);
  const jeLeiste = new Map<string, ListenZeile[]>();
  for (const w of abgaengeMitWeg(page)) {
    const leiste = w.abgang.klemmleiste?.trim() ? mitStrich(w.abgang.klemmleiste) : OHNE_LEISTE;
    const rows = jeLeiste.get(leiste) ?? [];
    jeLeiste.set(leiste, rows);
    const l = w.abgang.leitung;
    for (const k of w.abgang.klemmen) {
      rows.push({
        elementId: w.element.id,
        abgangId: w.abgang.id,
        zellen: [
          c.kabel.get(w.abgang.id) ?? "",
          leitungText(w.abgang),
          aderFarbe(k),
          l?.querschnittMm2 !== undefined ? zahl(l.querschnittMm2) : "",
          w.abgang.ziel,
          k.leiter,
          klemmeName(k),
          c.ref.abgang.get(w.abgang.id) ?? c.ref.element.get(w.element.id) ?? "",
          geraetText(w, c.kz),
          w.schutz && w.schutz.id !== w.element.id ? (c.kz.get(w.schutz.id) ?? "") : "",
        ],
      });
    }
  }
  const zeilen: ListenZeile[] = [];
  for (const [leiste, rows] of jeLeiste) {
    if (!rows.length) continue;
    zeilen.push({ gruppe: leiste, zellen: [] });
    zeilen.push(...rows);
  }
  return {
    id: "klemmen",
    titel: "Klemmenplan",
    spalten: [
      { titel: "Kabel", breite: 14 },
      { titel: "Kabeltyp", breite: 30 },
      { titel: "Ader", breite: 13 },
      { titel: "mm²", breite: 11, rechts: true },
      { titel: "Ziel", breite: 0 },
      { titel: "Leiter", breite: 13 },
      { titel: "Klemme", breite: 15 },
      { titel: "Blatt", breite: 13 },
      { titel: "Gerät", breite: 24 },
      { titel: "Schutz", breite: 22 },
    ],
    zeilen,
  };
}

// ── Kabelplan ─────────────────────────────────────────────────────────────────────────

/** One block per cable, a row per core: which terminal it sits on and which device feeds it. */
export function kabelplan(page: VerteilerPage, band?: VerteilerBand): Liste {
  const c = kontext(page, band);
  const zeilen: ListenZeile[] = [];
  for (const w of abgaengeMitWeg(page)) {
    const kopf = [c.kabel.get(w.abgang.id) ?? "", leitungText(w.abgang), w.abgang.ziel, laengeText(w.abgang)].filter(Boolean).join(" · ");
    zeilen.push({ gruppe: kopf, zellen: [], elementId: w.element.id, abgangId: w.abgang.id });
    const leiste = w.abgang.klemmleiste?.trim() ? mitStrich(w.abgang.klemmleiste) : "";
    for (const k of w.abgang.klemmen) {
      zeilen.push({
        elementId: w.element.id,
        abgangId: w.abgang.id,
        zellen: [
          aderFarbe(k),
          k.leiter,
          leiste ? `${leiste}:${klemmeName(k)}` : klemmeName(k),
          geraetText(w, c.kz),
          w.schutz ? (c.kz.get(w.schutz.id) ?? "") : "",
          schutzText(w.schutz),
          c.ref.abgang.get(w.abgang.id) ?? c.ref.element.get(w.element.id) ?? "",
        ],
      });
    }
  }
  return {
    id: "kabel",
    titel: "Kabelplan",
    spalten: [
      { titel: "Ader", breite: 18 },
      { titel: "Leiter", breite: 18 },
      { titel: "Klemme", breite: 30 },
      { titel: "Gerät", breite: 34 },
      { titel: "Schutzorgan", breite: 34 },
      { titel: "Schutz", breite: 0 },
      { titel: "Blatt", breite: 16 },
    ],
    zeilen,
  };
}

// ── Belegungsplan der Aktoren ─────────────────────────────────────────────────────────

const SYSTEM: Record<NonNullable<VerteilerElement["system"]>, string> = { knx: "KNX", shelly: "Shelly", sonstiges: "" };

/** One block per actuator, a row per channel: what feeds it, where it goes, its group address. */
export function aktorBelegung(page: VerteilerPage, band?: VerteilerBand): Liste {
  const c = kontext(page, band);
  const zeilen: ListenZeile[] = [];
  for (const e of planOrdnung(page)) {
    if (!e.kanaele?.length) continue;
    const { schutz } = schutzUndFi(page, e);
    const kopf = [c.kz.get(e.id) ?? "", e.bezeichnung ?? "", e.system ? SYSTEM[e.system] : "", [e.hersteller, e.artikel].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
    zeilen.push({ gruppe: kopf, zellen: [], elementId: e.id });
    for (const k of e.kanaele) {
      zeilen.push({
        elementId: e.id,
        abgangId: k.abgaenge[0]?.id,
        zellen: [
          k.nr,
          k.bezeichnung ?? "",
          schutz ? (c.kz.get(schutz.id) ?? "") : "",
          k.abgaenge.map(klemmenKurz).filter(Boolean).join("; "),
          k.abgaenge.map((a) => a.ziel).filter(Boolean).join("; "),
          k.abgaenge.map((a) => c.kabel.get(a.id) ?? "").filter(Boolean).join(", "),
          k.ga ?? "",
          c.ref.element.get(e.id) ?? "",
        ],
      });
    }
  }
  const nurKnx = page.elemente.filter((e) => e.kanaele?.length).every((e) => e.system === "knx");
  return {
    id: "aktoren",
    titel: nurKnx ? "KNX-Belegungsplan" : "Belegungsplan Aktoren",
    spalten: [
      { titel: "Kanal", breite: 14 },
      { titel: "Bezeichnung", breite: 40 },
      { titel: "Quelle", breite: 22 },
      { titel: "Klemmen", breite: 44 },
      { titel: "Verbraucher", breite: 0 },
      { titel: "Kabel", breite: 24 },
      { titel: "Gruppenadresse", breite: 26 },
      { titel: "Blatt", breite: 13 },
    ],
    zeilen,
  };
}

// ── All of them ───────────────────────────────────────────────────────────────────────

/** Which lists go into the PDF: all of them unless switched off on the page. */
export function listeGewaehlt(page: VerteilerPage, id: ListenId): boolean {
  return page.listen?.[id] !== false;
}

/** Every list that has rows, in the order of the document. */
export function alleListen(page: VerteilerPage, band?: VerteilerBand, verbraucher?: Map<string, string>, spannungsfall?: Map<string, string>): Liste[] {
  return [stromkreisliste(page, band, verbraucher, spannungsfall), klemmenplan(page, band), kabelplan(page, band), aktorBelegung(page, band)].filter((l) => l.zeilen.length > 0);
}

// ── CSV ───────────────────────────────────────────────────────────────────────────────

const csvZelle = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Semicolon-separated with a BOM, as Excel in a German locale opens it; a heading becomes a
 *  row with its text in the first cell. */
export function listeCsv(liste: Liste): string {
  const rows = [liste.spalten.map((s) => s.titel), ...liste.zeilen.map((z) => (z.gruppe !== undefined ? [z.gruppe] : z.zellen))];
  return `﻿${rows.map((r) => r.map(csvZelle).join(";")).join("\r\n")}\r\n`;
}
