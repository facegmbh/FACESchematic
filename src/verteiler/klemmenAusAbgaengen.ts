/**
 * Task 68 (SPEC-verteiler-aufbau.md, „Klemmen aus den Abgängen“): the terminal strips of a
 * Verteiler, built from its Abgänge and the terminal templates of the library.
 *
 * The rule proposes, a hand choice (`VerteilerAbgang.klemmenWahl`) wins:
 * - 1 phase + N + PE → one AITB BB NDT-L-PE; every two further phases one AITB BB L-L;
 * - a cable of 4 mm² or more takes the same kinds from the AITB 4 series;
 * - a busbar carries exactly one N potential: every run of terminals on one N (one FI) is a
 *   section with its own feed terminal (NLO), its own piece of busbar and an end plate;
 * - an N switched by a circuit device (a 1P+N switch or LS) goes on an AITB 2.5 N-L-PE without
 *   busbar shaft, in a block of its own (Jean-Luc, 30.11.);
 * - the supply comes onto 16 mm² feed terminals on a strip of its own;
 * - per strip a reserve in percent of its terminals, rounded up, numbered on;
 * - end brackets AEB 35 SCL/1 at both ends (Jean-Luc, 30.11.; the 16 mm² supply strip keeps
 *   its AEB ITB 16), a retaining plate every 20 cm of busbar, cross-connectors
 *   where neighbouring terminals carry the same potential, a marker per terminal.
 *
 * Widths come only from the templates. A part without one is counted, named in the findings
 * and left out of the length — never guessed.
 */
import type {
  DeviceTemplate,
  KlemmenEtage,
  ReihenklemmeArt,
  ReihenklemmeSpec,
  VerteilerAbgang,
  VerteilerElement,
  VerteilerLeiter,
  VerteilerPage,
} from "../types";
import { REIHENKLEMMEN_ARTEN } from "../types";
import { alleAbgaenge, findElement, kennzeichen, potentiale, schaltetN, vorfahren, type Befund } from "./model";

export const SERIE_25 = "AITB 2.5 BB";
export const SERIE_4 = "AITB 4 BB";
export const SERIE_16 = "AITB 16 BB";
/** The same terminals without busbar shaft, for an N of its own. */
export const SERIE_25_OHNE = "AITB 2.5";
export const SERIE_4_OHNE = "AITB 4";
/** The end bracket FACE fits on 2.5 and 4 mm² strips: AEB 35 SCL/1 V0 (Jean-Luc, 30.11.). */
export const ENDWINKEL_BESTELLNR = "2661280000";
/** From this cross-section on the rule takes the AITB 4 (Jean-Luc, 29.11.). */
export const AB_MM2_AITB4 = 4;
/** A retaining plate holds the busbar every 20 cm (Weidmüller). */
export const HALTEPLATTE_ALLE_MM = 200;
export const RESERVE_PROZENT_STANDARD = 20;
/** The strip of the supply terminals. */
export const EINSPEISE_LEISTE = "Einspeisung";

const PHASEN_LEITER: readonly VerteilerLeiter[] = ["L1", "L2", "L3"];

export interface KlemmenBelegung {
  etage: KlemmenEtage;
  nr?: string;
  leiter?: VerteilerLeiter;
  abgangId?: string;
  ziel?: string;
}

/** One part on the rail, left to right. */
export interface KlemmenPlatz {
  art: ReihenklemmeArt;
  /** Missing when the library has no such part; `typ` then names what the rule wanted. */
  vorlageId?: string;
  typ: string;
  serie: string;
  breiteMm?: number;
  bestellNr?: string;
  /** What each level carries; empty for accessories. */
  belegung: KlemmenBelegung[];
  herkunft: "regel" | "hand" | "reserve" | "zubehoer";
  /** The N potential of the busbar section ("N v. Q1"), for terminals and their feed. */
  abschnitt?: string;
}

export interface Querbruecke {
  vorlageId?: string;
  typ: string;
  pole: number;
  /** Indices into `plaetze` of the bridged terminals. */
  plaetze: number[];
  leiter: VerteilerLeiter;
}

