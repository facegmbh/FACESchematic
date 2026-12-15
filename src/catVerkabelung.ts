/**
 * Data cabling planned from the floor plan (SPEC-cat-verkabelung.md): data outlets are
 * symbols on a plan, each connector lies on a patch panel under a running number per panel.
 * Nothing is created in the schematic — the panel is a device there, the outlets live on
 * the plan only. Store-free; lengths come from the cables drawn to the outlets.
 */
import { raumAn, raumTitel } from "./raeume";
import type { DatenPort, FloorplanPage, FloorplanSymbol, SchematicPage } from "./types";

/** Cable type of a run until the project says otherwise. */
export const CAT_KABELTYP = "Cat.7 S/FTP";
/** Permanent link after EN 50173; with patch cords the channel may be 100 m. */
export const CAT_MAX_M = 90;

const grundrisse = (pages: SchematicPage[]) => pages.filter((p): p is FloorplanPage => p.type === "floorplan" && !(p as FloorplanPage).simulationOf);

// ── What is a data outlet ─────────────────────────────────────────────────────────────

const DATENDOSE = /daten|netzwerk|fernmelde|keystone|\blan\b|rj\s?-?45|\bcat\b|cat\.?\s?\d|\bdata\b|network/i;

/** Is a group of this name a group of data outlets? */
export function istDatendose(gruppe: string): boolean {
  return DATENDOSE.test(gruppe);
}

/** Connectors of an outlet as its group's name says: "Datendose 2-fach", "Doppeldose" → 2. */
export function portsAusName(gruppe: string): number {
  const fach = gruppe.match(/(\d)\s*[-–]?\s*(fach|x|port)/i);
  if (fach) return Math.max(1, Number(fach[1]));
  if (/dreifach|triple/i.test(gruppe)) return 3;
  if (/doppel|zweifach|double|duplex/i.test(gruppe)) return 2;
  return 1;
}

// ── Panels and what is taken ──────────────────────────────────────────────────────────

export interface Panel {
  id: string;
  label: string;
  /** How many numbers the panel has (its ports, front to rear counted once). */
  plaetze: number;
  /** Numbers already wired by hand in the schematic — never given to an outlet. */
  imSchema: Set<number>;
}

export interface Dose {
  plan: FloorplanPage;
  symbol: FloorplanSymbol;
  gruppe: string;
  ports: DatenPort[];
}

/** Every outlet that lies on a panel, plan by plan. */
export function dosen(pages: SchematicPage[]): Dose[] {
  const out: Dose[] = [];
  for (const plan of grundrisse(pages)) {
    const gruppen = new Map(plan.groups.map((g) => [g.id, g.label]));
    for (const symbol of plan.symbols) {
      if (symbol.daten?.ports.length) out.push({ plan, symbol, gruppe: gruppen.get(symbol.groupId) ?? "", ports: symbol.daten.ports });
    }
  }
  return out;
}

/** Numbers taken per panel by the outlets of the project, without those of `ohne`. */
export function besetzt(pages: SchematicPage[], ohne: ReadonlySet<string> = new Set()): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  for (const d of dosen(pages)) {
    if (ohne.has(d.symbol.id)) continue;
    for (const p of d.ports) out.set(p.panelNodeId, (out.get(p.panelNodeId) ?? new Set()).add(p.nr));
  }
  return out;
}

// ── Order and assignment ──────────────────────────────────────────────────────────────

export type Reihenfolge = "auswahl" | "plan" | "raum";

/** Rows of symbols count as one line when their centres lie this close, in paper mm. */
const ZEILE_MM = 8;

