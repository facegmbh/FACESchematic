import { useSchematicStore, loadSpecLookup, speakerDeviceLookup } from "./store";
import { resolveSimulationPage } from "./simulationPlan";
import { withExportFeedback } from "./exportFile";
import { t } from "./i18n";

/**
 * Run the floorplan PDF export from current store state.
 * Shared by the floorplan toolbar's Export PDF button and File → Export so both
 * behave identically.
 */
export async function runFloorplanExport(onlyPageId?: string): Promise<void> {
  const { exportFloorplanPdf } = await import("./floorplanPdf");
  const state = useSchematicStore.getState();
  const planPages = state.pages.filter((p) => p.type === "floorplan");
  if (planPages.length === 0) {
    state.addToast(t("No floorplans to export. Add a floorplan page via the page tabs first."), "info");
    return;
  }
  // A Simulationsplan prints as its floorplan's building and loudspeakers with its own map.
  const speakers = speakerDeviceLookup(state);
  const pages = state.pages.map((p) =>
    p.type === "floorplan" && p.simulationOf
      ? resolveSimulationPage(p, state.pages, (s) => Boolean(speakers(s.deviceNodeId ?? "", s)?.isSpeaker))
      : p,
  );
  await withExportFeedback(() => exportFloorplanPdf({
    kabelEinstellungen: state.kabelEinstellungen ?? undefined,
    cableNamingScheme: state.cableNamingScheme,
    pages,
    nodes: state.nodes,
    edges: state.edges,
    loadSpecLookup: loadSpecLookup(state),
    // The level map needs the loudspeaker behind each symbol: its acoustic data, its tap
    // and how it hangs.
    speakerLookup: speakerDeviceLookup(state),
    // The heatmap needs to resolve each access point's radio, and to honour a measured
    // wall calibration rather than silently printing the defaults.
    customTemplates: state.customTemplates,
    wallMaterials: state.wallMaterials,
    schematicName: state.schematicName,
    titleBlock: state.titleBlock,
    companyProfile: state.companyProfile,
    onlyPageId,
  }));
}
