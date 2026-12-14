/**
 * The inventory of a plan: what stands on it, sorted into categories. A standard symbol goes
 * under the chapter of its library ("Steckdosen", "Leuchten"); anything else under the name
 * of its layer.
 */
import type { FloorplanSymbol, FloorplanSymbolGroup } from "./types";
import { findSymbolLibraryEntry, type SymbolLibraryCategory } from "./symbolLibrary";

export interface InventarKategorie {
  /** Stable across sessions: what the fold state and the user's order hang on. */
  id: string;
  label: string;
  symbols: FloorplanSymbol[];
}

export function inventarKategorien(
  symbols: readonly FloorplanSymbol[],
  groups: readonly FloorplanSymbolGroup[],
  bibliothek: SymbolLibraryCategory[],
): InventarKategorie[] {
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const labelJeGruppe = new Map<string, string>();
  const kategorien = new Map<string, InventarKategorie>();
  for (const sym of symbols) {
    let label = labelJeGruppe.get(sym.groupId);
    if (label === undefined) {
      const group = groupById.get(sym.groupId);
      label = findSymbolLibraryEntry(group?.symbolLibraryId, bibliothek)?.category.label || group?.label || "";
      labelJeGruppe.set(sym.groupId, label);
    }
    const id = `inv:${label}`;
    let kat = kategorien.get(id);
    if (!kat) kategorien.set(id, (kat = { id, label, symbols: [] }));
    kat.symbols.push(sym);
  }
  return [...kategorien.values()];
}
