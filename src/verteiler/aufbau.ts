/**
 * Task 69 (SPEC-verteiler-aufbau.md): what goes on which DIN rail of the enclosure, and how much
 * room is left. A pure function of the Verteilerplan, the templates and the page's `aufbau`.
 *
 * - Device rails fill in plan order. A device that no longer fits starts the next rail; nothing
 *   jumps back to fill a gap, as a fitter mounts them.
 * - A device moved by hand (`aufbau.platz`) stands on its rail before the device it names, or at
 *   the end; the others fill around it.
 * - Width: the element's `teBreite`, else its template's, else the TE table of the spec. A device
 *   with none of these has no width: it is named, counted as 0 and never guessed. `teBreite: 0`
 *   means the device does not sit on the rail (a Shelly in a junction box).
 * - Terminal strips (src/verteiler/klemmenAusAbgaengen.ts) go on the terminal rails in order. A
 *   strip that does not fit the rest of a rail starts the next one; one longer than a whole rail
 *   runs on in the next, with an end bracket on both sides of the break.
 * - The checks name rail and millimetres: a rail too full, a strip without room, too little free
 *   room on the device rails for the reserve.
 */
import type { Befund } from "./model";
import { findElement, kennzeichen, planOrdnung } from "./model";
import { klemmenAusAbgaengen, type KlemmenErgebnis, type StuecklistenZeile } from "./klemmenAusAbgaengen";
import type { DeviceTemplate, VerteilerAufbau, VerteilerElement, VerteilerPage, VerteilerReihe } from "../types";

/** One TE (Teilungseinheit, DIN 43880) in mm. */
export const TE_MM = 18;

/** What the plan proposes until the enclosure is set: 3 device rails and 1 terminal rail of
 *  12 TE, 20 % reserve (SPEC-verteiler-aufbau.md, „Daten am Verteiler“). */
export const STANDARD_AUFBAU: VerteilerAufbau = {
  reihen: [
    { teLaenge: 12, art: "geraete" },
    { teLaenge: 12, art: "geraete" },
    { teLaenge: 12, art: "geraete" },
    { teLaenge: 12, art: "klemmen" },
  ],
  reserveProzent: 20,
  platz: {},
};

/**
 * The TE table Jean-Luc approved (29.11.): LS 1 TE per pole, FI 2P/4P 2/4 TE, FI/LS 2 TE,
 * Hauptschalter 3–4 TE, SPD 4 TE, Zähler 4 TE. Where the table has no answer (an LS 1P+N comes
 * in 1 or 2 TE, a fuse holder, a contactor), it says so: undefined.
 */
export function teAusTabelle(e: Pick<VerteilerElement, "art" | "pole">): number | undefined {
  const p = e.pole;
  switch (e.art) {
    case "ls":
      return p === "1P" ? 1 : p === "2P" ? 2 : p === "3P" ? 3 : p === "4P" ? 4 : undefined;
    case "fi":
      return p === "1P+N" || p === "2P" ? 2 : p === "3P+N" || p === "4P" ? 4 : undefined;
    case "fils":
      return p === "1P+N" || p === "2P" ? 2 : undefined;
    case "hauptschalter":
      return p === "3P" ? 3 : p === "3P+N" || p === "4P" ? 4 : undefined;
    case "spd":
    case "zaehler":
      return 4;
    default:
      return undefined;
  }
}

export type BreitenQuelle = "element" | "vorlage" | "tabelle" | "offen";

export interface AufbauGeraet {
  art: "geraet";
  elementId: string;
  /** From the left end of the rail. */
  xMm: number;
  /** Undefined: no width known (counted as 0). */
  te?: number;
  breiteMm?: number;
  quelle: BreitenQuelle;
  hand: boolean;
}

/** A strip, or the piece of it on this rail. */
export interface AufbauLeiste {
  art: "leiste";
  leiste: string;
  xMm: number;
  breiteMm: number;
  /** The strip's parts on this rail: indices into its `plaetze`, `bis` exclusive. */
  von: number;
  bis: number;
  /** 1-based piece and number of pieces; 1 of 1 for a strip in one piece. */
  teil: number;
  teile: number;
  /** End brackets added at the breaks (not among the strip's parts). */
  zusatzEndwinkel: number;
}

export interface AufbauReihe {
  index: number;
  art: VerteilerReihe["art"];
  name?: string;
  te: number;
  laengeMm: number;
  belegtMm: number;
  /** Negative when the rail is too full. */
  freiMm: number;
  /** Parts on the rail without a known width. */
  unbekannt: number;
  plaetze: (AufbauGeraet | AufbauLeiste)[];
}

