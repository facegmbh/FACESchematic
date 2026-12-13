/**
 * Planning hints for a Verteiler (SPEC-verteiler-hinweise.md): what a planner otherwise
 * checks in their head. A hint is a help while planning and no proof after DIN VDE 0100 —
 * it never blocks an export and never calls anything an error or "passed".
 *
 * Every rule is a pure function of the page and of what the floor plans know about its
 * circuits (`HinweisKontext`); nothing here reads the store.
 */
import type { SchematicPage, Verlegeart, VerteilerAbgang, VerteilerElement, VerteilerElementArt, VerteilerHinweisWerte, VerteilerPage } from "../types";
import { alleAbgaenge, findElement, geschalteteLeiter, phasen, phasenSummen, phasenZahl, planOrdnung, unterbaum, vorfahren, type Befund, type Phase } from "./model";
import { stromkreisKey, verbraucherJeAbgang } from "./verbraucher";

export type HinweisRegel = "spannungsfall" | "querschnitt" | "fi-last" | "ls-je-fi" | "steckdose-ohne-fi" | "phasen" | "angaben";

export const HINWEIS_REGELN: HinweisRegel[] = ["spannungsfall", "querschnitt", "fi-last", "ls-je-fi", "steckdose-ohne-fi", "phasen", "angaben"];

/** English keys for the i18n dictionary. */
export const HINWEIS_REGEL_LABELS: Record<HinweisRegel, string> = {
  spannungsfall: "Voltage drop",
  querschnitt: "Cross-section and breaker",
  "fi-last": "Load on the RCD",
  "ls-je-fi": "Circuits per RCD",
  "steckdose-ohne-fi": "Sockets without an RCD",
  phasen: "Phase balance",
  angaben: "Missing data",
};

export const HINWEIS_STANDARD: Required<Omit<VerteilerHinweisWerte, "aus">> = {
  /** DIN 18015-1:2020-05, behind the meter. */
  spannungsfallProzent: 3,
  lsJeFi: 6,
  verlegeart: "C",
};

/** Largest phase against the smallest before the balance hint speaks. */
const PHASEN_FAKTOR = 1.5;
/** Conductivity of copper, m/(Ω·mm²). */
const KAPPA_CU = 56;

export function hinweisWerte(page: VerteilerPage): Required<Omit<VerteilerHinweisWerte, "aus">> & { aus: string[] } {
  const w = page.hinweisWerte ?? {};
  return {
    spannungsfallProzent: w.spannungsfallProzent ?? HINWEIS_STANDARD.spannungsfallProzent,
    lsJeFi: w.lsJeFi ?? HINWEIS_STANDARD.lsJeFi,
    verlegeart: w.verlegeart ?? HINWEIS_STANDARD.verlegeart,
    aus: w.aus ?? [],
  };
}

// ── Ampacity ──────────────────────────────────────────────────────────────────────────

/**
 * Current-carrying capacity Iz in A after DIN VDE 0298-4:2013-06: copper, PVC, 70 °C at the
 * conductor, 30 °C ambient, fixed installation, no grouping. Per cross-section the pair
 * [2 loaded cores, 3 loaded cores]. Read off the ABB sheet 2CDC401002D0106 "Verlegearten und
 * Strombelastbarkeit von Kabeln/Leitungen", Tabelle 2.
 */
export const STROMBELASTBARKEIT: Record<Verlegeart, Record<number, [number, number]>> = {
  A1: { 1.5: [15.5, 13.5], 2.5: [19.5, 18], 4: [26, 24], 6: [34, 31], 10: [46, 42], 16: [61, 56], 25: [80, 73], 35: [99, 89], 50: [119, 108], 70: [151, 136], 95: [182, 164], 120: [210, 188] },
  A2: { 1.5: [15.5, 13], 2.5: [18.5, 17.5], 4: [25, 23], 6: [32, 29], 10: [43, 39], 16: [57, 52], 25: [75, 68], 35: [92, 83], 50: [110, 99], 70: [139, 125], 95: [167, 150], 120: [192, 172] },
  B1: { 1.5: [17.5, 15.5], 2.5: [24, 21], 4: [32, 28], 6: [41, 36], 10: [57, 50], 16: [76, 68], 25: [101, 89], 35: [125, 110], 50: [151, 134], 70: [192, 171], 95: [232, 207], 120: [269, 239] },
  B2: { 1.5: [16.5, 15], 2.5: [23, 20], 4: [30, 27], 6: [38, 34], 10: [52, 46], 16: [69, 62], 25: [90, 80], 35: [111, 99], 50: [133, 118], 70: [168, 149], 95: [201, 179], 120: [232, 206] },
  C: { 1.5: [19.5, 17.5], 2.5: [27, 24], 4: [36, 32], 6: [46, 41], 10: [63, 57], 16: [85, 76], 25: [112, 96], 35: [138, 119], 50: [168, 144], 70: [213, 184], 95: [258, 223], 120: [299, 259] },
  E: { 1.5: [22, 18.5], 2.5: [30, 25], 4: [40, 34], 6: [51, 43], 10: [70, 60], 16: [94, 80], 25: [119, 101], 35: [148, 126], 50: [180, 153], 70: [232, 196], 95: [282, 238], 120: [328, 276] },
};

