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
 *
 * Only the group codes needed are read; nothing in the file is interpreted beyond numbers
 * and strings.
 */

import type { VerteilerGeraetKlemme, VerteilerGeraetSpec, VerteilerKlemmenFunktion } from "../types";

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

function funktionFuer(name: string, primes: Set<string>): { funktion: VerteilerGeraetKlemme["funktion"]; kanal?: string } {
  const n = name.replace(/\s*\(.*\)\s*$/, "").trim();
  // A channel first: on a 24-fold actuator the channels run A … X, and "L"/"N" with their
  // primed partners are channels 12 and 14, not a phase and a neutral.
  const aus = /^([A-Z]{1,2}\d{0,2})['’′]$/.exec(n);
  if (aus) return { funktion: "kanal-aus", kanal: aus[1] };
  if (primes.has(n)) return { funktion: "kanal-ein", kanal: n };
  if (/^PE$/i.test(n)) return { funktion: "PE" };
  if (/^N$/i.test(n)) return { funktion: "N" };
  if (/^L\d?$/i.test(n)) return { funktion: "L" };
  if (BUS.test(n)) return { funktion: /[-−]/.test(n) ? "bus-" : "bus+" };
  return { funktion: "sonstiges" };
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

/** Read a manufacturer's front view. Throws when the file has no terminal layer. */
export function klemmenbildAusDxf(dxf: string): DxfKlemmenbild {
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

  const roh = klemmTexte.map((e) => ({ name: mtextKlar(e.text), x: e.x, seite: seiteVon(e.y) }));
  const primes = new Set(roh.map((r) => /^([A-Z]{1,2}\d{0,2})['’′]/.exec(r.name.trim())?.[1]).filter((v): v is string => !!v));

  const klemmen: VerteilerGeraetKlemme[] = [];
  for (const seite of ["oben", "unten"] as const) {
    const row = roh.filter((r) => r.seite === seite).sort((a, b) => a.x - b.x);
    row.forEach((r, i) => {
      if (!r.name) return; // an empty place keeps its number
      const f = funktionFuer(r.name, primes);
      klemmen.push({ name: r.name, seite, pos: i + 1, funktion: f.funktion, ...(f.kanal ? { kanal: f.kanal } : {}) });
    });
  }
  // Names must be unique in a template; a repeated one gets its side and place.
  const seen = new Set<string>();
  for (const k of klemmen) {
    if (seen.has(k.name)) k.name = `${k.name} (${k.seite} ${k.pos})`.slice(0, 12);
    seen.add(k.name);
  }

  const kanalNr = [...new Set(klemmen.map((k) => k.kanal).filter((v): v is string => !!v))];
  const jalousie = (nr: string) => klemmen.some((k) => k.kanal === nr && /[▲▼]/.test(k.name));
  const kanaele = kanalNr.map((nr) => ({ nr, art: jalousie(nr) ? ("jalousie" as const) : ("schliesser" as const) }));

  let teBreite: number | undefined;
  for (const e of all) {
    const m = /(\d+(?:[.,]\d+)?)\s*(SU|TE|TEs|Teilungseinheiten)\b/i.exec(mtextKlar(e.text));
    if (m) {
      teBreite = Number(m[1].replace(",", "."));
      break;
    }
  }
  if (teBreite === undefined) {
    hinweise.push("Die Breite in TE steht nicht in der Datei — bitte eintragen.");
    teBreite = Math.max(1, Math.ceil(Math.max(...roh.map((r) => r.x)) / 18));
  }

  const beschriftung = all
    .filter((e) => !/klemm|terminal/i.test(e.layer))
    .map((e) => mtextKlar(e.text))
    .find((t) => /^[A-Z]{2,5}-\d{3,5}/.test(t));
  const [typ, ...rest] = (beschriftung ?? "").split("\n");
  const sonstige = klemmen.filter((k) => k.funktion === "sonstiges").map((k) => k.name);
  if (sonstige.length) hinweise.push(`Klemmen ohne erkannte Funktion: ${sonstige.join(", ")} — bitte prüfen.`);
  if (!klemmen.some((k) => k.funktion === "bus+" || k.funktion === "bus-")) {
    hinweise.push("Die Busklemme steht nicht als Text in der Datei; sie fehlt im Klemmenbild.");
  }

  return {
    spec: { teBreite, klemmen, ...(kanaele.length ? { kanaele } : {}) },
    typ: typ || undefined,
    bezeichnung: rest.join(" · ") || undefined,
    hinweise,
  };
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