export interface Sammelschienenabschnitt {
  potential: string;
  /** From the feed terminal through the last terminal on it; known widths only. */
  laengeMm: number;
}

export interface Klemmleiste {
  name: string;
  plaetze: KlemmenPlatz[];
  /** Sum of the known widths. */
  laengeMm: number;
  /** Parts on the rail without a width (Klärpunkt or missing template). */
  unbekannteBreiten: number;
  abschnitte: Sammelschienenabschnitt[];
  bruecken: Querbruecke[];
  /** Terminals (art klemme) that carry an Abgang; the reserve is counted from these. */
  klemmenBelegt: number;
  reserve: number;
}

export interface StuecklistenZeile {
  art: ReihenklemmeArt;
  vorlageId?: string;
  typ: string;
  bestellNr?: string;
  menge: number;
  /** Packs to order, when the template knows its pack size. */
  packungen?: number;
  vpe?: number;
  /** Busbar: the pieces cut from the bars. */
  zuschnittMm?: number[];
  klaerung?: string;
}

export interface KlemmenErgebnis {
  leisten: Klemmleiste[];
  stueckliste: StuecklistenZeile[];
  befunde: Befund[];
  /** Abgänge without a terminal strip (cable straight off the device). */
  ohneLeiste: string[];
}

export interface KlemmenOptionen {
  reserveProzent?: number;
}

// ── The library ───────────────────────────────────────────────────────────────────────

interface Teil {
  id: string;
  typ: string;
  k: ReihenklemmeSpec;
}

class Bibliothek {
  private teile: Teil[];
  constructor(vorlagen: readonly DeviceTemplate[]) {
    this.teile = vorlagen
      .filter((t): t is DeviceTemplate & { id: string; klemme: ReihenklemmeSpec } => !!t.klemme && !!t.id)
      .map((t) => ({ id: t.id, typ: t.modelNumber || t.shortName || t.label, k: t.klemme }));
  }

  byId(id: string): Teil | undefined {
    return this.teile.find((t) => t.id === id);
  }

  /** The part of a kind for a series; the most specific one (fewest series) first, then library order. */
  finde(art: ReihenklemmeArt, serie: string, passt: (k: ReihenklemmeSpec) => boolean = () => true): Teil | undefined {
    const kandidaten = this.teile.filter((t) => t.k.art === art && t.k.serien.includes(serie) && passt(t.k));
    return kandidaten.sort((a, b) => a.k.serien.length - b.k.serien.length)[0];
  }

  /** The part with this order number when it fits the series, else what `finde` takes. */
  bevorzugt(art: ReihenklemmeArt, serie: string, bestellNr: string): Teil | undefined {
    return this.teile.find((t) => t.k.art === art && t.k.bestellNr === bestellNr && t.k.serien.includes(serie)) ?? this.finde(art, serie);
  }
}

const gleicheEtagen = (a: readonly KlemmenEtage[] | undefined, b: readonly KlemmenEtage[]) =>
  !!a && a.length === b.length && a.every((e, i) => e === b[i]);

/** "AITB 2.5 BB NDT-L-PE" — the name of a terminal the library does not have. */
function wunschTyp(serie: string, etagen: readonly KlemmenEtage[]): string {
  return `${serie} ${etagen.map((e) => (e === "NT" ? "NDT" : e)).join("-")}`;
}

function platzAus(teil: Teil | undefined, art: ReihenklemmeArt, serie: string, typErsatz: string, herkunft: KlemmenPlatz["herkunft"]): KlemmenPlatz {
  return {
    art,
    vorlageId: teil?.id,
    typ: teil?.typ ?? typErsatz,
    serie,
    breiteMm: teil?.k.breiteMm,
    bestellNr: teil?.k.bestellNr,
    belegung: [],
    herkunft,
  };
}

// ── Terminals of one Abgang ───────────────────────────────────────────────────────────

interface Leiter {
  nr?: string;
  leiter: VerteilerLeiter;
}

