/**
 * The Verteilerplan as a picture (SPEC-verteilerplan.md, „Plan: Layout“): a pure function
 * from a VerteilerPage to lines, symbols, boxes and texts in millimetres. Screen and PDF draw
 * this result and compute nothing themselves.
 *
 * The layout first runs on one continuous band of A4 height — busbars L1, L2, L3, N at the
 * top, PE above the terminal strips, terminal strips and cables at the bottom — and cuts it
 * into sheets afterwards (Task 60). The picture follows the Vorbild:
 *  - a group (Vorsicherung, FI … with circuits behind it) hangs from its busbar, and its
 *    outputs run down, right and up again into a busbar segment of its own ("L1 v. Q1");
 *  - every other element is a column: an LS, under it the contactor, Shelly or switch it
 *    feeds, and at the bottom the terminal strip of each outgoing cable;
 *  - a neutral the column does not switch runs dashed from the N busbar straight to its
 *    terminal, PE from the PE busbar.
 */

import type { DeviceTemplate, GeraeteAnsicht, VerteilerAbgang, VerteilerElement, VerteilerGeraetKlemme, VerteilerGeraetSpec, VerteilerLeiter, VerteilerPage } from "../types";
import {
  EINSPEISUNG,
  geschalteteLeiter,
  isGruppe,
  kennzeichen as deriveKennzeichen,
  kinder,
  phasen as derivePhasen,
  type Phase,
  phasenZahl,
  potentiale as derivePotentiale,
  type Potentiale,
  REG_ARTEN,
  schaltetN,
} from "./model";
import { anschluesse, hatSchaltzeichen, schaltzeichen, type Schaltzeichen, type SchaltzeichenTerminal } from "./schaltzeichen";

// ── Geometry (mm on the sheet) ────────────────────────────────────────────────────────

/** One grid step of the Schaltzeichen (10 QElectroTech units) is 2.5 mm. */
export const SCALE = 0.25;
export const BUS_Y: Record<"L1" | "L2" | "L3" | "N", number> = { L1: 24, L2: 28.5, L3: 33, N: 37.5 };
export const BUS_DY = 4.5;
/** Input terminals of an element hanging from a busbar. */
export const SYM_Y = 46;
/** Space between an element and the one it feeds below it. */
const CHAIN_DY = 10;
export const PE_Y = 131;
/** Top of the terminal-strip boxes, their size, the cable box beside them. */
export const KL_Y = 135;
export const BOX_W = 5;
export const BOX_H = 7;
const KABEL_W = 4;
const KABEL_H = 42;
/** Room for the cable text left of the cable box. */
const KABEL_TEXT_W = 9.5;
/** Room for Kennzeichen, values and name left of a symbol. */
const LABEL_W = 17;
const GAP = 3;
const X0 = 14;
const EINSP_Y = 160;
const TEXT = 1.8;
const TEXT_KZ = 2.1;

// ── Result ────────────────────────────────────────────────────────────────────────────

export interface Pt { x: number; y: number }

export interface LLeiter {
  leiter: VerteilerLeiter;
  pts: Pt[];
  /** An arrow at the last point, where the conductor enters a terminal. */
  pfeil?: boolean;
}

export interface LSchiene {
  id: string;
  leiter: VerteilerLeiter;
  y: number;
  x1: number;
  x2: number;
  /** "L1 v. Q1" */
  name: string;
  /** The segment this one continues (its busbar resumes here after a group). */
  fortsetzungVon?: string;
}

export interface LSymbol {
  elementId: string;
  rolle: string;
  darstellung: "allpolig" | "einpolig";
  /** Top-left corner in mm. */
  x: number;
  y: number;
  kanal?: string;
}

export interface LText {
  x: number;
  y: number;
  text: string;
  size: number;
  anchor: "start" | "middle" | "end";
  rot?: number;
  bold?: boolean;
  elementId?: string;
  abgangId?: string;
  /** A free note (VerteilerNotiz), for selecting and dragging it. */
  notizId?: string;
  /** A Klärpunkt marker ([P], [?]): on screen always, in the PDF only when asked for. */
  klaerung?: boolean;
}

export interface LKasten {
  x: number;
  y: number;
  w: number;
  h: number;
  abgangId?: string;
  elementId?: string;
  /** A dashed frame around the contacts of one device (an Aktor's channels). */
  gestrichelt?: boolean;
  /** Not filled — a sheet frame or title-block cell, drawn over nothing. */
  leer?: boolean;
  notizId?: string;
  klaerung?: boolean;
}

/** A line that is not a conductor: the dashed operating link between the contacts of one
 *  device (an Aktor's channels). */
export interface LStrich {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  elementId?: string;
  /** Solid instead of dashed (sheet frame, KNX bus). */
  durchgezogen?: boolean;
  farbe?: string;
  breite?: number;
}

export interface LBild {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A data: URL (the project logo). */
  src: string;
}

export interface LAnsicht {
  elementId: string;
  /** Top-left corner in mm. */
  x: number;
  y: number;
  m: number;
  ansicht: GeraeteAnsicht;
}

export interface LSpalte {
  elementId: string;
  x1: number;
  x2: number;
}

export interface VerteilerBand {
  breite: number;
  hoehe: number;
  symbole: LSymbol[];
  leiter: LLeiter[];
  schienen: LSchiene[];
  punkte: (Pt & { leiter: VerteilerLeiter })[];
  texte: LText[];
  kaesten: LKasten[];
  striche: LStrich[];
  bilder?: LBild[];
  /** REG devices as their front view, scaled by `m` from the device's millimetres. */
  ansichten: LAnsicht[];
  /** The columns hanging from a busbar, left to right — where sheets may be cut. */
  spalten: LSpalte[];
}

// ── Which symbol an element is drawn with ─────────────────────────────────────────────

/** The Schaltzeichen role for an element, allpolig. Aktor channels: the first is drawn with
 *  its operating element ("kontakt-relais"), the others as bare contacts linked to it. */
export function rolleFuer(e: VerteilerElement): string {
  const p = e.pole;
  switch (e.art) {
    case "ls":
      // An LS 1P+N is drawn as the Vorbild draws it: the phase through the breaker, the
      // neutral dashed beside it.
      return p === "1P" || p === "1P+N" ? "ls-1p" : p === "2P" ? "ls-2p" : p === "3P" ? "ls-3p" : "ls-3pn";
    case "fils":
      return "fils-1pn";
    case "fi":
      return phasenZahl(p) === 1 ? "fi-2p" : "fi-4p";
    case "sls":
      return "sls-3p";
    case "hauptschalter":
      return schaltetN(p) ? "hs-4p" : "hs-3p";
    case "sicherung":
      return phasenZahl(p) === 1 ? "sich-1p" : schaltetN(p) ? "sich-3pn" : "sich-3p";
    case "spd":
      return phasenZahl(p) === 1 ? "spd-1pn" : "spd-3pn";
    case "zaehler":
      return phasenZahl(p) === 3 ? "zaehler-3pn" : "zaehler";
    case "schuetz":
      return p === "1P" ? "schuetz-1p" : p === "1P+N" ? "schuetz-2p" : p === "2P" ? "schuetz-2pp" : schaltetN(p) ? "schuetz-4p" : "schuetz-3p";
    case "schalter":
      return p === "1P" ? "schalter-hand-1p" : p === "1P+N" ? "schalter-hand-2p" : p === "2P" ? "schalter-hand-2pp" : schaltetN(p) ? "hs-4p" : "hs-3p";
    case "stromstoss":
      return "kontakt-no";
    case "zeitschalter":
      return "zeitschalter";
    case "netzteil":
      return "netzteil";
    case "aktor":
      return "kontakt-relais";
    case "sonstiges":
      return "kontakt-no";
  }
}

