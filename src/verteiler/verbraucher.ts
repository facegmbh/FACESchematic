/**
 * Circuits on the floor plan (SPEC-verteiler-grundriss.md): a symbol carries a reference to
 * an outgoing cable of a Verteiler, and everything else is derived here — which circuit a
 * symbol hangs on, what hangs on a circuit, what is dangling. Nothing about the circuit is
 * copied to the symbol.
 */
import type { FloorplanPage, FloorplanSymbol, SchematicPage, VerteilerAbgang, VerteilerElement, VerteilerElementArt, VerteilerPage } from "../types";
import { ebenenMitMehrerenZeichen, symbolArt, symbolBenennung, type SymbolArt } from "../planZeichen";
import { klemmenAusText } from "./formular";
import { alleAbgaenge, elementeHinzufuegen, findElement, kennzeichen, naechsteKlemme, vorfahren, type Befund, type NeuesElement } from "./model";

export interface StromkreisRef {
  pageId: string;
  abgangId: string;
}

export const stromkreisKey = (r: StromkreisRef) => `${r.pageId}:${r.abgangId}`;

export interface Stromkreis {
  ref: StromkreisRef;
  verteiler: VerteilerPage;
  /** The element the cable leaves from. */
  element: VerteilerElement;
  kanalNr?: string;
  abgang: VerteilerAbgang;
  /** The nearest overcurrent device feeding it, itself included. */
  schutz?: VerteilerElement;
  /** Kennzeichen of that device ("-1F3"), of the element when nothing protects it. */
  kennzeichen: string;
}

const SCHUTZ: ReadonlySet<VerteilerElementArt> = new Set<VerteilerElementArt>(["ls", "fils", "sicherung", "sls"]);

const verteilerSeiten = (pages: SchematicPage[]) => pages.filter((p): p is VerteilerPage => p.type === "verteiler");
const grundrisse = (pages: SchematicPage[]) => pages.filter((p): p is FloorplanPage => p.type === "floorplan");

/** Every outgoing cable of one Verteiler as a circuit, in plan order. */
export function stromkreiseVon(page: VerteilerPage): Stromkreis[] {
  const kz = kennzeichen(page);
  return alleAbgaenge(page).map(({ elementId, kanalNr, abgang }) => {
    const element = findElement(page, elementId)!;
    const schutz = [element, ...vorfahren(page, elementId)].find((x) => SCHUTZ.has(x.art));
    return {
      ref: { pageId: page.id, abgangId: abgang.id },
      verteiler: page,
      element,
      kanalNr,
      abgang,
      schutz,
      kennzeichen: kz.get((schutz ?? element).id) ?? "",
    };
  });
}

/** Every circuit of the project, Verteiler by Verteiler. */
export function stromkreise(pages: SchematicPage[]): Stromkreis[] {
  return verteilerSeiten(pages).flatMap(stromkreiseVon);
}

/** Circuits by their key, for looking up many symbols at once. */
export function stromkreisIndex(pages: SchematicPage[]): Map<string, Stromkreis> {
  return new Map(stromkreise(pages).map((s) => [stromkreisKey(s.ref), s]));
}

/** The circuit a symbol hangs on; null without a reference and when its target is gone. */
export function stromkreisVon(symbol: Pick<FloorplanSymbol, "stromkreis">, pages: SchematicPage[]): Stromkreis | null {
  if (!symbol.stromkreis) return null;
  return stromkreisIndex(pages).get(stromkreisKey(symbol.stromkreis)) ?? null;
}

/** What a circuit is called in a list of choices: "-1F3 · Steckdosen Küche". */
export function stromkreisName(s: Stromkreis): string {
  return [s.kennzeichen, s.abgang.ziel || s.schutz?.bezeichnung || s.element.bezeichnung || ""].filter(Boolean).join(" · ");
}

// ── What hangs on a circuit ───────────────────────────────────────────────────────────