/** Puts the conductors on the levels: phases on L, N on N or NT, PE on PE, left to right. */
function belegen(plaetze: KlemmenPlatz[], etagenJe: (KlemmenEtage[] | undefined)[], leiter: Leiter[], abgang: VerteilerAbgang): Leiter[] {
  const offen = [...leiter];
  const nimm = (pass: (l: Leiter) => boolean) => {
    const i = offen.findIndex(pass);
    return i < 0 ? undefined : offen.splice(i, 1)[0];
  };
  plaetze.forEach((p, i) => {
    for (const etage of etagenJe[i] ?? []) {
      const l =
        etage === "L" ? nimm((x) => PHASEN_LEITER.includes(x.leiter))
        : etage === "PE" ? nimm((x) => x.leiter === "PE")
        : nimm((x) => x.leiter === "N");
      p.belegung.push(l ? { etage, nr: l.nr || undefined, leiter: l.leiter, abgangId: abgang.id, ziel: abgang.ziel } : { etage });
    }
  });
  return offen;
}

function serieFuer(abgang: VerteilerAbgang, ohneSchiene = false): string {
  const vier = (abgang.leitung?.querschnittMm2 ?? 0) >= AB_MM2_AITB4;
  if (ohneSchiene) return vier ? SERIE_4_OHNE : SERIE_25_OHNE;
  return vier ? SERIE_4 : SERIE_25;
}

/** The rule's terminals for one cable: which kinds, left to right. With `ohneSchiene` the N
 *  sits on a plain N level (no busbar to disconnect from). */
export function regelEtagen(abgang: Pick<VerteilerAbgang, "klemmen">, ohneSchiene = false): KlemmenEtage[][] {
  const phasen = abgang.klemmen.filter((k) => PHASEN_LEITER.includes(k.leiter)).length;
  const mitNoderPE = abgang.klemmen.some((k) => k.leiter === "N" || k.leiter === "PE");
  const out: KlemmenEtage[][] = [];
  let rest = phasen;
  if (mitNoderPE) {
    out.push([ohneSchiene ? "N" : "NT", "L", "PE"]);
    rest = Math.max(0, phasen - 1);
  }
  for (let i = 0; i < rest; i += 2) out.push(["L", "L"]);
  return out;
}

interface AbgangKlemmen {
  plaetze: KlemmenPlatz[];
  /** The N potential the busbar under it must carry; undefined = the Abgang has no N, or sits off the busbar. */
  potential?: string;
  /** Terminals without busbar shaft (an N switched by a circuit device): a block of their own. */
  ohneSchiene: boolean;
  quelle: string;
}

