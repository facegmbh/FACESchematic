/**
 * The plan symbol libraries: BHE for security engineering, EN 60617-11 for electrical and
 * telecom installation.
 *
 * The BHE (Bundesverband Sicherheitstechnik) publishes one symbol per component, and plans
 * handed to an installer, an insurer or a Sachverständiger are read against them. Drawing a
 * camera as a triangle is fine for a workshop sketch and wrong for a Anlagenbeschreibung.
 * The same holds for sockets, switches and luminaires: an electrician reads EN 60617-11.
 *
 * What ships is the index, not the artwork: every symbol is an SVG fetched by id, so a plan
 * file carries the id — nothing about the drawing itself travels through a project file, and
 * re-drawn artwork reaches old plans.
 *
 * Each library is one served directory with a catalog.json:
 *  - bhe — public/symbols/bhe/, not in the source tree: the drawings are BHE member material
 *    and this repository is public (see BHE_SYMBOLS.md). Ids carry no prefix, as they always
 *    have, so every plan drawn so far stays valid.
 *  - qet — public/symbols/qet/, committed: converted from the QElectroTech collection, CC-BY
 *    (tools/qetSymbols.mjs, SPEC-plansymbole-elektro.md). Ids start with "qet:".
 * Both are loaded at startup and independently of each other; until one answers — and
 * forever, on a build that does not carry it — its lookups say "nothing" and the app draws
 * the shapes it always drew.
 */

export type SymbolLibraryKey = "bhe" | "qet";

export interface SymbolLibraryDef {
  key: SymbolLibraryKey;
  /** Where the artwork is served from. Same origin, so a canvas drawn from it stays clean
   *  and the PDF export can rasterize it. */
  base: string;
  /** What every id of this library starts with. Empty for BHE, which came first. */
  prefix: string;
  label: string;
  /** For the picker's switch. */
  short: string;
  /** Where the source and its licence are stated, if anywhere public. */
  licenseUrl?: string;
  /** Its drawings are norm symbols (Normzeichen): defined black line art that a plan hands
   *  over as is — no colour, fill or outline of the planner's, only a white background
   *  (SPEC-plansymbole-je-symbol.md). */
  normzeichen: boolean;
}

/** In the order the picker lists them. */
export const SYMBOL_LIBRARIES: readonly SymbolLibraryDef[] = [
  { key: "bhe", base: "/symbols/bhe/", prefix: "", label: "BHE Sicherheitstechnik", short: "BHE", normzeichen: true },
  {
    key: "qet",
    base: "/symbols/qet/",
    prefix: "qet:",
    label: "EN 60617-11 Installation",
    short: "EN 60617-11",
    licenseUrl: "/symbols/qet/LICENSE.md",
    normzeichen: true,
  },
];

export interface SymbolLibrarySymbol {
  /** "<category>/<name>", e.g. "9-1-kameras/fix-dome" or "qet:11-13-steckdosen/en-60617-11-13-04".
   *  Stable: it is what a plan stores. */
  id: string;
  /** As the source names it, e.g. "Schwenk-Neige Kamera". */
  name: string;
}

export interface SymbolLibraryCategory {
  id: string;
  /** The source's own numbering, e.g. "9.1" (BHE) or "11-13" (EN 60617-11). May be empty. */
  no: string;
  label: string;
  /** The top-level chapter, e.g. "Video-Überwachungstechnik". */
  section: string;
  /** Which library it belongs to. Set by the loader; absent means BHE. */
  library?: SymbolLibraryKey;
  symbols: SymbolLibrarySymbol[];
}

export interface SymbolLibraryHit {
  id: string;
  name: string;
  category: SymbolLibraryCategory;
}

/** The BHE directory. Kept for callers that predate the second library. */
export const SYMBOL_LIBRARY_BASE = "/symbols/bhe/";

const byLibrary: Record<SymbolLibraryKey, SymbolLibraryCategory[]> = { bhe: [], qet: [] };
const loadingByLibrary: Record<SymbolLibraryKey, Promise<SymbolLibraryCategory[]> | null> = { bhe: null, qet: null };
let loaded: SymbolLibraryCategory[] = [];