export interface Verbraucher {
  plan: FloorplanPage;
  symbol: FloorplanSymbol;
  /** What it is called: its layer's name ("Steckdose"), or its picture's text in a layer
   *  holding several (`symbolBenennung`). */
  name: string;
  art?: SymbolArt;
}

/** The symbols on every circuit, over all floor plans; dangling references are left out. */
export function verbraucherJeAbgang(pages: SchematicPage[]): Map<string, Verbraucher[]> {
  const gueltig = stromkreisIndex(pages);
  const out = new Map<string, Verbraucher[]>();
  for (const plan of grundrisse(pages)) {
    const gruppen = new Map(plan.groups.map((g) => [g.id, g]));
    let mehrere: Set<string> | undefined;
    for (const symbol of plan.symbols) {
      if (!symbol.stromkreis) continue;
      const key = stromkreisKey(symbol.stromkreis);
      if (!gueltig.has(key)) continue;
      const list = out.get(key) ?? [];
      const g = gruppen.get(symbol.groupId);
      mehrere ??= ebenenMitMehrerenZeichen(plan);
      list.push({ plan, symbol, name: g ? symbolBenennung(symbol, g, mehrere.has(g.id)) : "", art: symbolArt(symbol, g) });
      out.set(key, list);
    }
  }
  return out;
}

/** "6 × Steckdose, 2 × Leuchte · EG": counts per name, then the plans they stand on. */
export function verbraucherText(list: Verbraucher[]): string {
  if (!list.length) return "";
  const zahl = new Map<string, number>();
  for (const v of list) zahl.set(v.name || "Symbol", (zahl.get(v.name || "Symbol") ?? 0) + 1);
  const plaene = [...new Set(list.map((v) => v.plan.label))];
  return `${[...zahl].map(([g, n]) => `${n} × ${g}`).join(", ")} · ${plaene.join(", ")}`;
}

/** A name for a cable without one, from what hangs on it: "Steckdose, Leuchte EG". */
export function verbraucherVorschlag(list: Verbraucher[]): string {
  const namen = [...new Set(list.map((v) => v.name).filter(Boolean))];
  const plaene = [...new Set(list.map((v) => v.plan.label))];
  return [namen.join(", "), plaene.join(", ")].filter(Boolean).join(" ");
}

/** The texts of one Verteiler's circuits by Abgang id, for its lists and its form. */
export function verbraucherTexte(page: VerteilerPage, pages: SchematicPage[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, list] of verbraucherJeAbgang(pages)) {
    if (list[0].symbol.stromkreis!.pageId === page.id) out.set(key.slice(page.id.length + 1), verbraucherText(list));
  }
  return out;
}

// ── Checks ────────────────────────────────────────────────────────────────────────────

export interface ToterVerweis {
  planId: string;
  symbolId: string;
}

/** Symbols whose circuit is gone: the Verteiler was deleted, or the cable was. */
export function toteVerweise(pages: SchematicPage[]): ToterVerweis[] {
  const gueltig = stromkreisIndex(pages);
  const out: ToterVerweis[] = [];
  for (const plan of grundrisse(pages)) {
    for (const s of plan.symbols) {
      if (s.stromkreis && !gueltig.has(stromkreisKey(s.stromkreis))) out.push({ planId: plan.id, symbolId: s.id });
    }
  }
  return out;
}

/** Once a Verteiler is linked to the floor plan at all: its cables nothing hangs on. */
export function verknuepfungsBefunde(page: VerteilerPage, pages: SchematicPage[]): Befund[] {
  const texte = verbraucherTexte(page, pages);
  if (texte.size === 0) return [];
  return alleAbgaenge(page)
    .filter((r) => !texte.has(r.abgang.id))
    .map((r) => ({ elementId: r.elementId, abgangId: r.abgang.id, text: `${r.abgang.ziel || "Abgang"}: im Grundriss hängt nichts daran.` }));
}

// ── A new circuit from the selection ──────────────────────────────────────────────────

export type StromkreisVorlage = "steckdose" | "leuchte" | "herd";