function klemmenFuerAbgang(abgang: VerteilerAbgang, bib: Bibliothek, potential: string | undefined, quelle: string, befunde: Befund[], nGeschaltet = false): AbgangKlemmen {
  const leiter: Leiter[] = abgang.klemmen.map((k) => ({ nr: k.nr, leiter: k.leiter }));
  const plaetze: KlemmenPlatz[] = [];
  const etagenJe: (KlemmenEtage[] | undefined)[] = [];

  if (abgang.klemmenWahl?.length) {
    for (const id of abgang.klemmenWahl) {
      const teil = bib.byId(id);
      if (!teil) befunde.push({ abgangId: abgang.id, text: `${abgang.ziel}: Klemme „${id}“ fehlt in der Bibliothek.` });
      else if (teil.k.art !== "klemme" && teil.k.art !== "einspeisung")
        befunde.push({ abgangId: abgang.id, text: `${abgang.ziel}: „${teil.typ}“ ist keine Klemme (${teil.k.art}).` });
      plaetze.push(platzAus(teil, teil?.k.art ?? "klemme", teil?.k.serien[0] ?? "", id, "hand"));
      etagenJe.push(teil?.k.etagen);
    }
  } else {
    const serie = serieFuer(abgang, nGeschaltet);
    for (const etagen of regelEtagen(abgang, nGeschaltet)) {
      const teil = bib.finde("klemme", serie, (k) => gleicheEtagen(k.etagen, etagen));
      const typ = wunschTyp(serie, etagen);
      if (!teil) befunde.push({ abgangId: abgang.id, text: `${abgang.ziel}: ${typ} fehlt in der Bibliothek.` });
      plaetze.push(platzAus(teil, "klemme", serie, typ, "regel"));
      etagenJe.push(etagen);
    }
    const mm2 = abgang.leitung?.querschnittMm2;
    const traegt = plaetze[0]?.vorlageId ? bib.byId(plaetze[0].vorlageId)?.k.querschnittMm2 : undefined;
    if (mm2 && traegt && mm2 > traegt)
      befunde.push({ abgangId: abgang.id, text: `${abgang.ziel}: ${mm2} mm² passt nicht auf ${plaetze[0].typ} (${traegt} mm²), Klemme von Hand wählen.` });
  }

  const uebrig = belegen(plaetze, etagenJe, leiter, abgang);
  if (uebrig.length)
    befunde.push({
      abgangId: abgang.id,
      text: `${abgang.ziel}: kein Platz für ${uebrig.map((l) => l.nr || l.leiter).join(", ")} auf den gewählten Klemmen.`,
    });
  const hatN = leiter.some((l) => l.leiter === "N");
  // Off the busbar: every terminal of the Abgang lacks the shaft (the rule's for a switched N, or a hand choice).
  const ohneSchiene = plaetze.length > 0 && plaetze.every((p) => p.vorlageId ? !bib.byId(p.vorlageId)?.k.sammelschiene : p.serie === SERIE_25_OHNE || p.serie === SERIE_4_OHNE);
  const pot = hatN && !ohneSchiene ? potential : undefined;
  for (const p of plaetze) p.abschnitt = pot;
  return { plaetze, potential: pot, ohneSchiene, quelle };
}

// ── Strips ────────────────────────────────────────────────────────────────────────────

/** Where an Abgang sits on its strip: at its lowest terminal number; without one at the end. */
function nummer(a: VerteilerAbgang): number {
  const n = a.klemmen.map((k) => Number(k.nr)).filter((x) => Number.isFinite(x) && x > 0);
  return n.length ? Math.min(...n) : Number.POSITIVE_INFINITY;
}

function natuerlich(a: string, b: string): number {
  return a.localeCompare(b, "de", { numeric: true });
}

function hoechsteNummer(abgaenge: VerteilerAbgang[]): number {
  let max = 0;
  for (const a of abgaenge) for (const k of a.klemmen) {
    const n = Number(k.nr);
    if (Number.isInteger(n)) max = Math.max(max, n);
  }
  return max;
}

const istTraeger = (p: KlemmenPlatz) => p.art === "klemme" || p.art === "einspeisung";

