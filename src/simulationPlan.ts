/**
 * The Simulationsplan: a plan of its own for the loudspeaker level map, belonging to one
 * floorplan (SPEC-lautsprecher-pegel.md, Nachtrag 01.12.2026).
 *
 * It is not a copy. A stored Simulationsplan carries no building and no symbols — only
 * `simulationOf`, the id of its floorplan, and what is its own. Before it is drawn or
 * exported it is *resolved*: sheet, scale, underlay, walls, beams and the loudspeakers come
 * from the floorplan as they are at that moment. Move a loudspeaker on the floorplan and
 * the Simulationsplan has moved it too, with nothing to keep in step.
 *
 * Resolved, it is an ordinary floorplan page, which is what lets the sheet, the Planning
 * tab, the legend and the PDF work on it unchanged.
 *
 * And because a stored Simulationsplan has no symbols, nothing that counts devices — the
 * device list, the line table, the reports — sees a loudspeaker twice.
 */

import type { FloorplanPage, FloorplanSimulationSnapshot, FloorplanSymbol, SchematicPage } from "./types";

/** Is this page a Simulationsplan? */
export function isSimulationPage(page: SchematicPage | undefined): page is FloorplanPage & { simulationOf: string } {
  return Boolean(page && page.type === "floorplan" && page.simulationOf);
}

/** The floorplan a Simulationsplan belongs to — undefined when it is gone, or when the
 *  page is no Simulationsplan. A Simulationsplan of a Simulationsplan does not exist. */
export function simulationSource(page: SchematicPage | undefined, pages: readonly SchematicPage[]): FloorplanPage | undefined {
  if (!isSimulationPage(page)) return undefined;
  const source = pages.find((p) => p.id === page.simulationOf);
  return source && source.type === "floorplan" && !source.simulationOf ? source : undefined;
}

/** The Simulationspläne of a floorplan, in page order. */
export function simulationPagesOf(sourcePageId: string, pages: readonly SchematicPage[]): FloorplanPage[] {
  return pages.filter((p): p is FloorplanPage => p.type === "floorplan" && p.simulationOf === sourcePageId);
}

/** The page whose symbols a page shows: its floorplan for a Simulationsplan, itself
 *  otherwise. This is where a change to a loudspeaker has to be written. */
export function symbolHomePageId(pageId: string, pages: readonly SchematicPage[]): string {
  const page = pages.find((p) => p.id === pageId);
  return simulationSource(page, pages)?.id ?? pageId;
}

/** What may be changed about a loudspeaker from its Simulationsplan: where it stands, which
 *  way it points and how it is mounted. That is what a simulation is for — trying
 *  arrangements — and because the loudspeakers are the floorplan's, the floorplan changes
 *  with it. Its number, its line and its layer are not the simulation's business. */
const SIMULATION_SYMBOL_FIELDS = ["positionMm", "rotationDeg", "speaker"] as const;

/** A symbol patch reduced to what a Simulationsplan may change. */
export function simulationSymbolPatch(
  patch: Partial<Omit<FloorplanSymbol, "id">>,
): Partial<Pick<FloorplanSymbol, (typeof SIMULATION_SYMBOL_FIELDS)[number]>> {
  const out: Partial<Pick<FloorplanSymbol, (typeof SIMULATION_SYMBOL_FIELDS)[number]>> = {};
  if (patch.positionMm) out.positionMm = patch.positionMm;
  if ("rotationDeg" in patch) out.rotationDeg = patch.rotationDeg;
  if ("speaker" in patch) out.speaker = patch.speaker;
  return out;
}

type SnapshotSpeakers = FloorplanSimulationSnapshot["speakers"];

/** The arrangement of these loudspeakers as it is now, for a snapshot. */
export function captureArrangement(symbols: readonly FloorplanSymbol[]): SnapshotSpeakers {
  const out: SnapshotSpeakers = {};
  for (const s of symbols) {
    out[s.id] = {
      positionMm: { ...s.positionMm },
      ...(s.rotationDeg !== undefined ? { rotationDeg: s.rotationDeg } : {}),
      ...(s.speaker ? { speaker: { ...s.speaker } } : {}),
    };
  }
  return out;
}

/** What has to change on these symbols to put a saved arrangement back: a patch per
 *  loudspeaker that still exists and stands differently. Rotation and mounting are set
 *  even where the snapshot has none — "as it was" includes "not turned". */