/** Iz for a cross-section, or undefined when the table has no row for it. */
export function strombelastbarkeit(verlegeart: Verlegeart, querschnittMm2: number, belasteteAdern: 2 | 3): number | undefined {
  return STROMBELASTBARKEIT[verlegeart][querschnittMm2]?.[belasteteAdern === 2 ? 0 : 1];
}

// ── What the floor plans know ─────────────────────────────────────────────────────────

export interface AbgangLast {
  /** A socket hangs on the circuit. */
  steckdosen: boolean;
  /** Every symbol on it is a device of the schematic with a power rating. */
  nurGeraete: boolean;
  /** Sum of those ratings in W. */
  leistungW: number;
}

export interface HinweisKontext {
  /** Abgang id → longest way of its cables on the floor plans, in m. */
  laengeM?: Map<string, number>;
  /** Abgang id → what hangs on it. */
  last?: Map<string, AbgangLast>;
}

const STECKDOSE = /steckdose|socket|outlet/i;

/** The context of one board from the project's pages and the devices of the schematic. */
export function hinweisKontext(
  page: VerteilerPage,
  pages: SchematicPage[],
  nodes: { id: string; data?: unknown }[],
  laengen?: Map<string, { laengsterWegM: number }>,
): HinweisKontext {
  const leistung = new Map<string, number>();
  for (const n of nodes) {
    const w = (n.data as { powerDrawW?: unknown } | undefined)?.powerDrawW;
    if (typeof w === "number" && w > 0) leistung.set(n.id, w);
  }
  const je = verbraucherJeAbgang(pages);
  const last = new Map<string, AbgangLast>();
  const laengeM = new Map<string, number>();
  for (const { abgang } of alleAbgaenge(page)) {
    const list = je.get(stromkreisKey({ pageId: page.id, abgangId: abgang.id })) ?? [];
    if (list.length > 0) {
      const watt = list.map((v) => (v.symbol.deviceNodeId ? leistung.get(v.symbol.deviceNodeId) : undefined));
      last.set(abgang.id, {
        steckdosen: list.some((v) => STECKDOSE.test(v.gruppe)),
        nurGeraete: watt.every((w) => w !== undefined),
        leistungW: watt.reduce<number>((a, w) => a + (w ?? 0), 0),
      });
    }
    const l = laengen?.get(abgang.id);
    if (l && l.laengsterWegM > 0) laengeM.set(abgang.id, l.laengsterWegM);
  }
  return { laengeM, last };
}

// ── The way to an Abgang ──────────────────────────────────────────────────────────────

const SCHUTZ: ReadonlySet<VerteilerElementArt> = new Set<VerteilerElementArt>(["ls", "fils", "sicherung", "sls"]);
const istFi = (e: VerteilerElement) => e.art === "fi" || e.art === "fils";

interface Weg {
  element: VerteilerElement;
  abgang: VerteilerAbgang;
  /** The element and what feeds it, nearest first. */
  kette: VerteilerElement[];
  /** The nearest overcurrent device, the element itself included. */
  schutz?: VerteilerElement;
}

function wege(page: VerteilerPage): Weg[] {
  const out: Weg[] = [];
  for (const { elementId, abgang } of alleAbgaenge(page)) {
    const element = findElement(page, elementId);
    if (!element) continue;
    const kette = [element, ...vorfahren(page, elementId)];
    out.push({ element, abgang, kette, schutz: kette.find((e) => SCHUTZ.has(e.art)) });
  }
  return out;
}

const zahl = (n: number, stellen = 1) => n.toFixed(stellen).replace(".", ",").replace(/,0+$/, "");
const name = (a: VerteilerAbgang) => a.ziel || "Abgang";

