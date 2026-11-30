/**
 * Which tab of the floorplan toolbar is open, and whether the toolbar is folded away.
 *
 * Asked for 30.11.2026 after a field test: the toolbar had grown into two wrapped rows of
 * everything at once. It is now three tabs — Sheet, Underlay, Symbols — and clicking the open
 * tab folds the row down to the tabs alone. A per-browser convenience: kept in localStorage,
 * and a browser that refuses storage simply starts on the default every time.
 */
export type FloorplanToolbarTab = "sheet" | "underlay" | "symbols";

export const FLOORPLAN_TOOLBAR_TABS: readonly FloorplanToolbarTab[] = ["sheet", "underlay", "symbols"];

export interface FloorplanToolbarPrefs {
  tab: FloorplanToolbarTab;
  collapsed: boolean;
}

/** The underlay comes first: importing the architect's plan is what a new page needs. */
export const DEFAULT_TOOLBAR_PREFS: FloorplanToolbarPrefs = { tab: "underlay", collapsed: false };

const KEY = "faceschematic.floorplanToolbar";

export function parseToolbarPrefs(raw: string | null): FloorplanToolbarPrefs {
  if (!raw) return DEFAULT_TOOLBAR_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<FloorplanToolbarPrefs>;
    return {
      tab: FLOORPLAN_TOOLBAR_TABS.includes(v.tab as FloorplanToolbarTab) ? (v.tab as FloorplanToolbarTab) : DEFAULT_TOOLBAR_PREFS.tab,
      collapsed: v.collapsed === true,
    };
  } catch {
    return DEFAULT_TOOLBAR_PREFS;
  }
}

export function loadToolbarPrefs(): FloorplanToolbarPrefs {
  try {
    return parseToolbarPrefs(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_TOOLBAR_PREFS;
  }
}

export function saveToolbarPrefs(prefs: FloorplanToolbarPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Private window or blocked storage: the choice lasts until the page is left.
  }
}

/** A click on a tab: the open tab folds the toolbar or unfolds it, another tab opens. */
export function clickToolbarTab(prefs: FloorplanToolbarPrefs, tab: FloorplanToolbarTab): FloorplanToolbarPrefs {
  if (tab === prefs.tab) return { tab, collapsed: !prefs.collapsed };
  return { tab, collapsed: false };
}
