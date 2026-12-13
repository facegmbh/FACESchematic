/**
 * Riser points (SPEC-geschoss-uebergaenge.md): where cables change storey. A point stands on
 * several plans under one id; this module works out the storeys, their heights, and where a
 * new point belongs on the neighbouring plans. Store-free and free of the cable module, which
 * builds the climb of a cable on top of it.
 */
import type { FloorplanPage, FloorplanSteigepunkt, KabelEinstellungen, SchematicPage } from "./types";
import { DEFAULT_KABEL_EINSTELLUNGEN } from "./types";

type Vec2 = { x: number; y: number };

const grundrisse = (pages: SchematicPage[]) => pages.filter((p): p is FloorplanPage => p.type === "floorplan" && !(p as FloorplanPage).simulationOf);

// ── Storeys ───────────────────────────────────────────────────────────────────────────

/** The storey a plan's name says: "EG" → 0, "1. OG" → 1, "OG 2" → 2, "UG" → −1, "2. UG" → −2. */
export function geschossAusName(label: string): number | undefined {
  const s = label.toLowerCase();
  const nr = (re: RegExp) => {
    const m = s.match(re);
    return m ? Number(m[1] ?? m[2] ?? 1) || 1 : undefined;
  };
  if (/\beg\b|erdgeschoss|ground floor/.test(s)) return 0;
  const og = nr(/(?:(\d+)\.?\s*)?(?<![a-zäöü])(?:og\b|obergeschoss)(?:\s*(\d+))?/);
  if (og !== undefined) return og;
  const ug = nr(/(?:(\d+)\.?\s*)?(?<![a-zäöü])(?:ug\b|untergeschoss|keller|basement)(?:\s*(\d+))?/);
  if (ug !== undefined) return -ug;
  return undefined;
}

/** "EG", "1. OG", "UG", "2. UG". */
export function geschossName(g: number): string {
  if (g === 0) return "EG";
  if (g > 0) return `${g}. OG`;
  return g === -1 ? "UG" : `${-g}. UG`;
}

const decke = (e?: Partial<KabelEinstellungen>) => e?.deckeM ?? DEFAULT_KABEL_EINSTELLUNGEN.deckeM ?? 0.3;

/** Room height plus slab of a storey, from the first plan of it that has a room height. */
export function geschossHoeheM(pages: SchematicPage[], geschoss: number, e?: Partial<KabelEinstellungen>): number | undefined {
  const raum = grundrisse(pages).find((p) => p.geschoss === geschoss && p.deckenhoeheM !== undefined)?.deckenhoeheM;
  return raum === undefined ? undefined : raum + decke(e);
}

/** Level of a storey's floor above the ground floor's, metres; `fehlt` when a storey on the
 *  way has no plan with a room height — that storey then counts 0. */
export function bodenM(pages: SchematicPage[], geschoss: number, e?: Partial<KabelEinstellungen>): { m: number; fehlt: boolean } {
  let m = 0;
  let fehlt = false;
  const [von, bis, sign] = geschoss >= 0 ? [0, geschoss, 1] : [geschoss, 0, -1];
  for (let g = von; g < bis; g++) {
    const h = geschossHoeheM(pages, g, e);
    if (h === undefined) fehlt = true;
    else m += sign * h;
  }
  return { m: Math.round(m * 100) / 100, fehlt };
}

// ── Points over the plans ─────────────────────────────────────────────────────────────

export interface SteigepunktOrte {
  id: string;
  name: string;
  orte: { plan: FloorplanPage; punkt: FloorplanSteigepunkt }[];
}

/** Every riser point of the project with the plans it stands on, lowest storey first. */
export function alleSteigepunkte(pages: SchematicPage[]): SteigepunktOrte[] {
  const out = new Map<string, SteigepunktOrte>();
  for (const plan of grundrisse(pages)) {
    for (const punkt of plan.steigepunkte ?? []) {
      const s = out.get(punkt.id) ?? { id: punkt.id, name: punkt.name, orte: [] };
      s.orte.push({ plan, punkt });
      out.set(punkt.id, s);
    }
  }
  for (const s of out.values()) s.orte.sort((a, b) => (a.plan.geschoss ?? 0) - (b.plan.geschoss ?? 0));
  return [...out.values()];
}

/** "ST1", "ST2" …: one more than the highest number in use. */
export function naechsterName(pages: SchematicPage[]): string {
  let max = 0;
  for (const s of alleSteigepunkte(pages)) {
    const m = /^ST(\d+)$/i.exec(s.name.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `ST${max + 1}`;
}

/**
 * Where a point of `quelle` belongs on `ziel`. Two plans are aligned through a riser point
 * that is confirmed on both: the new point keeps its real distance to it, at each plan's own
 * scale. Without one it lands at the same sheet position and waits to be moved.
 */
export function nachbarOrt(quelle: FloorplanPage, pos: Vec2, ziel: FloorplanPage): { positionMm: Vec2; ausgerichtet: boolean } {
  for (const a of quelle.steigepunkte ?? []) {
    if (a.ausgerichtet === false) continue;
    const b = ziel.steigepunkte?.find((x) => x.id === a.id && x.ausgerichtet !== false);
    if (!b) continue;
    const f = quelle.scaleDenominator / ziel.scaleDenominator;
    const runden = (n: number) => Math.round(n * 100) / 100;
    return { positionMm: { x: runden(b.positionMm.x + (pos.x - a.positionMm.x) * f), y: runden(b.positionMm.y + (pos.y - a.positionMm.y) * f) }, ausgerichtet: true };
  }
  return { positionMm: { ...pos }, ausgerichtet: false };
}

/** The plans a point set on `quelle` reaches: those of the storeys from `von` to `bis`
 *  (default: one below and one above), the plan itself always. */
export function plaeneImBereich(pages: SchematicPage[], quelle: FloorplanPage, bereich?: { von: number; bis: number }): FloorplanPage[] {
  if (quelle.geschoss === undefined) return [quelle];
  const von = bereich?.von ?? quelle.geschoss - 1;
  const bis = bereich?.bis ?? quelle.geschoss + 1;
  return grundrisse(pages).filter((p) => p.id === quelle.id || (p.geschoss !== undefined && p.geschoss !== quelle.geschoss && p.geschoss >= von && p.geschoss <= bis));
}

/** A new riser point as it is written to each plan it reaches: plan id → the point there. */
export function steigepunktOrte(pages: SchematicPage[], quelle: FloorplanPage, pos: Vec2, id: string, name: string, bereich?: { von: number; bis: number }): Map<string, FloorplanSteigepunkt> {
  const out = new Map<string, FloorplanSteigepunkt>();
  for (const plan of plaeneImBereich(pages, quelle, bereich)) {
    if (plan.id === quelle.id) out.set(plan.id, { id, name, positionMm: { ...pos }, ausgerichtet: true });
    else out.set(plan.id, { id, name, ...nachbarOrt(quelle, pos, plan) });
  }
  return out;
}

/** The storeys a point reaches, as its plans say: lowest and highest. */
export function steigepunktBereich(s: SteigepunktOrte): { von: number; bis: number } | undefined {
  const g = s.orte.map((o) => o.plan.geschoss).filter((x): x is number => x !== undefined);
  return g.length ? { von: Math.min(...g), bis: Math.max(...g) } : undefined;
}