function rebuild(): void {
  loaded = SYMBOL_LIBRARIES.flatMap((lib) => byLibrary[lib.key]);
}

export function symbolLibraryCategories(): SymbolLibraryCategory[] {
  return loaded;
}

/** Is this library id a norm symbol (BHE security or EN 60617 electrical)? Such a symbol is
 *  drawn as defined — black, at most on a white background. */
export function istNormzeichen(id: string | undefined): boolean {
  return Boolean(id) && symbolLibraryOf(id!).normzeichen;
}

/** The library an id belongs to — by prefix, BHE when there is none. */
export function symbolLibraryOf(id: string): SymbolLibraryDef {
  return SYMBOL_LIBRARIES.find((lib) => lib.prefix && id.startsWith(lib.prefix)) ?? SYMBOL_LIBRARIES[0];
}

export function categoryLibrary(category: SymbolLibraryCategory): SymbolLibraryKey {
  return category.library ?? "bhe";
}

/** Fetch one catalogue. A refusal is not kept: the FACE server only hands the BHE library
 *  to a signed-in browser (docker/nginx.conf), and the first call comes before anyone has
 *  signed in. The next call — after the sign-in — asks again. */
function loadOne(lib: SymbolLibraryDef): Promise<SymbolLibraryCategory[]> {
  const running = loadingByLibrary[lib.key];
  if (running) return running;
  const attempt: Promise<SymbolLibraryCategory[]> = fetch(`${lib.base}catalog.json`)
    .then((res) => {
      if (res.status === 401 || res.status === 403 || res.status >= 500) {
        if (loadingByLibrary[lib.key] === attempt) loadingByLibrary[lib.key] = null;
        return { categories: [] };
      }
      return res.ok ? res.json() : { categories: [] };
    })
    .then((data: { categories?: SymbolLibraryCategory[] }) => {
      const categories = Array.isArray(data.categories) ? data.categories : [];
      byLibrary[lib.key] = categories.map((c) => ({ ...c, library: lib.key }));
      rebuild();
      return byLibrary[lib.key];
    })
    .catch(() => {
      byLibrary[lib.key] = [];
      rebuild();
      return byLibrary[lib.key];
    });
  loadingByLibrary[lib.key] = attempt;
  return attempt;
}

/** Fetch every catalogue once. Safe to call from anywhere and as often as you like: a
 *  library already loaded or loading is not asked again, and a build without one resolves
 *  to the others rather than failing. */
export function loadSymbolLibrary(): Promise<SymbolLibraryCategory[]> {
  return Promise.all(SYMBOL_LIBRARIES.map(loadOne)).then(() => loaded);
}

/** Tests drive the catalogue directly rather than over the network. Categories without a
 *  `library` count as BHE. */
export function __setSymbolLibraryForTests(categories: SymbolLibraryCategory[]): void {
  for (const lib of SYMBOL_LIBRARIES) {
    byLibrary[lib.key] = categories.filter((c) => categoryLibrary(c) === lib.key);
    loadingByLibrary[lib.key] = Promise.resolve(byLibrary[lib.key]);
  }
  rebuild();
}

/** Is any artwork installed on this build — or, with `library`, that library's? */
export function symbolLibraryInstalled(
  categories: SymbolLibraryCategory[] = loaded,
  library?: SymbolLibraryKey,
): boolean {
  return library ? categories.some((c) => categoryLibrary(c) === library) : categories.length > 0;
}

export function symbolLibraryUrl(id: string): string {
  const lib = symbolLibraryOf(id);
  return `${lib.base}${id.slice(lib.prefix.length)}.svg`;
}

export function findSymbolLibraryEntry(
  id: string | undefined,
  categories: SymbolLibraryCategory[] = loaded,
): SymbolLibraryHit | undefined {
  if (!id) return undefined;
  for (const category of categories) {
    const symbol = category.symbols.find((s) => s.id === id);
    if (symbol) return { id: symbol.id, name: symbol.name, category };
  }
  return undefined;
}

