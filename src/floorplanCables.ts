/**
 * Cables on the floor plan (SPEC-grundriss-kabel.md): a cable is drawn where it runs and
 * points at what it is elsewhere in the project — an outgoing cable of a Verteiler or a
 * connection of the schematic. Its length comes from the course on the sheet; number, type
 * and colour are read through the reference every time and never copied.
 *
 * Nothing here touches the store: the callers hand in the pages and what the schematic
 * knows about its connections (floorplanCableContext.ts builds that).
 */
import type {
  FloorplanCable, FloorplanPage, FloorplanSymbol, FloorplanTrasse, KabelBezug, KabelEinstellungen, KabelEnde,
  KabelVerlegung, SchematicPage, VerteilerPage,
} from "./types";
import { DEFAULT_KABEL_EINSTELLUNGEN } from "./types";
import { alleAbgaenge } from "./verteiler/model";
import { kabelnummern, leitungText } from "./verteiler/listen";
import { stromkreisIndex, stromkreisKey, stromkreisName } from "./verteiler/verbraucher";

export type Vec2 = { x: number; y: number };

/** Standard heights above the floor, metres. */
export const KANAL_HOEHE_M = 1.1;
export const BUEHNE_UNTER_DECKE_M = 0.3;
/** How close two points on the sheet count as the same spot, paper mm. */
export const KABEL_TOLERANZ_MM = 0.75;
/** Colour of a cable that points at nothing, and of power cables without a signal colour. */
export const KABEL_FARBE_OHNE = "#6b7280";
export const KABEL_FARBE_STARKSTROM = "#b91c1c";
export const TRASSE_FARBE = "#475569";
export const KABEL_STRICH_MM = 0.5;

export const VERLEGUNG_LABELS: Record<KabelVerlegung, string> = {
  decke: "Ceiling",
  wand: "Wall",
  boden: "Floor",
  kanal: "Duct",
  buehne: "Cable tray",
};

/** Line style per Verlegung, paper mm: ceiling solid, wall dashed, floor dotted, duct and
 *  tray as a double line (duct narrow, tray wide). */
export const KABEL_STRICH: Record<KabelVerlegung, { dashMm?: readonly number[]; doppeltMm?: number }> = {
  decke: {},
  wand: { dashMm: [2.4, 1.2] },
  boden: { dashMm: [0.5, 1.2] },
  kanal: { doppeltMm: 1.2 },
  buehne: { doppeltMm: 2.4 },
};

/** What the schematic knows about one connection, keyed by its edge id. */
export interface VerbindungInfo {
  /** Cable ID ("E012"). */
  nummer: string;
  typ: string;
  /** Signal colour, #rrggbb. */
  farbe: string;
  /** "Rack 1 · Switch · Port 3" */
  von: string;
  nach: string;
  vonNodeId?: string;
  nachNodeId?: string;
  /** Length typed on the connection, as written there. */
  laenge?: string;
  /** Fixed installation (not a patch lead). */
  feld?: boolean;
}

export interface KabelKontext {
  pages: SchematicPage[];
  einstellungen?: KabelEinstellungen;
  verbindungen?: Map<string, VerbindungInfo>;
  /** True for a symbol that stands for a board, rack or patch panel: an end there gets the
   *  fixed extra. Undefined uses the name of the symbol and of its layer. */
  istSchrank?: (symbol: FloorplanSymbol, page: FloorplanPage) => boolean;
}

const einst = (ctx: KabelKontext): KabelEinstellungen => ({ ...DEFAULT_KABEL_EINSTELLUNGEN, ...(ctx.einstellungen ?? {}) });
const grundrisse = (pages: SchematicPage[]) => pages.filter((p): p is FloorplanPage => p.type === "floorplan" && !p.simulationOf);
const runden = (m: number) => Math.round(m * 100) / 100;

/** "23,4 m" — one decimal, as it is ordered and pulled. */
export function meterText(m: number): string {
  return `${m.toFixed(1).replace(".", ",")} m`;
}

// ── Geometry ───────────────────────────────────────────────────────────────────────────

export function streckeMm(punkte: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 1; i < punkte.length; i++) sum += Math.hypot(punkte[i].x - punkte[i - 1].x, punkte[i].y - punkte[i - 1].y);
  return sum;
}

