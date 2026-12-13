/**
 * The Verteiler as data (SPEC-verteilerplan.md): the tree, Kennzeichen, phases, potential
 * names, terminals, the checks — and the edits the store applies. Everything here is a
 * pure function of a VerteilerPage, so the layout, the store and the tests share one truth
 * and none of them needs the other.
 *
 * Kennzeichen (EN 81346-2) and phases are derived unless set by hand, and never stored
 * while derived: the plan numbers in panel order, as the Vorbild does. "Festschreiben"
 * turns the derived values into hand-set ones once the panel is labelled.
 */

import type {
  VerteilerAbgang,
  VerteilerAktorKanal,
  VerteilerElement,
  VerteilerElementArt,
  VerteilerLeiter,
  VerteilerLayoutOverrides,
  VerteilerNotiz,
  VerteilerPage,
  VerteilerPole,
} from "../types";

export const EINSPEISUNG = "einspeisung";

export type Phase = "L1" | "L2" | "L3";
const PHASEN: Phase[] = ["L1", "L2", "L3"];

/** An edit that would make the Verteiler wrong. The message is for the user, in German. */
export class VerteilerFehler extends Error {}

// ── A new page ────────────────────────────────────────────────────────────────────────

export const VERTEILER_TITEL = "Verteilerdokumentation - Klemmleistenplan 230V/400V Netz";

export function createVerteilerPage(id: string, label: string): VerteilerPage {
  return {
    id,
    label,
    type: "verteiler",
    titel: VERTEILER_TITEL,
    deckblatt: true,
    darstellung: "allpolig",
    // The Vorbild is A4 landscape (841.9 × 595.3 pt); A3 is one setting away.
    paperId: "iso-a4",
    orientation: "landscape",
    einspeisung: { netzform: "TN-S", leiter: "L1L2L3NPE" },
    elemente: [],
    knxLinien: [],
    notizen: [],
    layout: {},
  };
}

// ── Ids ───────────────────────────────────────────────────────────────────────────────
// Ids are unique within their page, so duplicating a page needs no remapping.

function allIds(page: VerteilerPage): string[] {
  const ids: string[] = [];
  for (const e of page.elemente) {
    ids.push(e.id);
    for (const a of e.abgaenge) ids.push(a.id);
    for (const k of e.kanaele ?? []) for (const a of k.abgaenge) ids.push(a.id);
  }
  for (const n of page.notizen) ids.push(n.id);
  for (const l of page.knxLinien) {
    ids.push(l.id);
    for (const g of l.geraete) ids.push(g.id);
  }
  return ids;
}

