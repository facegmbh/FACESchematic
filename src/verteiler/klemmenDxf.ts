/**
 * The terminal layout of a DIN-rail device, read from the manufacturer's CAD front view
 * (SPEC-verteilerplan.md, „REG-Geräte“). MDT publishes one DXF per device: the housing, the
 * labels and — on a layer "Klemmen" — every terminal's name at its place, plus the width as
 * "4 SU". Read here:
 *  - terminal names and positions from TEXT, MTEXT and ATTRIB entities on a layer whose name
 *    contains "klemm" or "terminal" — in ENTITIES or in a block (MDT keeps the device as one
 *    block with its filled-in attributes); ATTDEF, the empty attribute templates, are skipped;
 *  - rows by y: the upper row is "oben", a lower one "unten"; places count from the left,
 *    empty labels keep their place;
 *  - the width from "<n> SU" / "<n> TE" anywhere;
 *  - the type and name from the label text ("AKS-0416.03\PSwitch Actuator 4x…").
 * What a terminal does is guessed from its name — "A" and "A'" are channel A's input and
 * output, L/N/PE as written, "+"/"−"/Bus as the bus — and is for the user to correct.
 * MDT's own conventions besides: "←" is the common supply of the channels next to it (on a
 * binary input their common reference), and then a bare "A", "B" … is a channel's output (an
 * input on a binary input); "A ▲"/"A ▼" are a blind channel's two outputs; "L (A)"/"N (A)"
 * are a dimmer channel's supply, its output the unlabelled place right after; N1/N2 are
 * neutrals, "---" is no terminal. MDT skips L and N as channel letters.
 *
 * Only the group codes needed are read; nothing in the file is interpreted beyond numbers
 * and strings.
 */

import type { VerteilerGeraetKlemme, VerteilerGeraetSpec, VerteilerKlemmenFunktion } from "../types";
import { ansichtLesen, type KlemmenOrte } from "./dxfAnsicht";

interface Roh {
  typ: string;
  layer: string;
  text: string;
  x: number;
  y: number;
}

