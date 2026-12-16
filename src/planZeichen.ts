/**
 * The picture a plan symbol is drawn with (SPEC-plansymbole-je-symbol.md). A symbol may carry
 * its own library symbol; then its layer is only the container — one layer "Elektro" holds
 * sockets, switches and luminaires side by side. Without one it shows its layer's picture,
 * as every plan did before. Screen, PDF, legend and lists ask `zeichenVon`, never the
 * fields themselves.
 */
import type { FloorplanSymbol, FloorplanSymbolGroup } from "./types";
import { istNormzeichen } from "./symbolLibrary";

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
