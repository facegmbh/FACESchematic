/**
 * A layer named after something electrical takes its EN 60617-11 symbol — sockets, switches
 * and luminaires are never drawn as a bare shape (Jean-Luc, 13.12.2026).
 */
import { afterEach, describe, expect, it } from "vitest";
import { __setSymbolLibraryForTests, elektroSymbolFuerName, type SymbolLibraryCategory } from "../symbolLibrary";
import { useSchematicStore } from "../store";
import type { FloorplanPage } from "../types";

const qet = (no: string, label: string, symbols: [string, string][]): SymbolLibraryCategory => ({
  id: `qet:${no}`, no, label, section: "EN 60617-11", library: "qet",
  symbols: symbols.map(([id, name]) => ({ id: `qet:${no}/${id}`, name })),
});
const BIBLIOTHEK: SymbolLibraryCategory[] = [
  { id: "9-1", no: "9.1", label: "Kameras", section: "Video", symbols: [{ id: "9-1-kameras/fix-dome", name: "Fix Dome" }] },
  qet("11-13", "Steckdosen", [["schuko", "Schutzkontaktsteckdose"], ["fm", "Fernmeldesteckdose, allgemein"]]),
  qet("11-14", "Schalter", [["schalter", "Schalter, allgemein"], ["taster", "Taster"]]),
  qet("11-15", "Leuchten", [["leuchte", "Leuchte, allgemein"], ["not", "Sicherheitsleuchte, Notleuchte"]]),
];

afterEach(() => __setSymbolLibraryForTests([]));

describe("Schaltzeichen aus dem Namen der Ebene", () => {
  it("finds socket, data socket, switch, push-button and luminaire, plural or with a room", () => {
    const f = (name: string) => elektroSymbolFuerName(name, BIBLIOTHEK);
    expect(f("Steckdose")).toBe("qet:11-13/schuko");
    expect(f("Steckdosen Küche")).toBe("qet:11-13/schuko");
    expect(f("Datendosen")).toBe("qet:11-13/fm");
    expect(f("Schalter")).toBe("qet:11-14/schalter");
    expect(f("Taster Flur")).toBe("qet:11-14/taster");
    expect(f("Leuchten")).toBe("qet:11-15/leuchte");
    expect(f("Licht Büro")).toBe("qet:11-15/leuchte");
    expect(f("Notleuchte")).toBe("qet:11-15/not");
  });

  it("leaves everything else alone", () => {
    const f = (name: string) => elektroSymbolFuerName(name, BIBLIOTHEK);
    expect(f("Kamera")).toBeUndefined();
    expect(f("Lautsprecher")).toBeUndefined();
    expect(f("Group 1")).toBeUndefined();
    expect(f("")).toBeUndefined();
    expect(elektroSymbolFuerName("Steckdose", [])).toBeUndefined();
  });

  it("gives a new layer its symbol, not a renamed one, and keeps one chosen by hand", () => {
    __setSymbolLibraryForTests(BIBLIOTHEK);
    const st = () => useSchematicStore.getState();
    const plan = st().addFloorplanPage("EG");
    const gruppe = (id: string) => (st().pages.find((p) => p.id === plan) as FloorplanPage).groups.find((g) => g.id === id)!;
    const a = st().addFloorplanGroup(plan, { label: "Steckdose" });
    expect(gruppe(a).symbolLibraryId).toBe("qet:11-13/schuko");
    const b = st().addFloorplanGroup(plan, { label: "Gruppe" });
    expect(gruppe(b).symbolLibraryId).toBeUndefined();
    // Renaming sets no symbol any more: the layer is a container (SPEC-plansymbole-je-symbol.md §3).
    st().updateFloorplanGroup(plan, b, { label: "Leuchten" });
    expect(gruppe(b).symbolLibraryId).toBeUndefined();
    const c = st().addFloorplanGroup(plan, { label: "Schalter", symbolLibraryId: "qet:11-14/taster" });
    expect(gruppe(c).symbolLibraryId).toBe("qet:11-14/taster");
    st().updateFloorplanGroup(plan, c, { label: "Steckdose" });
    expect(gruppe(c).symbolLibraryId).toBe("qet:11-14/taster");
  });
});