function leisteBauen(
  name: string,
  eintraege: { abgang: VerteilerAbgang; k: AbgangKlemmen }[],
  bib: Bibliothek,
  reserveProzent: number,
  befunde: Befund[],
): Klemmleiste {
  const sortiert = [...eintraege].sort((a, b) => nummer(a.abgang) - nummer(b.abgang));

  // Sections: a new one wherever the N potential changes, and around terminals without busbar
  // shaft (the busbar cannot pass them); Abgänge without N stay in the current one.
  type Abschnitt = { potential?: string; ohneSchiene: boolean; eintraege: typeof sortiert };
  const abschnitte: Abschnitt[] = [];
  for (const e of sortiert) {
    const cur = abschnitte.at(-1);
    if (cur && cur.ohneSchiene === e.k.ohneSchiene && (e.k.potential === undefined || cur.potential === undefined || cur.potential === e.k.potential)) {
      cur.potential ??= e.k.potential;
      cur.eintraege.push(e);
    } else abschnitte.push({ potential: e.k.potential, ohneSchiene: e.k.ohneSchiene, eintraege: [e] });
  }
  const gesehen = new Map<string, number>();
  for (const a of abschnitte) if (a.potential) gesehen.set(a.potential, (gesehen.get(a.potential) ?? 0) + 1);
  for (const [pot, n] of gesehen)
    if (n > 1) befunde.push({ text: `Leiste ${name}: ${pot} liegt in ${n} Abschnitten, die Klemmennummern wechseln sich mit anderen Gruppen ab.` });

  // Reserve: percent of the terminals that carry an Abgang, rounded up, in the last section.
  const klemmenBelegt = sortiert.reduce((s, e) => s + e.k.plaetze.filter((p) => p.art === "klemme").length, 0);
  const reserve = Math.max(0, Math.ceil((klemmenBelegt * reserveProzent) / 100 - 1e-9));
  if (reserve > 0 && abschnitte.length) {
    const letzter = abschnitte.at(-1)!;
    const vorbild = letzter.eintraege.flatMap((e) => e.k.plaetze).find((p) => p.art === "klemme" && p.herkunft === "regel")
      ?? sortiert.flatMap((e) => e.k.plaetze).find((p) => p.art === "klemme");
    const serie = vorbild?.serie || SERIE_25;
    const etagen: KlemmenEtage[] = letzter.ohneSchiene ? ["N", "L", "PE"] : ["NT", "L", "PE"];
    const teil = bib.finde("klemme", serie, (k) => gleicheEtagen(k.etagen, etagen));
    let nr = hoechsteNummer(sortiert.map((e) => e.abgang));
    const plaetze: KlemmenPlatz[] = [];
    for (let i = 0; i < reserve; i++) {
      const p = platzAus(teil, "klemme", serie, wunschTyp(serie, etagen), "reserve");
      p.belegung = etagen.map((etage) => (etage === "L" ? { etage, nr: String(++nr) } : { etage }));
      p.abschnitt = letzter.potential;
      plaetze.push(p);
    }
    letzter.eintraege.push({ abgang: { id: "", ziel: "Reserve", klemmen: [] }, k: { plaetze, potential: letzter.potential, ohneSchiene: letzter.ohneSchiene, quelle: "" } });
  }

  // Lay the strip out: end bracket | per section: feed, terminals (plates every 20 cm), end plate | end bracket.
  const plaetze: KlemmenPlatz[] = [];
  /** Per place: the device output feeding it ("element#kanal") and the Abgang, for the bridges. */
  const quellen: { quelle: string; abgangId: string }[] = [];
  const abschnittLaengen: Sammelschienenabschnitt[] = [];
  const ersteSerie = abschnitte[0]?.eintraege[0]?.k.plaetze[0]?.serie || SERIE_25;
  const zubehoer = (art: ReihenklemmeArt, serie: string, typ: string) => {
    const teil = art === "endwinkel" ? bib.bevorzugt(art, serie, ENDWINKEL_BESTELLNR) : bib.finde(art, serie);
    plaetze.push(platzAus(teil, art, serie, typ, "zubehoer"));
    quellen.push({ quelle: "", abgangId: "" });
  };
  zubehoer("endwinkel", ersteSerie, `Endwinkel ${ersteSerie}`);

  for (const a of abschnitte) {
    const klemmen = a.eintraege.flatMap((e) => e.k.plaetze.map((p) => ({ p, quelle: { quelle: e.k.quelle, abgangId: e.abgang.id } })));
    const serie = klemmen[0]?.p.serie || SERIE_25;
    let schiene = 0;
    if (a.potential) {
      // The busbar feed (NLO) is the N feed terminal that fits the terminals' series.
      const nlo = bib.finde("einspeisung", serie, (k) => gleicheEtagen(k.etagen, ["N"]));
      const p = platzAus(nlo, "einspeisung", SERIE_16, "AITB 16 BB NLO", "zubehoer");
      p.belegung = [{ etage: "N", leiter: "N" }];
      p.abschnitt = a.potential;
      plaetze.push(p);
      quellen.push({ quelle: "", abgangId: "" });
      schiene = nlo?.k.breiteMm ?? 0;
    }
    let seitHalteplatte = schiene;
    let vorige = serie;
    for (const { p, quelle } of klemmen) {
      if (p.serie && p.serie !== vorige && istTraeger(p)) {
        zubehoer("abschlussplatte", vorige, `Abschlussplatte ${vorige}`);
        schiene += plaetze.at(-1)!.breiteMm ?? 0;
        vorige = p.serie;
      }
      const b = p.breiteMm ?? 0;
      if (a.potential && seitHalteplatte + b > HALTEPLATTE_ALLE_MM) {
        zubehoer("halteplatte", p.serie || serie, `Halteplatte ${p.serie || serie}`);
        const hb = plaetze.at(-1)!.breiteMm ?? 0;
        schiene += hb;
        seitHalteplatte = hb;
      }
      plaetze.push(p);
      quellen.push(quelle);
      schiene += b;
      seitHalteplatte += b;
    }
    zubehoer("abschlussplatte", vorige, `Abschlussplatte ${vorige}`);
    if (a.potential) abschnittLaengen.push({ potential: a.potential, laengeMm: runden(schiene) });
  }
  zubehoer("endwinkel", ersteSerie, `Endwinkel ${ersteSerie}`);

  return {
    name,
    plaetze,
    laengeMm: runden(plaetze.reduce((s, p) => s + (p.breiteMm ?? 0), 0)),
    unbekannteBreiten: plaetze.filter((p) => p.breiteMm === undefined).length,
    abschnitte: abschnittLaengen,
    bruecken: bruecken(plaetze, quellen, bib),
    klemmenBelegt,
    reserve,
  };
}

