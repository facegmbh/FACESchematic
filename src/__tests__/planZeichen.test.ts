/** The picture a plan symbol is drawn with (SPEC-plansymbole-je-symbol.md, Task 136). */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FloorplanSymbolGroup } from "../types";
import { dosenPorts, drehe, normiert, symbolArt, WEISSER_GRUND, zeichenDerEbene, zeichenGesperrt, zeichenPatches, zeichenSchluessel, zeichenVon, zielEbene } from "../planZeichen";
import type { FloorplanSymbol } from "../types";
import { __setSymbolLibraryForTests, istNormzeichen } from "../symbolLibrary";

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

describe("Ebene als Behälter", () => {
  const g = (id: string, rest: Partial<FloorplanSymbolGroup> = {}) => ({ id, label: id, shape: "circle", color: "#000", ...rest }) as FloorplanSymbolGroup;
  const SOCKET = "qet:11-13-steckdosen/a";
  const KAMERA = "9-1-kameras/fix-dome";

  it("a palette symbol goes into the active free layer of the same library", () => {
    const groups = [g("Elektro", { symbolLibraryId: SOCKET }), g("frei")];
    expect(zielEbene(groups, "Elektro", "qet:11-14-schalter/b")).toEqual({ groupId: "Elektro" });
    expect(zielEbene(groups, "frei", KAMERA)).toEqual({ groupId: "frei" });
  });

  it("else into Elektro or Sicherheitstechnik, made when missing — never a layer per symbol", () => {
    const groups = [g("Elektro", { symbolLibraryId: SOCKET }), g("Geräte", { templateId: "tpl" })];
    // A camera does not land in the active Elektro layer, nor in a device layer.
    expect(zielEbene(groups, "Elektro", KAMERA)).toEqual({ neu: { label: "Sicherheitstechnik", symbolLibraryId: KAMERA } });
    expect(zielEbene(groups, "Geräte", "qet:11-14-schalter/b")).toEqual({ groupId: "Elektro" });
    expect(zielEbene([], undefined, SOCKET)).toEqual({ neu: { label: "Elektro", symbolLibraryId: SOCKET } });
    expect(zielEbene([g("x", { label: "elektro" })], undefined, SOCKET)).toEqual({ groupId: "x" });
  });

  it("counts a layer's symbols per picture, its own first", () => {
    const sy = [
      { groupId: "e", symbolLibraryId: "qet:b" },
      { groupId: "e" },
      { groupId: "e", symbolLibraryId: SOCKET },
      { groupId: "anders" },
    ];
    expect(zeichenDerEbene(g("e", { symbolLibraryId: SOCKET }), sy)).toEqual([{ key: "", count: 2 }, { key: "qet:b", count: 1 }]);
  });

  it("Zeichen… sets each symbol's own picture, none where the layer draws it, and leaves a model's layer alone", () => {
    const page = {
      groups: [g("e", { symbolLibraryId: SOCKET }), g("d", { templateId: "tpl" })],
      symbols: [
        { id: "1", groupId: "e" }, { id: "2", groupId: "e", symbolLibraryId: "qet:b" },
        { id: "3", groupId: "d" }, { id: "4", groupId: "e", deviceNodeId: "n" },
      ] as FloorplanSymbol[],
    };
    // "4" is linked to a device but lies in a free layer: its picture is the planner's.
    expect(zeichenPatches(page, ["1", "2", "3", "4"], "qet:c")).toEqual({ "1": { symbolLibraryId: "qet:c" }, "2": { symbolLibraryId: "qet:c" }, "4": { symbolLibraryId: "qet:c" } });
    expect(zeichenPatches(page, ["1", "2"], SOCKET)).toEqual({ "1": { symbolLibraryId: undefined }, "2": { symbolLibraryId: undefined } });
    expect(zeichenPatches(page, ["2"], undefined)).toEqual({ "2": { symbolLibraryId: undefined } });
  });
});