// ── Context ───────────────────────────────────────────────────────────────────────────

interface Ctx {
  page: VerteilerPage;
  kz: Map<string, string>;
  ph: Map<string, Phase>;
  pot: Map<string, Potentiale>;
  band: VerteilerBand;
  x: number;
  seg: number;
  /** Per point source ("x,y"): how often it feeds something, and where routes turn off it.
   *  A dot is drawn only where a source really branches. */
  abzweige: Map<string, { uses: number; turns: Pt[] }>;
}

/** Where a conductor comes from: a busbar row, or a point (an output terminal). */
type Quelle = { bus: true; y: number } | { bus: false; p: Pt };

type Quellen = Partial<Record<VerteilerLeiter, Quelle>>;

const isPhase = (l: VerteilerLeiter): l is Phase => l === "L1" || l === "L2" || l === "L3";

/** Map a terminal's pole in the symbol to the conductor it carries in this element. */
// ── Single-line drawing (einpolig, DIN 18015-1 Bild C.2) ────────────────────────────────
// One line per busbar and circuit; how many conductors it stands for is drawn as oblique
// strokes. Drawn on the same machinery as allpolig, with every phase on the pseudo
// conductor "L1" and no separate N or PE.

/** The representation of the running layout; set by layoutVerteiler, synchronous only. */
let ein = false;

/** A role's Schaltzeichen in the running representation, allpolig where there is no
 *  single-line form (contacts, coils — they are single-pole anyway). */
function sz(rolle: string): { z: Schaltzeichen; d: "allpolig" | "einpolig" } {
  const d = ein && hatSchaltzeichen(rolle, "einpolig") ? "einpolig" : "allpolig";
  return { z: schaltzeichen(rolle, d), d };
}

/** n oblique strokes across a line: the number of conductors it stands for. */
function schraegstriche(ctx: Ctx, x: number, y: number, n: number, senkrecht: boolean) {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.9;
    if (senkrecht) ctx.band.striche.push({ x1: x - 1, y1: y + o + 0.6, x2: x + 1, y2: y + o - 0.6, durchgezogen: true });
    else ctx.band.striche.push({ x1: x + o - 0.6, y1: y + 1, x2: x + o + 0.6, y2: y - 1, durchgezogen: true });
  }
}

/** "L1–L3/N v. Q1": what a single-line busbar carries, after the potential it comes from. */
function einName(pot: Potentiale, real: VerteilerLeiter[]): string {
  const phases = real.filter(isPhase);
  const label = (phases.length === 3 ? "L1–L3" : phases.join(",")) + (real.includes("N") ? "/N" : "");
  return label + (pot[phases[0] ?? "L1"] ?? "").replace(/^L\d/, "");
}

function leiterFuer(page: VerteilerPage, e: VerteilerElement, ph: Map<string, Phase>, pole: string): VerteilerLeiter | undefined {
  if (ein) return pole === "PE" ? "PE" : pole === "N" ? undefined : "L1";
  if (pole === "N" || pole === "PE") return pole;
  if (pole === "L") return geschalteteLeiter(page, e, ph).find(isPhase);
  if (pole === "L1" || pole === "L2" || pole === "L3") {
    const phases = geschalteteLeiter(page, e, ph).filter(isPhase);
    return phases[Number(pole[1]) - 1];
  }
  return undefined;
}


// ── Text ──────────────────────────────────────────────────────────────────────────────

function wrap(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + word).length > maxChars) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}

export function kennwerteText(e: VerteilerElement): string {
  const k = e.kennwerte;
  const a = k.nennstromA !== undefined ? `${k.nennstromA}A` : "";
  if (e.art === "ls" || e.art === "fils") {
    const base = `${k.charakteristik ?? ""}${k.nennstromA ?? ""}`;
    return [base, e.art === "fils" && k.differenzstromMa ? `${k.differenzstromMa}mA` : "", k.text].filter(Boolean).join(", ");
  }
  if (e.art === "fi") return [a, k.differenzstromMa ? `${k.differenzstromMa}mA` : "", k.fiTyp ? `Typ ${k.fiTyp}` : "", k.text].filter(Boolean).join(", ");
  return [a, k.text].filter(Boolean).join(", ");
}

function leitungText(a: VerteilerAbgang): string[] {
  const l = a.leitung;
  if (!l) return [];
  const q = l.querschnittMm2 !== undefined ? String(l.querschnittMm2).replace(".", ",") : "";
  return [l.typ ?? "", l.adern && q ? `${l.adern}x${q}mm²` : ""].filter(Boolean);
}

// ── Measuring ─────────────────────────────────────────────────────────────────────────
// Every node is placed by an anchor x: the first phase conductor of its input. `left` and
// `right` are its extent relative to that anchor.

interface Mass {
  left: number;
  right: number;
}

function anchorTerminal(z: Schaltzeichen): SchaltzeichenTerminal {
  const ins = anschluesse(z, "n");
  return ins.find((t) => t.pole !== "N" && t.pole !== "PE") ?? ins[0] ?? z.terminals[0];
}

function symbolMass(z: Schaltzeichen): Mass {
  const a = anchorTerminal(z);
  return { left: -(a.x * SCALE) - LABEL_W, right: (z.width - a.x) * SCALE };
}

function abgangMass(a: VerteilerAbgang): Mass {
  const boxes = Math.max(1, a.klemmen.length);
  return { left: -(BOX_W / 2 + KABEL_W + KABEL_TEXT_W), right: BOX_W / 2 + (boxes - 1) * BOX_W };
}

type Kind = { typ: "element"; e: VerteilerElement } | { typ: "abgang"; a: VerteilerAbgang } | { typ: "kanal"; e: VerteilerElement; nr: string; abgaenge: VerteilerAbgang[] };

function kinderVon(page: VerteilerPage, e: VerteilerElement): Kind[] {
  const out: Kind[] = kinder(page, e.id).map((k) => ({ typ: "element", e: k }) as Kind);
  if (e.art === "aktor" && e.kanaele?.length) for (const k of e.kanaele) out.push({ typ: "kanal", e, nr: k.nr, abgaenge: k.abgaenge });
  for (const a of e.abgaenge) out.push({ typ: "abgang", a });
  return out;
}

function kindMass(page: VerteilerPage, k: Kind): Mass {
  if (k.typ === "abgang") return abgangMass(k.a);
  if (k.typ === "kanal") return kanalMass(page, k.abgaenge);
  return elementMass(page, k.e);
}

/** Children side by side: the first under the anchor, each next right of the one before. */
function reiheMass(page: VerteilerPage, kids: Kind[], self: Mass, start = 0): Mass {
  if (!kids.length) return self;
  let left = 0;
  let right = 0;
  let anchor = start;
  kids.forEach((k, i) => {
    const m = kindMass(page, k);
    if (i === 0) left = start + m.left;
    else anchor = right + GAP - m.left;
    right = anchor + m.right;
  });
  return { left: Math.min(self.left, left), right: Math.max(self.right, right) };
}

