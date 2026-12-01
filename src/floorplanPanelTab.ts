import { create } from "zustand";

/**
 * Which tab of the floorplan's right panel is showing, under the layers that stay pinned at
 * its top (asked for 30.11.2026: "die Ebenen sollten immer im oberen Teil der Leiste fest
 * sein und die Eigenschaften darunter umschaltbar").
 *
 *  - "properties": what is selected — a symbol with its coverage or its picture, a free
 *    area, a wall, a cover, a note. With nothing selected, the active layer's settings.
 *  - "planning": what the installation does — execution plan, walls, Wi-Fi, materials,
 *    the list of coverage areas.
 *  - "sheet": how the sheet reads — numbering, amplifier lines, legend, drawing block,
 *    erased areas, notes.
 *
 * A small store of its own, because the sheet has to be able to turn the panel.
 */
export type FloorplanPanelTab = "properties" | "planning" | "sheet";

export const FLOORPLAN_PANEL_TABS: readonly FloorplanPanelTab[] = ["properties", "planning", "sheet"];

export const useFloorplanPanelTab = create<{ tab: FloorplanPanelTab; setTab: (tab: FloorplanPanelTab) => void }>((set) => ({
  tab: "properties",
  setTab: (tab) => set({ tab }),
}));

/** Where selecting something on the sheet turns the panel: to its properties, or — for the
 *  legend box and the drawing block, which are the sheet's own furniture — to the sheet tab.
 *  Null leaves the panel where the planner put it (nothing selected, the underlay, which
 *  is set in the toolbar). */
export function tabForSelection(kind: string): FloorplanPanelTab | null {
  switch (kind) {
    case "symbols":
    case "coverage":
    case "wall":
    case "structure":
    case "mask":
    case "note":
      return "properties";
    case "legend":
    case "drawing":
      return "sheet";
    default:
      return null;
  }
}
