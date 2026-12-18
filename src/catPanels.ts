/**
 * The bridge between the data outlets on the floor plans (src/catVerkabelung.ts) and the
 * patch panels of the schematic: what a panel offers, the outlets written into the panel
 * list, and the length of every run — measured along the drawn cable, or estimated to the
 * panel's symbol on the same plan while nothing is drawn yet.
 */
import type { ConnectionEdge, FloorplanPage, SchematicNode } from "./types";
import { DEFAULT_KABEL_EINSTELLUNGEN } from "./types";
import { computePatchPanelSchedule, type PatchPanelScheduleRow } from "./patchPanelSchedule";
import { wegeZuSymbolen, type KabelKontext } from "./floorplanCables";
import { bodenM } from "./steigepunkte";
import { CAT_KABELTYP, datenStrecken, type DatenStrecke, type Panel } from "./catVerkabelung";

const leer = (s: string | undefined) => !s || s === "—";

/** The rows that carry a patch panel's running numbers, as `panelReihe` counts them: its
 *  passthrough ports, else its rear ports (a legacy panel's front is the same places), else
 *  every row. Wall plates and other devices with passthrough ports take no outlets. */
function plaetze(rows: PatchPanelScheduleRow[]): Map<string, PatchPanelScheduleRow[]> {
  const je = new Map<string, PatchPanelScheduleRow[]>();
  for (const r of rows) if (!r._keinPatchpanel) je.set(r.panelId, [...(je.get(r.panelId) ?? []), r]);
  for (const [id, list] of je) {
    const durch = list.filter((r) => r.face === "Passthrough");
    const hinten = list.filter((r) => r.face === "Rear");
    je.set(id, (durch.length ? durch : hinten.length ? hinten : list).sort((a, b) => a._sortKey - b._sortKey));
  }
  return je;
}

/** The rear of a row is a cable drawn in the schematic. A station on a line is not: its
 *  rear runs to the outlet (the switch is on the front). */
const hintenVerdrahtet = (r: PatchPanelScheduleRow) =>
  r.face === "Passthrough" ? !leer(r.rearRemoteDevice) && !r.rearUeberStation : !leer(r.remoteDevice);

/** The port a row stands for (`rowId` is `${panelId}:${portId}`). */
const portVon = (r: PatchPanelScheduleRow) => r.rowId.slice(r.panelId.length + 1);

/** The panels of the schematic as the outlets see them; a port wired at the rear is taken.
 *  The order of the rows is `panelReihe` (src/catVerkabelung.ts). */
export function panelsAus(rows: PatchPanelScheduleRow[]): Panel[] {
  return [...plaetze(rows)].map(([id, list]) => ({
    id,
    label: list[0].panel,
    ports: list.map(portVon),
    imSchema: new Set(list.flatMap((r) => (hintenVerdrahtet(r) ? [portVon(r)] : []))),
  }));
}

export function panelsVon(nodes: SchematicNode[], edges: ConnectionEdge[]): Panel[] {
  return panelsAus(computePatchPanelSchedule(nodes, edges));
}

/** The panel list with the outlets on the rear side of their ports: outlet, plan, number,
 *  cable type and length. A port wired in the schematic keeps what it says. */
export function mitDosen(rows: PatchPanelScheduleRow[], strecken: DatenStrecke[]): PatchPanelScheduleRow[] {
  if (strecken.length === 0) return rows;
  const ziel = new Map<string, DatenStrecke>();
  for (const s of strecken) {
    const rowId = `${s.panelId}:${s.portId}`;
    if (!ziel.has(rowId)) ziel.set(rowId, s);
  }
  return rows.map((r) => {
    const s = ziel.get(r.rowId);
    if (!s) return r;
    const laenge = s.laengeM !== undefined ? `${s.laengeM.toFixed(1).replace(".", ",")} m` : "";
    if (r.face === "Passthrough") {
      if (hintenVerdrahtet(r)) return r;
      // A station's device sits beyond the outlet.
      const geraet = leer(r.rearRemoteDevice) ? "" : ` → ${r.rearRemoteDevice}`;
      return { ...r, rearRemoteDevice: s.dose + geraet, rearRemotePort: s.nummer, rearRemoteRoom: s.plan, rearCableId: s.nummer, rearCableType: CAT_KABELTYP, rearCableLength: laenge };
    }
    return leer(r.remoteDevice) ? { ...r, remoteDevice: s.dose, remotePort: s.nummer, remoteRoom: s.plan, cableId: s.nummer, cableType: CAT_KABELTYP, cableLength: laenge } : r;
  });
}

