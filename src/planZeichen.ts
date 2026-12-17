/**
 * The picture a plan symbol is drawn with (SPEC-plansymbole-je-symbol.md). A symbol may carry
 * its own library symbol; then its layer is only the container — one layer "Elektro" holds
 * sockets, switches and luminaires side by side. Without one it shows its layer's picture,
 * as every plan did before. Screen, PDF, legend and lists ask `zeichenVon`, never the
 * fields themselves.
 */
import type { FloorplanSymbol, FloorplanSymbolGroup } from "./types";
import { istNormzeichen, symbolLibraryName, symbolLibraryOf } from "./symbolLibrary";

/** What of a layer decides how a symbol looks. */
export type ZeichenStil = Pick<
  FloorplanSymbolGroup,
  "shape" | "color" | "glyph" | "symbolImageSrc" | "symbolLibraryId" | "tintSymbol" | "symbolFill" | "outlineColor" | "outlineWidthMm"
>;

/** The only background a norm symbol may have. */
export const WEISSER_GRUND = "#ffffff";

/** A norm symbol (BHE, EN 60617) drawn from the library, not covered by an uploaded
 *  picture: it stays black, and only "Weißer Hintergrund" may be set. */
export function zeichenGesperrt(stil: Pick<ZeichenStil, "symbolLibraryId" | "symbolImageSrc">): boolean {
  return !stil.symbolImageSrc && istNormzeichen(stil.symbolLibraryId);
}

/**
 * The style as it is drawn: a norm symbol loses any tint and any fill but white, whatever
 * an old file or a caller left on the layer. Everything else passes through unchanged.
 */
export function normiert<S extends ZeichenStil>(stil: S): S {
  if (!zeichenGesperrt(stil)) return stil;
  const weiss = stil.symbolFill?.toLowerCase() === WEISSER_GRUND;
  if (!stil.tintSymbol && (weiss ? stil.symbolFill === WEISSER_GRUND : !stil.symbolFill)) return stil;
  return { ...stil, tintSymbol: undefined, symbolFill: weiss ? WEISSER_GRUND : undefined };
}

/**
 * The layer's style with the symbol's own library symbol in place of the layer's picture.
 * Returns the very layer object when the symbol brings nothing of its own, so memoised
 * callers keep their identity.
 */
export function zeichenVon<G extends ZeichenStil>(symbol: Pick<FloorplanSymbol, "symbolLibraryId"> | undefined, group: G): G {
  const eigenes = symbol?.symbolLibraryId;
  if (!eigenes || (eigenes === group.symbolLibraryId && !group.symbolImageSrc)) return group;
  // The symbol's own drawing wins over an uploaded picture of the layer, too.
  return { ...group, symbolLibraryId: eigenes, symbolImageSrc: undefined };
}

/** Which picture a style draws, as a key: one entry per distinct picture, for caches that
 *  rasterize once (the PDF). Undefined for a drawn shape. `groupId` names an uploaded
 *  picture, which is the layer's own. */
export function zeichenSchluessel(stil: ZeichenStil, groupId: string): string | undefined {
  if (stil.symbolImageSrc) return `bild:${groupId}`;
  if (!stil.symbolLibraryId) return undefined;
  stil = normiert(stil);
  return `zeichen:${stil.symbolLibraryId}|${stil.tintSymbol ? stil.color : ""}|${stil.symbolFill ?? ""}`;
}

/** The library symbol a symbol is drawn with, when it is one (its own or its layer's). */
export function zeichenIdVon(
  symbol: Pick<FloorplanSymbol, "symbolLibraryId"> | undefined,
  group: Pick<FloorplanSymbolGroup, "symbolLibraryId" | "symbolImageSrc">,
): string | undefined {
  if (symbol?.symbolLibraryId) return symbol.symbolLibraryId;
  return group.symbolImageSrc ? undefined : group.symbolLibraryId;
}

/** What a symbol stores to be drawn with `zeichenId` in `group`: nothing when the layer
 *  draws exactly that already, so a layer with one symbol stays as plans always were. */