describe("symbolArt (§4)", () => {
  const Q = (no: string, label: string, symbols: [string, string][]) => ({
    id: `qet:${no}`, no, label, section: "", library: "qet" as const, symbols: symbols.map(([id, name]) => ({ id: `qet:${no}/${id}`, name })),
  });
  beforeEach(() => __setSymbolLibraryForTests([
    Q("11-13", "Steckdosen", [["sd", "Schutzkontaktsteckdose"], ["fm", "Fernmeldesteckdose, allgemein"], ["k2", "Fernmeldesteckdose, Keystone 2-fach (Duplex)"], ["vs", "Steckdose mit verriegeltem Schalter"]]),
    Q("11-14", "Schalter", [["kl", "Schalter mit Kontrolleuchte"]]),
    Q("11-15", "Leuchten", [["l", "Leuchte, allgemein"]]),
    Q("11-12", "Einspeisungen", [["v", "Verteiler"]]),
    Q("11-07", "Verteiler und Richtungskoppler", [["zw", "Zweiwegverteiler"]]),
    Q("arch", "Architektur", [["hupe", "Hupe Aussenbereich mit Blitzlicht"]]),
  ]));
  afterEach(() => __setSymbolLibraryForTests([]));
  const elektro = { id: "e", label: "Elektro", symbolLibraryId: "qet:11-13/sd" };

  it("in a layer „Elektro“: a Keystone duplex is a data outlet with 2 ports, a socket a socket", () => {
    const duplex = { symbolLibraryId: "qet:11-13/k2" };
    expect(symbolArt(duplex, elektro)).toBe("datendose");
    expect(dosenPorts(duplex, elektro)).toBe(2);
    expect(symbolArt({}, elektro)).toBe("steckdose");
    expect(symbolArt({ symbolLibraryId: "qet:11-15/l" }, elektro)).toBe("leuchte");
    expect(symbolArt({ symbolLibraryId: "qet:11-12/v" }, elektro)).toBe("schrank");
  });

  it("reads the library's names narrowly", () => {
    expect(symbolArt({ symbolLibraryId: "qet:11-13/vs" }, elektro)).toBe("steckdose");
    expect(symbolArt({ symbolLibraryId: "qet:11-14/kl" }, elektro)).toBe("schalter");
    expect(symbolArt({ symbolLibraryId: "qet:11-07/zw" }, elektro)).toBeUndefined();
    expect(symbolArt({ symbolLibraryId: "qet:arch/hupe" }, elektro)).toBeUndefined();
  });

  it("an old plan goes by its layer's name, the picture only when the name says nothing", () => {
    expect(symbolArt({}, { label: "Datendose 2-fach", symbolLibraryId: "qet:11-13/fm" })).toBe("datendose");
    expect(dosenPorts({}, { label: "Datendose 2-fach", symbolLibraryId: "qet:11-13/fm" })).toBe(2);
    expect(symbolArt({}, { label: "Herd", symbolLibraryId: "qet:11-13/sd" })).toBe("herd");
    expect(symbolArt({}, { label: "Lichtschalter" })).toBe("schalter");
    expect(symbolArt({}, { label: "Netzwerkschrank" })).toBe("schrank");
    expect(symbolArt({}, { label: "Lautsprecher" })).toBeUndefined();
    expect(symbolArt({}, { label: "Elektro", symbolImageSrc: "data:x", symbolLibraryId: "qet:11-13/sd" })).toBeUndefined();
    expect(symbolArt({}, undefined)).toBeUndefined();
  });

  it("a symbol's own picture wins over its layer's name", () => {
    expect(symbolArt({ symbolLibraryId: "qet:11-15/l" }, { label: "Steckdosen", symbolLibraryId: "qet:11-13/sd" })).toBe("leuchte");
    expect(dosenPorts({ symbolLibraryId: "qet:11-13/fm" }, { label: "Datendose 2-fach", symbolLibraryId: "qet:11-13/k2" })).toBe(1);
  });
});

describe("drehe (§5)", () => {
  it("turns every symbol from its own angle, within 0–359°", () => {
    expect(drehe([{ id: "a" }, { id: "b", rotationDeg: 45 }], 90)).toEqual({ a: { rotationDeg: 90 }, b: { rotationDeg: 135 } });
    expect(drehe([{ id: "a", rotationDeg: 300 }, { id: "b" }], 90)).toEqual({ a: { rotationDeg: 30 }, b: { rotationDeg: 90 } });
    expect(drehe([{ id: "a" }], -90)).toEqual({ a: { rotationDeg: 270 } });
  });
});
