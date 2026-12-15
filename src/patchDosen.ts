/**
 * Data outlets laid on a patch panel in the floor plan (src/catVerkabelung.ts), seen from the
 * panel: the outlet on each port. The outlet names its port; the running number is where the
 * port stands in `panelReihe` — the same count the panel list makes (src/patchPanelSchedule.ts,
 * catPanels).
 */
import type { DeviceData, Port, SchematicNode, SchematicPage } from "./types";
import { dosen, dosenNummer, nrAm, panelReihe } from "./catVerkabelung";
import { raumAn, raumTitel } from "./raeume";
import { transformLabelNow } from "./labelCaseUtils";

export interface DoseAmPort {
  /** "PP1.07" */
  nummer: string;
  /** Label of the outlet on the plan, else its group. */
  dose: string;
  plan: string;
  planId: string;
  symbolId: string;
  /** Room the outlet stands in ("0.03 Küche"), when the plan has rooms. */
  raum?: string;
}

/** The ports of a panel that carry its running numbers, number 1 first. */
export function panelPlaetze(data: DeviceData): Port[] {
  const hidden = new Set(data.hiddenPorts ?? []);
  return data.ports.filter((p) => p.direction === "passthrough" && !hidden.has(p.id));
}

/** Panel id → port id → the outlet on it. */
export function dosenAnPorts(nodes: SchematicNode[], pages: SchematicPage[]): Map<string, Map<string, DoseAmPort>> {
  const panels = new Map<string, { label: string; ports: string[] }>();
  for (const n of nodes) {
    if (n.type !== "device") continue;
    const data = n.data as DeviceData;
    if (data.deviceType !== "patch-panel") continue;
    panels.set(n.id, { label: transformLabelNow(data.label || "Unnamed Panel"), ports: panelReihe(data) });
  }
  const out = new Map<string, Map<string, DoseAmPort>>();
  for (const d of dosen(pages)) {
    const raum = raumAn(d.plan, d.symbol.positionMm);
    for (const p of d.ports) {
      const panel = panels.get(p.panelNodeId);
      const nr = panel && nrAm(panel, p.portId);
      if (!panel || nr === undefined) continue;
      let m = out.get(p.panelNodeId);
      if (!m) out.set(p.panelNodeId, (m = new Map()));
      if (m.has(p.portId)) continue; // given twice: the floor-plan check reports it
      m.set(p.portId, {
        nummer: dosenNummer(panel.label, nr),
        dose: d.symbol.label || d.gruppe,
        plan: d.plan.label,
        planId: d.plan.id,
        symbolId: d.symbol.id,
        ...(raum ? { raum: raumTitel(raum) } : {}),
      });
    }
  }
  return out;
}