function elementMass(page: VerteilerPage, e: VerteilerElement): Mass {
  const spec = regSpec(e);
  if (spec) {
    const kids = regKinder(e, spec);
    const right = regRechts(spec);
    return reiheMass(page, kids, { left: -LABEL_W, right: right + 1 }, regStart(kids, right));
  }
  const z = sz(rolleFuer(e)).z;
  const kids = kinderVon(page, e);
  return reiheMass(page, kids, symbolMass(z), ersterAnker(e, kids));
}

/** A channel: its contact and its cables, anchored on the contact's input. */
function kanalMass(page: VerteilerPage, abgaenge: VerteilerAbgang[]): Mass {
  return reiheMass(page, abgaenge.map((a) => ({ typ: "abgang", a }) as Kind), { left: -3, right: 6 });
}

/** Anchor offsets of the children of a row, relative to the element's anchor. `start` moves
 *  the first child right (see ersterAnker). */
function reiheAnker(page: VerteilerPage, kids: Kind[], start = 0): number[] {
  const out: number[] = [];
  let right = 0;
  kids.forEach((k, i) => {
    const m = kindMass(page, k);
    const anchor = i === 0 ? start : right + GAP - m.left;
    out.push(anchor);
    right = anchor + m.right;
  });
  return out;
}

/**
 * Where the first child of a multi-phase element goes. A cable with fewer phases than the
 * element (one lamp behind a 3-pole contactor) would put its N and PE terminals right under
 * the element's other phase conductors; like the Vorbild, its terminals then start to the
 * right of all of them and every phase comes across.
 */
function ersterAnker(e: VerteilerElement, kids: Kind[]): number {
  if (ein) return 0;
  const first = kids[0];
  if (!first || first.typ !== "abgang") return 0;
  const n = phasenZahl(e.pole);
  const phases = first.a.klemmen.filter((k) => isPhase(k.leiter)).length;
  if (n <= 1 || phases >= n) return 0;
  const z = sz(rolleFuer(e)).z;
  const a = anchorTerminal(z);
  const span = Math.max(...anschluesse(z, "s").map((t) => (t.x - a.x) * SCALE));
  return span + GAP - abgangMass(first.a).left;
}

// ── Drawing helpers ───────────────────────────────────────────────────────────────────

function line(ctx: Ctx, leiter: VerteilerLeiter, pts: Pt[], pfeil = false) {
  const clean = pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
  if (clean.length >= 2) ctx.band.leiter.push({ leiter, pts: clean, pfeil: pfeil || undefined });
}

function dot(ctx: Ctx, leiter: VerteilerLeiter, p: Pt) {
  ctx.band.punkte.push({ ...p, leiter });
}

/** Bring a conductor from its source to a terminal at `to`, entering from above. A busbar
 *  source gets a dot where the conductor leaves it. `viaY` is where a point source turns. */
function verbinde(ctx: Ctx, leiter: VerteilerLeiter, q: Quelle | undefined, to: Pt, viaY: number, pfeil = false) {
  if (!q) return;
  if (q.bus) {
    dot(ctx, leiter, { x: to.x, y: q.y });
    line(ctx, leiter, [{ x: to.x, y: q.y }, to], pfeil);
    return;
  }
  const from = q.p;
  const key = `${leiter}@${Math.round(from.x * 100)},${Math.round(from.y * 100)}`;
  const ab = ctx.abzweige.get(key) ?? { uses: 0, turns: [] };
  ab.uses++;
  ctx.abzweige.set(key, ab);
  if (Math.abs(from.x - to.x) < 0.01) {
    line(ctx, leiter, [from, to], pfeil);
    return;
  }
  line(ctx, leiter, [from, { x: from.x, y: viaY }, { x: to.x, y: viaY }, to], pfeil);
  ab.turns.push({ x: from.x, y: viaY });
  (ab as { leiter?: VerteilerLeiter }).leiter = leiter;
}

