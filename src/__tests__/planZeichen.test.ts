/** The picture a plan symbol is drawn with (SPEC-plansymbole-je-symbol.md, Task 136). */
import { describe, expect, it } from "vitest";
import type { FloorplanSymbolGroup } from "../types";
import { zeichenSchluessel, zeichenVon } from "../planZeichen";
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