/** "plan": as one reads the sheet — line by line from the top, left to right. */
export function sortiert<T extends Pick<FloorplanSymbol, "positionMm">>(symbols: T[], reihenfolge: Reihenfolge, page?: Pick<FloorplanPage, "rooms">): T[] {
  if (reihenfolge === "auswahl") return symbols;
  if (reihenfolge === "raum" && page?.rooms?.length) {
    // Room by room in the order of their numbers, inside a room as the plan reads; what stands in no room comes last.
    const je = new Map<string, T[]>();
    for (const s of symbols) {
      const r = raumAn(page, s.positionMm);
      const key = r ? raumTitel(r) : "\uffff";
      je.set(key, [...(je.get(key) ?? []), s]);
    }
    return [...je].sort(([a], [b]) => a.localeCompare(b, "de", { numeric: true })).flatMap(([, l]) => sortiert(l, "plan"));
  }
  const nachY = [...symbols].sort((a, b) => a.positionMm.y - b.positionMm.y);
  const zeilen: T[][] = [];
  for (const s of nachY) {
    const letzte = zeilen[zeilen.length - 1];
    if (letzte && s.positionMm.y - letzte[0].positionMm.y <= ZEILE_MM) letzte.push(s);
    else zeilen.push([s]);
  }
  return zeilen.flatMap((z) => z.sort((a, b) => a.positionMm.x - b.positionMm.x));
}

export interface Belegung {
  /** Symbol id → its ports. */
  ports: Map<string, DatenPort[]>;
  /** Outlets no panel had room for, in order. */
  ohnePlatz: string[];
}

/**
 * Lay outlets on panels in order: each takes the next free numbers of the current panel,
 * from `abNr` on the first one. An outlet is never split over two panels — when the rest of
 * a panel is too small it goes to the next. Numbers taken by other outlets or wired in the
 * schematic are skipped.
 */
export function belegen(
  wunsch: { symbolId: string; ports: number }[],
  panels: Panel[],
  vergeben: Map<string, Set<number>> = new Map(),
  abNr = 1,
): Belegung {
  const out: Belegung = { ports: new Map(), ohnePlatz: [] };
  const frei = panels.map((p, i) => {
    const zu = vergeben.get(p.id) ?? new Set<number>();
    const list: number[] = [];
    for (let nr = i === 0 ? Math.max(1, abNr) : 1; nr <= p.plaetze; nr++) if (!zu.has(nr) && !p.imSchema.has(nr)) list.push(nr);
    return list;
  });
  let pi = 0;
  for (const w of wunsch) {
    while (pi < panels.length && frei[pi].length < w.ports) pi++;
    if (pi >= panels.length || w.ports < 1) {
      out.ohnePlatz.push(w.symbolId);
      continue;
    }
    out.ports.set(w.symbolId, frei[pi].splice(0, w.ports).map((nr) => ({ panelNodeId: panels[pi].id, nr })));
  }
  return out;
}

// ── Numbers and labels ────────────────────────────────────────────────────────────────

const zwei = (n: number) => String(n).padStart(2, "0");

/** "PP1.07": the panel and its running number. */
export function dosenNummer(panelLabel: string, nr: number): string {
  return `${panelLabel}.${zwei(nr)}`;
}

/** What stands at the outlet: "PP1.07", "PP1.07–08" for a run, "?" for a panel that is gone. */
export function dosenSchild(ports: DatenPort[], panelLabel: (id: string) => string | undefined): string {
  const teile: string[] = [];
  const sortiertePorts = [...ports].sort((a, b) => (a.panelNodeId === b.panelNodeId ? a.nr - b.nr : 0));
  for (let i = 0; i < sortiertePorts.length; ) {
    const p = sortiertePorts[i];
    let j = i;
    while (j + 1 < sortiertePorts.length && sortiertePorts[j + 1].panelNodeId === p.panelNodeId && sortiertePorts[j + 1].nr === sortiertePorts[j].nr + 1) j++;
    const label = panelLabel(p.panelNodeId);
    teile.push(label === undefined ? "?" : j > i ? `${dosenNummer(label, p.nr)}–${zwei(sortiertePorts[j].nr)}` : dosenNummer(label, p.nr));
    i = j + 1;
  }
  return teile.join(", ");
}

// ── Checks ────────────────────────────────────────────────────────────────────────────