// ── Voltage drop ──────────────────────────────────────────────────────────────────────

export interface Spannungsfall {
  prozent: number;
  volt: number;
  stromA: number;
  /** Where the current comes from: typed in, the devices of the schematic, the breaker. */
  quelle: "hand" | "geraete" | "nenn";
  laengeM: number;
  dreiphasig: boolean;
}

/** ΔU = 2 · L · I / (κ · A) single-phase, √3 instead of 2 three-phase, against 230 V / 400 V. */
export function spannungsfallProzent(laengeM: number, stromA: number, querschnittMm2: number, dreiphasig: boolean): number {
  const volt = ((dreiphasig ? Math.sqrt(3) : 2) * laengeM * stromA) / (KAPPA_CU * querschnittMm2);
  return (volt / (dreiphasig ? 400 : 230)) * 100;
}

function spannungsfallVon(w: Weg, ctx: HinweisKontext): Spannungsfall | undefined {
  const a = w.abgang;
  // A length typed at the Abgang wins; else the longest way measured on the floor plans.
  const laengeM = a.leitung?.laengeM ?? ctx.laengeM?.get(a.id);
  const q = a.leitung?.querschnittMm2;
  if (!laengeM || !q) return undefined;
  const dreiphasig = phasenZahl((w.schutz ?? w.element).pole) === 3;
  const last = ctx.last?.get(a.id);
  let stromA: number | undefined;
  let quelle: Spannungsfall["quelle"] = "nenn";
  if (a.betriebsstromA) {
    stromA = a.betriebsstromA;
    quelle = "hand";
  } else if (last && last.nurGeraete && !last.steckdosen && last.leistungW > 0) {
    stromA = last.leistungW / (dreiphasig ? Math.sqrt(3) * 400 : 230);
    quelle = "geraete";
  } else {
    stromA = w.schutz?.kennwerte.nennstromA;
  }
  if (!stromA) return undefined;
  const prozent = spannungsfallProzent(laengeM, stromA, q, dreiphasig);
  return { prozent, volt: (prozent / 100) * (dreiphasig ? 400 : 230), stromA, quelle, laengeM, dreiphasig };
}

/** The voltage drop of every Abgang that has a length, a cross-section and a current. */
export function spannungsfaelle(page: VerteilerPage, ctx: HinweisKontext = {}): Map<string, Spannungsfall> {
  const out = new Map<string, Spannungsfall>();
  for (const w of wege(page)) {
    const s = spannungsfallVon(w, ctx);
    if (s) out.set(w.abgang.id, s);
  }
  return out;
}

/** "2,98" — as the column ΔU % of the Stromkreisliste writes it. */
export function spannungsfallTexte(page: VerteilerPage, ctx: HinweisKontext = {}): Map<string, string> {
  return new Map([...spannungsfaelle(page, ctx)].map(([id, s]) => [id, s.prozent.toFixed(2).replace(".", ",")]));
}

const QUELLE_TEXT: Record<Spannungsfall["quelle"], string> = {
  hand: "eingetragener Betriebsstrom",
  geraete: "Betriebsstrom der Geräte aus dem Schema",
  nenn: "Nennstrom des Schutzorgans",
};

function regelSpannungsfall(page: VerteilerPage, ctx: HinweisKontext, grenze: number): Befund[] {
  const out: Befund[] = [];
  for (const w of wege(page)) {
    const s = spannungsfallVon(w, ctx);
    if (!s || s.prozent <= grenze) continue;
    out.push({
      elementId: w.element.id,
      abgangId: w.abgang.id,
      art: "hinweis",
      regel: "spannungsfall",
      text: `${name(w.abgang)}: Spannungsfall ${zahl(s.prozent, 2)} % über ${zahl(grenze)} % (${zahl(s.laengeM)} m, ${zahl(w.abgang.leitung!.querschnittMm2!)} mm², ${zahl(s.stromA)} A – ${QUELLE_TEXT[s.quelle]}).`,
    });
  }
  return out;
}

// ── Cross-section against the breaker ─────────────────────────────────────────────────

