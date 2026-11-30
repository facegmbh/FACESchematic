import { describe, it, expect, beforeEach, vi } from "vitest";
import { DEFAULT_TOOLBAR_PREFS, clickToolbarTab, loadToolbarPrefs, parseToolbarPrefs, saveToolbarPrefs } from "../floorplanToolbarPrefs";

describe("floorplan toolbar tabs", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
  });

  it("starts on the underlay, unfolded", () => {
    expect(loadToolbarPrefs()).toEqual({ tab: "underlay", collapsed: false });
  });

  it("opens another tab, and folds and unfolds with the open one", () => {
    const sheet = clickToolbarTab(DEFAULT_TOOLBAR_PREFS, "sheet");
    expect(sheet).toEqual({ tab: "sheet", collapsed: false });
    const folded = clickToolbarTab(sheet, "sheet");
    expect(folded).toEqual({ tab: "sheet", collapsed: true });
    expect(clickToolbarTab(folded, "sheet")).toEqual({ tab: "sheet", collapsed: false });
    // A folded toolbar opens straight onto the tab that was clicked.
    expect(clickToolbarTab(folded, "symbols")).toEqual({ tab: "symbols", collapsed: false });
  });

  it("remembers the choice across a reload", () => {
    saveToolbarPrefs({ tab: "symbols", collapsed: true });
    expect(loadToolbarPrefs()).toEqual({ tab: "symbols", collapsed: true });
  });

  it("works without storage at all", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    expect(loadToolbarPrefs()).toEqual(DEFAULT_TOOLBAR_PREFS);
    expect(() => saveToolbarPrefs({ tab: "sheet", collapsed: false })).not.toThrow();
  });

  it("ignores a stored value it does not understand", () => {
    expect(parseToolbarPrefs("{not json")).toEqual(DEFAULT_TOOLBAR_PREFS);
    expect(parseToolbarPrefs(JSON.stringify({ tab: "layers", collapsed: "yes" }))).toEqual(DEFAULT_TOOLBAR_PREFS);
  });
});