/** Breaker and cable of a new circuit by what hangs on it (decided 13.12.2026). */
export const STROMKREIS_VORLAGEN: Record<StromkreisVorlage, { titel: string; element: NeuesElement; adern: number; querschnittMm2: number }> = {
  steckdose: { titel: "Steckdosen · B16 · 3×2,5", element: { art: "ls", pole: "1P", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 16 } }, adern: 3, querschnittMm2: 2.5 },
  leuchte: { titel: "Licht · B10 · 3×1,5", element: { art: "ls", pole: "1P", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 10 } }, adern: 3, querschnittMm2: 1.5 },
  herd: { titel: "Herd · B16 3P · 5×2,5", element: { art: "ls", pole: "3P", bezeichnung: "", kennwerte: { charakteristik: "B", nennstromA: 16 } }, adern: 5, querschnittMm2: 2.5 },
};

/** Which template what hangs on it suggests (`symbolArt`): a switch sits on a lighting
 *  circuit; an outlet when nothing is known. */
export function vorlageFuer(art: SymbolArt | undefined): StromkreisVorlage {
  if (art === "herd") return "herd";
  if (art === "leuchte" || art === "schalter") return "leuchte";
  return "steckdose";
}

/** Where a new circuit can go: behind an RCD, a back-up fuse or the supply. */
export function stromkreisPlaetze(page: VerteilerPage): { id: string; name: string }[] {
  const kz = kennzeichen(page);
  const hinter: VerteilerElementArt[] = ["fi", "sicherung", "sls", "hauptschalter"];
  return page.elemente
    .filter((e) => hinter.includes(e.art))
    .map((e) => ({ id: e.id, name: [kz.get(e.id) ?? "", e.bezeichnung ?? ""].filter(Boolean).join(" · ") }));
}

/**
 * A breaker with one outgoing cable behind `parentId`, on the strip used last and its next
 * free terminals. Throws a VerteilerFehler when the place cannot feed it (three phases
 * behind a single-phase RCD).
 */
export function stromkreisAusAuswahl(
  page: VerteilerPage,
  parentId: string,
  vorlage: StromkreisVorlage,
  ziel: string,
): { page: VerteilerPage; elementId: string; abgangId: string } {
  const v = STROMKREIS_VORLAGEN[vorlage];
  const drei = v.element.pole === "3P";
  const leisten = alleAbgaenge(page).map((r) => r.abgang.klemmleiste).filter((l): l is string => !!l);
  const klemmleiste = leisten.at(-1) ?? "-X1";
  const start = Number(naechsteKlemme(page, klemmleiste));
  const nummern = drei ? [start, start + 1, start + 2] : [start];
  const r = elementeHinzufuegen(page, parentId, [{
    ...v.element,
    abgaenge: [{
      ziel,
      klemmleiste,
      klemmen: klemmenAusText(nummern.join(", "), drei),
      leitung: { typ: "NYM-J", adern: v.adern, querschnittMm2: v.querschnittMm2 },
    }],
  }]);
  const elementId = r.ids[0];
  return { page: r.page, elementId, abgangId: findElement(r.page, elementId)!.abgaenge[0].id };
}

// ── Colours ───────────────────────────────────────────────────────────────────────────

const FARBEN = ["#e11d48", "#2563eb", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#be185d", "#65a30d", "#ea580c", "#4f46e5", "#0d9488", "#a16207"];
export const OHNE_STROMKREIS_FARBE = "#9ca3af";
/** The tag under a symbol is written this much smaller than the symbol's number. */
export const STROMKREIS_SCHILD_FAKTOR = 0.8;

/** One colour per circuit that has symbols on it, in the Verteiler's plan order. */
export function stromkreisFarben(pages: SchematicPage[]): Map<string, string> {
  const belegt = verbraucherJeAbgang(pages);
  const out = new Map<string, string>();
  for (const s of stromkreise(pages)) {
    const key = stromkreisKey(s.ref);
    if (belegt.has(key)) out.set(key, FARBEN[out.size % FARBEN.length]);
  }
  return out;
}
