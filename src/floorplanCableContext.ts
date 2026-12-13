/**
 * What the cables on a floor plan need from the rest of the project: the pages, the
 * project's extras, and every connection of the schematic as the cable schedule names it.
 */
import { useMemo } from "react";
import { useSchematicStore } from "./store";
import { kabelKontextAus, type KabelKontext } from "./floorplanCables";

export { kabelKontextAus };

/** The context for the open project, rebuilt when pages or the schematic change. */
export function useKabelKontext(): KabelKontext {
  const pages = useSchematicStore((s) => s.pages);
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const cableNamingScheme = useSchematicStore((s) => s.cableNamingScheme);
  const kabelEinstellungen = useSchematicStore((s) => s.kabelEinstellungen);
  return useMemo(
    () => kabelKontextAus({ pages, nodes, edges, cableNamingScheme, kabelEinstellungen }),
    [pages, nodes, edges, cableNamingScheme, kabelEinstellungen],
  );
}

/** The same, read once — for exports and commands outside React. */
export function kabelKontextJetzt(): KabelKontext {
  const s = useSchematicStore.getState();
  return kabelKontextAus({ pages: s.pages, nodes: s.nodes, edges: s.edges, cableNamingScheme: s.cableNamingScheme, kabelEinstellungen: s.kabelEinstellungen ?? undefined });
}