/** The next free id with this prefix on the page: "el-7", "ab-12", "no-1". */
export function nextId(page: VerteilerPage, prefix: string, taken: Iterable<string> = []): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  for (const id of [...allIds(page), ...taken]) {
    const m = re.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${max + 1}`;
}

// ── The tree ──────────────────────────────────────────────────────────────────────────

export function findElement(page: VerteilerPage, id: string): VerteilerElement | undefined {
  return page.elemente.find((e) => e.id === id);
}

/** The elements fed by `parentId`, in plan order. */
export function kinder(page: VerteilerPage, parentId: string): VerteilerElement[] {
  return page.elemente.filter((e) => e.parentId === parentId);
}

/** Every element reachable from the Einspeisung, depth first: the order of the plan. */
export function planOrdnung(page: VerteilerPage): VerteilerElement[] {
  const out: VerteilerElement[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string) => {
    for (const e of kinder(page, parentId)) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      out.push(e);
      walk(e.id);
    }
  };
  walk(EINSPEISUNG);
  return out;
}

/** The feeding elements of `id`, nearest first, without the Einspeisung. */
export function vorfahren(page: VerteilerPage, id: string): VerteilerElement[] {
  const out: VerteilerElement[] = [];
  const seen = new Set<string>([id]);
  let cur = findElement(page, id);
  while (cur && cur.parentId !== EINSPEISUNG) {
    const parent = findElement(page, cur.parentId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    out.push(parent);
    cur = parent;
  }
  return out;
}

/** `id` and everything it feeds. */
export function unterbaum(page: VerteilerPage, id: string): Set<string> {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of page.elemente) {
      if (!out.has(e.id) && out.has(e.parentId)) {
        out.add(e.id);
        grew = true;
      }
    }
  }
  return out;
}

/** Does the element feed a busbar of its own (a Vorsicherung or FI with circuits behind it)? */
export function isGruppe(page: VerteilerPage, e: VerteilerElement): boolean {
  const verteilend = ["sicherung", "fi", "sls", "hauptschalter", "zaehler"].includes(e.art);
  if (!verteilend || kinder(page, e.id).length === 0) return false;
  if (e.parentId === EINSPEISUNG) return true;
  const parent = findElement(page, e.parentId);
  return !!parent && isGruppe(page, parent);
}

/** Does it hang from a busbar — a column of the plan, which can get space or a sheet break before it? */
export function aufSchiene(page: VerteilerPage, e: VerteilerElement): boolean {
  if (e.parentId === EINSPEISUNG) return true;
  const parent = findElement(page, e.parentId);
  return !!parent && isGruppe(page, parent);
}

/** The kinds of element that can be a library device with a terminal layout. */
export const REG_ARTEN: ReadonlySet<VerteilerElementArt> = new Set<VerteilerElementArt>(["aktor", "netzteil", "zeitschalter", "stromstoss", "schuetz", "sonstiges"]);

// ── Poles and phases ──────────────────────────────────────────────────────────────────

/** How many phase conductors an element with these poles switches. */
export function phasenZahl(pole: VerteilerPole): 1 | 2 | 3 {
  if (pole === "1P" || pole === "1P+N") return 1;
  if (pole === "2P") return 2;
  return 3;
}

/** Does it switch the neutral too? */
export function schaltetN(pole: VerteilerPole): boolean {
  return pole === "1P+N" || pole === "3P+N" || pole === "4P";
}

/** Fed by a single-phase element (a switch behind an LS): it takes that element's phase. */
function einphasigGespeist(page: VerteilerPage, e: VerteilerElement): boolean {
  const parent = e.parentId === EINSPEISUNG ? undefined : findElement(page, e.parentId);
  return !!parent && phasenZahl(parent.pole) === 1;
}

/** How many phases are available behind `parentId`. */
export function phasenHinter(page: VerteilerPage, parentId: string): 1 | 2 | 3 {
  if (parentId === EINSPEISUNG) return page.einspeisung.leiter === "L1NPE" ? 1 : 3;
  const parent = findElement(page, parentId);
  return parent ? phasenZahl(parent.pole) : 3;
}

/**
 * The phase of every single-phase element: set by hand; else that of a single-phase
 * element feeding it (a switch behind an LS sits on the LS's phase); else L1, L2, L3 in
 * turn behind the nearest multi-phase element, as a fitter spreads the circuits of a group.
 */
export function phasen(page: VerteilerPage): Map<string, Phase> {
  const out = new Map<string, Phase>();
  const turn = new Map<string, number>();
  const einphasig = page.einspeisung.leiter === "L1NPE";
  for (const e of planOrdnung(page)) {
    if (phasenZahl(e.pole) !== 1) continue;
    if (e.phase) {
      out.set(e.id, e.phase);
      continue;
    }
    if (einphasig) {
      out.set(e.id, "L1");
      continue;
    }
    const parent = e.parentId === EINSPEISUNG ? undefined : findElement(page, e.parentId);
    if (parent && phasenZahl(parent.pole) === 1) {
      out.set(e.id, out.get(parent.id) ?? "L1");
      continue;
    }
    // In turn over the phases the feeder really carries: behind a 2-pole element L1 and L2.
    const key = parent?.id ?? EINSPEISUNG;
    const n = turn.get(key) ?? 0;
    turn.set(key, n + 1);
    out.set(e.id, PHASEN[n % phasenHinter(page, key)]);
  }
  return out;
}

/** The conductors an element switches, phases resolved. */
export function geschalteteLeiter(page: VerteilerPage, e: VerteilerElement, ph = phasen(page)): VerteilerLeiter[] {
  const n = phasenZahl(e.pole);
  const leiter: VerteilerLeiter[] = n === 1 ? [ph.get(e.id) ?? "L1"] : PHASEN.slice(0, n);
  if (schaltetN(e.pole)) leiter.push("N");
  return leiter;
}

/** Sum of the rated currents of the circuits (LS, FI/LS) per phase. */
export function phasenSummen(page: VerteilerPage): Record<Phase, number> {
  const ph = phasen(page);
  const sum: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
  for (const e of planOrdnung(page)) {
    if (e.art !== "ls" && e.art !== "fils") continue;
    const a = e.kennwerte.nennstromA ?? 0;
    for (const l of geschalteteLeiter(page, e, ph)) if (l === "L1" || l === "L2" || l === "L3") sum[l] += a;
  }
  return sum;
}

// ── Kennzeichen (EN 81346-2) ──────────────────────────────────────────────────────────

const BUCHSTABE: Record<VerteilerElementArt, string> = {
  sicherung: "F", ls: "F", fils: "F", sls: "F", spd: "F",
  fi: "Q", hauptschalter: "Q",
  schuetz: "K", aktor: "K", stromstoss: "K", zeitschalter: "K",
  schalter: "S", zaehler: "P", netzteil: "T", sonstiges: "A",
};

export function kennbuchstabe(art: VerteilerElementArt): string {
  return BUCHSTABE[art];
}

function normKz(kz: string): string {
  const t = kz.trim();
  return t.startsWith("-") ? t : `-${t}`;
}

/**
 * Every element's Kennzeichen, hierarchically as in the Vorbild:
 *  - FI and Hauptschalter count through: -Q1, -Q2 …
 *  - an LS or FI/LS behind an FI takes that FI's number: -F1.1 … -F1.20 behind -Q1;
 *  - everything else counts through per letter: -F1 (a Vorsicherung), -K1, -S1, -P1 …
 * A hand-set Kennzeichen stands as it is; derived ones count around it.
 */
export function kennzeichen(page: VerteilerPage): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const e of page.elemente) if (e.kennzeichen?.trim()) used.add(normKz(e.kennzeichen));
  const counters = new Map<string, number>();
  const next = (key: string, make: (n: number) => string) => {
    let n = counters.get(key) ?? 0;
    let kz: string;
    do kz = make(++n);
    while (used.has(kz));
    counters.set(key, n);
    used.add(kz);
    return kz;
  };
  const order = planOrdnung(page);
  for (const e of order) {
    if (e.kennzeichen?.trim()) {
      out.set(e.id, normKz(e.kennzeichen));
      continue;
    }
    const letter = kennbuchstabe(e.art);
    if (e.art === "ls" || e.art === "fils") {
      const fi = vorfahren(page, e.id).find((v) => v.art === "fi");
      if (fi) {
        const fiKz = out.get(fi.id) ?? "";
        const g = /(\d+)$/.exec(fiKz)?.[1] ?? String(order.filter((o) => o.art === "fi").indexOf(fi) + 1);
        out.set(e.id, next(`F${g}.`, (n) => `-F${g}.${n}`));
        continue;
      }
    }
    out.set(e.id, next(letter, (n) => `-${letter}${n}`));
  }
  return out;
}

/** The page with every derived Kennzeichen written in as if set by hand. */
export function kennzeichenFestschreiben(page: VerteilerPage): VerteilerPage {
  const kz = kennzeichen(page);
  return { ...page, elemente: page.elemente.map((e) => (kz.has(e.id) ? { ...e, kennzeichen: kz.get(e.id) } : e)) };
}

// ── Potentials ────────────────────────────────────────────────────────────────────────

export type Potentiale = Record<VerteilerLeiter, string>;

/**
 * The name of each conductor behind each element, as the busbars carry it: "L1 v. Q1",
 * "N v. Q2". A conductor the element does not switch keeps the name it came with — behind
 * a 3-pole Vorsicherung -F1 the neutral is still "N".
 */
export function potentiale(page: VerteilerPage): Map<string, Potentiale> {
  const out = new Map<string, Potentiale>();
  const root: Potentiale = { L1: "L1", L2: "L2", L3: "L3", N: "N", PE: "PE" };
  const kz = kennzeichen(page);
  const ph = phasen(page);
  for (const e of planOrdnung(page)) {
    const from = e.parentId === EINSPEISUNG ? root : out.get(e.parentId) ?? root;
    const name = (kz.get(e.id) ?? "").replace(/^-/, "");
    const mine: Potentiale = { ...from };
    for (const l of geschalteteLeiter(page, e, ph)) mine[l] = `${l} v. ${name}`;
    out.set(e.id, mine);
  }
  return out;
}

// ── Terminals ─────────────────────────────────────────────────────────────────────────

export interface AbgangRef {
  elementId: string;
  kanalNr?: string;
  abgang: VerteilerAbgang;
}

/** Every outgoing cable on the page, in plan order. */
export function alleAbgaenge(page: VerteilerPage): AbgangRef[] {
  const out: AbgangRef[] = [];
  for (const e of planOrdnung(page)) {
    for (const abgang of e.abgaenge) out.push({ elementId: e.id, abgang });
    for (const k of e.kanaele ?? []) for (const abgang of k.abgaenge) out.push({ elementId: e.id, kanalNr: k.nr, abgang });
  }
  return out;
}

function normLeiste(s: string | undefined): string {
  return s ? normKz(s) : "";
}

/** The next free terminal number on a strip: one more than the highest number on it. */
export function naechsteKlemme(page: VerteilerPage, klemmleiste: string): string {
  const leiste = normLeiste(klemmleiste);
  let max = 0;
  for (const { abgang } of alleAbgaenge(page)) {
    if (normLeiste(abgang.klemmleiste) !== leiste) continue;
    for (const k of abgang.klemmen) {
      const n = Number(k.nr);
      if (Number.isInteger(n)) max = Math.max(max, n);
    }
  }
  return String(max + 1);
}

// ── Checks ────────────────────────────────────────────────────────────────────────────

export interface Befund {
  elementId?: string;
  abgangId?: string;
  text: string;
  /** Missing = "fehler". A hint (src/verteiler/hinweise.ts) never blocks anything. */
  art?: "fehler" | "hinweis";
  /** The rule behind a hint, for ticking it off and switching it off. */
  regel?: string;
  /** The figures behind a hint — shown on hover, never in the line itself. */
  detail?: string;
}

/** Why `parentId` cannot feed an element with these poles — or null when it can. */
export function parentFehler(page: VerteilerPage, parentId: string, pole: VerteilerPole, elementId?: string): string | null {
  if (parentId !== EINSPEISUNG && !findElement(page, parentId)) return "Das vorgeschaltete Element gibt es nicht.";
  if (elementId && parentId !== EINSPEISUNG && unterbaum(page, elementId).has(parentId)) {
    return "Ein Element kann nicht hinter sich selbst oder hinter etwas hängen, das es selbst speist.";
  }
  const have = phasenHinter(page, parentId);
  if (phasenZahl(pole) > have) {
    return `Hier kommen nur ${have === 1 ? "eine Phase" : `${have} Phasen`} an, das Element braucht ${phasenZahl(pole)}.`;
  }
  return null;
}

/** Everything wrong with the Verteiler, for the sidebar and before an export. */
export function pruefen(page: VerteilerPage): Befund[] {
  const out: Befund[] = [];
  const reachable = new Set(planOrdnung(page).map((e) => e.id));
  for (const e of page.elemente) {
    if (!reachable.has(e.id)) {
      out.push({ elementId: e.id, text: `${e.bezeichnung || e.art} hängt an keinem Element, das gespeist wird.` });
      continue;
    }
    const why = parentFehler(page, e.parentId, e.pole, e.id);
    if (why) out.push({ elementId: e.id, text: why });
    else if (e.phase && phasenZahl(e.pole) === 1 && !einphasigGespeist(page, e) && PHASEN.indexOf(e.phase) >= phasenHinter(page, e.parentId)) {
      out.push({ elementId: e.id, text: `${e.phase} kommt hier nicht an: davor stehen nur ${phasenHinter(page, e.parentId)} Phasen.` });
    }
  }
  const seenKz = new Map<string, string>();
  for (const e of page.elemente) {
    if (!e.kennzeichen?.trim()) continue;
    const kz = normKz(e.kennzeichen);
    if (seenKz.has(kz)) out.push({ elementId: e.id, text: `Das Kennzeichen ${kz} ist doppelt vergeben.` });
    else seenKz.set(kz, e.id);
  }
  const seenKlemme = new Map<string, string>();
  for (const { elementId, abgang } of alleAbgaenge(page)) {
    const leiste = normLeiste(abgang.klemmleiste);
    if (!leiste) continue;
    for (const k of abgang.klemmen) {
      if (!k.nr.trim()) continue;
      const key = `${leiste}:${k.nr.trim()}`;
      if (seenKlemme.has(key) && seenKlemme.get(key) !== abgang.id) {
        out.push({ elementId, abgangId: abgang.id, text: `Klemme ${leiste}:${k.nr.trim()} ist doppelt belegt.` });
      } else seenKlemme.set(key, abgang.id);
    }
  }
  return out;
}

/**
 * The patch for another kind of element: an actuator's channel cables become the element's
 * own when it stops being an actuator, and a library device goes when the new kind cannot be one.
 */
export function artWechsel(e: VerteilerElement, art: VerteilerElementArt): Partial<VerteilerElement> {
  const patch: Partial<VerteilerElement> = { art };
  if (art !== "aktor" && e.kanaele?.length) {
    patch.abgaenge = [...e.abgaenge, ...e.kanaele.flatMap((k) => k.abgaenge)];
    patch.kanaele = undefined;
  }
  if (e.templateId && !REG_ARTEN.has(art)) {
    patch.templateId = undefined;
    patch.teBreite = undefined;
    patch.hersteller = undefined;
    patch.artikel = undefined;
  }
  return patch;
}

/**
 * The channels of a library device, keeping what the element had: a channel of the same
 * name, else the next one not taken (positions as on the old device). Cables of channels
 * the device does not have are given back, for the element to keep.
 */
export function kanaeleUebernehmen(alt: VerteilerAktorKanal[], nrs: string[]): { kanaele: VerteilerAktorKanal[]; uebrig: VerteilerAbgang[] } {
  const frei = alt.filter((a) => !nrs.includes(a.nr));
  let i = 0;
  const kanaele = nrs.map((nr) => alt.find((a) => a.nr === nr) ?? (i < frei.length ? { ...frei[i++], nr } : { nr, abgaenge: [] }));
  return { kanaele, uebrig: frei.slice(i).flatMap((k) => k.abgaenge) };
}

// ── Edits ─────────────────────────────────────────────────────────────────────────────

export type NeuesElement = Omit<VerteilerElement, "id" | "parentId" | "abgaenge"> & { abgaenge?: Omit<VerteilerAbgang, "id">[] };

function withAbgangIds(page: VerteilerPage, abgaenge: Omit<VerteilerAbgang, "id">[] | undefined, taken: string[]): VerteilerAbgang[] {
  return (abgaenge ?? []).map((a) => {
    const id = nextId(page, "ab", taken);
    taken.push(id);
    return { ...a, id };
  });
}

/** Insert `neu` among the children of `parentId` at sibling position `index` (end if absent). */
function insertAt(page: VerteilerPage, parentId: string, neu: VerteilerElement[], index?: number): VerteilerElement[] {
  const siblings = kinder(page, parentId).filter((s) => !neu.some((n) => n.id === s.id));
  const rest = page.elemente.filter((e) => !neu.some((n) => n.id === e.id));
  if (index === undefined || index >= siblings.length) return [...rest, ...neu];
  const before = siblings[Math.max(0, index)];
  const at = rest.indexOf(before);
  return [...rest.slice(0, at), ...neu, ...rest.slice(at)];
}

/** Add elements behind `parentId`, all at once ("8 × LS B16"). */
export function elementeHinzufuegen(
  page: VerteilerPage,
  parentId: string,
  neu: NeuesElement[],
  index?: number,
): { page: VerteilerPage; ids: string[] } {
  const taken: string[] = [];
  const elemente: VerteilerElement[] = neu.map((n) => {
    const why = parentFehler(page, parentId, n.pole);
    if (why) throw new VerteilerFehler(why);
    const id = nextId(page, "el", taken);
    taken.push(id);
    return { ...n, id, parentId, abgaenge: withAbgangIds(page, n.abgaenge, taken) };
  });
  return { page: { ...page, elemente: insertAt(page, parentId, elemente, index) }, ids: elemente.map((e) => e.id) };
}

/**
 * A copy of an element, set right behind it among its siblings (right-click „Duplizieren“,
 * 08.12.2026); with `mitDahinter` everything it feeds comes along. The copy is a new circuit:
 * fixed Kennzeichen and external ids stay with the original, and each copied Abgang takes the
 * next free terminals on its strip instead of the original's numbers.
 */
export function elementDuplizieren(page: VerteilerPage, id: string, mitDahinter = false): { page: VerteilerPage; ids: string[] } {
  const original = findElement(page, id);
  if (!original) throw new VerteilerFehler("Das Element gibt es nicht.");
  const taken: string[] = [];
  const naechste = new Map<string, number>();
  const neueKlemmen = (a: VerteilerAbgang): VerteilerAbgang["klemmen"] => {
    const leiste = normLeiste(a.klemmleiste);
    return a.klemmen.map((k) => {
      if (!Number.isInteger(Number(k.nr)) || k.nr === "") return { ...k };
      const n = naechste.get(leiste) ?? Number(naechsteKlemme(page, a.klemmleiste ?? ""));
      naechste.set(leiste, n + 1);
      return { ...k, nr: String(n) };
    });
  };
  const neuerAbgang = (a: VerteilerAbgang): VerteilerAbgang => {
    const aid = nextId(page, "ab", taken);
    taken.push(aid);
    return { ...structuredClone(a), id: aid, klemmen: neueKlemmen(a) };
  };
  const kopie = (e: VerteilerElement, parentId: string): VerteilerElement => {
    const eid = nextId(page, "el", taken);
    taken.push(eid);
    const { kennzeichen: _kz, externalId: _ext, ...rest } = structuredClone(e);
    return {
      ...rest,
      id: eid,
      parentId,
      abgaenge: e.abgaenge.map(neuerAbgang),
      ...(e.kanaele ? { kanaele: e.kanaele.map((k) => ({ ...k, abgaenge: k.abgaenge.map(neuerAbgang) })) } : {}),
    };
  };
  const top = kopie(original, original.parentId);
  const neu: VerteilerElement[] = [top];
  if (mitDahinter) {
    const walk = (from: string, to: string) => {
      for (const k of kinder(page, from)) {
        const c = kopie(k, to);
        neu.push(c);
        walk(k.id, c.id);
      }
    };
    walk(original.id, top.id);
  }
  const siblings = kinder(page, original.parentId);
  const withTop = insertAt(page, original.parentId, [top], siblings.indexOf(original) + 1);
  return { page: { ...page, elemente: [...withTop, ...neu.slice(1)] }, ids: neu.map((e) => e.id) };
}

/** Change an element. Poles that its feeder cannot supply, or that its own children need,
 *  are refused. */
export function elementAendern(page: VerteilerPage, id: string, patch: Partial<Omit<VerteilerElement, "id" | "parentId">>): VerteilerPage {
  const e = findElement(page, id);
  if (!e) throw new VerteilerFehler("Das Element gibt es nicht.");
  const next = { ...e, ...patch };
  if (patch.pole && patch.pole !== e.pole) {
    const why = parentFehler(page, e.parentId, next.pole, id);
    if (why) throw new VerteilerFehler(why);
    const tooWide = kinder(page, id).find((k) => phasenZahl(k.pole) > phasenZahl(next.pole));
    if (tooWide) throw new VerteilerFehler(`Dahinter hängt ${tooWide.bezeichnung || "ein Element"} mit ${phasenZahl(tooWide.pole)} Phasen.`);
  }
  // Give new Abgänge (from the editor, without id) their ids — on the element and in an
  // Aktor's channels alike.
  const taken: string[] = [];
  const withId = (a: VerteilerAbgang): VerteilerAbgang => {
    if (a.id) return a;
    const nid = nextId(page, "ab", taken);
    taken.push(nid);
    return { ...a, id: nid };
  };
  if (patch.abgaenge) next.abgaenge = patch.abgaenge.map(withId);
  if (patch.kanaele) next.kanaele = patch.kanaele.map((k) => ({ ...k, abgaenge: k.abgaenge.map(withId) }));
  return { ...page, elemente: page.elemente.map((x) => (x.id === id ? next : x)) };
}

/** Move an element, with everything behind it, to another feeder or position. */
export function elementVerschieben(page: VerteilerPage, id: string, parentId: string, index?: number): VerteilerPage {
  const e = findElement(page, id);
  if (!e) throw new VerteilerFehler("Das Element gibt es nicht.");
  const why = parentFehler(page, parentId, e.pole, id);
  if (why) throw new VerteilerFehler(why);
  const moved = { ...e, parentId };
  const without = { ...page, elemente: page.elemente.map((x) => (x.id === id ? moved : x)) };
  return { ...page, elemente: insertAt(without, parentId, [moved], index) };
}

/** Remove an element and everything it feeds; hand changes for them go too. */
export function elementEntfernen(page: VerteilerPage, id: string): VerteilerPage {
  const gone = unterbaum(page, id);
  return layoutBereinigen({ ...page, elemente: page.elemente.filter((e) => !gone.has(e.id)) });
}

/** Drop hand changes whose element no longer exists. */
export function layoutBereinigen(page: VerteilerPage): VerteilerPage {
  const ids = new Set(page.elemente.map((e) => e.id));
  const keep = <T,>(rec: Record<string, T> | undefined) =>
    rec ? Object.fromEntries(Object.entries(rec).filter(([k]) => ids.has(k))) : undefined;
  const layout: VerteilerLayoutOverrides = {};
  const abstand = keep(page.layout.abstandVorMm);
  if (abstand && Object.keys(abstand).length) layout.abstandVorMm = abstand;
  const umbruch = page.layout.umbruchVor?.filter((k) => ids.has(k));
  if (umbruch?.length) layout.umbruchVor = umbruch;
  const versatz = keep(page.layout.textVersatzMm);
  if (versatz && Object.keys(versatz).length) layout.textVersatzMm = versatz;
  return { ...page, layout };
}

export function notizHinzufuegen(page: VerteilerPage, notiz: Omit<VerteilerNotiz, "id">): { page: VerteilerPage; id: string } {
  const id = nextId(page, "no");
  return { page: { ...page, notizen: [...page.notizen, { ...notiz, id }] }, id };
}