function regelQuerschnitt(page: VerteilerPage, standard: Verlegeart): Befund[] {
  const out: Befund[] = [];
  for (const w of wege(page)) {
    const q = w.abgang.leitung?.querschnittMm2;
    const nenn = w.schutz?.kennwerte.nennstromA;
    if (!q || !nenn || !w.schutz) continue;
    const art = w.abgang.leitung?.verlegeart ?? standard;
    const adern = phasenZahl(w.schutz.pole) === 3 ? 3 : 2;
    const iz = strombelastbarkeit(art, q, adern);
    if (iz === undefined || nenn <= iz) continue;
    out.push({
      elementId: w.element.id,
      abgangId: w.abgang.id,
      art: "hinweis",
      regel: "querschnitt",
      text: `${name(w.abgang)}: ${zahl(q)} mm² trägt bei Verlegeart ${art} und ${adern} belasteten Adern ${zahl(iz)} A, das Schutzorgan hat ${zahl(nenn)} A.`,
    });
  }
  return out;
}

// ── RCDs ──────────────────────────────────────────────────────────────────────────────

const ampereAusText = (s: string | undefined) => {
  const m = s?.match(/(\d+(?:[.,]\d+)?)\s*A\b/);
  return m ? Number(m[1].replace(",", ".")) : undefined;
};

function regelFiLast(page: VerteilerPage): Befund[] {
  const out: Befund[] = [];
  const ph = phasen(page);
  for (const fi of planOrdnung(page)) {
    const nenn = fi.kennwerte.nennstromA;
    if (fi.art !== "fi" || !nenn) continue;
    // An overcurrent device in front that is no larger already keeps the RCD within its rating.
    const davor = [...vorfahren(page, fi.id).filter((e) => SCHUTZ.has(e.art)).map((e) => e.kennwerte.nennstromA), ampereAusText(page.einspeisung.vorsicherung)];
    if (davor.some((a) => a !== undefined && a <= nenn)) continue;
    const dahinter = unterbaum(page, fi.id);
    const sum: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
    for (const e of page.elemente) {
      if (e.id === fi.id || !dahinter.has(e.id) || !SCHUTZ.has(e.art)) continue;
      // Only the first overcurrent device on each branch counts.
      if (vorfahren(page, e.id).some((v) => dahinter.has(v.id) && v.id !== fi.id && SCHUTZ.has(v.art))) continue;
      for (const l of geschalteteLeiter(page, e, ph)) if (l === "L1" || l === "L2" || l === "L3") sum[l] += e.kennwerte.nennstromA ?? 0;
    }
    const [phase, max] = (Object.entries(sum) as [Phase, number][]).reduce((a, b) => (b[1] > a[1] ? b : a));
    if (max <= nenn) continue;
    out.push({
      elementId: fi.id,
      art: "hinweis",
      regel: "fi-last",
      text: `Hinter dem FI ${zahl(nenn)} A stehen auf ${phase} Schutzorgane mit zusammen ${zahl(max)} A, eine Vorsicherung bis ${zahl(nenn)} A ist nicht eingetragen.`,
    });
  }
  return out;
}

function regelLsJeFi(page: VerteilerPage, grenze: number): Befund[] {
  const out: Befund[] = [];
  for (const fi of planOrdnung(page)) {
    if (fi.art !== "fi") continue;
    const dahinter = unterbaum(page, fi.id);
    const n = page.elemente.filter((e) => e.id !== fi.id && dahinter.has(e.id) && (e.art === "ls" || e.art === "fils")).length;
    if (n > grenze) out.push({ elementId: fi.id, art: "hinweis", regel: "ls-je-fi", text: `Hinter dem FI hängen ${n} Stromkreise, als Richtwert gelten höchstens ${grenze}.` });
  }
  return out;
}

function regelSteckdoseOhneFi(page: VerteilerPage, ctx: HinweisKontext): Befund[] {
  const out: Befund[] = [];
  for (const w of wege(page)) {
    if (!ctx.last?.get(w.abgang.id)?.steckdosen) continue;
    // An RCD without a rated residual current typed in is not held against the circuit.
    if (w.kette.some((e) => istFi(e) && (e.kennwerte.differenzstromMa ?? 30) <= 30)) continue;
    out.push({ elementId: w.element.id, abgangId: w.abgang.id, art: "hinweis", regel: "steckdose-ohne-fi", text: `${name(w.abgang)}: Steckdosen ohne FI bis 30 mA davor.` });
  }
  return out;
}

// ── Phases, missing data ──────────────────────────────────────────────────────────────