export function eigenesZeichen(group: Pick<FloorplanSymbolGroup, "symbolLibraryId" | "symbolImageSrc">, zeichenId: string): string | undefined {
  return zeichenId === group.symbolLibraryId && !group.symbolImageSrc ? undefined : zeichenId;
}

/** A device's symbol takes its picture from the model, never by hand. */
export function istGeraetesymbol(symbol: Pick<FloorplanSymbol, "deviceNodeId">, group: Pick<FloorplanSymbolGroup, "templateId"> | undefined): boolean {
  return Boolean(symbol.deviceNodeId || group?.templateId);
}

/** The layer a palette symbol lands in when no free layer is active, by its library. */
export const EBENE_JE_BIBLIOTHEK: Record<string, string> = { qet: "Elektro", bhe: "Sicherheitstechnik" };

/**
 * Where a symbol dragged out of the palette goes (SPEC-plansymbole-je-symbol.md §3): into the
 * active layer when that is free (no device model) and not drawing another library — an
 * "Elektro" layer does not swallow a camera — else into "Elektro" or "Sicherheitstechnik",
 * which is made when missing. Never one layer per symbol any more.
 */
export function zielEbene(
  groups: readonly FloorplanSymbolGroup[],
  aktiveId: string | undefined,
  zeichenId: string,
): { groupId: string } | { neu: { label: string; symbolLibraryId: string } } {
  const bibliothek = symbolLibraryOf(zeichenId).key;
  const aktiv = groups.find((g) => g.id === aktiveId);
  if (aktiv && !aktiv.templateId && !aktiv.hidden
    && (!aktiv.symbolLibraryId || aktiv.symbolImageSrc || symbolLibraryOf(aktiv.symbolLibraryId).key === bibliothek)) {
    return { groupId: aktiv.id };
  }
  const label = EBENE_JE_BIBLIOTHEK[bibliothek] ?? symbolLibraryName(zeichenId);
  const vorhanden = groups.find((g) => !g.templateId && g.label.trim().toLowerCase() === label.toLowerCase());
  return vorhanden ? { groupId: vorhanden.id } : { neu: { label, symbolLibraryId: zeichenId } };
}

/** What the legend writes for a library symbol of a layer. */
export function zeichenText(group: Pick<FloorplanSymbolGroup, "zeichenTexte">, zeichenId: string): string {
  return group.zeichenTexte?.[zeichenId]?.trim() || symbolLibraryName(zeichenId);
}

/**
 * The symbols of a layer, counted per picture they are drawn with, in the order the legend
 * lists them: the layer's own picture first, then the others as they first appear. Key ""
 * is the layer's own picture; any other key is a library symbol id a symbol carries.
 */
export function zeichenDerEbene(
  group: Pick<FloorplanSymbolGroup, "id" | "symbolLibraryId" | "symbolImageSrc">,
  symbols: readonly Pick<FloorplanSymbol, "groupId" | "symbolLibraryId">[],
): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of symbols) {
    if (s.groupId !== group.id) continue;
    const key = s.symbolLibraryId ? eigenesZeichen(group, s.symbolLibraryId) ?? "" : "";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const keys = [...counts.keys()].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0));
  return keys.map((key) => ({ key, count: counts.get(key)! }));
}

/**
 * "Zeichen…" for a selection: the patch per symbol that draws it with `zeichenId`, or with its
 * layer's picture again when `zeichenId` is undefined. Device symbols are left out — their
 * picture comes from the model.
 */
export function zeichenPatches(
  page: { groups: readonly FloorplanSymbolGroup[]; symbols: readonly FloorplanSymbol[] },
  ids: readonly string[],
  zeichenId: string | undefined,
): Record<string, Pick<FloorplanSymbol, "symbolLibraryId">> {
  const patches: Record<string, Pick<FloorplanSymbol, "symbolLibraryId">> = {};
  for (const sym of page.symbols) {
    if (!ids.includes(sym.id)) continue;
    const group = page.groups.find((g) => g.id === sym.groupId);
    if (!group || istGeraetesymbol(sym, group)) continue;
    patches[sym.id] = { symbolLibraryId: zeichenId ? eigenesZeichen(group, zeichenId) : undefined };
  }
  return patches;
}
