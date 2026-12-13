/** Panels and run lengths for the open project (src/catPanels.ts), rebuilt when it changes. */
import { useMemo } from "react";
import { useSchematicStore } from "./store";
import { useKabelKontext } from "./floorplanCableContext";
import { datenLaengen, panelsVon, type DatenLaenge } from "./catPanels";
import type { Panel } from "./catVerkabelung";

export function usePanels(): Panel[] {
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  return useMemo(() => panelsVon(nodes, edges), [nodes, edges]);
}

export function useDatenLaengen(): Map<string, DatenLaenge> {
  const ctx = useKabelKontext();
  return useMemo(() => datenLaengen(ctx), [ctx]);
}
