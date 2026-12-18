import { describe, expect, it } from "vitest";
import { inventarKategorien } from "../inventar";
import type { FloorplanSymbol, FloorplanSymbolGroup } from "../types";
import type { SymbolLibraryCategory } from "../symbolLibrary";

const bibliothek = [
  { id: "qet/steckdosen", no: "11-13", label: "Steckdosen", section: "Elektro", library: "qet", symbols: [{ id: "qet/steckdosen/schuko", name: "Schutzkontaktsteckdose" }, { id: "qet/steckdosen/doppelt", name: "Doppelsteckdose" }] },
] as unknown as SymbolLibraryCategory[];
const gruppe = (id: string, label: string, symbolLibraryId?: string) => ({ id, label, symbolLibraryId }) as unknown as FloorplanSymbolGroup;
const symbol = (id: string, groupId: string) => ({ id, groupId, label: id }) as unknown as FloorplanSymbol;

describe("inventory of a plan", () => {
  it("sorts standard symbols under their chapter and everything else under its layer", () => {
    const groups = [gruppe("g1", "Schutzkontaktsteckdose", "qet/steckdosen/schuko"), gruppe("g2", "Doppelsteckdose", "qet/steckdosen/doppelt"), gruppe("g3", "Lautsprecher")];
    const kategorien = inventarKategorien([symbol("S1", "g1"), symbol("L1", "g3"), symbol("S2", "g2"), symbol("L2", "g3")], groups, bibliothek);
    expect(kategorien.map((k) => [k.id, k.label, k.symbols.map((s) => s.id)])).toEqual([
      ["inv:Steckdosen", "Steckdosen", ["S1", "S2"]],
      ["inv:Lautsprecher", "Lautsprecher", ["L1", "L2"]],
    ]);
  });

  it("falls back to the layer's name while the library is not loaded", () => {
    const kategorien = inventarKategorien([symbol("S1", "g1")], [gruppe("g1", "Schutzkontaktsteckdose", "qet/steckdosen/schuko")], []);
    expect(kategorien.map((k) => k.label)).toEqual(["Schutzkontaktsteckdose"]);
  });

  it("files a symbol with its own picture under that picture's chapter, not its layer's", () => {
    const sym = { ...symbol("S1", "g1"), symbolLibraryId: "qet/steckdosen/doppelt" } as FloorplanSymbol;
    const kategorien = inventarKategorien([sym, symbol("L1", "g1")], [gruppe("g1", "Elektro")], bibliothek);
    expect(kategorien.map((k) => [k.label, k.symbols.map((s) => s.id)])).toEqual([["Steckdosen", ["S1"]], ["Elektro", ["L1"]]]);
  });
});