/** Dots at the turning points of sources that feed more than one thing. */
function abzweigPunkte(ctx: Ctx) {
  for (const [key, ab] of ctx.abzweige) {
    if (ab.uses < 2) continue;
    const leiter = key.slice(0, key.indexOf("@")) as VerteilerLeiter;
    const seen = new Set<string>();
    for (const t of ab.turns) {
      const k = `${Math.round(t.x * 100)},${Math.round(t.y * 100)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      dot(ctx, leiter, t);
    }
  }
}

function texteFuerElement(ctx: Ctx, e: VerteilerElement, symX: number, symY: number) {
  const off = ctx.page.layout.textVersatzMm?.[e.id] ?? { x: 0, y: 0 };
  const x = symX - 1 + off.x;
  let y = symY + 3 + off.y;
  ctx.band.texte.push({ x, y, text: ctx.kz.get(e.id) ?? "", size: TEXT_KZ, anchor: "end", bold: true, elementId: e.id });
  if (e.stufe && e.stufe !== "A") {
    // A Klärpunkt: what is only derived or still open stays visible (SPEC-verteilerplan.md).
    ctx.band.texte.push({ x: x + 1.5, y: y - 2.6, text: `[${e.stufe}]`, size: TEXT, anchor: "end", bold: true, elementId: e.id, klaerung: true });
  }
  y += TEXT_KZ * 1.1;
  // Single-line loses which phase a circuit is on; the text keeps it.
  const phase = ein && phasenZahl(e.pole) === 1 ? ctx.ph.get(e.id) : undefined;
  const werte = [kennwerteText(e), phase].filter(Boolean).join(" · ");
  if (werte) {
    ctx.band.texte.push({ x, y, text: werte, size: TEXT, anchor: "end", elementId: e.id });
    y += TEXT * 1.15;
  }
  // A device from the library names its model, as the Vorbild names "Shelly".
  const vorlage = e.templateId ? vorlageFn?.(e.templateId) : undefined;
  const modell = e.artikel || vorlage?.modelNumber || (vorlage ? vorlage.label : "");
  if (modell && modell !== e.bezeichnung) {
    ctx.band.texte.push({ x, y, text: modell, size: TEXT, anchor: "end", elementId: e.id });
    y += TEXT * 1.15;
  }
  for (const l of wrap(e.bezeichnung ?? "", 16)) {
    ctx.band.texte.push({ x, y, text: l, size: TEXT, anchor: "end", elementId: e.id });
    y += TEXT * 1.15;
  }
}

// ── Placing ───────────────────────────────────────────────────────────────────────────

/**
 * Which turning row a phase takes on its way from the element to its terminal, so that a
 * bundle fanning out to wider-spaced terminals never runs two conductors on one line: when
 * the bundle moves right, the rightmost conductor turns first (highest row); moving left,
 * the leftmost.
 */
function turnRow(phase: VerteilerLeiter, folge: VerteilerLeiter[], q: Quelle | undefined, to: Pt): number {
  const i = Math.max(0, folge.indexOf(phase));
  if (!q || q.bus) return i;
  return to.x > q.p.x ? folge.length - 1 - i : i;
}

/** Place an outgoing cable with its first phase box centred on `ax`. Returns the entry
 *  point of each terminal, keyed by box index. */
/** `einzeln`: a source per phase terminal of the cable in order (a blind's ▲ and ▼ into br
 *  and sw), the last one for any further; each turns on its own row. */
function setzeAbgang(ctx: Ctx, a: VerteilerAbgang, ax: number, quellen: Quellen, phasenFolge: VerteilerLeiter[], viaY: number, einzeln?: { q: Quelle; viaY: number }[]) {
  const left = ax - BOX_W / 2;
  const kabelX = left - KABEL_W;
  ctx.band.kaesten.push({ x: kabelX, y: KL_Y, w: KABEL_W, h: KABEL_H, abgangId: a.id });
  ctx.band.texte.push({ x: kabelX + KABEL_W / 2 + 0.6, y: KL_Y + KABEL_H - 1, text: a.ziel, size: TEXT, anchor: "start", rot: -90, abgangId: a.id });
  if (a.klemmleiste) ctx.band.texte.push({ x: kabelX - 0.8, y: KL_Y + 2.5, text: a.klemmleiste, size: TEXT, anchor: "end", abgangId: a.id });
  if (a.stufe && a.stufe !== "A") ctx.band.texte.push({ x: kabelX - 0.8, y: KL_Y - 1, text: `[${a.stufe}]`, size: TEXT, anchor: "end", bold: true, abgangId: a.id, klaerung: true });
  leitungText(a).forEach((t, i, all) =>
    ctx.band.texte.push({ x: kabelX - 0.8, y: KL_Y + KABEL_H - (all.length - 1 - i) * TEXT * 1.15 - 0.6, text: t, size: TEXT, anchor: "end", abgangId: a.id }),
  );
  a.klemmen.forEach((k, i) => {
    const bx = left + i * BOX_W;
    const cx = bx + BOX_W / 2;
    ctx.band.kaesten.push({ x: bx, y: KL_Y, w: BOX_W, h: BOX_H, abgangId: a.id });
    const label = k.leiter === "N" || k.leiter === "PE" ? (k.nr || k.leiter) : k.nr;
    if (label) ctx.band.texte.push({ x: cx + 0.65, y: KL_Y + BOX_H - 0.8, text: label, size: TEXT, anchor: "start", rot: -90, abgangId: a.id });
    if (k.farbe) ctx.band.texte.push({ x: cx + 0.65, y: KL_Y + BOX_H + 1, text: `${k.farbe}:`, size: TEXT * 0.85, anchor: "end", rot: -90, abgangId: a.id });
    const top = { x: cx, y: KL_Y };
    if (ein) {
      // Single-line: one conductor to the cable's first phase terminal, no N and PE lines.
      if (k.leiter === "N" || k.leiter === "PE" || a.klemmen.findIndex((x) => x.leiter !== "N" && x.leiter !== "PE") !== i) return;
      verbinde(ctx, "L1", einzeln?.[0]?.q ?? quellen.L1, top, einzeln?.[0]?.viaY ?? viaY, true);
      return;
    }
    if (k.leiter === "PE") {
      dot(ctx, "PE", { x: cx, y: PE_Y });
      line(ctx, "PE", [{ x: cx, y: PE_Y }, top]);
      return;
    }
    if (k.leiter === "N") {
      verbinde(ctx, "N", quellen.N, top, viaY + 2.5, true);
      return;
    }
    // A phase terminal: for a single-phase circuit every phase box carries the circuit's
    // phase (bridged br/sw/gr behind a Shelly); for a multi-phase one, L1/L2/L3 as written.
    const phase = phasenFolge.length === 1 ? phasenFolge[0] : (k.leiter as VerteilerLeiter);
    if (einzeln?.length) {
      const nr = a.klemmen.slice(0, i).filter((x) => x.leiter !== "N" && x.leiter !== "PE").length;
      const e = einzeln[Math.min(nr, einzeln.length - 1)];
      verbinde(ctx, phase, e.q, top, e.viaY, true);
      return;
    }
    const q = quellen[phase] ?? quellen[phasenFolge[0]];
    verbinde(ctx, phase, q, top, viaY + turnRow(phase, phasenFolge, q, top) * 2.5, true);
  });
}

/**
 * Place an element of a column with its first phase input at `ax`, inputs at `y`. Its
 * sources are the busbar rows or the outputs of the element above. Returns nothing; the
 * picture goes into ctx.band.
 */
function setzeElement(ctx: Ctx, e: VerteilerElement, ax: number, y: number, quellen: Quellen, mitKindern = true) {
  const spec = regSpec(e);
  if (spec) {
    setzeReg(ctx, e, spec, ax, y, quellen);
    return;
  }
  if (e.art === "aktor" && e.kanaele?.length) {
    setzeAktor(ctx, e, ax, y, quellen);
    return;
  }
  const z = sz(rolleFuer(e)).z;
  const a = anchorTerminal(z);
  const symX = ax - a.x * SCALE;
  const symY = y - a.y * SCALE;
  ctx.band.symbole.push({ elementId: e.id, rolle: rolleFuer(e), darstellung: sz(rolleFuer(e)).d, x: symX, y: symY });
  texteFuerElement(ctx, e, symX, symY);

  // Inputs.
  const outs: Quellen = { ...quellen };
  for (const t of z.terminals) {
    const l = leiterFuer(ctx.page, e, ctx.ph, t.pole);
    if (!l) continue;
    const p = { x: symX + t.x * SCALE, y: symY + t.y * SCALE };
    if (t.dir === "n") verbinde(ctx, l, quellen[l], p, y - 3);
  }
  // Outputs replace the sources of the conductors this element switches.
  let outY = y;
  for (const t of z.terminals) {
    if (t.dir !== "s") continue;
    const l = leiterFuer(ctx.page, e, ctx.ph, t.pole);
    if (!l) continue;
    const p = { x: symX + t.x * SCALE, y: symY + t.y * SCALE };
    outY = Math.max(outY, p.y);
    if (l === "PE") {
      if (ein) {
        // No PE busbar in single-line: the arrester goes to earth where it stands.
        const erde = schaltzeichen("erde", "einpolig");
        const t0 = erde.terminals[0];
        ctx.band.symbole.push({ elementId: e.id, rolle: "erde", darstellung: "einpolig", x: p.x - t0.x * SCALE, y: p.y + 2 - t0.y * SCALE });
        line(ctx, "L1", [p, { x: p.x, y: p.y + 2 }]);
        continue;
      }
      dot(ctx, "PE", { x: p.x, y: PE_Y });
      line(ctx, "PE", [p, { x: p.x, y: PE_Y }]);
      continue;
    }
    outs[l] = { bus: false, p };
    // Single-line: how many conductors leave a multi-pole element.
    const n = geschalteteLeiter(ctx.page, e, ctx.ph).length;
    if (ein && n > 1 && kinderVon(ctx.page, e).length) schraegstriche(ctx, p.x, p.y + 3, n, true);
  }

  if (!mitKindern) return;
  const phasenFolge = geschalteteLeiter(ctx.page, e, ctx.ph).filter(isPhase);
  const kids = kinderVon(ctx.page, e);
  const anker = reiheAnker(ctx.page, kids, ersterAnker(e, kids));
  const childY = outY + CHAIN_DY;
  kids.forEach((k, i) => {
    const kx = ax + anker[i];
    const viaY = outY + 3;
    if (k.typ === "abgang") setzeAbgang(ctx, k.a, kx, outs, phasenFolge, viaY);
    else if (k.typ === "element") setzeElement(ctx, k.e, kx, childY, outs);
    else setzeKanal(ctx, k.e, k.nr, k.abgaenge, kx, childY, outs, phasenFolge, i === 0 ? "kontakt-relais" : "kontakt-no");
  });
}

/** An Aktor with channels: one make contact per channel side by side, the first with its
 *  operating element, all joined by a dashed operating link as in the Vorbild (Shelly -K3.1),
 *  named once on the left. */
function setzeAktor(ctx: Ctx, e: VerteilerElement, ax: number, y: number, quellen: Quellen) {
  const phasenFolge = geschalteteLeiter(ctx.page, e, ctx.ph).filter(isPhase);
  const kids = kinderVon(ctx.page, e);
  const anker = reiheAnker(ctx.page, kids);
  kids.forEach((k, i) => {
    const kx = ax + anker[i];
    if (k.typ === "kanal") setzeKanal(ctx, e, k.nr, k.abgaenge, kx, y, quellen, phasenFolge, i === 0 ? "kontakt-relais" : "kontakt-no");
    else if (k.typ === "abgang") setzeAbgang(ctx, k.a, kx, quellen, phasenFolge, y + 18);
    else setzeElement(ctx, k.e, kx, y + 25, quellen);
  });
  const symbole = ctx.band.symbole.filter((s) => s.elementId === e.id && s.kanal !== undefined);
  if (!symbole.length) return;
  // The blade of a contact crosses y = 20 at 2.5 units left of its axis (erzeugen.mjs).
  const blade = (s: (typeof symbole)[number]) => {
    const z = schaltzeichen(s.rolle, s.darstellung);
    const a = anchorTerminal(z);
    return { x: s.x + (a.x - 2.5) * SCALE, y: s.y + 20 * SCALE };
  };
  if (symbole.length > 1) {
    const a = blade(symbole[0]);
    const b = blade(symbole[symbole.length - 1]);
    ctx.band.striche.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, elementId: e.id });
  }
  texteFuerElement(ctx, e, symbole[0].x, symbole[0].y);
}

/** One channel of an Aktor: a make contact fed from the Aktor's input, its cables below. */
function setzeKanal(ctx: Ctx, e: VerteilerElement, nr: string, abgaenge: VerteilerAbgang[], ax: number, y: number, quellen: Quellen, phasenFolge: VerteilerLeiter[], rolle: "kontakt-relais" | "kontakt-no") {
  const { z, d } = sz(rolle);
  const a = anchorTerminal(z);
  const symX = ax - a.x * SCALE;
  const symY = y - a.y * SCALE;
  ctx.band.symbole.push({ elementId: e.id, rolle, darstellung: d, x: symX, y: symY, kanal: nr });
  ctx.band.texte.push({ x: symX + z.width * SCALE + 0.5, y: symY + 2, text: nr, size: TEXT * 0.9, anchor: "start", elementId: e.id });
  const phase = ein ? "L1" : phasenFolge[0] ?? "L1";
  const inP = { x: ax, y };
  verbinde(ctx, phase, quellen[phase], inP, y - 4);
  const outT = anschluesse(z, "s")[0];
  const outP = { x: symX + outT.x * SCALE, y: symY + outT.y * SCALE };
  const outs: Quellen = { ...quellen, [phase]: { bus: false, p: outP } };
  const kids = abgaenge.map((ab) => ({ typ: "abgang", a: ab }) as Kind);
  const anker = reiheAnker(ctx.page, kids);
  abgaenge.forEach((ab, i) => setzeAbgang(ctx, ab, ax + anker[i], outs, [phase], outP.y + 3));
}

function busQuellen(rows: Partial<Record<VerteilerLeiter, number>>): Quellen {
  const q: Quellen = {};
  for (const [l, y] of Object.entries(rows)) q[l as VerteilerLeiter] = { bus: true, y: y! };
  return q;
}

function openSegments(ctx: Ctx, leiter: VerteilerLeiter[], pot: Potentiale, xs: Partial<Record<VerteilerLeiter, number>>, von?: Record<string, string>, real?: VerteilerLeiter[]): Record<string, LSchiene> {
  const segs: Record<string, LSchiene> = {};
  for (const l of leiter) {
    if (l === "PE") continue;
    const id = `s${++ctx.seg}`;
    const name = ein && real ? einName(pot, real) : pot[l];
    const s: LSchiene = { id, leiter: l, y: BUS_Y[l as keyof typeof BUS_Y], x1: xs[l] ?? ctx.x, x2: xs[l] ?? ctx.x, name, fortsetzungVon: von?.[l] };
    // The strokes stand right after the name the busbar carries at its start.
    if (ein && real) schraegstriche(ctx, s.x1 + 3 + name.length * TEXT * 0.52, s.y, real.length, false);
    ctx.band.schienen.push(s);
    segs[l] = s;
  }
  return segs;
}

/**
 * Lay out the children of `parentId` hanging from a busbar with these conductors. Groups
 * get their own busbar segment to the right; the parent's busbar resumes after them.
 */
function setzeBus(ctx: Ctx, parentId: string, leiter: VerteilerLeiter[], pot: Potentiale, segs: Record<string, LSchiene>, real: VerteilerLeiter[] = leiter) {
  const rows: Partial<Record<VerteilerLeiter, number>> = {};
  for (const l of leiter) if (l !== "PE") rows[l] = BUS_Y[l as keyof typeof BUS_Y];
  let current = segs;
  const children = kinder(ctx.page, parentId);
  children.forEach((c, i) => {
    ctx.x += ctx.page.layout.abstandVorMm?.[c.id] ?? 0;
    const m = isGruppe(ctx.page, c)
      ? symbolMass(sz(rolleFuer(c)).z)
      : elementMass(ctx.page, c);
    const ax = ctx.x - m.left;
    const x1 = ctx.x;
    setzeElement(ctx, c, ax, SYM_Y, busQuellen(rows), !isGruppe(ctx.page, c));
    // The busbar reaches at least across this column.
    for (const s of Object.values(current)) s.x2 = Math.max(s.x2, ax + m.right);
    if (!isGruppe(ctx.page, c)) {
      ctx.band.spalten.push({ elementId: c.id, x1, x2: ax + m.right });
      ctx.x = ax + m.right + GAP;
      return;
    }
    // ── A group: loop its outputs into a busbar segment of its own ──
    // Its column reaches over the loops, so a sheet is never cut through them.
    const spalte: LSpalte = { elementId: c.id, x1, x2: ax + m.right };
    ctx.band.spalten.push(spalte);
    const gLeiter = gruppenLeiter(ctx, c, leiter);
    const gReal = echteGruppenLeiter(ctx, c, real);
    const z = sz(rolleFuer(c)).z;
    const sym = ctx.band.symbole.filter((s) => s.elementId === c.id).at(-1)!;
    const outs = new Map<VerteilerLeiter, Pt>();
    for (const t of anschluesse(z, "s")) {
      const l = leiterFuer(ctx.page, c, ctx.ph, t.pole);
      if (l) outs.set(l, { x: sym.x + t.x * SCALE, y: sym.y + t.y * SCALE });
    }
    const bottom = Math.max(...[...outs.values()].map((p) => p.y), sym.y + z.height * SCALE);
    const segStart = ax + m.right + 6;
    const ups: Partial<Record<VerteilerLeiter, number>> = {};
    gLeiter.forEach((l, k) => {
      const upX = segStart + k * BUS_DY;
      ups[l] = upX;
      const loopY = bottom + 5 + k * BUS_DY;
      let from = outs.get(l);
      if (!from) {
        // Not switched by the group (the neutral behind a 3-pole fuse): tap the busbar.
        const tapX = ax + m.right - 1;
        dot(ctx, l, { x: tapX, y: rows[l]! });
        from = { x: tapX, y: rows[l]! };
      }
      line(ctx, l, [from, { x: from.x, y: loopY }, { x: upX, y: loopY }, { x: upX, y: BUS_Y[l as keyof typeof BUS_Y] }]);
    });
    spalte.x2 = segStart + gLeiter.length * BUS_DY;
    ctx.x = segStart + gLeiter.length * BUS_DY + GAP;
    const potG = ctx.pot.get(c.id)!;
    const gSegs = openSegments(ctx, gLeiter, potG, ups, undefined, gReal);
    setzeBus(ctx, c.id, gLeiter, potG, gSegs, gReal);
    // The parent's busbar resumes for the siblings still to come.
    if (i < children.length - 1) {
      // Room for the cross reference in front of the resumed busbar (blaetter.ts).
      ctx.x += 8;
      const von: Record<string, string> = {};
      for (const [l, s] of Object.entries(current)) von[l] = s.id;
      const xs: Partial<Record<VerteilerLeiter, number>> = {};
      for (const l of Object.keys(current)) xs[l as VerteilerLeiter] = ctx.x;
      current = openSegments(ctx, Object.keys(current) as VerteilerLeiter[], pot, xs, von, real);
    }
  });
}

/** The conductors behind a group: the phases it switches, and the neutral if the busbar
 *  it hangs from carries one. */
function gruppenLeiter(ctx: Ctx, g: VerteilerElement, parentLeiter: VerteilerLeiter[]): VerteilerLeiter[] {
  if (ein) return ["L1"];
  return echteGruppenLeiter(ctx, g, parentLeiter);
}

/** The conductors a group's busbar really carries — for the single-line name and strokes. */
function echteGruppenLeiter(ctx: Ctx, g: VerteilerElement, parentLeiter: VerteilerLeiter[]): VerteilerLeiter[] {
  const phases = geschalteteLeiter(ctx.page, g, ctx.ph).filter(isPhase);
  const out: VerteilerLeiter[] = [...phases];
  if (parentLeiter.includes("N")) out.push("N");
  return out;
}

// ── REG devices from the library (SPEC-verteilerplan.md, „REG-Geräte“) ─────────────────
// A device whose template carries a terminal layout is drawn as it looks: the front view from
// the manufacturer's CAD file (template `verteiler.ansicht`), no Schaltzeichen inside. The
// conductors end at its terminals where they are on the device — the phase at L or at a
// channel's input, N at N, a channel's cable from its output terminal, the bus at + and −.
// A conductor leaving a terminal on top turns on a row of its own above the device and runs
// right, past it, down to its terminal strip. A template without a front view gets a plain
// housing with its terminals in place order.

type VorlageFn = (id: string) => DeviceTemplate | undefined;
/** The template lookup of the running layout; set by layoutVerteiler, synchronous only. */
let vorlageFn: VorlageFn | undefined;

/** Sheet millimetres per millimetre of the device: a 6 TE actuator (108 × 91 mm) is drawn
 *  43 × 36 mm. */
export const ANSICHT_M = 0.4;
/** Terminal names are not drawn smaller than this on the sheet. */
export const ANSICHT_KLEMME_MIN = 1.3;
const ZEILE = 1.2;
/** The device starts right of its column's phase line, so N from the busbar passes it. */
const REG_DX = 2.5;

function regSpec(e: VerteilerElement): VerteilerGeraetSpec | undefined {
  // Only devices in a column: a group (FI, fuse …) keeps its Schaltzeichen and its busbar.
  if (!REG_ARTEN.has(e.art)) return undefined;
  const spec = e.templateId ? vorlageFn?.(e.templateId)?.verteiler : undefined;
  return spec && spec.klemmen.length ? spec : undefined;
}

/** A plain housing for a template without a front view: TE wide, terminals in place order
 *  on top and underneath, each in its cell, named. */
export function einfacheAnsicht(spec: VerteilerGeraetSpec): { ansicht: GeraeteAnsicht; x: Map<VerteilerGeraetKlemme, number> } {
  const w = Math.max(1, spec.teBreite) * 18;
  const h = 90;
  const linien: number[][] = [[0, 0, w, 0, w, h, 0, h, 0, 0], [0, 12, w, 12], [0, h - 12, w, h - 12]];
  const texte: GeraeteAnsicht["texte"] = [];
  const x = new Map<VerteilerGeraetKlemme, number>();
  for (const seite of ["oben", "unten"] as const) {
    const ks = spec.klemmen.filter((k) => k.seite === seite);
    const plaetze = Math.max(1, ...ks.map((k) => k.pos));
    const zelle = Math.min(7.6, (w - 4) / plaetze);
    const y0 = seite === "oben" ? 0 : h - 12;
    for (const k of ks) {
      const x1 = 2 + (k.pos - 1) * zelle;
      linien.push([x1, y0 + 1, x1 + zelle, y0 + 1, x1 + zelle, y0 + 11, x1, y0 + 11, x1, y0 + 1]);
      texte.push({ x: x1 + zelle / 2 + 1, y: y0 + 10, s: 2.5, t: k.name, r: -90, klemme: true });
      x.set(k, x1 + zelle / 2);
    }
  }
  return { ansicht: { w, h, linien, flaechen: [], texte }, x };
}

interface RegBild {
  ansicht: GeraeteAnsicht;
  /** A terminal's x on the view, mm of the device. */
  xVon: (k: VerteilerGeraetKlemme) => number;
}

function regBild(spec: VerteilerGeraetSpec): RegBild {
  if (spec.ansicht && spec.klemmen.every((k) => k.x !== undefined)) return { ansicht: spec.ansicht, xVon: (k) => k.x! };
  const einfach = einfacheAnsicht(spec);
  // A front view with some terminals unplaced still draws; those sit where the plain one has them.
  return { ansicht: spec.ansicht ?? einfach.ansicht, xVon: (k) => k.x ?? einfach.x.get(k) ?? 0 };
}

/** The channels in their order, each with its output terminal(s). */
function regKanaele(spec: VerteilerGeraetSpec): { nr: string; ausgaenge: VerteilerGeraetKlemme[] }[] {
  const nrs = spec.kanaele?.map((k) => k.nr) ?? [...new Set(spec.klemmen.map((k) => k.kanal).filter((v): v is string => !!v))];
  return nrs.map((nr) => ({ nr, ausgaenge: spec.klemmen.filter((k) => k.kanal === nr && (k.funktion === "kanal-aus" || k.funktion === "eingang")) }));
}

/** The cables of a REG device, in channel order, then its own. */
function regKinder(e: VerteilerElement, spec: VerteilerGeraetSpec): Kind[] {
  const out: Kind[] = [];
  for (const s of regKanaele(spec)) {
    const k = e.kanaele?.find((x) => x.nr === s.nr);
    for (const a of k?.abgaenge ?? []) out.push({ typ: "abgang", a });
  }
  for (const a of e.abgaenge) out.push({ typ: "abgang", a });
  return out;
}

/** The cables start right of the device, so none of their lines runs through it. */
function regStart(kids: Kind[], deviceRight: number): number {
  const first = kids[0];
  return first && first.typ === "abgang" ? deviceRight + GAP + 2 - abgangMass(first.a).left : 0;
}

/** The device's right edge relative to its anchor, the lane for a PE from a top terminal
 *  included. */
function regRechts(spec: VerteilerGeraetSpec): number {
  return REG_DX + regBild(spec).ansicht.w * ANSICHT_M + 1.5;
}

const KNX_STUB = "#2e7d32";

function setzeReg(ctx: Ctx, e: VerteilerElement, spec: VerteilerGeraetSpec, ax: number, y: number, quellen: Quellen) {
  const bild = regBild(spec);
  const { ansicht } = bild;
  const x0 = ax + REG_DX;
  const w = ansicht.w * ANSICHT_M;
  const h = ansicht.h * ANSICHT_M;
  const kanaele = regKanaele(spec);
  const phase: VerteilerLeiter = ein ? "L1" : geschalteteLeiter(ctx.page, e, ctx.ph).find(isPhase) ?? "L1";
  const kxOf = (k: VerteilerGeraetKlemme) => x0 + bild.xVon(k) * ANSICHT_M;

  // The output terminals that carry a cable, each with a turning row of its own: above the
  // device for one on top, underneath for one at the bottom.
  const benutzt: VerteilerGeraetKlemme[] = [];
  for (const s of kanaele) {
    const abg = e.kanaele?.find((x) => x.nr === s.nr)?.abgaenge ?? [];
    if (!abg.length) continue;
    const phasen = Math.max(...abg.map((a) => a.klemmen.filter((k) => k.leiter !== "N" && k.leiter !== "PE").length));
    benutzt.push(...s.ausgaenge.slice(0, Math.max(1, phasen)));
  }
  const obenAus = benutzt.filter((k) => k.seite === "oben");
  const untenAus = benutzt.filter((k) => k.seite !== "oben");
  // Rows underneath start below the bus stub and its "KNX".
  const unterBus = spec.klemmen.some((k) => k.seite !== "oben" && (k.funktion === "bus+" || k.funktion === "bus-")) ? 6 : 2;
  // Supply terminals underneath (JAL-0410.02 takes L and N for its electronics there).
  const untenVers = spec.klemmen.filter((k) => k.seite !== "oben" && (k.funktion === "L" || k.funktion === "kanal-ein" || (k.funktion === "N" && !ein)));
  const pePlatz = spec.klemmen.some((k) => k.seite === "oben" && k.funktion === "PE") ? 1 : 0;
  // Feed rows first (phase, N), then one row per output going up, then the device.
  const top = y + 4 + (obenAus.length + pePlatz) * ZEILE;
  const bottom = top + h;
  ctx.band.ansichten.push({ elementId: e.id, x: x0, y: top, m: ANSICHT_M, ansicht });
  texteFuerElement(ctx, e, ax - 1.5, top);

  // Supply underneath: down left of the device, along a row below it, up into the terminal.
  // From a busbar on a lane of its own (N beside the column's phase line), so nothing runs
  // through the device.
  untenVers.forEach((k, i) => {
    const leiter: VerteilerLeiter = k.funktion === "N" ? "N" : phase;
    const q = quellen[leiter];
    if (!q) return;
    const p = { x: kxOf(k), y: bottom };
    const row = bottom + unterBus + (untenAus.length + i) * ZEILE;
    if (!q.bus) {
      verbinde(ctx, leiter, q, p, row);
      return;
    }
    const lane = leiter === "N" ? ax + REG_DX / 2 : ax;
    dot(ctx, leiter, { x: lane, y: q.y });
    line(ctx, leiter, [{ x: lane, y: q.y }, { x: lane, y: row }, { x: p.x, y: row }, p]);
  });
  // Supply on top: phase into L and every channel input, N into N, PE across to the right.
  let peRow = 0;
  for (const k of spec.klemmen) {
    const p = { x: kxOf(k), y: k.seite === "oben" ? top : bottom };
    if (k.seite !== "oben") continue;
    if (k.funktion === "L" || k.funktion === "kanal-ein") verbinde(ctx, phase, quellen[phase], p, y + 1, true);
    else if (k.funktion === "N" && !ein) verbinde(ctx, "N", quellen.N, p, y + 2.5, true);
    else if (k.funktion === "PE" && !ein) {
      const row = top - 1 - obenAus.length * ZEILE - peRow * ZEILE;
      const lane = x0 + w + 1;
      line(ctx, "PE", [p, { x: p.x, y: row }, { x: lane, y: row }, { x: lane, y: PE_Y }]);
      dot(ctx, "PE", { x: lane, y: PE_Y });
      peRow++;
    }
  }
  // The bus underneath, marked KNX.
  let knx = false;
  for (const k of spec.klemmen) {
    if (k.funktion !== "bus+" && k.funktion !== "bus-") continue;
    const x = kxOf(k);
    const yy = k.seite === "oben" ? top : bottom;
    const dy = k.seite === "oben" ? -2.5 : 2.5;
    ctx.band.striche.push({ x1: x, y1: yy, x2: x, y2: yy + dy, durchgezogen: true, elementId: e.id, farbe: KNX_STUB });
    if (!knx) ctx.band.texte.push({ x: x + 1, y: yy + dy + (dy > 0 ? 2 : -0.6), text: "KNX", size: 1.5, anchor: "start", elementId: e.id });
    knx = true;
  }

  // Cables: each channel's from its output terminal, on a turning row of its own — above the
  // device for a terminal on top, underneath for one at the bottom.
  const kids = regKinder(e, spec);
  const anker = reiheAnker(ctx.page, kids, regStart(kids, regRechts(spec)));
  const reihe = (k: VerteilerGeraetKlemme) =>
    k.seite === "oben" ? top - 1 - obenAus.indexOf(k) * ZEILE : bottom + unterBus + untenAus.indexOf(k) * ZEILE;
  let n = 0;
  for (const s of kanaele) {
    const k = e.kanaele?.find((x) => x.nr === s.nr);
    const quellenAus = s.ausgaenge
      .filter((x) => benutzt.includes(x))
      .map((x) => ({ q: { bus: false, p: { x: kxOf(x), y: x.seite === "oben" ? top : bottom } } as Quelle, viaY: reihe(x) }));
    for (const a of k?.abgaenge ?? []) {
      setzeAbgang(ctx, a, ax + anker[n], quellen, [phase], bottom + unterBus + 1, quellenAus.length ? quellenAus : undefined);
      n++;
    }
  }
  for (const a of e.abgaenge) {
    setzeAbgang(ctx, a, ax + anker[n], quellen, [phase], bottom + unterBus + 1 + (untenAus.length + untenVers.length) * ZEILE);
    n++;
  }
}

// ── KNX ───────────────────────────────────────────────────────────────────────────────

const KNX_GRUEN = "#2e7d32";

/** A KNX line after the groups: the bus as a green line, its devices hanging from it with
 *  Kennzeichen, name and physical address. */
function setzeKnxLinie(ctx: Ctx, linie: VerteilerPage["knxLinien"][number]) {
  const x1 = ctx.x + 4;
  const geraetW = 20;
  const width = Math.max(40, linie.geraete.length * (geraetW + 4) + 8);
  const busY = 60;
  ctx.band.texte.push({ x: x1, y: busY - 4, text: `KNX-Linie ${linie.adresse}`.trim(), size: TEXT_KZ, anchor: "start", bold: true, elementId: linie.id });
  ctx.band.striche.push({ x1, y1: busY, x2: x1 + width, y2: busY, durchgezogen: true, farbe: KNX_GRUEN, breite: 0.5, elementId: linie.id });
  linie.geraete.forEach((g, i) => {
    const gx = x1 + 6 + i * (geraetW + 4);
    const cx = gx + geraetW / 2;
    ctx.band.striche.push({ x1: cx, y1: busY, x2: cx, y2: busY + 8, durchgezogen: true, farbe: KNX_GRUEN, breite: 0.5, elementId: linie.id });
    ctx.band.punkte.push({ x: cx, y: busY, leiter: "PE" });
    ctx.band.kaesten.push({ x: gx, y: busY + 8, w: geraetW, h: 16, elementId: linie.id, leer: true });
    const art = { netzteil: "Spannungsversorgung", "ip-router": "IP-Router", linienkoppler: "Linienkoppler", sonstiges: "" }[g.art];
    const lines = [g.kennzeichen ?? "", ...wrap(g.bezeichnung || art, 12), g.pa ? `PA ${g.pa}` : ""].filter(Boolean);
    lines.forEach((t, j) => ctx.band.texte.push({ x: cx, y: busY + 12 + j * 2.3, text: t, size: j === 0 && g.kennzeichen ? TEXT_KZ * 0.9 : TEXT * 0.95, anchor: "middle", bold: j === 0 && !!g.kennzeichen, elementId: linie.id }));
  });
  ctx.band.spalten.push({ elementId: linie.id, x1: ctx.x, x2: x1 + width });
  ctx.x = x1 + width + GAP;
}

// ── The whole band ────────────────────────────────────────────────────────────────────

export interface LayoutOptionen {
  /** Looks up a device template (REG devices with a terminal layout). Without it, every
   *  element is drawn with its Schaltzeichen. */
  vorlage?: (id: string) => DeviceTemplate | undefined;
}

export function layoutVerteiler(page: VerteilerPage, opts: LayoutOptionen = {}): VerteilerBand {
  vorlageFn = opts.vorlage;
  ein = page.darstellung === "einpolig";
  try {
    return layoutBand(page);
  } finally {
    vorlageFn = undefined;
    ein = false;
  }
}

function layoutBand(page: VerteilerPage): VerteilerBand {
  const ctx: Ctx = {
    page,
    kz: deriveKennzeichen(page),
    ph: derivePhasen(page),
    pot: derivePotentiale(page),
    band: { breite: 0, hoehe: 210, symbole: [], leiter: [], schienen: [], punkte: [], texte: [], kaesten: [], striche: [], ansichten: [], spalten: [] },
    x: X0,
    seg: 0,
    abzweige: new Map(),
  };
  const einphasig = page.einspeisung.leiter === "L1NPE";
  const realMain: VerteilerLeiter[] = einphasig ? ["L1", "N"] : ["L1", "L2", "L3", "N"];
  const mainLeiter: VerteilerLeiter[] = ein ? ["L1"] : realMain;

  // The supply, bottom left: arrows, the cable, conductors up to the busbars.
  const xs: Partial<Record<VerteilerLeiter, number>> = {};
  if (ein) {
    // One line with a stroke per conductor, PE included, and their names under the arrow.
    const x = X0;
    xs.L1 = x;
    const z = schaltzeichen("einspeisung-pfeil", "einpolig");
    const t = z.terminals[0];
    ctx.band.symbole.push({ elementId: EINSPEISUNG, rolle: "einspeisung-pfeil", darstellung: "einpolig", x: x - t.x * SCALE, y: EINSP_Y - t.y * SCALE });
    ctx.band.texte.push({ x, y: EINSP_Y + 4.5, text: [...realMain, "PE"].join(" "), size: TEXT, anchor: "middle", elementId: EINSPEISUNG });
    line(ctx, "L1", [{ x, y: EINSP_Y }, { x, y: BUS_Y.L1 }]);
    schraegstriche(ctx, x, EINSP_Y - 12, realMain.length + 1, true);
  }
  (ein ? [] : [...mainLeiter, "PE" as const]).forEach((l, i) => {
    const x = X0 + i * BUS_DY;
    xs[l] = x;
    const z = schaltzeichen("einspeisung-pfeil", "allpolig");
    const t = z.terminals[0];
    ctx.band.symbole.push({ elementId: EINSPEISUNG, rolle: "einspeisung-pfeil", darstellung: "allpolig", x: x - t.x * SCALE, y: EINSP_Y - t.y * SCALE });
    ctx.band.texte.push({ x, y: EINSP_Y + 4.5, text: l, size: TEXT, anchor: "middle", elementId: EINSPEISUNG });
    const topY = l === "PE" ? PE_Y : BUS_Y[l as keyof typeof BUS_Y];
    line(ctx, l, [{ x, y: EINSP_Y }, { x, y: topY }]);
  });
  const zl = page.einspeisung.zuleitung;
  if (zl) {
    const midX = X0 + (mainLeiter.length * BUS_DY) / 2;
    const q = zl.querschnittMm2 !== undefined ? String(zl.querschnittMm2).replace(".", ",") : "";
    ctx.band.texte.push({ x: midX, y: EINSP_Y + 9, text: zl.typ ?? "", size: TEXT, anchor: "middle", elementId: EINSPEISUNG });
    if (zl.adern && q) ctx.band.texte.push({ x: midX, y: EINSP_Y + 11.2, text: `${zl.adern}x${q}mm²`, size: TEXT, anchor: "middle", elementId: EINSPEISUNG });
  }
  ctx.x = X0 + (mainLeiter.length + 1) * BUS_DY + GAP;
  const root: Potentiale = { L1: "L1", L2: "L2", L3: "L3", N: "N", PE: "PE" };
  const segs = openSegments(ctx, mainLeiter, root, xs, undefined, realMain);
  setzeBus(ctx, EINSPEISUNG, mainLeiter, root, segs, realMain);

  for (const linie of page.knxLinien) setzeKnxLinie(ctx, linie);
  abzweigPunkte(ctx);
  const end = ctx.x + 4;
  if (!ein) ctx.band.schienen.push({ id: `s${++ctx.seg}`, leiter: "PE", y: PE_Y, x1: xs.PE!, x2: end, name: "PE" });
  ctx.band.breite = end + 4;
  return ctx.band;
}
