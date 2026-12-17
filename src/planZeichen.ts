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

/** A layer made for one device model draws that model's picture; its symbols never carry
 *  their own. A symbol linked to a device in a free layer ("Elektro") may — the model says
 *  nothing about how a socket is drawn. */
export function istGeraetesymbol(group: Pick<FloorplanSymbolGroup, "templateId"> | undefined): boolean {
  return Boolean(group?.templateId);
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
    if (!group || istGeraetesymbol(group)) continue;
    patches[sym.id] = { symbolLibraryId: zeichenId ? eigenesZeichen(group, zeichenId) : undefined };
  }
  return patches;
}

// ── What a symbol is (SPEC-plansymbole-je-symbol.md §4) ────────────────────────────────

/** What the plan knows a symbol to be: checks, circuits and data cabling ask this, never a
 *  layer's name. */
export type SymbolArt = "datendose" | "steckdose" | "leuchte" | "herd" | "schalter" | "schrank";

/** A layer named after data outlets. */
const DATENDOSE = /daten|netzwerk|fernmelde|keystone|\blan\b|rj\s?-?45|\bcat\b|cat\.?\s?\d|\bdata\b|network/i;
/** A layer or symbol named after a cabinet or board. */
export const SCHRANK_NAME = /verteil|schrank|rack|patch|(^|[\s-])[uh]v\s*\d*\b/i;

/** How layer names have always been read, first match wins: "Lichtschalter" is a switch,
 *  "Netzwerkschrank" a cabinet, "Herdanschlussdose" a cooker. */
const NACH_NAME: [SymbolArt, RegExp][] = [
  ["schrank", SCHRANK_NAME],
  ["datendose", DATENDOSE],
  ["herd", /herd|kochfeld|backofen/i],
  ["steckdose", /steckdose|socket|outlet/i],
  ["schalter", /schalter|taster|dimmer/i],
  ["leuchte", /leucht|licht|lampe|strahler|spot/i],
];

/** The same for the names of the library's symbols, which are narrower: "Zweiwegverteiler"
 *  is an aerial splitter, "Fernmeldeleitung" a line, "Hupe mit Blitzlicht" a siren,
 *  "Steckdose mit verriegeltem Schalter" a socket, "Schalter mit Kontrolleuchte" a switch. */
const NACH_ZEICHEN: [SymbolArt, RegExp][] = [
  ["datendose", /fernmeldesteckdose|keystone|datendose|rj\s?-?45/i],
  ["schrank", /^verteiler\b|hausanschlu|schrank|\brack\b/i],
  ["herd", /herd|kochfeld|backofen/i],
  ["steckdose", /steckdose/i],
  ["schalter", /schalter|taster|dimmer|schaltuhr/i],
  ["leuchte", /leucht|lampe|scheinwerfer/i],
];

const erste = (regeln: [SymbolArt, RegExp][], text: string) => regeln.find(([, re]) => re.test(text))?.[0];

/** What a layer's name says it holds; undefined for "Elektro" and every other container. */
export const artAusName = (name: string): SymbolArt | undefined => erste(NACH_NAME, name);

/** Is a layer of this name a layer of data outlets? */
export const istDatendose = (name: string): boolean => DATENDOSE.test(name);

/** Connectors of an outlet as a name says: "Datendose 2-fach", "Keystone 2-fach (Duplex)",
 *  "Doppeldose" → 2. */
export function portsAusName(name: string): number {
  const fach = name.match(/(\d)\s*[-–]?\s*(fach|x|port)/i);
  if (fach) return Math.max(1, Number(fach[1]));
  if (/dreifach|triple/i.test(name)) return 3;
  if (/doppel|zweifach|double|duplex/i.test(name)) return 2;
  return 1;
}

/** What a library symbol is, by its name in the catalogue. */
function artDesZeichens(id: string | undefined): SymbolArt | undefined {
  if (!id) return undefined;
  return erste(NACH_ZEICHEN, symbolLibraryName(id));
}

type ArtEbene = Pick<FloorplanSymbolGroup, "label" | "symbolLibraryId" | "symbolImageSrc">;

/**
 * What a symbol is. A symbol with its own picture is what that picture is. Otherwise its
 * layer's name decides, as on every plan so far — "Steckdosen Küche", "Datendose 2-fach" —
 * and a layer whose name says nothing ("Elektro") is what its picture is.
 */
export function symbolArt(symbol: Pick<FloorplanSymbol, "symbolLibraryId"> | undefined, group: ArtEbene | undefined): SymbolArt | undefined {
  if (!group) return undefined;
  const eigenes = symbol?.symbolLibraryId && eigenesZeichen(group, symbol.symbolLibraryId);
  if (eigenes) return artDesZeichens(eigenes);
  return artAusName(group.label) ?? artDesZeichens(zeichenIdVon(undefined, group));
}

/** Connectors of a data outlet by its picture — "Keystone 2-fach (Duplex)" → 2 — and, when
 *  it draws its layer's picture, by the layer's name too ("Datendose 2-fach"). */
export function dosenPorts(symbol: Pick<FloorplanSymbol, "symbolLibraryId">, group: ArtEbene | undefined): number {
  if (!group) return 1;
  const eigenes = symbol.symbolLibraryId && eigenesZeichen(group, symbol.symbolLibraryId);
  if (eigenes) return portsAusName(symbolLibraryName(eigenes));
  const id = zeichenIdVon(undefined, group);
  return Math.max(portsAusName(group.label), id ? portsAusName(symbolLibraryName(id)) : 1);
}

/**
 * What a symbol is called in lists — the circuit list, a new circuit's name: its layer's
 * name, or — in a layer holding several pictures — the text of its picture, as the legend
 * writes it. `mehrere` says whether its layer holds several (`zeichenDerEbene`).
 */
export function symbolBenennung(
  symbol: Pick<FloorplanSymbol, "symbolLibraryId">,
  group: Pick<FloorplanSymbolGroup, "label" | "symbolLibraryId" | "symbolImageSrc" | "zeichenTexte">,
  mehrere: boolean,
): string {
  if (!mehrere) return group.label;
  const id = zeichenIdVon(symbol, group);
  return id ? zeichenText(group, id) : group.label;
}

/** Ids of the layers of a page that hold more than one picture. */
export function ebenenMitMehrerenZeichen(page: { groups: readonly FloorplanSymbolGroup[]; symbols: readonly FloorplanSymbol[] }): Set<string> {
  return new Set(page.groups.filter((g) => zeichenDerEbene(g, page.symbols).length > 1).map((g) => g.id));
}

// ── Turning (§5) ───────────────────────────────────────────────────────────────────────

/** A rotation turned on by `by` degrees, kept in 0–360 so repeated presses never pile up
 *  to 3600°. */
export function turnedBy(current: number | undefined, by: number): number {
  const d = (((current ?? 0) + by) % 360 + 360) % 360;
  return Math.round(d * 100) / 100;
}

/** The step the turn buttons take. The fine step stays on R / Shift+R and in the field. */
export const DREH_SCHRITT = 90;

/** Turn every symbol by `grad` from its own angle — two at 0° and 45° stand at 90° and 135°
 *  after one ⟳, never both at the first one's angle. One patch per symbol, for
 *  `patchFloorplanSymbols`: panel, context menu and keyboard all turn through here. */
export function drehe(symbole: readonly Pick<FloorplanSymbol, "id" | "rotationDeg">[], grad: number): Record<string, Pick<FloorplanSymbol, "rotationDeg">> {
  return Object.fromEntries(symbole.map((s) => [s.id, { rotationDeg: turnedBy(s.rotationDeg, grad) }]));
}
