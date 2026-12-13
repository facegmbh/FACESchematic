import { useCallback, useEffect, useMemo, useState } from "react";
import { useSchematicStore, speakerDeviceLookup } from "../store";
import { resolveSimulationPage, simulationSource } from "../simulationPlan";
import SimulationToolbar from "./SimulationToolbar";
import SimulationSectionView from "./SimulationSectionView";
import SimulationOptionsPanel from "./SimulationOptionsPanel";
import FloorplanToolbar from "./FloorplanToolbar";
import FloorplanSidebar from "./FloorplanSidebar";
import FloorplanOptionsPanel from "./FloorplanOptionsPanel";
import FloorplanRenderer, { type Selection } from "./FloorplanRenderer";
import type { FloorplanPage as FloorplanPageType } from "../types";
import type { WallCandidateSet } from "../pdfWalls";
import { useFloorplanPanelTab } from "../floorplanPanelTab";

/** Active tool on a floorplan page. `place` drops symbols of the active group on click,
 *  `note` drops a free text note, `erase` drags out a white cover over part of the
 *  underlay, `calibrate` collects two reference points to scale the underlay, `straighten`
 *  two points along a line that should be level or plumb and turns the underlay to match. */
export type FloorplanTool = "select" | "place" | "note" | "erase" | "calibrate" | "straighten" | "coverage" | "wall" | "structure" | "cable" | "room" | "measure";

export default function FloorplanPage() {
  const activePage = useSchematicStore((s) => s.activePage);
  const pages = useSchematicStore((s) => s.pages);

  const [tool, setToolState] = useState<FloorplanTool>("select");
  const setPanelTab = useFloorplanPanelTab((s) => s.setTab);
  // Drawing walls is planning: show the wall list, so each run appears as it is drawn.
  // A coverage area is selected once drawn, and that turns the panel to its properties.
  const setTool = useCallback((next: FloorplanTool) => {
    setToolState(next);
    if (next === "wall") setPanelTab("planning");
  }, [setPanelTab]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  // Amplifier line new symbols are numbered on (loudspeaker plans): "4" → 4.1, 4.2 …
  const [activeLine, setActiveLine] = useState("");
  // What is selected on the sheet. Lives here so the renderer draws the highlight and the
  // options panel on the right shows the selected symbol's properties.
  const [selection, setSelection] = useState<Selection>({ kind: "none" });
  // Wall candidates read out of the PDF, laid over the plan to be picked one by one.
  // Session state only — a picked candidate becomes a wall, the rest is forgotten.
  const [wallCandidates, setWallCandidates] = useState<WallCandidateSet | null>(null);
  // Cameras picked in the plan list whose coverage areas alone stay on screen — to see what
  // one camera covers among twenty overlapping wedges. Session only, never saved, never
  // exported, and tied to the page it was picked on so switching plans drops it.
  const [coverageFocus, setCoverageFocusState] = useState<{ pageId: string; ids: string[] } | null>(null);
  const setCoverageFocus = useCallback((ids: string[]) => {
    setCoverageFocusState(ids.length > 0 && activePage ? { pageId: activePage, ids } : null);
  }, [activePage]);

  const nodes = useSchematicStore((s) => s.nodes);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const page = pages.find((p) => p.id === activePage);
  // A Simulationsplan is drawn as its floorplan's building and loudspeakers with its own
  // map on top; everything below works on that resolved page as on any floorplan.
  const fp = useMemo(() => {
    if (!page || page.type !== "floorplan") return null;
    if (!page.simulationOf) return page as FloorplanPageType;
    const lookup = speakerDeviceLookup({ customTemplates, nodes, pages });
    return resolveSimulationPage(page, pages, (s) => Boolean(lookup(s.deviceNodeId ?? "", s)?.isSpeaker));
  }, [page, pages, nodes, customTemplates]);
  // "Im Grundriss zeigen" from the Verteiler: the symbols on that circuit become the
  // selection, so the sheet frames them and the panel shows what they share.
  const stromkreisFokus = useSchematicStore((s) => s.stromkreisFokus);
  const setStromkreisFokus = useSchematicStore((s) => s.setStromkreisFokus);
  useEffect(() => {
    if (!stromkreisFokus || !fp) return;
    const ids = fp.symbols
      .filter((s) => s.stromkreis?.pageId === stromkreisFokus.pageId && s.stromkreis.abgangId === stromkreisFokus.abgangId)
      .map((s) => s.id);
    if (ids.length) setSelection({ kind: "symbols", ids });
    setStromkreisFokus(null);
  }, [stromkreisFokus, fp, setStromkreisFokus]);
  // The same from an Abgang or a connection for its cables.
  const kabelFokus = useSchematicStore((s) => s.kabelFokus);
  const setKabelFokus = useSchematicStore((s) => s.setKabelFokus);
  useEffect(() => {
    if (!kabelFokus || !fp || kabelFokus.pageId !== fp.id) return;
    const id = kabelFokus.ids.find((x) => (fp.cables ?? []).some((c) => c.id === x));
    if (id) { setSelection({ kind: "cable", id }); setPanelTab("properties"); }
    setKabelFokus(null);
  }, [kabelFokus, fp, setKabelFokus, setPanelTab]);
  if (!page || !fp) return null;
  const isSimulation = Boolean(fp.simulationOf);
  const focusIds = coverageFocus?.pageId === fp.id ? coverageFocus.ids : [];

  // The stored id can go stale (group deleted, page switched) — fall back to the first
  // group so placing never lands in a group that no longer exists.
  const effectiveGroupId = fp.groups.some((g) => g.id === activeGroupId)
    ? activeGroupId
    : fp.groups[0]?.id ?? null;

  return (
    <div className="flex flex-1 overflow-hidden flex-col">
      {isSimulation
        ? <SimulationToolbar page={fp} source={simulationSource(page, pages)} />
        : <FloorplanToolbar page={fp} tool={tool} onToolChange={setTool} wallCandidates={wallCandidates} onWallCandidatesChange={setWallCandidates} />}
      <div className="flex flex-1 overflow-hidden">
        {/* No device list on a simulation: loudspeakers are placed on the floorplan. */}
        {!isSimulation && <FloorplanSidebar page={fp} selection={selection} onSelectionChange={setSelection} coverageFocus={focusIds} onCoverageFocusChange={setCoverageFocus} />}
        {isSimulation && fp.simulation?.view === "section" ? <SimulationSectionView page={fp} /> : <FloorplanRenderer
          page={fp}
          tool={tool}
          onToolChange={setTool}
          activeGroupId={effectiveGroupId}
          onActiveGroupChange={setActiveGroupId}
          activeLine={activeLine}
          selection={selection}
          onSelectionChange={setSelection}
          wallCandidates={wallCandidates}
          onWallCandidatesChange={setWallCandidates}
          coverageFocus={focusIds}
        />}
        {isSimulation ? (
          <SimulationOptionsPanel page={fp} selectedSymbols={selection.kind === "symbols" ? fp.symbols.filter((s) => selection.ids.includes(s.id)) : []} />
        ) : <FloorplanOptionsPanel
          page={fp}
          activeLine={activeLine}
          onActiveLineChange={setActiveLine}
          activeGroupId={effectiveGroupId}
          onActiveGroupChange={setActiveGroupId}
          selection={selection}
          onSelectionChange={setSelection}
        />}
      </div>
    </div>
  );
}
