import { describe, it, expect, afterEach } from "vitest";
import {
  createDefaultLegend,
  floorplanKindPreset,
  isOwnLegendHeading,
  legendLinesTitleOf,
  legendNotesTitleOf,
  legendTitleOf,
} from "../floorplan";
import { getLocale, setLocale } from "../i18n";
import type { FloorplanPage } from "../types";

const paper = { paperId: "A1", orientation: "landscape" } as const;

function page(over: Partial<FloorplanPage> = {}): Pick<FloorplanPage, "legend"> {
  return { legend: createDefaultLegend(paper), ...over } as Pick<FloorplanPage, "legend">;
}

afterEach(() => setLocale("en"));

describe("legend headings follow the interface language", () => {
  it("heads a fresh plan in the language the user is working in", () => {
    setLocale("de");
    const de = page();
    expect(legendTitleOf(de)).toBe("LEGENDE & MONTAGE");
    expect(legendNotesTitleOf(de)).toBe("MONTAGEHINWEISE");

    setLocale("en");
    expect(legendTitleOf(de)).toBe("LEGEND");
    expect(legendNotesTitleOf(de)).toBe("INSTALLATION NOTES");
  });

  it("bakes nothing into a new legend, so switching language moves it too", () => {
    const legend = createDefaultLegend(paper);
    expect(legend.title).toBeUndefined();
    expect(legend.notesTitle).toBeUndefined();
  });

  it("keeps a heading somebody typed, in whatever language", () => {
    const typed = page({ legend: { ...createDefaultLegend(paper), title: "Schallplan Erdgeschoss" } } as Partial<FloorplanPage>);
    setLocale("de");
    expect(legendTitleOf(typed)).toBe("Schallplan Erdgeschoss");
    setLocale("en");
    expect(legendTitleOf(typed)).toBe("Schallplan Erdgeschoss");
  });

  it("treats a heading we wrote ourselves as untouched, in either language", () => {
    // This is what lets an older project catch up: it was saved with our own English
    // heading, and nobody ever typed it.
    expect(isOwnLegendHeading("LEGEND")).toBe(true);
    // A trade heading is no longer "ours": a plan has no kind, so it was put there on purpose.
    expect(isOwnLegendHeading("BESCHALLUNG - LEGENDE & MONTAGE")).toBe(false);
    expect(isOwnLegendHeading("MONTAGEHINWEISE")).toBe(true);
    expect(isOwnLegendHeading("Schallplan Erdgeschoss")).toBe(false);
    expect(isOwnLegendHeading(undefined)).toBe(false);

    const old = page({ legend: { ...createDefaultLegend(paper), title: "LEGEND" } } as Partial<FloorplanPage>);
    setLocale("de");
    expect(legendTitleOf(old)).toBe("LEGENDE & MONTAGE");
  });

  it("keeps a trade heading that was written onto the page, in any language", () => {
    // A plan has no kind any more; a sound-system heading on it was put there on purpose
    // (migration or Claude's preset) and is not swapped for the plain default.
    const legend = (title: string) => page({ legend: { ...createDefaultLegend(paper), title } } as Partial<FloorplanPage>);
    setLocale("en");
    expect(legendTitleOf(legend("BESCHALLUNG - LEGENDE & MONTAGE"))).toBe("BESCHALLUNG - LEGENDE & MONTAGE");
    expect(legendTitleOf(legend("WI-FI COVERAGE - LEGEND & MOUNTING"))).toBe("WI-FI COVERAGE - LEGEND & MOUNTING");
    setLocale("de");
    expect(legendLinesTitleOf(page())).toBe("LINIEN / ENDSTUFENKANÄLE");
  });

  it("gives every kind a full set of headings in both languages", () => {
    for (const locale of ["en", "de"] as const) {
      for (const kind of ["generic", "wifi", "loudspeaker"] as const) {
        const p = floorplanKindPreset(kind, locale);
        expect(p.legendTitle.length).toBeGreaterThan(0);
        expect(p.legendNotesTitle.length).toBeGreaterThan(0);
        expect(p.legendLinesTitle.length).toBeGreaterThan(0);
        expect(p.fieldLabels).toHaveLength(6);
        expect(p.revisionHeaders).toHaveLength(5);
      }
    }
    // The label template is geometry, not language — it must not drift between the two.
    for (const kind of ["generic", "wifi", "loudspeaker"] as const) {
      expect(floorplanKindPreset(kind, "de").labelTemplate).toBe(floorplanKindPreset(kind, "en").labelTemplate);
    }
  });

  it("writes the drawing block's own labels in the working language", () => {
    setLocale("de");
    expect(floorplanKindPreset("generic").fieldLabels[0]).toBe("Bauvorhaben");
    setLocale("en");
    expect(floorplanKindPreset("generic").fieldLabels[0]).toBe("Project");
    expect(getLocale()).toBe("en");
  });
});