export interface AufbauErgebnis {
  aufbau: VerteilerAufbau;
  reihen: AufbauReihe[];
  /** Devices and strip pieces that found no rail. */
  ohnePlatz: { elementId?: string; leiste?: string; breiteMm: number }[];
  /** Devices with `teBreite: 0`. */
  nichtAufSchiene: string[];
  klemmen: KlemmenErgebnis;
  /** The strips' bill of materials plus the end brackets at breaks. */
  stueckliste: StuecklistenZeile[];
  befunde: Befund[];
}

const runden = (mm: number) => Math.round(mm * 10) / 10;
const EPS = 1e-6;

/** Rail name as the checks write it: "Reihe 2 (Klemmen)". */
export function reiheName(r: Pick<AufbauReihe, "index" | "name">): string {
  return `Reihe ${r.index + 1}${r.name ? ` (${r.name})` : ""}`;
}

function geraeteBreite(e: VerteilerElement, vorlagen: Map<string, DeviceTemplate>): { te?: number; quelle: BreitenQuelle } {
  if (e.teBreite !== undefined && e.teBreite > 0) return { te: e.teBreite, quelle: "element" };
  const v = e.templateId ? vorlagen.get(e.templateId)?.verteiler?.teBreite : undefined;
  if (v !== undefined && v > 0) return { te: v, quelle: "vorlage" };
  const tab = teAusTabelle(e);
  return tab !== undefined ? { te: tab, quelle: "tabelle" } : { quelle: "offen" };
}