/**
 * Cross-connectors: neighbouring terminals of the same kind, of different Abgänge, whose first
 * L level carries the same conductor from the same device output get one ZQV over the run,
 * the smallest one long enough. Terminals of one Abgang are never bridged: those are separate
 * cores; nor are different kinds, whose L levels need not line up.
 */
function bruecken(plaetze: KlemmenPlatz[], quellen: { quelle: string; abgangId: string }[], bib: Bibliothek): Querbruecke[] {
  const out: Querbruecke[] = [];
  const schluessel = (i: number) => {
    const p = plaetze[i];
    const l = p.art === "klemme" ? p.belegung.find((b) => b.etage === "L" && b.leiter) : undefined;
    return l && quellen[i].quelle ? `${quellen[i].quelle}|${l.leiter}|${p.vorlageId ?? p.typ}` : undefined;
  };
  let i = 0;
  while (i < plaetze.length) {
    const key = schluessel(i);
    let j = i + 1;
    while (key && j < plaetze.length && schluessel(j) === key && quellen[j].abgangId !== quellen[j - 1].abgangId) j++;
    const lauf = j - i;
    if (key && lauf > 1) {
      const p = plaetze[i];
      const passend = bib.finde("querbruecke", p.serie, (k) => (k.pole ?? 0) >= lauf);
      const leiter = p.belegung.find((b) => b.etage === "L")!.leiter!;
      out.push({
        vorlageId: passend?.id,
        typ: passend?.typ ?? `Querbrücke ${p.serie} ${lauf}-polig`,
        pole: lauf,
        plaetze: Array.from({ length: lauf }, (_, n) => i + n),
        leiter,
      });
    }
    i = j;
  }
  return out;
}