export interface DatenBefund {
  planId: string;
  symbolId: string;
  text: string;
}

/** What does not add up: a panel that is gone, a number beyond the panel, a number given
 *  twice or wired in the schematic, a run longer than the permanent link allows. */
export function datenPruefung(pages: SchematicPage[], panels: Panel[], laengenM: Map<string, number> = new Map()): DatenBefund[] {
  const out: DatenBefund[] = [];
  const byId = new Map(panels.map((p) => [p.id, p]));
  const gesehen = new Map<string, string>();
  for (const d of dosen(pages)) {
    const melde = (text: string) => out.push({ planId: d.plan.id, symbolId: d.symbol.id, text: `${d.symbol.label || d.gruppe}: ${text}` });
    for (const p of d.ports) {
      const panel = byId.get(p.panelNodeId);
      if (!panel) {
        melde("Das Patchpanel gibt es nicht mehr.");
        continue;
      }
      const nummer = dosenNummer(panel.label, p.nr);
      if (p.nr > panel.plaetze) melde(`${nummer} liegt über den ${panel.plaetze} Ports des Panels.`);
      if (panel.imSchema.has(p.nr)) melde(`${nummer} ist im Schema schon verbunden.`);
      const key = `${p.panelNodeId}:${p.nr}`;
      if (gesehen.has(key)) melde(`${nummer} ist doppelt vergeben.`);
      else gesehen.set(key, d.symbol.id);
    }
    const l = laengenM.get(d.symbol.id);
    if (l !== undefined && l > CAT_MAX_M) melde(`${l.toFixed(1).replace(".", ",")} m, über ${CAT_MAX_M} m Installationsstrecke.`);
  }
  return out;
}

// ── Lists ─────────────────────────────────────────────────────────────────────────────

export interface DatenStrecke {
  /** "PP1.07" */
  nummer: string;
  panelId: string;
  panel: string;
  nr: number;
  plan: string;
  planId: string;
  symbolId: string;
  /** Label of the outlet on the plan. */
  dose: string;
  /** Room the outlet stands in ("0.03 Küche"), when the plan has rooms. */
  raum?: string;
  laengeM?: number;
}

/** One row per connector of every outlet, panel by panel in the order of the numbers. */
export function datenStrecken(pages: SchematicPage[], panels: Panel[], laengenM: Map<string, number> = new Map()): DatenStrecke[] {
  const byId = new Map(panels.map((p) => [p.id, p]));
  const reihe = new Map(panels.map((p, i) => [p.id, i]));
  const out: DatenStrecke[] = [];
  for (const d of dosen(pages)) {
    for (const p of d.ports) {
      const panel = byId.get(p.panelNodeId);
      if (!panel) continue;
      out.push({
        nummer: dosenNummer(panel.label, p.nr), panelId: panel.id, panel: panel.label, nr: p.nr,
        plan: d.plan.label, planId: d.plan.id, symbolId: d.symbol.id, dose: d.symbol.label || d.gruppe, laengeM: laengenM.get(d.symbol.id),
        ...(raumAn(d.plan, d.symbol.positionMm) ? { raum: raumTitel(raumAn(d.plan, d.symbol.positionMm)!) } : {}),
      });
    }
  }
  return out.sort((a, b) => (reihe.get(a.panelId)! - reihe.get(b.panelId)!) || a.nr - b.nr);
}

const csvZelle = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Labels for the printer: one row per connector, the same text for outlet and panel port. */
export function beschriftungsCsv(strecken: DatenStrecke[]): string {
  const rows = [["Nummer", "Panel", "Port", "Plan", "Raum", "Dose", "Länge (m)"], ...strecken.map((s) => [s.nummer, s.panel, String(s.nr), s.plan, s.raum ?? "", s.dose, s.laengeM !== undefined ? s.laengeM.toFixed(1).replace(".", ",") : ""])];
  return "﻿" + rows.map((r) => r.map(csvZelle).join(";")).join("\r\n");
}
