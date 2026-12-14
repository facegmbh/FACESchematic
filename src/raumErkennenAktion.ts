/**
 * "Detect" on the rooms layer (SPEC-raeume.md): reads the plan's source PDF again, takes the
 * rooms out of stamps and wall layer, and the walls along with them when the plan has none.
 */
import { DEFAULT_WALL_MATERIAL, DEFAULT_WALL_THICKNESS_MM, type FloorplanPage } from "./types";
import { openPdfPage } from "./floorplanUnderlay";
import { extractPdfGeometry, guessWallLayer, thicknessHistogram, toFloorplanWalls, wallsFromGeometry, type PdfPageGeometry } from "./pdfWalls";
import { raeumeAusPlan, raeumeUebernehmen, raeumeZaehler } from "./raeume";
import { useSchematicStore } from "./store";
import { getUnderlaySource } from "./underlaySource";

export type RaumErkennenErgebnis =
  | {
    ok: true; raeume: number; pruefen: number; vorschlaege: number; waende: number;
    /** The layer the outlines were taken from; none = labels only. */
    wandEbene?: string;
    /** The plan's layers that carry strokes, most first — to choose the wall layer from. */
    ebenen: { id: string; name: string; count: number }[];
  }
  | { ok: false; grund: "keine-quelle" | "kein-pdf" | "nicht-lesbar" | "nichts" };

/** Whether the plan lies on something rooms can be read from. */
export function kannRaeumeErkennen(page: Pick<FloorplanPage, "underlay">): boolean {
  return page.underlay?.kind === "pdf" || page.underlay?.kind === "dxf";
}

/** The wall layer of a DXF: by its name, the hatching next to it left aside. */
export function dxfWandEbene(layers: readonly { id: string; name: string; count: number }[]): string | undefined {
  const kandidaten = layers.filter((l) => /w[äa]nde?|wall|mauer/i.test(l.name) && l.count > 0);
  return (kandidaten.filter((l) => !/schraff|hatch|f[üu]ll/i.test(l.name)).sort((a, b) => b.count - a.count)[0] ?? kandidaten[0])?.id;
}

/** The wall layer to read: the one asked for (by id or name) when the plan has it, else the
 *  one its name gives away. */
export function wandEbeneWaehlen(
  layers: readonly { id: string; name: string; count: number }[],
  art: "pdf" | "dxf",
  gewuenscht?: string,
): string | undefined {
  const g = gewuenscht?.trim();
  if (g) {
    const treffer = layers.find((l) => l.id === g) ?? layers.find((l) => l.name.toLowerCase() === g.toLowerCase());
    if (treffer) return treffer.id;
  }
  return art === "dxf" ? dxfWandEbene(layers) : guessWallLayer(layers);
}

/**
 * @param wandEbene The layer the walls are on, when its name does not say so. Kept with the
 *   plan, so the next detection uses it again.
 */
export async function raeumeErkennenImPlan(pageId: string, wandEbene?: string): Promise<RaumErkennenErgebnis> {
  const st = () => useSchematicStore.getState();
  const page = st().pages.find((p) => p.id === pageId) as FloorplanPage | undefined;
  const underlay = page?.underlay;
  if (!page || !underlay || (underlay.kind !== "pdf" && underlay.kind !== "dxf")) return { ok: false, grund: "kein-pdf" };
  const file = await getUnderlaySource(underlay.sourceKey);
  if (!file) return { ok: false, grund: "keine-quelle" };
  let geometry: PdfPageGeometry;
  let layer: string | undefined;
  try {
    if (underlay.kind === "dxf") {
      // Loaded on demand, like the import itself. All layers count, shown or not.
      const [{ parseDxf }, { dxfGeometry }, { dxfText }] = await Promise.all([import("./dxfImport/parse"), import("./dxfImport/geometry"), import("./dxfImport/decode")]);
      geometry = dxfGeometry(await parseDxf(await dxfText(file)));
    } else {
      const handle = await openPdfPage(file, underlay.pageNumber ?? 1);
      try {
        geometry = await extractPdfGeometry(handle.page, handle.OPS, handle.layerNames);
      } finally {
        await handle.close();
      }
    }
    layer = wandEbeneWaehlen(geometry.layers, underlay.kind, wandEbene ?? page.raumWandEbene);
  } catch {
    return { ok: false, grund: "nicht-lesbar" };
  }
  const layerIds = layer ? new Set([layer]) : undefined;
  const neu = raeumeAusPlan(geometry, { underlay, scaleDenominator: page.scaleDenominator, layerIds });
  if (neu.length === 0) return { ok: false, grund: "nichts" };
  const rooms = raeumeUebernehmen(page.rooms ?? [], neu);
  st().setFloorplanRooms(page.id, rooms);
  if (wandEbene !== undefined && layer && layer !== page.raumWandEbene) st().updateFloorplanPage(page.id, { raumWandEbene: layer });
  // The walls come along when the plan has none yet: heatmap, loudspeakers and coverage need them.
  let waende = 0;
  if (layerIds && (page.walls ?? []).length === 0) {
    const kandidaten = wallsFromGeometry(geometry, { layerIds, underlay, frame: geometry, scaleDenominator: page.scaleDenominator });
    const dicke = thicknessHistogram(kandidaten.walls)[0]?.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM;
    const walls = toFloorplanWalls(kandidaten.walls, DEFAULT_WALL_MATERIAL, dicke);
    if (walls.length) { st().addFloorplanWalls(page.id, walls); waende = walls.length; }
  }
  const ebenen = geometry.layers.filter((l) => l.count > 0).map((l) => ({ id: l.id, name: l.name, count: l.count })).sort((a, b) => b.count - a.count);
  return { ok: true, ...raeumeZaehler(rooms), waende, ...(layer ? { wandEbene: layer } : {}), ebenen };
}
