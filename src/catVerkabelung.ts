/**
 * Data cabling planned from the floor plan (SPEC-cat-verkabelung.md): data outlets are
 * symbols on a plan, each connector lies on a patch panel under a running number per panel.
 * Nothing is created in the schematic — the panel is a device there, the outlets live on
 * the plan only. Store-free; lengths come from the cables drawn to the outlets.
 */
import { raumAn, raumTitel } from "./raeume";
import type { DatenPort, DeviceData, FloorplanPage, FloorplanSymbol, SchematicPage } from "./types";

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

/**
 * The ports of a panel that carry its running numbers, number 1 first — the same rows the
 * panel list makes (src/patchPanelSchedule.ts): its visible passthrough ports in stored
 * order; a legacy panel without any, every visible port, rear before front.
 */
export function panelReihe(data: Pick<DeviceData, "ports" | "hiddenPorts">): string[] {
  const hidden = new Set(data.hiddenPorts ?? []);
  const sichtbar = data.ports.filter((p) => !hidden.has(p.id));
  const durch = sichtbar.filter((p) => p.direction === "passthrough");
  if (durch.length) return durch.map((p) => p.id);
  const rang = (d: string) => (d === "input" ? 0 : d === "output" ? 1 : 2);
  return sichtbar.map((p, i) => ({ p, i })).sort((a, b) => rang(a.p.direction) - rang(b.p.direction) || a.i - b.i).map((x) => x.p.id);
}

export interface Panel {
  id: string;
  label: string;
  /** The ports carrying its numbers, number 1 first (`panelReihe`). */
  ports: string[];
  /** Ports already wired by hand in the schematic — never given to an outlet. */
  imSchema: Set<string>;
}

/** The running number of a port on its panel, 1-based; undefined when the port carries none
 *  (hidden, removed, or an entry from before v55 that found no port). */
export function nrAm(panel: Pick<Panel, "ports">, portId: string): number | undefined {
  const i = portId ? panel.ports.indexOf(portId) : -1;
  return i < 0 ? undefined : i + 1;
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

/** Ports taken per panel by the outlets of the project, without those of `ohne`. */
export function besetzt(pages: SchematicPage[], ohne: ReadonlySet<string> = new Set()): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const d of dosen(pages)) {
    if (ohne.has(d.symbol.id)) continue;
    for (const p of d.ports) if (p.portId) out.set(p.panelNodeId, (out.get(p.panelNodeId) ?? new Set()).add(p.portId));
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
 * Lay outlets on panels in order: each takes the next free ports of the current panel,
 * from number `abNr` on the first one. An outlet is never split over two panels — when the
 * rest of a panel is too small it goes to the next. Ports taken by other outlets or wired
 * in the schematic are skipped.
 */
export function belegen(
  wunsch: { symbolId: string; ports: number }[],
  panels: Panel[],
  vergeben: Map<string, Set<string>> = new Map(),
  abNr = 1,
): Belegung {
  const out: Belegung = { ports: new Map(), ohnePlatz: [] };
  const frei = panels.map((p, i) => {
    const zu = vergeben.get(p.id) ?? new Set<string>();
    return p.ports.slice(i === 0 ? Math.max(1, abNr) - 1 : 0).filter((id) => !zu.has(id) && !p.imSchema.has(id));
  });
  let pi = 0;
  for (const w of wunsch) {
    while (pi < panels.length && frei[pi].length < w.ports) pi++;
    if (pi >= panels.length || w.ports < 1) {
      out.ohnePlatz.push(w.symbolId);
      continue;
    }
    out.ports.set(w.symbolId, frei[pi].splice(0, w.ports).map((portId) => ({ panelNodeId: panels[pi].id, portId })));
  }
  return out;
}

// ── Numbers and labels ────────────────────────────────────────────────────────────────

const zwei = (n: number) => String(n).padStart(2, "0");

/** "PP1.07": the panel and its running number; "PP1.?" for a port that carries none. */
export function dosenNummer(panelLabel: string, nr: number | undefined): string {
  return `${panelLabel}.${nr === undefined ? "?" : zwei(nr)}`;
}

/** What stands at the outlet: "PP1.07", "PP1.07–08" for a run, "?" for a panel that is gone,
 *  "PP1.?" for a port that carries no number. */
export function dosenSchild(ports: DatenPort[], panelVon: (id: string) => Pick<Panel, "label" | "ports"> | undefined): string {
  const teile: string[] = [];
  const mitNr = ports.map((p) => {
    const panel = panelVon(p.panelNodeId);
    return { p, panel, nr: panel ? nrAm(panel, p.portId) : undefined };
  });
  const sortiertePorts = mitNr.sort((a, b) => (a.p.panelNodeId === b.p.panelNodeId ? (a.nr ?? Infinity) - (b.nr ?? Infinity) : 0));
  for (let i = 0; i < sortiertePorts.length; ) {
    const { p, panel, nr } = sortiertePorts[i];
    let j = i;
    const folgt = (k: number) => {
      const a = sortiertePorts[k], b = sortiertePorts[k + 1];
      return b.p.panelNodeId === p.panelNodeId && a.nr !== undefined && b.nr === a.nr + 1;
    };
    while (j + 1 < sortiertePorts.length && folgt(j)) j++;
    teile.push(!panel ? "?" : j > i ? `${dosenNummer(panel.label, nr)}–${zwei(sortiertePorts[j].nr!)}` : dosenNummer(panel.label, nr));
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

/** What does not add up: a panel that is gone, a port that carries no number (hidden,
 *  removed, or an old number beyond the panel), a port given twice or wired in the
 *  schematic, a run longer than the permanent link allows. */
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
      const nr = nrAm(panel, p.portId);
      if (nr === undefined) {
        melde(p.portId
          ? `${panel.label}: Der Port der Dose ist ausgeblendet oder nicht mehr am Panel.`
          : `${dosenNummer(panel.label, p.altNr)} liegt über den ${panel.ports.length} Ports des Panels.`);
        continue;
      }
      const nummer = dosenNummer(panel.label, nr);
      if (panel.imSchema.has(p.portId)) melde(`${nummer} ist im Schema schon verbunden.`);
      const key = `${p.panelNodeId}:${p.portId}`;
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
  portId: string;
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
      const nr = panel && nrAm(panel, p.portId);
      if (!panel || nr === undefined) continue;
      out.push({
        nummer: dosenNummer(panel.label, nr), panelId: panel.id, panel: panel.label, nr, portId: p.portId,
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
