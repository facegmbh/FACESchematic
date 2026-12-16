/** The picture a plan symbol is drawn with (SPEC-plansymbole-je-symbol.md, Task 136). */
import { describe, expect, it } from "vitest";
import type { FloorplanSymbolGroup } from "../types";
import { normiert, WEISSER_GRUND, zeichenGesperrt, zeichenSchluessel, zeichenVon } from "../planZeichen";
import { istNormzeichen } from "../symbolLibrary";

const elektro = { id: "g", label: "Elektro", shape: "circle", color: "#0a0", symbolLibraryId: "qet:11-13-steckdosen/a" } as FloorplanSymbolGroup;

describe("zeichenVon", () => {
  it("gives the layer itself when the symbol brings nothing of its own (an old plan)", () => {
    expect(zeichenVon({}, elektro)).toBe(elektro);
    expect(zeichenVon(undefined, elektro)).toBe(elektro);
    expect(zeichenVon({ symbolLibraryId: "qet:11-13-steckdosen/a" }, elektro)).toBe(elektro);
  });

  it("draws the symbol's own picture in its layer", () => {
    const z = zeichenVon({ symbolLibraryId: "qet:11-15-leuchten/b" }, elektro);
    expect(z.symbolLibraryId).toBe("qet:11-15-leuchten/b");
    expect(z.label).toBe("Elektro");
  });

  it("puts the symbol's own picture over an uploaded picture of the layer", () => {
    const z = zeichenVon({ symbolLibraryId: "qet:11-15-leuchten/b" }, { ...elektro, symbolImageSrc: "data:image/png;base64,x" });
    expect(z.symbolImageSrc).toBeUndefined();
    expect(z.symbolLibraryId).toBe("qet:11-15-leuchten/b");
  });
});

describe("zeichenSchluessel", () => {
  it("one key per distinct picture, none for a drawn shape", () => {
    expect(zeichenSchluessel(elektro, "g")).toBe("zeichen:qet:11-13-steckdosen/a||");
    expect(zeichenSchluessel({ ...elektro, symbolFill: "#ffffff" }, "g")).toBe("zeichen:qet:11-13-steckdosen/a||#ffffff");
    expect(zeichenSchluessel({ ...elektro, symbolImageSrc: "data:x" }, "g")).toBe("bild:g");
    expect(zeichenSchluessel({ ...elektro, symbolLibraryId: undefined }, "g")).toBeUndefined();
  });
});

describe("istNormzeichen", () => {
  it("flags every symbol of both libraries — security and electrical", () => {
    expect(istNormzeichen("9-1-kameras/fix-dome")).toBe(true);
    expect(istNormzeichen("qet:11-13-steckdosen/en-60617-11-13-04")).toBe(true);
    expect(istNormzeichen(undefined)).toBe(false);
    expect(istNormzeichen("")).toBe(false);
  });
});

describe("Normzeichen gesperrt", () => {
  it("a library symbol is locked, an uploaded picture or a drawn shape is not", () => {
    expect(zeichenGesperrt(elektro)).toBe(true);
    expect(zeichenGesperrt({ ...elektro, symbolImageSrc: "data:x" })).toBe(false);
    expect(zeichenGesperrt({ ...elektro, symbolLibraryId: undefined })).toBe(false);
  });

  it("draws a norm symbol black — no tint, no fill but white", () => {
    expect(normiert({ ...elektro, tintSymbol: true, symbolFill: "#ffcc00" })).toMatchObject({ tintSymbol: undefined, symbolFill: undefined });
    expect(normiert({ ...elektro, tintSymbol: true, symbolFill: "#FFFFFF" })).toMatchObject({ tintSymbol: undefined, symbolFill: WEISSER_GRUND });
    expect(normiert(elektro)).toBe(elektro);
    const weiss = { ...elektro, symbolFill: WEISSER_GRUND };
    expect(normiert(weiss)).toBe(weiss);
  });

  it("leaves a shape or an uploaded picture as it is", () => {
    const form = { ...elektro, symbolLibraryId: undefined, symbolFill: "#ffcc00" };
    expect(normiert(form)).toBe(form);
  });

  it("the PDF key ignores a tint it will not draw", () => {
    expect(zeichenSchluessel({ ...elektro, tintSymbol: true, symbolFill: "#ffcc00" }, "g")).toBe(zeichenSchluessel(elektro, "g"));
  });
});