function regelPhasen(page: VerteilerPage): Befund[] {
  if (page.einspeisung.leiter === "L1NPE") return [];
  const kreise = page.elemente.filter((e) => e.art === "ls" || e.art === "fils").length;
  if (kreise < 3) return [];
  const s = phasenSummen(page);
  const werte = [s.L1, s.L2, s.L3];
  const max = Math.max(...werte);
  const min = Math.min(...werte);
  if (max === 0 || max <= PHASEN_FAKTOR * min) return [];
  // Four equal circuits on three phases cannot be spread better: the hint speaks only when
  // moving one single-phase circuit would even things out.
  const groesster = Math.max(0, ...page.elemente.filter((e) => (e.art === "ls" || e.art === "fils") && phasenZahl(e.pole) === 1).map((e) => e.kennwerte.nennstromA ?? 0));
  if (max - min <= groesster) return [];
  return [{ art: "hinweis", regel: "phasen", text: `Phasen ungleich belastet: L1 ${zahl(s.L1)} A, L2 ${zahl(s.L2)} A, L3 ${zahl(s.L3)} A (Summe der Nennströme).` }];
}

function regelAngaben(page: VerteilerPage, ctx: HinweisKontext): Befund[] {
  const out: Befund[] = [];
  for (const { elementId, abgang: a } of alleAbgaenge(page)) {
    const fehlt: string[] = [];
    if (!a.ziel.trim()) fehlt.push("Ziel");
    if (!a.leitung?.typ) fehlt.push("Leitungstyp");
    if (!a.leitung?.querschnittMm2) fehlt.push("Querschnitt");
    if (a.leitung?.laengeM === undefined && !ctx.laengeM?.has(a.id)) fehlt.push("Länge");
    if (fehlt.length > 0) out.push({ elementId, abgangId: a.id, art: "hinweis", regel: "angaben", text: `${name(a)}: ${fehlt.join(", ")} ${fehlt.length === 1 ? "fehlt" : "fehlen"}.` });
  }
  return out;
}

// ── All of them, ticking off ──────────────────────────────────────────────────────────

/** What a hint is ticked off under: its Abgang, else its element, else the board. */
export const hinweisSchluessel = (b: Befund) => b.abgangId ?? b.elementId ?? "seite";

export function hinweisAbgehakt(page: VerteilerPage, b: Befund): boolean {
  return Boolean(b.regel && page.hinweiseAus?.[hinweisSchluessel(b)]?.includes(b.regel));
}

/** Every hint of the rules that are switched on, ticked off or not. */
export function alleHinweise(page: VerteilerPage, ctx: HinweisKontext = {}): Befund[] {
  const w = hinweisWerte(page);
  const an = (r: HinweisRegel) => !w.aus.includes(r);
  return [
    ...(an("spannungsfall") ? regelSpannungsfall(page, ctx, w.spannungsfallProzent) : []),
    ...(an("querschnitt") ? regelQuerschnitt(page, w.verlegeart) : []),
    ...(an("fi-last") ? regelFiLast(page) : []),
    ...(an("ls-je-fi") ? regelLsJeFi(page, w.lsJeFi) : []),
    ...(an("steckdose-ohne-fi") ? regelSteckdoseOhneFi(page, ctx) : []),
    ...(an("phasen") ? regelPhasen(page) : []),
    ...(an("angaben") ? regelAngaben(page, ctx) : []),
  ];
}

/** The hints still open: without those ticked off as "checked, meant this way". */
export function hinweise(page: VerteilerPage, ctx: HinweisKontext = {}): Befund[] {
  return alleHinweise(page, ctx).filter((b) => !hinweisAbgehakt(page, b));
}

/** `hinweiseAus` with this hint ticked off or open again; entries of ids that are gone are dropped. */
export function hinweisAbhaken(page: VerteilerPage, b: Befund, abgehakt: boolean): Record<string, string[]> | undefined {
  if (!b.regel) return page.hinweiseAus;
  const key = hinweisSchluessel(b);
  const gueltig = new Set<string>(["seite", ...page.elemente.map((e) => e.id), ...alleAbgaenge(page).map((r) => r.abgang.id)]);
  const out: Record<string, string[]> = {};
  for (const [k, regeln] of Object.entries(page.hinweiseAus ?? {})) if (gueltig.has(k) && regeln.length > 0) out[k] = regeln;
  const regeln = new Set(out[key] ?? []);
  if (abgehakt) regeln.add(b.regel);
  else regeln.delete(b.regel);
  if (regeln.size > 0) out[key] = [...regeln];
  else delete out[key];
  return Object.keys(out).length > 0 ? out : undefined;
}