/** What to call a symbol in the UI. A plan drawn on a build with the library open on one
 *  without it still says something sensible rather than showing a raw id. */
export function symbolLibraryName(
  id: string | undefined,
  categories: SymbolLibraryCategory[] = loaded,
): string {
  if (!id) return "";
  const hit = findSymbolLibraryEntry(id, categories);
  if (hit) return hit.name;
  const tail = id.split("/").pop() ?? id;
  return tail.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** Free-text search over name and category. Matches at the start of a word rank first —
 *  typing "dome" should offer Fix-Dome before "Vandalismusgeschützte Domekuppel". */
export function searchSymbolLibrary(
  query: string,
  categories: SymbolLibraryCategory[] = loaded,
  limit = 80,
): SymbolLibraryHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: { hit: SymbolLibraryHit; score: number }[] = [];
  for (const category of categories) {
    const inCategory = `${category.no} ${category.label} ${category.section}`.toLowerCase().includes(q);
    for (const symbol of category.symbols) {
      const name = symbol.name.toLowerCase();
      let score = -1;
      if (name.startsWith(q)) score = 3;
      else if (new RegExp(`\\b${escapeRegExp(q)}`).test(name)) score = 2;
      else if (name.includes(q)) score = 1;
      else if (inCategory) score = 0;
      if (score >= 0) hits.push({ hit: { id: symbol.id, name: symbol.name, category }, score });
    }
  }
  return hits
    // Same name in two places — EN 60617-11 has "Schutzkontaktsteckdose" both in its 11-13
    // chapter and among the unnumbered Architektur drawings: the numbered chapter is the
    // standard's own, so it comes first.
    .sort((a, b) =>
      b.score - a.score ||
      a.hit.name.localeCompare(b.hit.name, "de") ||
      Number(!a.hit.category.no) - Number(!b.hit.category.no))
    .slice(0, limit)
    .map((h) => h.hit);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Which library symbol a device type asks for — BHE first, then EN 60617-11.
 *
 * Short abbreviations are anchored (\bpir\b, not /pir/): unanchored they hide inside
 * ordinary words — "aspirating" carries a pir, "patch-panel" an atc — and a switch then
 * comes out wearing a motion detector.
 *
 * The rules are written against the CD's numbering and its German names rather than against
 * exact ids: the chapter a symbol lives in is fixed by the BHE, the file name is not, and a
 * rule that finds nothing simply yields nothing — the device then keeps the drawn shape it
 * has always had. That is why every rule may list several names, narrowest first.
 */
interface AssignmentRule {
  /** Which library the rule draws from. Absent = BHE. */
  library?: SymbolLibraryKey;
  /** Matched against the device type, lower-cased. */
  device: RegExp;
  /** Matched against the category number ("9.1", "11-13") — the chapter. A category without
   *  a number ("Architektur") is matched by its label. */
  chapter: RegExp;
  /** Candidate names inside that chapter, best first. */
  names: RegExp[];
}

const ASSIGNMENT_RULES: AssignmentRule[] = [
  // ── 9 Video-Überwachungstechnik ──
  { device: /ptz|speed.?dome|schwenk/, chapter: /^9\.1$/, names: [/speed.?dome/, /schwenk/, /kamera/] },
  { device: /thermal|thermo|waerme|wärme.?kamera/, chapter: /^9\.1$/, names: [/thermal|thermo/, /kamera/] },
  { device: /dome/, chapter: /^9\.1$/, names: [/fix.?dome/, /dome/, /kamera/] },
  { device: /bullet|tube/, chapter: /^9\.1$/, names: [/bullet/, /kamera/] },
  { device: /camera|kamera/, chapter: /^9\.1$/, names: [/fix.?dome/, /boxkamera/, /kamera/] },
  { device: /nvr|recorder|rekorder|aufzeichnung/, chapter: /^9\.5$/, names: [/^nvr/, /aufzeichnung digital/] },
  { device: /monitor|display|screen/, chapter: /^9\.5$/, names: [/^monitor/] },
  { device: /ir.?(strahler|illuminator)|infrared.?illuminator/, chapter: /^9\.2$/, names: [/ir strahler/] },

  // ── 1 Einbruchmeldetechnik ──
  // Narrowest name first, always: "Rauchmelder" also matches "Ansaugrauchmelder", and the
  // first symbol in a chapter that matches at all is the one taken.
  { device: /motion|\bpir\b|bewegung/, chapter: /^1$/, names: [/infrarot bewegungsmelder/, /bewegungsmelder/] },
  { device: /glass|glasbruch/, chapter: /^1$/, names: [/glasbruchmelder passiv/, /glasbruchmelder/] },
  { device: /door.?contact|magnet|reed|oeffnung|öffnung/, chapter: /^1$/, names: [/^magnetkontakt/, /oeffnungskontakt/] },
  { device: /panic|holdup|ueberfall|überfall/, chapter: /^1$/, names: [/ueberfallmelder/] },

  // ── 4 Signalgeber ──
  { device: /strobe|blitz|beacon|optical.?signal/, chapter: /^4$/, names: [/signalgeber optisch/] },
  { device: /siren|sounder|sirene|horn/, chapter: /^4$/, names: [/^sirene/, /signalgeber akustisch/] },

  // ── 5 Brandmeldetechnik ──
  { device: /aspirat|ansaug/, chapter: /^5$/, names: [/ansaugrauchmelder/] },
  { device: /smoke|rauchmelder/, chapter: /^5$/, names: [/^rauchmelder/, /ionisationsrauchmelder/] },
  { device: /heat.?detector|waermemelder|wärmemelder/, chapter: /^5$/, names: [/^waermemelder maximal/, /^waermemelder/] },

  // ── 7 Zentralen ──
  { device: /fire.?panel|\bbma\b|\bbmz\b|brandmelderzentrale/, chapter: /^7$/, names: [/brandmelderzentrale/] },
  { device: /alarm.?panel|intrusion|einbruchmelderzentrale|\bemz\b/, chapter: /^7$/, names: [/einbruchmelderzentrale/, /komb melderzentrale/] },
  { device: /transmitter|uebertragungsgeraet|übertragungsgerät|\batc\b/, chapter: /^7$/, names: [/uebertragungsgeraet/] },

  // ── 10 Zutrittssteuerung ──
  { device: /fingerprint|biometric/, chapter: /^10$/, names: [/fingerprintleser/, /biometrischer leser/] },
  { device: /card.?reader|kartenleser|zutritt|access.?control/, chapter: /^10$/, names: [/zutrittskontrollterminal/, /ausweis- und identifikationssystem/] },
  { device: /pin.?pad|tastatur/, chapter: /^10$/, names: [/pin-tastatur/] },

  // ── 6 Schalteinrichtungen ──
  { device: /keypad|bedienteil|schalteinrichtung/, chapter: /^6$/, names: [/schalteinrichtung geistig/, /schalteinr/] },
  { device: /blockschloss|schluesselschalter|key.?switch/, chapter: /^6$/, names: [/schluesselschalter/] },

  // ── 3 Gefahrenwarnanlage ──
  { device: /water|wasser/, chapter: /^3$/, names: [/wassermelder/] },
  { device: /co.?detector|kohlenmonoxid/, chapter: /^3$/, names: [/gasmelder kohlenmonoxid/] },
  { device: /gas/, chapter: /^3$/, names: [/gasmelder brennbare/, /gasmelder/] },

  // ── EN 60617-11 (QElectroTech) — only after every BHE rule ──
  // Security devices keep their BHE symbol; these cover what the BHE does not draw. Device
  // types are kebab-case ("network-switch", "moving-light"), so every pattern is anchored
  // on "-" or the ends: a bare /switch/ would turn a network switch into a light switch,
  // and a bare /light/ a moving head into a ceiling luminaire. Loudspeakers, microphones,
  // wall plates and stage lighting keep the shapes the AV plans have always used.
  // The data socket before the power socket: "data-socket" also ends in "-socket".
  {
    library: "qet",
    device: /(^|-)(data-socket|data-outlet|network-outlet|rj45-outlet|datendose|netzwerkdose|telecom-outlet|fernmeldesteckdose)($|-)/,
    chapter: /^11-13$/,
    names: [/^fernmeldesteckdose/],
  },
  {
    library: "qet",
    device: /(^|-)(socket|outlet|schuko|steckdose)($|-)/,
    chapter: /^11-13$/,
    names: [/^schutzkontaktsteckdose$/, /^steckdose, allgemein$/],
  },
  {
    library: "qet",
    device: /(^|-)(light-switch|wall-switch|lichtschalter|serienschalter|wechselschalter|kreuzschalter|schalter)($|-)/,
    chapter: /^11-14$/,
    names: [/^schalter, allgemein$/],
  },
  {
    library: "qet",
    device: /(^|-)(push-?button|taster|klingeltaster|doorbell-button)($|-)/,
    chapter: /^11-14$/,
    names: [/^taster$/],
  },
  {
    library: "qet",
    device: /(^|-)(emergency-light|exit-sign|notleuchte|sicherheitsleuchte|rettungszeichenleuchte)($|-)/,
    chapter: /^11-15$/,
    names: [/^sicherheitsleuchte, notleuchte/, /^sicherheitsleuchte/],
  },
  {
    library: "qet",
    device: /(^|-)(downlight|spotlight|spot-light)($|-)/,
    chapter: /^11-15$/,
    names: [/^punktleuchte$/],
  },
  {
    library: "qet",
    device: /(^|-)(luminaire|leuchte|ceiling-light|wall-light|light-fixture|lamp|lampe|licht|deckenleuchte|wandleuchte)($|-)/,
    chapter: /^11-15$/,
    names: [/^leuchte, allgemein$/],
  },
  {
    library: "qet",
    device: /(^|-)(energy-meter|electricity-meter|power-meter|zaehler|zähler|stromzaehler|stromzähler)($|-)/,
    chapter: /^Zähler$/,
    names: [/^wattstundenzähler \(en 60617\)$/, /^wattstundenzähler$/, /^energiezähler$/],
  },
  {
    library: "qet",
    device: /(^|-)(door-opener|door-strike|tueroeffner|türöffner)($|-)/,
    chapter: /^11-16$/,
    names: [/^türöffner$/],
  },
];

export function defaultSymbolLibraryIdFor(
  deviceType: string | undefined,
  categories: SymbolLibraryCategory[] = loaded,
): string | undefined {
  const type = (deviceType ?? "").toLowerCase();
  if (!type) return undefined;
  for (const rule of ASSIGNMENT_RULES) {
    if (!rule.device.test(type)) continue;
    const library = rule.library ?? "bhe";
    const chapters = categories.filter((c) => categoryLibrary(c) === library && rule.chapter.test(c.no || c.label));
    for (const name of rule.names) {
      for (const category of chapters) {
        const symbol = category.symbols.find((s) => name.test(s.name.toLowerCase()));
        if (symbol) return symbol.id;
      }
    }
  }
  return undefined;
}

/**
 * The standard symbol for a layer named after something electrical ("Steckdosen",
 * "Leuchte Flur", "Datendose"): sockets, switches and luminaires are always drawn with
 * their EN 60617-11 symbol, never as a bare shape (Jean-Luc, 13.12.2026). Only the
 * electrical library answers here — a layer called "Kamera" keeps the choice of its device.
 */
export function elektroSymbolFuerName(
  name: string | undefined,
  categories: SymbolLibraryCategory[] = loaded,
): string | undefined {
  const slug = (name ?? "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) return undefined;
  const woerter = slug.split("-");
  // The whole name first ("data-socket"), then word by word, plural endings dropped.
  const kandidaten = [slug, ...woerter, ...woerter.map((w) => w.replace(/(en|n|s)$/, "")), ...woerter.map((w) => w.replace(/n$/, ""))];
  for (const k of kandidaten) {
    const id = defaultSymbolLibraryIdFor(k, categories);
    if (id?.startsWith("qet:")) return id;
  }
  return undefined;
}