export function aufbauBerechnen(page: VerteilerPage, vorlagen: readonly DeviceTemplate[], aufbau: VerteilerAufbau = page.aufbau ?? STANDARD_AUFBAU): AufbauErgebnis {
  const befunde: Befund[] = [];
  const kz = kennzeichen(page);
  const name = (id: string) => kz.get(id) ?? findElement(page, id)?.bezeichnung ?? id;
  const byId = new Map<string, DeviceTemplate>();
  for (const t of vorlagen) if (t.id) byId.set(t.id, t);

  const reihen: AufbauReihe[] = aufbau.reihen.map((r, index) => ({
    index,
    art: r.art,
    name: r.name,
    te: r.teLaenge,
    laengeMm: r.teLaenge * TE_MM,
    belegtMm: 0,
    freiMm: r.teLaenge * TE_MM,
    unbekannt: 0,
    plaetze: [],
  }));
  if (reihen.length === 0) befunde.push({ text: "Der Aufbau hat keine Reihen." });
  const geraeteReihen = reihen.filter((r) => r.art === "geraete");
  const klemmenReihen = reihen.filter((r) => r.art === "klemmen");
  const ohnePlatz: AufbauErgebnis["ohnePlatz"] = [];
  const nichtAufSchiene: string[] = [];

  // ── Devices ──
  type G = { e: VerteilerElement; te?: number; quelle: BreitenQuelle };
  const geraete: G[] = [];
  const offen: string[] = [];
  for (const e of planOrdnung(page)) {
    if (e.teBreite === 0) {
      nichtAufSchiene.push(e.id);
      continue;
    }
    const b = geraeteBreite(e, byId);
    if (b.quelle === "offen") offen.push(name(e.id));
    geraete.push({ e, ...b });
  }
  if (offen.length) befunde.push({ text: `Ohne Breite, mit 0 TE gerechnet (Breite in TE am Gerät setzen oder eine Vorlage wählen): ${offen.join(", ")}.` });

  const hand = new Map<string, { reihe: AufbauReihe; vor?: string }>();
  for (const g of geraete) {
    const p = aufbau.platz[g.e.id];
    if (!p) continue;
    const r = reihen[p.reihe];
    if (!r || r.art !== "geraete") {
      befunde.push({ elementId: g.e.id, text: `${name(g.e.id)}: Reihe ${p.reihe + 1} gibt es nicht als Gerätereihe, das Gerät steht wieder automatisch.` });
      continue;
    }
    hand.set(g.e.id, { reihe: r, vor: p.vor });
  }
  const rest = new Map<AufbauReihe, number>(geraeteReihen.map((r) => [r, r.laengeMm]));
  for (const g of geraete) {
    const h = hand.get(g.e.id);
    if (h) rest.set(h.reihe, rest.get(h.reihe)! - (g.te ?? 0) * TE_MM);
  }
  const reiheVon = new Map<string, AufbauReihe>();
  let zeiger = 0;
  for (const g of geraete) {
    if (hand.has(g.e.id)) continue;
    const w = (g.te ?? 0) * TE_MM;
    while (zeiger < geraeteReihen.length && rest.get(geraeteReihen[zeiger])! < w - EPS) zeiger++;
    const r = geraeteReihen[zeiger];
    if (!r) {
      ohnePlatz.push({ elementId: g.e.id, breiteMm: w });
      continue;
    }
    rest.set(r, rest.get(r)! - w);
    reiheVon.set(g.e.id, r);
  }
  for (const r of geraeteReihen) {
    const liste = geraete.filter((g) => reiheVon.get(g.e.id) === r);
    for (const g of geraete) {
      const h = hand.get(g.e.id);
      if (h?.reihe !== r) continue;
      const i = h.vor ? liste.findIndex((x) => x.e.id === h.vor) : -1;
      if (i >= 0) liste.splice(i, 0, g);
      else liste.push(g);
    }
    let x = 0;
    for (const g of liste) {
      const breiteMm = g.te !== undefined ? g.te * TE_MM : undefined;
      r.plaetze.push({ art: "geraet", elementId: g.e.id, xMm: runden(x), te: g.te, breiteMm, quelle: g.quelle, hand: hand.has(g.e.id) });
      x += breiteMm ?? 0;
      if (breiteMm === undefined) r.unbekannt++;
    }
    r.belegtMm = runden(x);
  }
  if (ohnePlatz.some((o) => o.elementId)) {
    const n = ohnePlatz.filter((o) => o.elementId);
    const te = n.reduce((s, o) => s + o.breiteMm, 0) / TE_MM;
    befunde.push({ text: `Kein Platz in den Gerätereihen für ${n.map((o) => name(o.elementId!)).join(", ")} (${runden(te)} TE, ${runden(te * TE_MM)} mm).` });
  }

  // ── Terminal strips ──
  const klemmen = klemmenAusAbgaengen(page, vorlagen, { reserveProzent: aufbau.reserveProzent });
  const zusatzEndwinkel = new Map<string | undefined, number>();
  let kz2 = 0;
  let frei = klemmenReihen[0]?.laengeMm ?? 0;
  const naechste = () => {
    kz2++;
    frei = klemmenReihen[kz2]?.laengeMm ?? 0;
    return klemmenReihen[kz2];
  };
  for (const l of klemmen.leisten) {
    if (!klemmenReihen.length) break;
    const breiten = l.plaetze.map((p) => p.breiteMm ?? 0);
    const laenge = breiten.reduce((s, b) => s + b, 0);
    let r: AufbauReihe | undefined = klemmenReihen[kz2];
    // Whole into the rest of this rail, else from the start of the next; only a strip longer
    // than a whole rail is broken. On the last rail it runs into what is left.
    if (r && laenge > frei + EPS && frei < r.laengeMm - EPS && klemmenReihen[kz2 + 1]) r = naechste();
    const stuecke = teilen(breiten, () => r, () => frei, (mm) => (frei -= mm), () => (r = naechste()));
    const teile = stuecke.length;
    stuecke.forEach((s, i) => {
      if (!s.reihe) {
        ohnePlatz.push({ leiste: l.name, breiteMm: s.breiteMm });
        return;
      }
      const zusatz = (i > 0 ? 1 : 0) + (i < teile - 1 ? 1 : 0);
      const x = s.reihe.plaetze.reduce((m, p) => m + (p.breiteMm ?? 0), 0);
      s.reihe.plaetze.push({ art: "leiste", leiste: l.name, xMm: runden(x), breiteMm: runden(s.breiteMm), von: s.von, bis: s.bis, teil: i + 1, teile, zusatzEndwinkel: zusatz });
      s.reihe.unbekannt += l.plaetze.slice(s.von, s.bis).filter((p) => p.breiteMm === undefined).length;
      const ew = l.plaetze[0]?.vorlageId;
      zusatzEndwinkel.set(ew, (zusatzEndwinkel.get(ew) ?? 0) + zusatz);
    });
    for (let i = 1; i < teile; i++) {
      const cut = stuecke[i].von;
      const a = l.plaetze[cut - 1]?.abschnitt;
      if (a && a === l.plaetze[cut]?.abschnitt) {
        befunde.push({ text: `Leiste ${l.name} bricht nach ${reiheName(stuecke[i - 1].reihe ?? klemmenReihen[0])} mitten im Sammelschienen-Abschnitt ${a}: dort eine zweite Einspeiseklemme Sammelschiene setzen.` });
      }
    }
  }
  if (klemmen.leisten.length && !klemmenReihen.length) {
    befunde.push({ text: `Keine Klemmenreihe im Aufbau: ${klemmen.leisten.map((l) => l.name).join(", ")} haben keinen Platz.` });
  }
  const ohneLeiste = ohnePlatz.filter((o) => o.leiste);
  if (ohneLeiste.length && klemmenReihen.length) {
    befunde.push({ text: `Kein Platz in den Klemmenreihen für ${[...new Set(ohneLeiste.map((o) => o.leiste))].join(", ")} (${runden(ohneLeiste.reduce((s, o) => s + o.breiteMm, 0))} mm).` });
  }
  for (const r of klemmenReihen) r.belegtMm = runden(r.plaetze.reduce((s, p) => s + (p.breiteMm ?? 0), 0));

  // ── Rails: room and reserve ──
  for (const r of reihen) {
    r.freiMm = runden(r.laengeMm - r.belegtMm);
    if (r.freiMm < -EPS) {
      befunde.push({ text: `${reiheName(r)} ist ${runden(-r.freiMm / TE_MM)} TE (${runden(-r.freiMm)} mm) zu voll.` });
    }
  }
  const gesamt = geraeteReihen.reduce((s, r) => s + r.laengeMm, 0);
  if (gesamt > 0) {
    const freiMm = geraeteReihen.reduce((s, r) => s + Math.max(0, r.freiMm), 0) - ohnePlatz.filter((o) => o.elementId).reduce((s, o) => s + o.breiteMm, 0);
    const soll = (gesamt * aufbau.reserveProzent) / 100;
    if (freiMm < soll - EPS) {
      befunde.push({
        text: `In den Gerätereihen sind ${runden(Math.max(0, freiMm) / TE_MM)} TE (${runden(Math.max(0, freiMm))} mm) frei, die Reserve von ${aufbau.reserveProzent} % verlangt ${runden(soll / TE_MM)} TE (${runden(soll)} mm).`,
      });
    }
  }

  return { aufbau, reihen, ohnePlatz, nichtAufSchiene, klemmen, stueckliste: mitEndwinkeln(klemmen.stueckliste, zusatzEndwinkel), befunde: [...befunde, ...klemmen.befunde] };
}