export interface DatenLaenge {
  m: number;
  /** No cable drawn yet: the right-angled way to the panel's symbol on the same plan. */
  geschaetzt: boolean;
}

/**
 * The length of every outlet's run. Measured along the cable drawn to the outlet; without
 * one, estimated at once from where the outlet stands — right-angled to the symbol of its
 * panel on the same plan, with the project's extra — so that a run that will be too long
 * shows when the outlet is placed, not when the cable is drawn.
 */
export function datenLaengen(ctx: KabelKontext): Map<string, DatenLaenge> {
  const e = { ...DEFAULT_KABEL_EINSTELLUNGEN, ...(ctx.einstellungen ?? {}) };
  const out = new Map<string, DatenLaenge>();
  for (const page of ctx.pages) {
    if (page.type !== "floorplan" || (page as FloorplanPage).simulationOf) continue;
    const plan = page as FloorplanPage;
    const dosen = plan.symbols.filter((s) => s.daten?.ports.length);
    if (dosen.length === 0) continue;
    const wege = wegeZuSymbolen(plan, ctx);
    for (const d of dosen) {
      const weg = wege.get(d.id);
      if (weg !== undefined) {
        out.set(d.id, { m: weg, geschaetzt: false });
        continue;
      }
      const panelId = d.daten!.ports[0].panelNodeId;
      const rechtwinklig = (a: { x: number; y: number }, b: { x: number; y: number }, p: FloorplanPage) => ((Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * p.scaleDenominator) / 1000;
      const panel = plan.symbols.find((s) => s.deviceNodeId === panelId);
      let direkt: number | undefined = panel ? rechtwinklig(panel.positionMm, d.positionMm, plan) : undefined;
      if (direkt === undefined && plan.geschoss !== undefined) {
        // The panel stands on another storey: over the riser point that makes the shortest
        // way — to the point here, the storeys between the two floors, from the point there.
        for (const andere of ctx.pages) {
          if (andere.type !== "floorplan" || andere.id === plan.id) continue;
          const ziel = andere as FloorplanPage;
          const dort = ziel.symbols.find((s) => s.deviceNodeId === panelId);
          if (!dort || ziel.geschoss === undefined) continue;
          const hoehe = Math.abs(bodenM(ctx.pages, ziel.geschoss, e).m - bodenM(ctx.pages, plan.geschoss, e).m);
          for (const st of plan.steigepunkte ?? []) {
            const drueben = ziel.steigepunkte?.find((x) => x.id === st.id);
            if (!drueben) continue;
            const ueber = rechtwinklig(d.positionMm, st.positionMm, plan) + hoehe + rechtwinklig(drueben.positionMm, dort.positionMm, ziel);
            if (direkt === undefined || ueber < direkt) direkt = ueber;
          }
        }
      }
      if (direkt === undefined) continue;
      const m = direkt * (1 + e.zuschlagProzent / 100) + e.zuschlagEndeM;
      out.set(d.id, { m: Math.round(m * 100) / 100, geschaetzt: true });
    }
  }
  return out;
}

/** Plain metres per outlet, for the checks and lists of src/catVerkabelung.ts. */
export const laengenM = (l: Map<string, DatenLaenge>) => new Map([...l].map(([id, v]) => [id, v.m]));

/** Every run of the project with its length, from the panel rows already worked out. */
export function streckenAus(rows: PatchPanelScheduleRow[], ctx: KabelKontext): { strecken: DatenStrecke[]; laengen: Map<string, DatenLaenge> } {
  const laengen = datenLaengen(ctx);
  return { strecken: datenStrecken(ctx.pages, panelsAus(rows), laengenM(laengen)), laengen };
}

/** The panel list as the reports show it: the outlets of the floor plans written in. */
export function mitDosenAus(rows: PatchPanelScheduleRow[], ctx: KabelKontext): PatchPanelScheduleRow[] {
  return mitDosen(rows, streckenAus(rows, ctx).strecken);
}