export interface LinienTreffer {
  punkt: Vec2;
  abstandMm: number;
  /** Index of the segment's first point. */
  segment: number;
  /** Distance along the line from its start to `punkt`, paper mm. */
  bisMm: number;
}

/** The point of a polyline nearest to `p`. Null for a line of fewer than two points. */
export function naechsterPunktAufLinie(punkte: readonly Vec2[], p: Vec2): LinienTreffer | null {
  let best: LinienTreffer | null = null;
  let bis = 0;
  for (let i = 0; i + 1 < punkte.length; i++) {
    const a = punkte[i];
    const b = punkte[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const punkt = { x: a.x + t * dx, y: a.y + t * dy };
    const abstandMm = Math.hypot(p.x - punkt.x, p.y - punkt.y);
    const len = Math.sqrt(len2);
    if (!best || abstandMm < best.abstandMm) best = { punkt, abstandMm, segment: i, bisMm: bis + t * len };
    bis += len;
  }
  return best;
}

const aufLinie = (punkte: readonly Vec2[], p: Vec2, tol = KABEL_TOLERANZ_MM) => (naechsterPunktAufLinie(punkte, p)?.abstandMm ?? Infinity) <= tol;

// ── Ducts and trays ────────────────────────────────────────────────────────────────────

export function trasseHoeheM(t: Pick<FloorplanTrasse, "art" | "hoeheM">, page: Pick<FloorplanPage, "deckenhoeheM">): number | undefined {
  if (t.hoeheM !== undefined) return t.hoeheM;
  if (t.art === "kanal") return KANAL_HOEHE_M;
  return page.deckenhoeheM !== undefined ? page.deckenhoeheM - BUEHNE_UNTER_DECKE_M : undefined;
}

export function trasseLaengeM(t: FloorplanTrasse, page: FloorplanPage): number {
  return runden((streckeMm(t.punkteMm) * page.scaleDenominator) / 1000);
}

/** A cable runs along a duct or tray when one of its segments lies on it with both ends. */
export function laeuftIn(cable: FloorplanCable, t: FloorplanTrasse): boolean {
  for (let i = 0; i + 1 < cable.punkteMm.length; i++) {
    if (aufLinie(t.punkteMm, cable.punkteMm[i]) && aufLinie(t.punkteMm, cable.punkteMm[i + 1])) return true;
  }
  return false;
}

export function kabelInTrasse(t: FloorplanTrasse, page: FloorplanPage): FloorplanCable[] {
  return (page.cables ?? []).filter((c) => laeuftIn(c, t));
}

// ── Length ─────────────────────────────────────────────────────────────────────────────

/** Mounting height of a symbol above the floor; a loudspeaker's own height counts. */
export function symbolHoeheM(s: FloorplanSymbol): number | undefined {
  return s.montagehoeheM ?? s.speaker?.mountHeightM;
}

/** Height above the floor the cable runs at; undefined when the room height is missing. */
export function laufHoeheM(cable: FloorplanCable, page: FloorplanPage, ctx: KabelKontext): number | undefined {
  const decke = page.deckenhoeheM;
  switch (cable.verlegung) {
    case "boden": return 0;
    case "decke": return decke;
    case "wand": return decke !== undefined ? decke - einst(ctx).zoneAbstandM : undefined;
    case "kanal":
    case "buehne": {
      if (cable.hoeheM !== undefined) return cable.hoeheM;
      const t = (page.trassen ?? []).find((x) => x.art === cable.verlegung && laeuftIn(cable, x));
      return trasseHoeheM(t ?? { art: cable.verlegung }, page);
    }
  }
}

const SCHRANK_NAME = /verteil|schrank|rack|patch|(^|[\s-])[uh]v\s*\d*\b/i;

function istSchrank(s: FloorplanSymbol, page: FloorplanPage, ctx: KabelKontext): boolean {
  if (ctx.istSchrank) return ctx.istSchrank(s, page);
  const gruppe = page.groups.find((g) => g.id === s.groupId)?.label ?? "";
  return SCHRANK_NAME.test(gruppe) || SCHRANK_NAME.test(s.label);
}

interface EndeMass { hoeheM: number; fehlt: boolean; schrank: boolean }

function endeMass(ende: KabelEnde | undefined, cable: FloorplanCable, page: FloorplanPage, ctx: KabelKontext): EndeMass {
  if (!ende) return { hoeheM: 0, fehlt: false, schrank: false };
  if (ende.art === "verweis") return { hoeheM: ende.hoeheM ?? 0, fehlt: false, schrank: true };
  const s = page.symbols.find((x) => x.id === ende.symbolId);
  if (!s) return { hoeheM: 0, fehlt: false, schrank: false };
  const lauf = laufHoeheM(cable, page, ctx);
  const montage = symbolHoeheM(s);
  const schrank = istSchrank(s, page, ctx);
  if (lauf === undefined || montage === undefined) return { hoeheM: 0, fehlt: true, schrank };
  return { hoeheM: Math.abs(lauf - montage), fehlt: false, schrank };
}

export interface KabelLaenge {
  /** Course on the sheet at the plan's scale. */
  streckeM: number;
  /** Vertical share of both ends. */
  hoeheM: number;
  /** Percentage, fixed extra per cabinet end and the extra by hand. */
  zuschlagM: number;
  gesamtM: number;
  /** A room or mounting height is missing: that end counts 0. */
  ohneHoehe: boolean;
}

/** `Länge = Strecke × Maßstab + Höhenanteil je Ende + Zuschlag`. */
export function kabelLaenge(cable: FloorplanCable, page: FloorplanPage, ctx: KabelKontext): KabelLaenge {
  const e = einst(ctx);
  const streckeM = (streckeMm(cable.punkteMm) * page.scaleDenominator) / 1000;
  const a = endeMass(cable.von, cable, page, ctx);
  const b = endeMass(cable.nach, cable, page, ctx);
  const hoeheM = a.hoeheM + b.hoeheM;
  const zuschlagM = ((streckeM + hoeheM) * e.zuschlagProzent) / 100
    + (Number(a.schrank) + Number(b.schrank)) * e.zuschlagEndeM
    + (cable.zuschlagM ?? 0);
  return {
    streckeM: runden(streckeM),
    hoeheM: runden(hoeheM),
    zuschlagM: runden(zuschlagM),
    gesamtM: runden(streckeM + hoeheM + zuschlagM),
    ohneHoehe: a.fehlt || b.fehlt,
  };
}

// ── Reference ──────────────────────────────────────────────────────────────────────────

export function bezugKey(b: KabelBezug): string {
  return b.art === "abgang" ? `abgang:${b.pageId}:${b.abgangId}` : `verbindung:${b.edgeId}`;
}

export const gleicherBezug = (a: KabelBezug | undefined, b: KabelBezug | undefined) => Boolean(a && b && bezugKey(a) === bezugKey(b));

export interface KabelAngaben {
  nummer: string;
  typ: string;
  farbe: string;
  /** The reference points at something that is gone. */
  tot: boolean;
  /** What it points at, for lists and the tooltip: "-1F3 · Küche" or "E012 · Switch → AP". */
  bezugText: string;
}

/** Cable numbers of every Verteiler, by reference key. Built once per call site. */
function abgangNummern(pages: SchematicPage[]): Map<string, { nummer: string; typ: string }> {
  const out = new Map<string, { nummer: string; typ: string }>();
  for (const p of pages) {
    if (p.type !== "verteiler") continue;
    const nr = kabelnummern(p as VerteilerPage);
    for (const { abgang } of alleAbgaenge(p as VerteilerPage)) {
      out.set(stromkreisKey({ pageId: p.id, abgangId: abgang.id }), { nummer: nr.get(abgang.id) ?? "", typ: leitungText(abgang) });
    }
  }
  return out;
}

/** Resolves many cables against the same project without walking every Verteiler each time. */
export function kabelAufloeser(ctx: KabelKontext): (cable: FloorplanCable) => KabelAngaben {
  let nummern: Map<string, { nummer: string; typ: string }> | null = null;
  let kreise: ReturnType<typeof stromkreisIndex> | null = null;
  return (cable) => {
    const b = cable.bezug;
    if (!b) return { nummer: cable.nummer ?? "", typ: cable.typ ?? "", farbe: KABEL_FARBE_OHNE, tot: false, bezugText: "" };
    if (b.art === "abgang") {
      nummern ??= abgangNummern(ctx.pages);
      kreise ??= stromkreisIndex(ctx.pages);
      const key = stromkreisKey(b);
      const n = nummern.get(key);
      const k = kreise.get(key);
      if (!n || !k) return { nummer: "", typ: "", farbe: KABEL_FARBE_OHNE, tot: true, bezugText: "" };
      return { nummer: n.nummer, typ: n.typ, farbe: KABEL_FARBE_STARKSTROM, tot: false, bezugText: `${k.verteiler.label} · ${stromkreisName(k)}` };
    }
    const v = ctx.verbindungen?.get(b.edgeId);
    if (!v) return { nummer: "", typ: "", farbe: KABEL_FARBE_OHNE, tot: true, bezugText: "" };
    return { nummer: v.nummer, typ: v.typ, farbe: v.farbe, tot: false, bezugText: `${v.nummer} · ${v.von} → ${v.nach}`.replace(/^ · /, "") };
  };
}

export const kabelAngaben = (cable: FloorplanCable, ctx: KabelKontext): KabelAngaben => kabelAufloeser(ctx)(cable);

/** Cables of the project whose reference is gone, per plan. */
export function toteBezuege(ctx: KabelKontext): { page: FloorplanPage; cable: FloorplanCable }[] {
  const lese = kabelAufloeser(ctx);
  return grundrisse(ctx.pages).flatMap((page) => (page.cables ?? []).filter((c) => lese(c).tot).map((cable) => ({ page, cable })));
}

/**
 * What a cable probably is, from its ends: the circuit of a symbol it ends on, and every
 * connection of the schematic between the devices of its two end symbols.
 */
export function bezugVorschlaege(cable: Pick<FloorplanCable, "von" | "nach">, page: FloorplanPage, ctx: KabelKontext): KabelBezug[] {
  const sym = (e?: KabelEnde) => (e?.art === "symbol" ? page.symbols.find((s) => s.id === e.symbolId) : undefined);
  const a = sym(cable.von);
  const b = sym(cable.nach);
  const out: KabelBezug[] = [];
  const seen = new Set<string>();
  const add = (x: KabelBezug) => { const k = bezugKey(x); if (!seen.has(k)) { seen.add(k); out.push(x); } };
  const kreise = stromkreisIndex(ctx.pages);
  for (const s of [b, a]) {
    if (s?.stromkreis && kreise.has(stromkreisKey(s.stromkreis))) add({ art: "abgang", ...s.stromkreis });
  }
  if (a?.deviceNodeId && b?.deviceNodeId && ctx.verbindungen) {
    for (const [edgeId, v] of ctx.verbindungen) {
      const hin = v.vonNodeId === a.deviceNodeId && v.nachNodeId === b.deviceNodeId;
      const her = v.vonNodeId === b.deviceNodeId && v.nachNodeId === a.deviceNodeId;
      if (hin || her) add({ art: "verbindung", edgeId });
    }
  }
  return out;
}

// ── Sum and longest way per reference ──────────────────────────────────────────────────

export interface BezugLaenge {
  /** Every cable on this reference added up — what is ordered. */
  summeM: number;
  /** From the start of the trunk to the farthest end — what the voltage drop is worked out on. */
  laengsterWegM: number;
  kabel: number;
  ohneHoehe: boolean;
}

/** The longest way through the cables of one reference on one plan: a cable that starts on
 *  another one branches off there, and its way begins at the start of that trunk. */
function laengsterWegAufPlan(cables: FloorplanCable[], page: FloorplanPage, ctx: KabelKontext): number {
  const e = einst(ctx);
  const scale = page.scaleDenominator / 1000;
  interface Anschluss { eltern: FloorplanCable; bisMm: number }
  const anschluss = new Map<string, Anschluss | null>();
  for (const c of cables) {
    let found: Anschluss | null = null;
    const start = c.punkteMm[0];
    if (start) {
      for (const d of cables) {
        if (d === c) continue;
        const hit = naechsterPunktAufLinie(d.punkteMm, start);
        if (hit && hit.abstandMm <= KABEL_TOLERANZ_MM) { found = { eltern: d, bisMm: hit.bisMm }; break; }
      }
    }
    anschluss.set(c.id, found);
  }
  /** Sheet distance from the start of the trunk to the start of `c`, and the trunk. */
  const bisStart = (c: FloorplanCable, seen: Set<string>): { mm: number; wurzel: FloorplanCable } => {
    const a = anschluss.get(c.id);
    if (!a || seen.has(c.id)) return { mm: 0, wurzel: c };
    seen.add(c.id);
    const up = bisStart(a.eltern, seen);
    return { mm: up.mm + a.bisMm, wurzel: up.wurzel };
  };
  let max = 0;
  for (const c of cables) {
    const { mm, wurzel } = bisStart(c, new Set());
    const anfang = endeMass(wurzel.von, wurzel, page, ctx);
    const ende = endeMass(c.nach, c, page, ctx);
    const basis = (mm + streckeMm(c.punkteMm)) * scale + anfang.hoeheM + ende.hoeheM;
    const hand = (c.zuschlagM ?? 0) + (wurzel !== c ? wurzel.zuschlagM ?? 0 : 0);
    const weg = basis * (1 + e.zuschlagProzent / 100) + (Number(anfang.schrank) + Number(ende.schrank)) * e.zuschlagEndeM + hand;
    if (weg > max) max = weg;
  }
  return max;
}

/**
 * Sum and longest way for every reference that has cables on a plan. Sections on several
 * plans (two storeys) add up in both figures: how they join is not drawn, and the longer
 * figure is the safe one for the voltage drop.
 */
export function laengenJeBezug(ctx: KabelKontext): Map<string, BezugLaenge> {
  const out = new Map<string, BezugLaenge>();
  for (const page of grundrisse(ctx.pages)) {
    const gruppen = new Map<string, FloorplanCable[]>();
    for (const c of page.cables ?? []) {
      if (!c.bezug || c.punkteMm.length < 2) continue;
      const key = bezugKey(c.bezug);
      gruppen.set(key, [...(gruppen.get(key) ?? []), c]);
    }
    for (const [key, cables] of gruppen) {
      const cur = out.get(key) ?? { summeM: 0, laengsterWegM: 0, kabel: 0, ohneHoehe: false };
      let ohne = cur.ohneHoehe;
      let summe = cur.summeM;
      for (const c of cables) {
        const l = kabelLaenge(c, page, ctx);
        summe += l.gesamtM;
        ohne ||= l.ohneHoehe;
      }
      out.set(key, {
        summeM: runden(summe),
        laengsterWegM: runden(cur.laengsterWegM + laengsterWegAufPlan(cables, page, ctx)),
        kabel: cur.kabel + cables.length,
        ohneHoehe: ohne,
      });
    }
  }
  return out;
}

/** Measured lengths of one Verteiler's outgoing cables, by Abgang id. */
export function abgangLaengen(page: VerteilerPage, ctx: KabelKontext): Map<string, BezugLaenge> {
  const alle = laengenJeBezug(ctx);
  const out = new Map<string, BezugLaenge>();
  for (const { abgang } of alleAbgaenge(page)) {
    const l = alle.get(bezugKey({ art: "abgang", pageId: page.id, abgangId: abgang.id }));
    if (l) out.set(abgang.id, l);
  }
  return out;
}

/** Measured length per schematic connection as the cable schedule writes lengths ("23.4 m"). */
export function verbindungLaengen(ctx: KabelKontext): Map<string, number> {
  const out = new Map<string, number>();
  for (const [key, l] of laengenJeBezug(ctx)) {
    if (key.startsWith("verbindung:")) out.set(key.slice("verbindung:".length), l.summeM);
  }
  return out;
}

/** The plans a reference has cables on, with those cables — for "show on the floor plan". */
export function kabelMitBezug(pages: SchematicPage[], bezug: KabelBezug): { page: FloorplanPage; ids: string[] }[] {
  const key = bezugKey(bezug);
  return grundrisse(pages)
    .map((page) => ({ page, ids: (page.cables ?? []).filter((c) => c.bezug && bezugKey(c.bezug) === key).map((c) => c.id) }))
    .filter((x) => x.ids.length > 0);
}

// ── Ends and snapping ──────────────────────────────────────────────────────────────────

export function endeText(ende: KabelEnde | undefined, page: FloorplanPage): string {
  if (!ende) return "";
  if (ende.art === "verweis") return ende.text;
  const s = page.symbols.find((x) => x.id === ende.symbolId);
  if (!s) return "";
  const gruppe = page.groups.find((g) => g.id === s.groupId)?.label ?? "";
  return [gruppe, s.label].filter(Boolean).join(" ");
}

export type KabelFang =
  | { art: "symbol"; punkt: Vec2; symbolId: string }
  | { art: "kabelende"; punkt: Vec2; cableId: string; ende: "anfang" | "ende" }
  | { art: "kabel"; punkt: Vec2; cableId: string }
  | { art: "trasse"; punkt: Vec2; trasseId: string };

/**
 * What a click of the cable tool catches, nearest first by kind: a symbol (its centre), the
 * end of a cable, a duct or tray, the course of a cable. Null lets the grid decide.
 */
export function kabelFang(page: FloorplanPage, p: Vec2, tolMm: number, symbolRadiusMm = page.symbolSizeMm / 2): KabelFang | null {
  let sym: { s: FloorplanSymbol; d: number } | null = null;
  for (const s of page.symbols) {
    const d = Math.hypot(s.positionMm.x - p.x, s.positionMm.y - p.y);
    if (d <= Math.max(tolMm, symbolRadiusMm) && (!sym || d < sym.d)) sym = { s, d };
  }
  if (sym) return { art: "symbol", punkt: { ...sym.s.positionMm }, symbolId: sym.s.id };
  for (const c of page.cables ?? []) {
    if (c.punkteMm.length < 2) continue;
    const a = c.punkteMm[0];
    const b = c.punkteMm[c.punkteMm.length - 1];
    if (Math.hypot(b.x - p.x, b.y - p.y) <= tolMm) return { art: "kabelende", punkt: { ...b }, cableId: c.id, ende: "ende" };
    if (Math.hypot(a.x - p.x, a.y - p.y) <= tolMm) return { art: "kabelende", punkt: { ...a }, cableId: c.id, ende: "anfang" };
  }
  let best: KabelFang | null = null;
  let bestD = tolMm;
  for (const t of page.trassen ?? []) {
    const hit = naechsterPunktAufLinie(t.punkteMm, p);
    if (hit && hit.abstandMm <= bestD) { best = { art: "trasse", punkt: hit.punkt, trasseId: t.id }; bestD = hit.abstandMm; }
  }
  if (best) return best;
  for (const c of page.cables ?? []) {
    const hit = naechsterPunktAufLinie(c.punkteMm, p);
    if (hit && hit.abstandMm <= bestD) { best = { art: "kabel", punkt: hit.punkt, cableId: c.id }; bestD = hit.abstandMm; }
  }
  return best;
}

/** The symbol a point of a cable sits on, as an end. */
export function symbolEnde(page: FloorplanPage, p: Vec2): KabelEnde | undefined {
  const s = page.symbols.find((x) => Math.hypot(x.positionMm.x - p.x, x.positionMm.y - p.y) <= KABEL_TOLERANZ_MM);
  return s ? { art: "symbol", symbolId: s.id } : undefined;
}

// ── Caption, list, legend ──────────────────────────────────────────────────────────────

/** Where the caption of a run sits: the middle of its longest segment, turned to read
 *  left to right. */
export function beschriftungsPlatz(punkte: readonly Vec2[]): { at: Vec2; angleDeg: number } | null {
  let best: { at: Vec2; angleDeg: number; len: number } | null = null;
  for (let i = 0; i + 1 < punkte.length; i++) {
    const a = punkte[i];
    const b = punkte[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0 || (best && len <= best.len)) continue;
    let angleDeg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (angleDeg > 90) angleDeg -= 180;
    if (angleDeg <= -90) angleDeg += 180;
    best = { at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angleDeg, len };
  }
  return best ? { at: best.at, angleDeg: best.angleDeg } : null;
}

export interface KabelZeile {
  id: string;
  nummer: string;
  typ: string;
  von: string;
  nach: string;
  verlegung: KabelVerlegung;
  laenge: KabelLaenge;
  bezug: string;
  tot: boolean;
  farbe: string;
}

/** The plan's cable list, in drawing order. */
export function kabelZeilen(page: FloorplanPage, ctx: KabelKontext): KabelZeile[] {
  const lese = kabelAufloeser(ctx);
  return (page.cables ?? []).filter((c) => c.punkteMm.length >= 2).map((c) => {
    const a = lese(c);
    return {
      id: c.id,
      nummer: a.nummer,
      typ: a.typ,
      von: endeText(c.von, page),
      nach: endeText(c.nach, page),
      verlegung: c.verlegung,
      laenge: kabelLaenge(c, page, ctx),
      bezug: a.bezugText,
      tot: a.tot,
      farbe: a.farbe,
    };
  });
}

const csvFeld = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** The plan's cable list as CSV for Excel (semicolon, decimal comma). */
export function kabelZeilenCsv(zeilen: KabelZeile[], t: (s: string) => string): string {
  const kopf = ["No.", "Type", "From", "To", "Laying", "Length (m)", "Reference"].map(t);
  const rows = zeilen.map((z) => [z.nummer, z.typ, z.von, z.nach, t(VERLEGUNG_LABELS[z.verlegung]), z.laenge.gesamtM.toFixed(1).replace(".", ","), z.bezug]);
  return [kopf, ...rows].map((r) => r.map(csvFeld).join(";")).join("\r\n");
}

export interface KabelLegende {
  /** Metres per cable type, extras included; "" collects cables without a type. */
  typen: { typ: string; meter: number; kabel: number }[];
  /** The ways of laying that occur on the plan, in the fixed order. */
  verlegungen: KabelVerlegung[];
  trassen: { art: FloorplanTrasse["art"]; meter: number; strecken: number }[];
}

export function kabelLegende(page: FloorplanPage, ctx: KabelKontext): KabelLegende {
  const zeilen = kabelZeilen(page, ctx);
  const typen = new Map<string, { meter: number; kabel: number }>();
  for (const z of zeilen) {
    const cur = typen.get(z.typ) ?? { meter: 0, kabel: 0 };
    typen.set(z.typ, { meter: cur.meter + z.laenge.gesamtM, kabel: cur.kabel + 1 });
  }
  const benutzt = new Set(zeilen.map((z) => z.verlegung));
  const trassen = (["kanal", "buehne"] as const)
    .map((art) => {
      const list = (page.trassen ?? []).filter((t) => t.art === art && t.punkteMm.length >= 2);
      return { art, meter: runden(list.reduce((s, t) => s + trasseLaengeM(t, page), 0)), strecken: list.length };
    })
    .filter((t) => t.strecken > 0);
  return {
    typen: [...typen].map(([typ, v]) => ({ typ, meter: runden(v.meter), kabel: v.kabel })).sort((a, b) => a.typ.localeCompare(b.typ, "de", { numeric: true })),
    verlegungen: (["decke", "wand", "boden", "kanal", "buehne"] as const).filter((v) => benutzt.has(v)),
    trassen,
  };
}

/** True when the plan has anything this module draws and the layer is on. */
export function kabelSichtbar(page: FloorplanPage): boolean {
  return !page.hideCables && ((page.cables?.length ?? 0) > 0 || (page.trassen?.length ?? 0) > 0);
}

/** "-W3 · NYM-J 3×1,5 · 23,4 m" — what stands along the cable. */
export function kabelBeschriftung(z: Pick<KabelZeile, "nummer" | "typ" | "laenge" | "tot">): string {
  if (z.tot) return "?";
  return [z.nummer, z.typ, z.laenge.gesamtM > 0 ? meterText(z.laenge.gesamtM) : ""].filter(Boolean).join(" · ");
}

/** Caption of a duct or tray: its name or kind, width, and how many cables lie in it. */
export function trasseBeschriftung(t: FloorplanTrasse, page: FloorplanPage, art: string, kabelWort: string): string {
  const n = kabelInTrasse(t, page).length;
  return [t.label?.trim() || art, t.breiteMm ? `${t.breiteMm} mm` : "", n > 0 ? `${n} ${kabelWort}` : ""].filter(Boolean).join(" · ");
}