/** The supply onto 16 mm² feed terminals: L beige, N blue, PE green-yellow. */
function einspeiseLeiste(page: VerteilerPage, bib: Bibliothek, befunde: Befund[]): Klemmleiste {
  const leiterListe: VerteilerLeiter[] =
    page.einspeisung.leiter === "L1NPE" ? ["L1", "N", "PE"] : page.einspeisung.leiter === "L1L2L3PEN" ? ["L1", "L2", "L3", "PE"] : ["L1", "L2", "L3", "N", "PE"];
  const plaetze: KlemmenPlatz[] = [];
  const zubehoer = (art: ReihenklemmeArt, typ: string) => plaetze.push(platzAus(bib.finde(art, SERIE_16), art, SERIE_16, typ, "zubehoer"));
  zubehoer("endwinkel", "Endwinkel AITB 16 BB");
  for (const leiter of leiterListe) {
    const etage: KlemmenEtage = leiter === "N" || leiter === "PE" ? leiter : "L";
    const teil = bib.finde("einspeisung", SERIE_16, (k) => gleicheEtagen(k.etagen, [etage]));
    const p = platzAus(teil, "einspeisung", SERIE_16, wunschTyp(SERIE_16, [etage]), "regel");
    p.belegung = [{ etage, nr: leiter, leiter }];
    plaetze.push(p);
  }
  zubehoer("abschlussplatte", "Abschlussplatte AITB 16 BB");
  zubehoer("endwinkel", "Endwinkel AITB 16 BB");
  if (page.einspeisung.leiter === "L1L2L3PEN") befunde.push({ text: "Einspeisung: PEN auf die grün-gelbe Einspeiseklemme, an den Enden blau markieren." });
  const mm2 = page.einspeisung.zuleitung?.querschnittMm2;
  if (mm2 && mm2 > 16) befunde.push({ text: `Einspeisung: ${mm2} mm² passt nicht auf AITB 16, Einspeiseklemmen von Hand wählen.` });
  const feed = plaetze.filter((p) => p.art === "einspeisung").length;
  return {
    name: EINSPEISE_LEISTE,
    plaetze,
    laengeMm: runden(plaetze.reduce((s, p) => s + (p.breiteMm ?? 0), 0)),
    unbekannteBreiten: plaetze.filter((p) => p.breiteMm === undefined).length,
    abschnitte: [],
    bruecken: [],
    klemmenBelegt: feed,
    reserve: 0,
  };
}

const runden = (mm: number) => Math.round(mm * 10) / 10;

// ── Bill of materials ─────────────────────────────────────────────────────────────────

/** First fit decreasing: how many bars of `stab` mm the pieces need. */
export function staebe(stuecke: number[], stab: number): number {
  const rest: number[] = [];
  for (const s of [...stuecke].sort((a, b) => b - a)) {
    if (s > stab) {
      rest.push(...Array(Math.floor(s / stab)).fill(0));
      const r = s % stab;
      if (r > 0) rest.push(stab - r);
      continue;
    }
    const i = rest.findIndex((r) => r >= s);
    if (i >= 0) rest[i] -= s;
    else rest.push(stab - s);
  }
  return rest.length;
}

function stueckliste(leisten: Klemmleiste[], bib: Bibliothek, befunde: Befund[]): StuecklistenZeile[] {
  const zeilen = new Map<string, StuecklistenZeile>();
  const zaehle = (art: ReihenklemmeArt, vorlageId: string | undefined, typ: string, n = 1) => {
    const key = vorlageId ?? `?${typ}`;
    const teil = vorlageId ? bib.byId(vorlageId) : undefined;
    const z = zeilen.get(key) ?? { art, vorlageId, typ, bestellNr: teil?.k.bestellNr, menge: 0, vpe: teil?.k.vpe, klaerung: teil?.k.klaerung };
    z.menge += n;
    zeilen.set(key, z);
  };
  for (const l of leisten) {
    for (const p of l.plaetze) zaehle(p.art, p.vorlageId, p.typ);
    for (const b of l.bruecken) zaehle("querbruecke", b.vorlageId, b.typ);
    // A marker per terminal, of the terminal's series.
    for (const p of l.plaetze.filter(istTraeger)) {
      const m = bib.finde("markierer", p.serie);
      zaehle("markierer", m?.id, m?.typ ?? `Markierer ${p.serie}`);
    }
  }
  const abschnitte = leisten.flatMap((l) => l.abschnitte);
  const stuecke = abschnitte.map((a) => a.laengeMm).filter((x) => x > 0);
  if (abschnitte.length) {
    const schiene = bib.finde("sammelschiene", SERIE_25);
    const stab = schiene?.k.laengeMm ?? 1000;
    const z: StuecklistenZeile = {
      art: "sammelschiene",
      vorlageId: schiene?.id,
      typ: schiene?.typ ?? "N-Sammelschiene 10 × 3",
      bestellNr: schiene?.k.bestellNr,
      menge: staebe(stuecke, stab),
      vpe: schiene?.k.vpe,
      zuschnittMm: stuecke,
    };
    if (!schiene) befunde.push({ text: "Die N-Sammelschiene fehlt in der Bibliothek." });
    zeilen.set(z.vorlageId ?? "?schiene", z);
  }
  for (const z of zeilen.values()) if (z.vpe) z.packungen = Math.ceil(z.menge / z.vpe);
  const rang = (a: ReihenklemmeArt) => REIHENKLEMMEN_ARTEN.indexOf(a);
  return [...zeilen.values()].sort((a, b) => rang(a.art) - rang(b.art) || natuerlich(a.typ, b.typ));
}

