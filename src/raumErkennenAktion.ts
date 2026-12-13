/**
 * "Detect" on the rooms layer (SPEC-raeume.md): reads the plan's source PDF again, takes the
 * rooms out of stamps and wall layer, and the walls along with them when the plan has none.
 */
import { DEFAULT_WALL_MATERIAL, DEFAULT_WALL_THICKNESS_MM, type FloorplanPage } from "./types";
import { openPdfPage } from "./floorplanUnderlay";
import { extractPdfGeometry, guessWallLayer, thicknessHistogram, toFloorplanWalls, wallsFromGeometry } from "./pdfWalls";
import { raeumeAusPlan, raeumeUebernehmen, raeumeZaehler } from "./raeume";
import { useSchematicStore } from "./store";
import { getUnderlaySource } from "./underlaySource";

export type RaumErkennenErgebnis =
  | { ok: true; raeume: number; pruefen: number; vorschlaege: number; waende: number }
  | { ok: false; grund: "keine-quelle" | "kein-pdf" | "nicht-lesbar" | "nichts" };

/** Whether the plan lies on something rooms can be read from. */
export function kannRaeumeErkennen(page: Pick<FloorplanPage, "underlay">): boolean {
  return page.underlay?.kind === "pdf";
}

export async function raeumeErkennenImPlan(pageId: string): Promise<RaumErkennenErgebnis> {
  const st = () => useSchematicStore.getState();
  const page = st().pages.find((p) => p.id === pageId) as FloorplanPage | undefined;
  const underlay = page?.underlay;
  if (!page || !underlay || underlay.kind !== "pdf") return { ok: false, grund: "kein-pdf" };
  const file = await getUnderlaySource(underlay.sourceKey);
  if (!file) return { ok: false, grund: "keine-quelle" };
  let geometry;
  try {
    const handle = await openPdfPage(file, underlay.pageNumber ?? 1);
    try {
      geometry = await extractPdfGeometry(handle.page, handle.OPS, handle.layerNames);
    } finally {
      await handle.close();
    }
  } catch {
    return { ok: false, grund: "nicht-lesbar" };
  }
  const layer = guessWallLayer(geometry.layers);
  const layerIds = layer ? new Set([layer]) : undefined;
  const neu = raeumeAusPlan(geometry, { underlay, scaleDenominator: page.scaleDenominator, layerIds });
  if (neu.length === 0) return { ok: false, grund: "nichts" };
  const rooms = raeumeUebernehmen(page.rooms ?? [], neu);
  st().setFloorplanRooms(page.id, rooms);
  // The walls come along when the plan has none yet: heatmap, loudspeakers and coverage need them.
  let waende = 0;
  if (layerIds && (page.walls ?? []).length === 0) {
    const kandidaten = wallsFromGeometry(geometry, { layerIds, underlay, frame: geometry, scaleDenominator: page.scaleDenominator });
    const dicke = thicknessHistogram(kandidaten.walls)[0]?.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM;
    const walls = toFloorplanWalls(kandidaten.walls, DEFAULT_WALL_MATERIAL, dicke);
    if (walls.length) { st().addFloorplanWalls(page.id, walls); waende = walls.length; }
  }
  return { ok: true, ...raeumeZaehler(rooms), waende };
}
