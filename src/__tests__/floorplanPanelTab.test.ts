import { describe, it, expect } from "vitest";
import { tabForSelection } from "../floorplanPanelTab";

describe("tabForSelection", () => {
  it("turns to Properties for anything that has properties of its own", () => {
    for (const kind of ["symbols", "coverage", "wall", "mask", "note"]) expect(tabForSelection(kind)).toBe("properties");
  });
  it("turns to the Sheet tab for the legend box and the drawing block", () => {
    expect(tabForSelection("legend")).toBe("sheet");
    expect(tabForSelection("drawing")).toBe("sheet");
  });
  it("leaves the panel alone when nothing or the underlay is selected", () => {
    for (const kind of ["none", "underlay", "dimension"]) expect(tabForSelection(kind)).toBeNull();
  });
});