/** The circuit device that switches the N of `elementId`, when it is not a group device. */
function nSchalter(page: VerteilerPage, elementId: string): VerteilerElement | undefined {
  const el = findElement(page, elementId);
  if (!el) return undefined;
  const n = [el, ...vorfahren(page, elementId)].find((e) => schaltetN(e.pole));
  return n && !GRUPPEN_N.has(n.art) ? n : undefined;
}
const GRUPPEN_N = new Set<VerteilerElement["art"]>(["fi", "fils", "hauptschalter", "sicherung", "sls", "zaehler"]);

// ── Entry point ───────────────────────────────────────────────────────────────────────

/** The terminal strips of the page, their parts left to right, and what to order. */
export function klemmenAusAbgaengen(page: VerteilerPage, vorlagen: readonly DeviceTemplate[], optionen: KlemmenOptionen = {}): KlemmenErgebnis {
  const bib = new Bibliothek(vorlagen);
  const reserveProzent = Math.max(0, optionen.reserveProzent ?? RESERVE_PROZENT_STANDARD);
  const befunde: Befund[] = [];
  const pot = potentiale(page);
  const kz = kennzeichen(page);
  const ohneLeiste: string[] = [];
  const nGemeldet = new Set<string>();
  const jeLeiste = new Map<string, { abgang: VerteilerAbgang; k: AbgangKlemmen }[]>();

  for (const ref of alleAbgaenge(page)) {
    const name = ref.abgang.klemmleiste?.trim();
    if (!name) {
      ohneLeiste.push(ref.abgang.id);
      continue;
    }
    const n = pot.get(ref.elementId)?.N;
    const quelle = `${ref.elementId}#${ref.kanalNr ?? ""}`;
    // An N switched by a circuit device (a 1P+N switch or LS) is not the group's N: it may not
    // touch the busbar, so the rule puts it on a terminal without shaft. Said once per device.
    const mitN = ref.abgang.klemmen.some((k) => k.leiter === "N");
    const schalter = mitN ? nSchalter(page, ref.elementId) : undefined;
    const k = klemmenFuerAbgang(ref.abgang, bib, n, quelle, befunde, !!schalter);
    if (schalter && !ref.abgang.klemmenWahl?.length && !nGemeldet.has(schalter.id)) {
      nGemeldet.add(schalter.id);
      befunde.push({ elementId: schalter.id, text: `${kz.get(schalter.id) ?? schalter.id} schaltet N: seine Abgänge liegen auf AITB 2.5 ohne Sammelschiene.` });
    }
    const liste = jeLeiste.get(name) ?? [];
    liste.push({ abgang: ref.abgang, k });
    jeLeiste.set(name, liste);
  }

  const leisten = [einspeiseLeiste(page, bib, befunde)];
  for (const name of [...jeLeiste.keys()].sort(natuerlich)) leisten.push(leisteBauen(name, jeLeiste.get(name)!, bib, reserveProzent, befunde));

  // Klärpunkte: once per template, with the strips it sits on.
  const offen = new Map<string, Set<string>>();
  for (const l of leisten) for (const p of l.plaetze) {
    const teil = p.vorlageId ? bib.byId(p.vorlageId) : undefined;
    if (teil?.k.klaerung && p.breiteMm === undefined) offen.set(teil.id, (offen.get(teil.id) ?? new Set()).add(l.name));
  }
  for (const [id, wo] of offen) {
    const teil = bib.byId(id)!;
    befunde.push({ text: `${teil.typ}: Breite offen (${teil.k.klaerung}). ${[...wo].join(", ")} rechnet ohne sie.` });
  }

  return { leisten, stueckliste: stueckliste(leisten, bib, befunde), befunde, ohneLeiste };
}