/**
 * Cuts a strip into pieces at part boundaries: each piece fills the rest of a rail, leaving
 * room for the end bracket that closes it; the next piece opens with one. A piece that finds
 * no rail comes back without `reihe`.
 */
function teilen(
  breiten: number[],
  reihe: () => AufbauReihe | undefined,
  frei: () => number,
  nimm: (mm: number) => void,
  weiter: () => AufbauReihe | undefined,
): { reihe?: AufbauReihe; von: number; bis: number; breiteMm: number }[] {
  const ew = breiten[0] ?? 0;
  const out: { reihe?: AufbauReihe; von: number; bis: number; breiteMm: number }[] = [];
  let i = 0;
  let oeffnet = 0;
  while (i < breiten.length) {
    const r = reihe();
    const restSumme = breiten.slice(i).reduce((s, b) => s + b, 0) + oeffnet;
    if (!r) {
      out.push({ von: i, bis: breiten.length, breiteMm: restSumme });
      break;
    }
    if (restSumme <= frei() + EPS) {
      out.push({ reihe: r, von: i, bis: breiten.length, breiteMm: restSumme });
      nimm(restSumme);
      break;
    }
    // Fill this rail, keeping room for a closing end bracket.
    let j = i;
    let summe = oeffnet;
    while (j < breiten.length && summe + breiten[j] + ew <= frei() + EPS) summe += breiten[j++];
    if (j === i) {
      // Not even one part fits: the rail is used up.
      if (!weiter()) {
        out.push({ von: i, bis: breiten.length, breiteMm: restSumme });
        break;
      }
      continue;
    }
    out.push({ reihe: r, von: i, bis: j, breiteMm: summe + ew });
    nimm(summe + ew);
    i = j;
    oeffnet = ew;
    weiter();
  }
  return out;
}

function mitEndwinkeln(liste: StuecklistenZeile[], zusatz: Map<string | undefined, number>): StuecklistenZeile[] {
  return liste.map((z) => {
    const n = z.art === "endwinkel" ? zusatz.get(z.vorlageId) ?? 0 : 0;
    if (!n) return z;
    const menge = z.menge + n;
    return { ...z, menge, ...(z.vpe ? { packungen: Math.ceil(menge / z.vpe) } : {}) };
  });
}

/** The enclosure without rail `index`: hand placements on it go back to automatic, those on
 *  later rails move up one. */
export function reiheEntfernen(aufbau: VerteilerAufbau, index: number): VerteilerAufbau {
  const platz: VerteilerAufbau["platz"] = {};
  for (const [id, p] of Object.entries(aufbau.platz)) {
    if (p.reihe === index) continue;
    platz[id] = p.reihe > index ? { ...p, reihe: p.reihe - 1 } : p;
  }
  return { ...aufbau, reihen: aufbau.reihen.filter((_, i) => i !== index), platz };
}