export function arrangementPatches(
  saved: SnapshotSpeakers,
  symbols: readonly FloorplanSymbol[],
): Record<string, Pick<FloorplanSymbol, "positionMm" | "rotationDeg" | "speaker">> {
  const out: Record<string, Pick<FloorplanSymbol, "positionMm" | "rotationDeg" | "speaker">> = {};
  for (const s of symbols) {
    const was = saved[s.id];
    if (!was) continue;
    const same =
      was.positionMm.x === s.positionMm.x && was.positionMm.y === s.positionMm.y &&
      (was.rotationDeg ?? 0) === (s.rotationDeg ?? 0) &&
      JSON.stringify(was.speaker ?? {}) === JSON.stringify(s.speaker ?? {});
    if (!same) out[s.id] = { positionMm: { ...was.positionMm }, rotationDeg: was.rotationDeg, speaker: was.speaker ? { ...was.speaker } : undefined };
  }
  return out;
}

/** Do the loudspeakers stand as this snapshot has them? Marks the snapshot one is on. */
export function arrangementMatches(saved: SnapshotSpeakers, symbols: readonly FloorplanSymbol[]): boolean {
  return symbols.some((s) => saved[s.id]) && Object.keys(arrangementPatches(saved, symbols)).length === 0;
}

/**
 * A Simulationsplan as it is drawn: the building and the loudspeakers of its floorplan,
 * everything else its own. Any other page comes back as it is.
 *
 * `isSpeaker` says which symbols are loudspeakers — that takes the devices behind them,
 * which a page alone does not have. Every loudspeaker of the floorplan is in, whatever
 * layers are switched off there: a floorplan with the loudspeakers hidden for the video
 * print must not empty its simulation.
 *
 * A Simulationsplan whose floorplan is gone resolves to itself: an empty sheet, not a crash.
 */
export function resolveSimulationPage(
  page: FloorplanPage,
  pages: readonly SchematicPage[],
  isSpeaker: (symbol: FloorplanSymbol) => boolean,
): FloorplanPage {
  const source = simulationSource(page, pages);
  if (!source) return page;
  const symbols = source.symbols.filter(isSpeaker);
  const used = new Set(symbols.map((s) => s.groupId));
  return {
    // The building, as the floorplan has it now.
    paperId: source.paperId,
    orientation: source.orientation,
    customWidthIn: source.customWidthIn,
    customHeightIn: source.customHeightIn,
    scaleDenominator: source.scaleDenominator,
    underlay: source.underlay,
    masks: source.masks,
    walls: source.walls,
    structures: source.structures,
    // Its loudspeakers, on their layers — all of them shown.
    symbols,
    groups: source.groups.filter((g) => used.has(g.id)).map((g) => (g.hidden ? { ...g, hidden: false } : g)),
    lines: source.lines,
    symbolSizeMm: source.symbolSizeMm,
    labelSizeMm: source.labelSizeMm,
    labelTemplate: source.labelTemplate,
    rotateStepDeg: source.rotateStepDeg,
    // Its own.
    id: page.id,
    label: page.label,
    type: "floorplan",
    simulationOf: page.simulationOf,
    simulation: page.simulation,
    splMap: page.splMap,
    listeningAreas: page.listeningAreas,
    splProbes: page.splProbes,
    legend: page.legend,
    drawingBlock: page.drawingBlock,
    notes: page.notes,
    showTitleBlock: page.showTitleBlock,
    // Nothing else of the floorplan's planning belongs on a simulation.
    coverages: [],
  };
}

/** What a new Simulationsplan starts with, from its floorplan: where legend and drawing
 *  block sit, and a name that says whose it is. The map is on — that is what it is for. */
export function newSimulationPage(
  id: string,
  source: FloorplanPage,
  existing: readonly FloorplanPage[],
  defaultSplMap: NonNullable<FloorplanPage["splMap"]>,
): FloorplanPage {
  const n = existing.length + 1;
  return {
    id,
    label: n === 1 ? `${source.label} – Simulation` : `${source.label} – Simulation ${n}`,
    type: "floorplan",
    simulationOf: source.id,
    simulation: { view: "plan" },
    splMap: { ...defaultSplMap, visible: true },
    // Placeholders: a stored Simulationsplan has no building. They are replaced by the
    // floorplan's whenever the page is resolved.
    paperId: source.paperId,
    orientation: source.orientation,
    scaleDenominator: source.scaleDenominator,
    groups: [],
    symbols: [],
    masks: [],
    coverages: [],
    walls: [],
    notes: [],
    legend: { ...source.legend, positionMm: { ...source.legend.positionMm }, notes: undefined, title: undefined },
    drawingBlock: { ...source.drawingBlock, positionMm: { ...source.drawingBlock.positionMm } },
    showTitleBlock: source.showTitleBlock,
    symbolSizeMm: source.symbolSizeMm,
    labelSizeMm: source.labelSizeMm,
  };
}