/** Text-carrying entities of the ENTITIES and BLOCKS sections, each once. */
function entitaeten(dxf: string): Roh[] {
  const lines = dxf.split(/\r?\n/);
  const out: Roh[] = [];
  let inEntities = false;
  let cur: Roh | null = null;
  const seen = new Set<string>();
  const flush = () => {
    if (cur && (cur.typ === "TEXT" || cur.typ === "MTEXT" || cur.typ === "ATTRIB")) {
      const key = `${cur.layer}|${cur.text}|${cur.x.toFixed(2)}|${cur.y.toFixed(2)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(cur);
      }
    }
    cur = null;
  };
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const value = lines[i + 1];
    if (code === "0") {
      flush();
      if (value.trim() === "SECTION") {
        // The section name follows as code 2.
        const name = lines[i + 3]?.trim();
        inEntities = name === "ENTITIES" || name === "BLOCKS";
      } else if (value.trim() === "ENDSEC") inEntities = false;
      else if (inEntities) cur = { typ: value.trim(), layer: "", text: "", x: 0, y: 0 };
      continue;
    }
    if (!cur) continue;
    const c = cur as Roh;
    if (code === "8") c.layer = value.trim();
    else if (code === "1" || code === "3") c.text += value;
    else if (code === "10") c.x = Number(value);
    else if (code === "20") c.y = Number(value);
  }
  flush();
  return out;
}

/** MTEXT formatting out: \P line breaks, {\f…;} fonts, \~ spaces. */
export function mtextKlar(s: string): string {
  return s
    .replace(/\\P/g, "\n")
    .replace(/\\~/g, " ")
    .replace(/\{\\[^;{}]*;([^{}]*)\}/g, "$1")
    .replace(/\\[A-Za-z][^;\\]*;/g, "")
    .replace(/[{}]/g, "")
    .trim();
}

const BUS = /^(bus\s*)?([+]|-|−|knx\s*[+-]?|bus[+-]?)$/i;

interface Kontext {
  /** Channels marked A' … : their unprimed partner is the input. */
  primes: Set<string>;
  /** The device has a common terminal "←": bare letters are channel terminals. */
  gemeinsam: boolean;
  /** A binary input: channel terminals are inputs, "←" their reference. */
  eingaenge: boolean;
}

const KANAL = /^[A-Z]{1,2}\d{0,2}$/;

function funktionFuer(name: string, ctx: Kontext): { funktion: VerteilerGeraetKlemme["funktion"]; kanal?: string } {
  const roh = name.trim();
  const dim = /^(L|N)\s*\(([A-Z]{1,2}\d{0,2})\)$/.exec(roh);
  if (dim) return dim[1] === "L" ? { funktion: "kanal-ein", kanal: dim[2] } : { funktion: "N" };
  const n = roh.replace(/\s*\(.*\)\s*$/, "").trim();
  // A channel first: on a 24-fold actuator the channels run A … X, and "L"/"N" with their
  // primed partners are channels 12 and 14, not a phase and a neutral.
  const aus = /^([A-Z]{1,2}\d{0,2})['’′]$/.exec(n);
  if (aus) return { funktion: "kanal-aus", kanal: aus[1] };
  if (ctx.primes.has(n)) return { funktion: "kanal-ein", kanal: n };
  if (n === "←") return { funktion: ctx.eingaenge ? "eingang" : "L" };
  // On a binary input every letter is an input, L and N included.
  if (ctx.eingaenge && ctx.gemeinsam && KANAL.test(n)) return { funktion: "eingang", kanal: n };
  const jal = /^([A-Z]{1,2}\d{0,2})\s*[▲▼]$/.exec(n);
  if (jal) return { funktion: "kanal-aus", kanal: jal[1] };
  if (/^PE$/i.test(n)) return { funktion: "PE" };
  if (/^N\d?$/i.test(n)) return { funktion: "N" };
  if (/^(←\s*)?L\d?$/i.test(n)) return { funktion: "L" };
  if (ctx.gemeinsam && KANAL.test(n)) return ctx.eingaenge ? { funktion: "eingang", kanal: n } : { funktion: "kanal-aus", kanal: n };
  if (BUS.test(n)) return { funktion: /[-−]/.test(n) ? "bus-" : "bus+" };
  return { funktion: "sonstiges" };
}

/** "MDT_CAD_SCN-DA64104.dxf" → "SCN-DA641.04": the type, when the drawing does not print it. */
export function typAusDateiname(datei: string): string | undefined {
  const m = /([A-Z]{2,5}-[A-Z0-9]+?)(\d{2}[A-Z]?)\.dxf$/i.exec(datei.replace(/^.*[\\/]/, "").replace(/^MDT_CAD_/i, ""));
  return m ? `${m[1]}.${m[2]}`.toUpperCase() : undefined;
}

/** "AKK-0416.03  230V AC / 16A" → the type and what follows it on the line. */
const TYP = /^([A-Z]{2,5}-[A-Z0-9]+\.\d{2}[A-Z]?)\s*(.*)$/;

const BREITE = /(\d+(?:[.,]\d+)?)\s*(SU|TE|TEs|Teilungseinheiten)\b/i;

/** The width in TE ("4 SU", "2 TE") printed anywhere in a front view — also of a device whose
 *  file has no terminal layer. */
export function teAusDxf(dxf: string): number | undefined {
  for (const e of entitaeten(dxf)) {
    const m = BREITE.exec(mtextKlar(e.text));
    if (m) return Number(m[1].replace(",", "."));
  }
  return undefined;
}

export interface DxfKlemmenbild {
  spec: VerteilerGeraetSpec;
  /** "AKS-0416.03" */
  typ?: string;
  /** "Switch Actuator 4x · 230V AC" */
  bezeichnung?: string;
  /** What could not be read and what was guessed, in German, for the user. */
  hinweise: string[];
}

/** Read a manufacturer's front view. Throws when the file has no terminal layer. The file
 *  name, when known, gives the type where the drawing does not print it. */
export function klemmenbildAusDxf(dxf: string, opts: { datei?: string } = {}): DxfKlemmenbild {
  const all = entitaeten(dxf);
  const hinweise: string[] = [];
  const klemmTexte = all.filter((e) => /klemm|terminal/i.test(e.layer));
  if (!klemmTexte.length) throw new Error("In der Datei gibt es keine Ebene „Klemmen“ mit Klemmenbezeichnungen.");

  // Rows: cluster by y (labels of one row share it to well under a millimetre).
  const ys = [...new Set(klemmTexte.map((e) => Math.round(e.y * 2) / 2))].sort((a, b) => b - a);
  const rows: number[] = [];
  for (const y of ys) if (!rows.some((r) => Math.abs(r - y) < 3)) rows.push(y);
  if (rows.length > 2) hinweise.push(`${rows.length} Klemmenreihen gefunden; die oberste gilt als „oben“, alle weiteren als „unten“.`);
  const seiteVon = (y: number): "oben" | "unten" => (Math.abs(y - rows[0]) < 3 ? "oben" : "unten");

  // Type and name from the label, the type from the file name where the label has none.
  const beschriftung = all
    .filter((e) => !/klemm|terminal/i.test(e.layer))
    .map((e) => mtextKlar(e.text))
    .find((t) => /^[A-Z]{2,5}-[A-Z0-9]{3,}/.test(t) && TYP.test(t.split("\n")[0].trim()));
  const [kopf = "", ...zeilen] = (beschriftung ?? "").split("\n");
  const tm = TYP.exec(kopf.trim());
  const typ = tm?.[1] ?? (kopf.trim() || typAusDateiname(opts.datei ?? ""));
  const bezeichnung = [...zeilen, tm?.[2] ?? ""].map((z) => z.trim()).filter(Boolean).join(" · ") || undefined;

  const roh = klemmTexte
    .map((e) => ({ name: mtextKlar(e.text), x: e.x, seite: seiteVon(e.y) }))
    .map((r) => (/^-{2,}$/.test(r.name) ? { ...r, name: "" } : r));
  const ctx: Kontext = {
    primes: new Set(roh.map((r) => /^([A-Z]{1,2}\d{0,2})['’′]/.exec(r.name.trim())?.[1]).filter((v): v is string => !!v)),
    gemeinsam: roh.some((r) => r.name.trim() === "←"),
    eingaenge: /^BE-/.test(typ ?? "") || /binary input|binäreingang/i.test(bezeichnung ?? ""),
  };

  const klemmen: VerteilerGeraetKlemme[] = [];
  const leer = new Set<string>();
  for (const seite of ["oben", "unten"] as const) {
    const row = roh.filter((r) => r.seite === seite).sort((a, b) => a.x - b.x);
    row.forEach((r, i) => {
      if (!r.name) {
        leer.add(`${seite}:${i + 1}`); // an empty place keeps its number
        return;
      }
      const f = funktionFuer(r.name, ctx);
      klemmen.push({ name: r.name, seite, pos: i + 1, funktion: f.funktion, ...(f.kanal ? { kanal: f.kanal } : {}) });
    });
  }
  // A dimmer channel's output is the unlabelled place right after its "L (A)".
  const dimmer = new Set<string>();
  for (const k of [...klemmen]) {
    if (k.funktion !== "kanal-ein" || !/^L\s*\(/.test(k.name) || !k.kanal) continue;
    dimmer.add(k.kanal);
    if (leer.has(`${k.seite}:${k.pos + 1}`)) {
      klemmen.push({ name: k.kanal, seite: k.seite, pos: k.pos + 1, funktion: "kanal-aus", kanal: k.kanal });
      hinweise.push(`Der Ausgang von Kanal ${k.kanal} hat in der Datei keinen Text; er heißt hier „${k.kanal}“.`);
    }
  }
  klemmen.sort((a, b) => (a.seite === b.seite ? a.pos - b.pos : a.seite === "oben" ? -1 : 1));
  // Names must be unique in a template (at most 12 characters); a repeated one gets its place.
  const seen = new Set<string>();
  for (const k of klemmen) {
    if (seen.has(k.name)) {
      const zusatz = seen.has(`${k.name} (${k.pos})`) ? ` (${k.seite === "oben" ? "o" : "u"}${k.pos})` : ` (${k.pos})`;
      k.name = `${k.name.slice(0, 12 - zusatz.length)}${zusatz}`;
    }
    seen.add(k.name);
  }

  const kanalNr = [...new Set(klemmen.map((k) => k.kanal).filter((v): v is string => !!v))];
  const jalousie = (nr: string) => klemmen.some((k) => k.kanal === nr && /[▲▼]/.test(k.name));
  const art = (nr: string) =>
    ctx.eingaenge ? ("eingang" as const) : jalousie(nr) ? ("jalousie" as const) : dimmer.has(nr) ? ("dimmer" as const) : ("schliesser" as const);
  const kanaele = kanalNr.map((nr) => ({ nr, art: art(nr) }));

  let teBreite = teAusDxf(dxf);
  if (teBreite === undefined) {
    hinweise.push("Die Breite in TE steht nicht in der Datei — bitte eintragen.");
    teBreite = Math.max(1, Math.ceil(Math.max(...roh.map((r) => r.x)) / 18));
  }

  // The front view, and each terminal's place on it.
  const { ansicht, orte } = ansichtLesen(dxf);
  if (ansicht) {
    klemmenOrten(klemmen, orte, roh.filter((r) => r.seite === "oben").length, roh.filter((r) => r.seite === "unten").length, hinweise);
    if (!klemmen.some((k) => k.funktion === "bus+" || k.funktion === "bus-") && orte.bus.length === 2) {
      // MDT draws the bus terminal as a block without text: − and + by its plus sign.
      const unten = klemmen.filter((k) => k.seite === "unten").length;
      orte.bus.forEach((b, i) =>
        klemmen.push({ name: b.pol === "+" ? "KNX +" : "KNX −", seite: "unten", pos: unten + i + 1, funktion: b.pol === "+" ? "bus+" : "bus-", x: b.x }),
      );
    }
  }

  const sonstige = klemmen.filter((k) => k.funktion === "sonstiges").map((k) => k.name);
  if (sonstige.length) hinweise.push(`Klemmen ohne erkannte Funktion: ${sonstige.join(", ")} — bitte prüfen.`);
  if (!klemmen.some((k) => k.funktion === "bus+" || k.funktion === "bus-")) {
    hinweise.push("Die Busklemme steht nicht als Text in der Datei; sie fehlt im Klemmenbild.");
  }

  return {
    spec: { teBreite, klemmen, ...(kanaele.length ? { kanaele } : {}), ...(ansicht ? { ansicht } : {}) },
    typ: typ || undefined,
    bezeichnung,
    hinweise,
  };
}

/** Each terminal's x on the front view: the terminal texts of a row, left to right, are its
 *  places — the same count as read, else by name. */
function klemmenOrten(klemmen: VerteilerGeraetKlemme[], orte: KlemmenOrte, nOben: number, nUnten: number, hinweise: string[]) {
  const ys = [...new Set(orte.texte.map((t) => t.y))].sort((a, b) => a - b);
  const rows: number[] = [];
  for (const y of ys) if (!rows.some((r) => Math.abs(r - y) < 3)) rows.push(y);
  const reihe = (seite: "oben" | "unten") =>
    orte.texte.filter((t) => (Math.abs(t.y - rows[0]) < 3) === (seite === "oben")).sort((a, b) => a.x - b.x);
  let fehlt = 0;
  for (const [seite, n] of [["oben", nOben], ["unten", nUnten]] as const) {
    const r = reihe(seite);
    const frei = [...r];
    for (const k of klemmen.filter((x) => x.seite === seite)) {
      if (r.length === n && r[k.pos - 1]) k.x = r[k.pos - 1].x;
      else {
        const i = frei.findIndex((t) => t.t === k.name);
        if (i >= 0) k.x = frei.splice(i, 1)[0].x;
        else fehlt++;
      }
    }
  }
  if (fehlt) hinweise.push(`${fehlt} Klemmen ohne Platz auf der Frontansicht.`);
}

/** For a template without a CAD file: a typical actuator with `n` channels — input and output
 *  terminal per channel on top (1/2, 3/4 …), the bus underneath. */
export function standardAktor(n: number, art: "schliesser" | "jalousie" = "schliesser"): VerteilerGeraetSpec {
  const kanaele = Array.from({ length: n }, (_, i) => ({ nr: String.fromCharCode(65 + i), art }));
  const klemmen: VerteilerGeraetKlemme[] = [];
  kanaele.forEach((k, i) => {
    klemmen.push({ name: `${2 * i + 1}`, seite: "oben", pos: 2 * i + 1, funktion: "kanal-ein", kanal: k.nr });
    klemmen.push({ name: `${2 * i + 2}`, seite: "oben", pos: 2 * i + 2, funktion: "kanal-aus", kanal: k.nr });
  });
  klemmen.push({ name: "Bus+", seite: "unten", pos: 1, funktion: "bus+" }, { name: "Bus-", seite: "unten", pos: 2, funktion: "bus-" });
  return { teBreite: Math.max(2, Math.ceil(n / 2) * 2), klemmen, kanaele };
}

export const FUNKTIONEN: VerteilerKlemmenFunktion[] = ["L", "N", "PE", "kanal-ein", "kanal-aus", "bus+", "bus-", "eingang", "sonstiges"];
