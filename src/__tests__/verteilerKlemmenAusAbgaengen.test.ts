/**
 * Task 68 (SPEC-verteiler-aufbau.md, „Klemmen aus den Abgängen“): one test per line of the rule,
 * then the Prüfstein 1002 counted by hand.
 */
import { describe, expect, it } from "vitest";
import {
  EINSPEISE_LEISTE,
  klemmenAusAbgaengen,
  regelEtagen,
  staebe,
  type Klemmleiste,
  type KlemmenErgebnis,
} from "../verteiler/klemmenAusAbgaengen";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, type NeuesElement } from "../verteiler/model";
import type { VerteilerAbgang, VerteilerLeiter, VerteilerPage } from "../types";
import { weidmuellerVorlagen } from "../../tools/weidmuellerTeile";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const BIB = weidmuellerVorlagen();
const NDT = "weidmueller-2668950000";
const NLPE = "weidmueller-2668940000";
const LL = "weidmueller-2668900000";

type AbgangSpec = Omit<VerteilerAbgang, "id">;

function kabel(ziel: string, leiste: string, nummern: string[], x: Partial<AbgangSpec> & { leiter?: VerteilerLeiter[]; mm2?: number; ohneN?: boolean } = {}): AbgangSpec {
  const { leiter = ["L1", "L1", "L1"], mm2 = 1.5, ohneN, ...rest } = x;
  return {
    ziel,
    klemmleiste: leiste,
    klemmen: [
      ...nummern.map((nr, i) => ({ nr, leiter: leiter[i] ?? "L1" })),
      ...(ohneN ? [] : [{ nr: "", leiter: "N" as const }, { nr: "", leiter: "PE" as const }]),
    ],
    leitung: { typ: "NYM-J", adern: nummern.length + 2, querschnittMm2: mm2 },
    ...rest,
  };
}

const ls = (bezeichnung: string, abgaenge: AbgangSpec[] = [], x: Partial<NeuesElement> = {}): NeuesElement => ({
  art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 }, abgaenge, ...x,
});
const fi = (bezeichnung: string): NeuesElement => ({ art: "fi", pole: "3P+N", bezeichnung, kennwerte: { nennstromA: 40, differenzstromMa: 30 } });

/** A board: one FI per entry, its circuits behind it. */
function verteiler(gruppen: NeuesElement[][], einspeisung?: Partial<VerteilerPage["einspeisung"]>): VerteilerPage {
  let page = createVerteilerPage("v", "Test");
  if (einspeisung) page = { ...page, einspeisung: { ...page.einspeisung, ...einspeisung } };
  for (const [i, kreise] of gruppen.entries()) {
    const r = elementeHinzufuegen(page, EINSPEISUNG, [fi(`RCD ${i + 1}`)]);
    page = elementeHinzufuegen(r.page, r.ids[0], kreise).page;
  }
  return page;
}

const leiste = (r: KlemmenErgebnis, name: string): Klemmleiste => {
  const l = r.leisten.find((x) => x.name === name);
  if (!l) throw new Error(`keine Leiste ${name}`);
  return l;
};
const typen = (l: Klemmleiste) => l.plaetze.map((p) => p.typ);
const klemmen = (l: Klemmleiste) => l.plaetze.filter((p) => p.art === "klemme");
const menge = (r: KlemmenErgebnis, typ: string) => r.stueckliste.find((z) => z.typ === typ)?.menge ?? 0;
const ohneReserve = { reserveProzent: 0 };

describe("the rule, line by line", () => {
  it("1 phase + N + PE: one AITB 2.5 BB NDT-L-PE carrying L, N and PE", () => {
    const r = klemmenAusAbgaengen(verteiler([[ls("Licht", [kabel("Licht", "-X1", ["1"])])]]), BIB, ohneReserve);
    const k = klemmen(leiste(r, "-X1"));
    expect(k.map((p) => p.typ)).toEqual(["AITB 2.5 BB NDT-L-PE"]);
    expect(k[0].breiteMm).toBe(5.1);
    expect(k[0].belegung.map((b) => [b.etage, b.leiter, b.nr])).toEqual([["NT", "N", undefined], ["L", "L1", "1"], ["PE", "PE", undefined]]);
    expect(k[0].belegung[1].ziel).toBe("Licht");
  });

  it("further phases: one AITB BB L-L for every two", () => {
    const zwei = klemmenAusAbgaengen(verteiler([[ls("Jalousie", [kabel("Jalousie", "-X1", ["1", "2"])])]]), BIB, ohneReserve);
    expect(typen({ ...leiste(zwei, "-X1"), plaetze: klemmen(leiste(zwei, "-X1")) })).toEqual(["AITB 2.5 BB NDT-L-PE", "AITB 2.5 BB L-L"]);
    const drei = klemmenAusAbgaengen(verteiler([[ls("Shelly", [kabel("Shelly", "-X1", ["1", "2", "3"], { leiter: ["L1", "L2", "L3"] })], { pole: "3P" })]]), BIB, ohneReserve);
    const k = klemmen(leiste(drei, "-X1"));
    expect(k.map((p) => p.typ)).toEqual(["AITB 2.5 BB NDT-L-PE", "AITB 2.5 BB L-L"]);
    expect(k[1].belegung.map((b) => b.nr)).toEqual(["2", "3"]);
    expect(regelEtagen({ klemmen: [...[1, 2, 3, 4, 5].map((n) => ({ nr: String(n), leiter: "L1" as VerteilerLeiter })), { nr: "", leiter: "N" as VerteilerLeiter }] }))
      .toEqual([["NT", "L", "PE"], ["L", "L"], ["L", "L"]]);
    // Without N and PE only L-L terminals.
    expect(regelEtagen({ klemmen: [{ nr: "1", leiter: "L1" }, { nr: "2", leiter: "L2" }, { nr: "3", leiter: "L3" }] })).toEqual([["L", "L"], ["L", "L"]]);
  });

  it("4 mm² and more: the same kinds as AITB 4", () => {
    const herd = verteiler([[ls("Herd", [kabel("Herd", "-X2", ["1", "2", "3"], { mm2: 4, leiter: ["L1", "L2", "L3"] })], { pole: "3P" })]]);
    const r = klemmenAusAbgaengen(herd, BIB, ohneReserve);
    const k = klemmen(leiste(r, "-X2"));
    expect(k.map((p) => [p.typ, p.breiteMm])).toEqual([["AITB 4 BB NDT-L-PE", 6.1], ["AITB 4 BB L-L", 6.1]]);
    expect(leiste(r, "-X2").unbekannteBreiten).toBe(0);
    // A width still open is named and not guessed.
    const offen = BIB.map((t) => (t.id === "weidmueller-2669100000" ? { ...t, klemme: { ...t.klemme!, breiteMm: undefined, klaerung: "Breite fehlt (Test)" } } : t));
    const o = klemmenAusAbgaengen(herd, offen, ohneReserve);
    expect(klemmen(leiste(o, "-X2"))[0].breiteMm).toBeUndefined();
    expect(leiste(o, "-X2").unbekannteBreiten).toBe(1);
    expect(o.befunde.map((b) => b.text).join("\n")).toMatch(/AITB 4 BB NDT-L-PE: Breite offen \(Breite fehlt \(Test\)\)\. -X2 rechnet ohne sie/);
    expect(o.stueckliste.find((z) => z.typ === "AITB 4 BB NDT-L-PE")?.klaerung).toBe("Breite fehlt (Test)");
    // 10 mm² does not fit an AITB 4.
    const dick = klemmenAusAbgaengen(verteiler([[ls("DLE", [kabel("DLE", "-X2", ["1"], { mm2: 10 })])]]), BIB, ohneReserve);
    expect(dick.befunde.map((b) => b.text).join("\n")).toMatch(/10 mm² passt nicht auf AITB 4 BB NDT-L-PE/);
  });

  it("feed: the supply on 16 mm² feed terminals, a busbar with its feed terminal per FI group", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("A", [kabel("A", "-X1", ["1"])])], [ls("B", [kabel("B", "-X1", ["2"])])]], { zuleitung: { querschnittMm2: 16 } }),
      BIB,
      ohneReserve,
    );
    expect(typen(leiste(r, EINSPEISE_LEISTE))).toEqual([
      "AEB ITB 16 BB BL", "AITB 16 BB 2C", "AITB 16 BB 2C", "AITB 16 BB 2C", "AITB 16 BB 2C BL", "AITB 16 BB 2C PE", "AEP ITB 16 BB 2C", "AEB ITB 16 BB BL",
    ]);
    expect(leiste(r, EINSPEISE_LEISTE).laengeMm).toBe(12 + 5 * 10 + 2.1 + 12);
    const x1 = leiste(r, "-X1");
    expect(typen(x1)).toEqual([
      "AEB 35 SCL/1 V0",
      "AITB 16 BB NLO", "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AITB 16 BB NLO", "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AEB 35 SCL/1 V0",
    ]);
    expect(x1.abschnitte).toEqual([{ potential: "N v. Q1", laengeMm: 17.1 }, { potential: "N v. Q2", laengeMm: 17.1 }]);
    expect(menge(r, "SSCH 10X3X1000 CU/SN")).toBe(1);
  });

  it("feed: a single-phase supply, a PEN, a supply too thick for 16 mm²", () => {
    const einphasig = klemmenAusAbgaengen(verteiler([], { leiter: "L1NPE" }), BIB);
    expect(klemmen(leiste(einphasig, EINSPEISE_LEISTE))).toEqual([]);
    expect(leiste(einphasig, EINSPEISE_LEISTE).plaetze.filter((p) => p.art === "einspeisung").map((p) => p.typ))
      .toEqual(["AITB 16 BB 2C", "AITB 16 BB 2C BL", "AITB 16 BB 2C PE"]);
    const pen = klemmenAusAbgaengen(verteiler([], { leiter: "L1L2L3PEN", zuleitung: { querschnittMm2: 35 } }), BIB);
    const texte = pen.befunde.map((b) => b.text).join("\n");
    expect(texte).toMatch(/PEN auf die grün-gelbe/);
    expect(texte).toMatch(/35 mm² passt nicht auf AITB 16/);
  });

  it("an N switched by a circuit device goes on an AITB 2.5 N-L-PE without busbar, in a block of its own", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("A", [kabel("A", "-X1", ["1"])]), ls("B", [kabel("B", "-X1", ["2", "3"])], { pole: "1P+N" }), ls("C", [kabel("C", "-X1", ["4"])])]]),
      BIB,
      ohneReserve,
    );
    const x1 = leiste(r, "-X1");
    expect(typen(x1)).toEqual([
      "AEB 35 SCL/1 V0",
      "AITB 16 BB NLO", "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AITB 2.5 N-L-PE", "AITB 2.5 L-L", "AEP ITB 2.5",
      "AITB 16 BB NLO", "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AEB 35 SCL/1 V0",
    ]);
    const b = x1.plaetze[4];
    expect(b.belegung.map((x) => [x.etage, x.nr ?? x.leiter])).toEqual([["N", "N"], ["L", "2"], ["PE", "PE"]]);
    expect(b.abschnitt).toBeUndefined();
    // Two busbar pieces, both Q1; the N of F1.2 touches none.
    expect(x1.abschnitte.map((a) => a.potential)).toEqual(["N v. Q1", "N v. Q1"]);
    const texte = r.befunde.map((x) => x.text).join("\n");
    expect(texte).toMatch(/-F1\.2 schaltet N: seine Abgänge liegen auf AITB 2\.5 ohne Sammelschiene/);
    expect(texte).toMatch(/Leiste -X1: N v\. Q1 liegt in 2 Abschnitten/);
    // At 4 mm² there is no AITB 4 without busbar in the library: named, not substituted.
    const dick = klemmenAusAbgaengen(verteiler([[ls("Herd", [kabel("Herd", "-X1", ["1"], { mm2: 4 })], { pole: "1P+N" })]]), BIB, ohneReserve);
    expect(dick.befunde.map((x) => x.text).join("\n")).toMatch(/Herd: AITB 4 N-L-PE fehlt in der Bibliothek/);
  });

  it("a cable without N stays on the busbar section it sits in", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("A", [kabel("A", "-X1", ["1"]), kabel("Steuer", "-X1", ["2", "3"], { ohneN: true }), kabel("B", "-X1", ["4"])])]]),
      BIB,
      ohneReserve,
    );
    const x1 = leiste(r, "-X1");
    expect(x1.abschnitte).toHaveLength(1);
    expect(typen(x1)).toContain("AITB 2.5 BB L-L");
  });

  it("reserve: percent of the terminals per strip, rounded up, numbered on", () => {
    const kreise = [1, 2, 3, 4, 5, 6].map((n) => ls(`K${n}`, [kabel(`K${n}`, "-X1", [String(n)])]));
    const r = klemmenAusAbgaengen(verteiler([kreise]), BIB); // 20 % of 6 = 1.2 → 2
    const x1 = leiste(r, "-X1");
    expect(x1.klemmenBelegt).toBe(6);
    expect(x1.reserve).toBe(2);
    const reserve = x1.plaetze.filter((p) => p.herkunft === "reserve");
    expect(reserve.map((p) => p.belegung.find((b) => b.etage === "L")?.nr)).toEqual(["7", "8"]);
    expect(reserve[0].typ).toBe("AITB 2.5 BB NDT-L-PE");
    expect(klemmenAusAbgaengen(verteiler([kreise]), BIB, { reserveProzent: 50 }).leisten[1].reserve).toBe(3);
    expect(klemmenAusAbgaengen(verteiler([kreise]), BIB, ohneReserve).leisten[1].reserve).toBe(0);
    // Exactly a whole number stays as it is.
    const fuenf = klemmenAusAbgaengen(verteiler([kreise.slice(0, 5)]), BIB);
    expect(fuenf.leisten[1].reserve).toBe(1);
  });

  it("a hand choice wins over the rule and keeps its order", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("Jalousie", [kabel("Jalousie", "-X1", ["1", "2", "3"], { klemmenWahl: [LL, NLPE] })])]]),
      BIB,
      ohneReserve,
    );
    const k = klemmen(leiste(r, "-X1"));
    expect(k.map((p) => p.typ)).toEqual(["AITB 2.5 BB L-L", "AITB 2.5 BB N-L-PE"]);
    expect(k.every((p) => p.herkunft === "hand")).toBe(true);
    expect(k[0].belegung.map((b) => b.nr)).toEqual(["1", "2"]);
    expect(k[1].belegung.map((b) => b.nr ?? b.leiter)).toEqual(["N", "3", "PE"]);
    expect(r.befunde.filter((b) => b.abgangId)).toEqual([]);
  });

  it("a hand choice that does not fit is named", () => {
    const texte = (wahl: string[]) =>
      klemmenAusAbgaengen(verteiler([[ls("X", [kabel("X", "-X1", ["1", "2", "3"], { klemmenWahl: wahl })])]]), BIB, ohneReserve).befunde.map((b) => b.text).join("\n");
    expect(texte([NDT])).toMatch(/X: kein Platz für 2, 3/);
    expect(texte(["gibt-es-nicht", NDT, LL])).toMatch(/„gibt-es-nicht“ fehlt in der Bibliothek/);
    expect(texte(["weidmueller-2668960000", NDT, LL])).toMatch(/AEP ITB 2.5 BB“ ist keine Klemme \(abschlussplatte\)/);
  });

  it("accessories: end brackets at both ends, an end plate per section, a retaining plate every 20 cm", () => {
    const kreise = Array.from({ length: 40 }, (_, i) => ls(`K${i + 1}`, [kabel(`K${i + 1}`, "-X1", [String(i + 1)])]));
    const x1 = leiste(klemmenAusAbgaengen(verteiler([kreise]), BIB, ohneReserve), "-X1");
    const t = typen(x1);
    expect(t[0]).toBe("AEB 35 SCL/1 V0");
    expect(t.at(-1)).toBe("AEB 35 SCL/1 V0");
    expect(t.at(-2)).toBe("AEP ITB 2.5 BB");
    // NLO 12 mm + 37 × 5.1 = 200.7 > 200: the plate goes before the 37th terminal.
    const platte = t.indexOf("APP ITB 2.5 BB BL");
    expect(platte).toBe(1 + 1 + 36);
    expect(t.filter((x) => x === "APP ITB 2.5 BB BL")).toHaveLength(1);
    expect(x1.abschnitte[0].laengeMm).toBe(12 + 40 * 5.1 + 3);
  });

  it("accessories: an end plate where the series changes inside a section", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("A", [kabel("A", "-X1", ["1"])]), ls("Herd", [kabel("Herd", "-X1", ["2"], { mm2: 4 })]), ls("B", [kabel("B", "-X1", ["3"])])]]),
      BIB,
      ohneReserve,
    );
    expect(typen(leiste(r, "-X1"))).toEqual([
      "AEB 35 SCL/1 V0", "AITB 16 BB NLO",
      "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AITB 4 BB NDT-L-PE", "AEP ITB 4 BB",
      "AITB 2.5 BB NDT-L-PE", "AEP ITB 2.5 BB",
      "AEB 35 SCL/1 V0",
    ]);
  });

  it("cross-connectors: neighbouring cables off one device output, never the cores of one cable", () => {
    const r = klemmenAusAbgaengen(
      verteiler([[ls("Türen", [kabel("T1", "-X1", ["1"]), kabel("T2", "-X1", ["2"]), kabel("T3", "-X1", ["3"])]), ls("Andere", [kabel("A", "-X1", ["4"])])]]),
      BIB,
      ohneReserve,
    );
    const x1 = leiste(r, "-X1");
    expect(x1.bruecken).toHaveLength(1);
    expect(x1.bruecken[0]).toMatchObject({ typ: "ZQV 2.5N/3", pole: 3, leiter: "L1" });
    expect(x1.bruecken[0].plaetze.map((i) => x1.plaetze[i].belegung[1].nr)).toEqual(["1", "2", "3"]);
    expect(menge(r, "ZQV 2.5N/3")).toBe(1);
    // A 3-core cable of one output: no bridge between its own terminals.
    const ein = klemmenAusAbgaengen(verteiler([[ls("J", [kabel("J", "-X1", ["1", "2", "3"])])]]), BIB, ohneReserve);
    expect(leiste(ein, "-X1").bruecken).toEqual([]);
  });

  it("without the library the rule still says what it wants, and that it is missing", () => {
    const r = klemmenAusAbgaengen(verteiler([[ls("A", [kabel("A", "-X1", ["1"])])]]), [], ohneReserve);
    expect(klemmen(leiste(r, "-X1")).map((p) => [p.typ, p.vorlageId, p.breiteMm])).toEqual([["AITB 2.5 BB NDT-L-PE", undefined, undefined]]);
    expect(r.befunde.map((b) => b.text).join("\n")).toMatch(/A: AITB 2.5 BB NDT-L-PE fehlt in der Bibliothek/);
    expect(r.befunde.map((b) => b.text).join("\n")).toMatch(/N-Sammelschiene fehlt/);
  });

  it("bars of busbar: first fit decreasing over 1 m bars", () => {
    expect(staebe([400, 400, 300], 1000)).toBe(2);
    expect(staebe([600, 300, 100], 1000)).toBe(1);
    expect(staebe([1200, 900], 1000)).toBe(3);
    expect(staebe([], 1000)).toBe(0);
  });
});

describe("Prüfstein 1002, counted by hand", () => {
  const r = klemmenAusAbgaengen(verteilerBeispiel(), BIB);

  // Per strip: Abgänge (phases) → NDT-L-PE, L-L; 20 % reserve rounded up; busbar sections.
  //   -X1  37, 61, 3, 2, 1 (Q3)                                   5 NDT        → 1 reserve, 1 section
  //   -X2  62, 29 (Q3)                                            2 NDT        → 1, 1
  //   -X3  12, 13, 14, 18, 21, 24, 25, 26, 3 | 6/8/11, 4/9/10     11 NDT, 2 LL → 3, 1
  //   -X4  40, 51, 46/47/48 (Q1) | 52 (Q3)                        4 NDT, 1 LL  → 1, 2
  //   -X5  1, 2 behind 1P+N switches on 2 N-L-PE without busbar | 3–7 (Q2) 5 NDT → 2, 1
  //   -X6  1 | 3/4/5 (Q1)                                         2 NDT, 1 LL  → 1, 1
  //   -X7  1/2/3 (Q3)                                             1 NDT, 1 LL  → 1, 1
  const erwartet: Record<string, [ndt: number, ll: number, reserve: number, abschnitte: number]> = {
    "-X1": [5, 0, 1, 1],
    "-X2": [2, 0, 1, 1],
    "-X3": [11, 2, 3, 1],
    "-X4": [4, 1, 1, 2],
    "-X5": [5, 0, 2, 1],
    "-X6": [2, 1, 1, 1],
    "-X7": [1, 1, 1, 1],
  };

  it("puts -X5 1 and 2, behind switches that switch N, on N-L-PE without busbar", () => {
    const x5 = leiste(r, "-X5");
    expect(typen(x5).slice(0, 4)).toEqual(["AEB 35 SCL/1 V0", "AITB 2.5 N-L-PE", "AITB 2.5 N-L-PE", "AEP ITB 2.5"]);
    expect(x5.plaetze.slice(1, 3).map((p) => p.belegung[1].nr)).toEqual(["1", "2"]);
  });

  it("has the strips of the plan plus the supply, and the Kühlhaus cable without a strip", () => {
    expect(r.leisten.map((l) => l.name)).toEqual([EINSPEISE_LEISTE, ...Object.keys(erwartet)]);
    expect(r.ohneLeiste).toHaveLength(1);
  });

  it.each(Object.entries(erwartet))("%s", (name, [ndt, ll, reserve, abschnitte]) => {
    const l = leiste(r, name);
    const regel = l.plaetze.filter((p) => p.herkunft === "regel");
    expect(regel.filter((p) => p.typ === "AITB 2.5 BB NDT-L-PE")).toHaveLength(ndt);
    expect(regel.filter((p) => p.typ === "AITB 2.5 BB L-L")).toHaveLength(ll);
    expect(l.reserve).toBe(reserve);
    expect(l.abschnitte).toHaveLength(abschnitte);
    expect(l.plaetze.filter((p) => p.typ === "AITB 16 BB NLO")).toHaveLength(abschnitte);
    expect(l.plaetze.filter((p) => p.typ === "AEP ITB 2.5 BB")).toHaveLength(abschnitte);
    expect(l.bruecken).toEqual([]);
  });

  it("orders what the strips hold", () => {
    expect(menge(r, "AITB 2.5 BB NDT-L-PE")).toBe(30 + 10);
    expect(menge(r, "AITB 2.5 N-L-PE")).toBe(2);
    expect(menge(r, "AITB 2.5 BB L-L")).toBe(5);
    expect(menge(r, "AITB 16 BB NLO")).toBe(8);
    expect(menge(r, "AITB 16 BB 2C")).toBe(3);
    expect(menge(r, "AITB 16 BB 2C BL")).toBe(1);
    expect(menge(r, "AITB 16 BB 2C PE")).toBe(1);
    expect(menge(r, "AEP ITB 2.5 BB")).toBe(8);
    expect(menge(r, "AEP ITB 2.5")).toBe(1);
    expect(menge(r, "AEP ITB 16 BB 2C")).toBe(1);
    expect(menge(r, "AEB 35 SCL/1 V0")).toBe(14);
    expect(menge(r, "AEB ITB 2.5/4 BB BL")).toBe(0);
    expect(menge(r, "AEB ITB 16 BB BL")).toBe(2);
    expect(menge(r, "APP ITB 2.5 BB BL")).toBe(0);
    expect(menge(r, "SSCH 10X3X1000 CU/SN")).toBe(1);
    expect(menge(r, "DEK 5/5 MM WS")).toBe(47);
    expect(menge(r, "WS-A 8/10 MM WS")).toBe(13);
    const ndt = r.stueckliste.find((z) => z.typ === "AITB 2.5 BB NDT-L-PE")!;
    expect(ndt).toMatchObject({ bestellNr: "2668950000", vpe: 50, packungen: 1 });
    expect(r.stueckliste[0].art).toBe("klemme");
  });

  it("names the one open width once, with the strip that counts without it", () => {
    const offen = r.befunde.filter((b) => /Breite offen/.test(b.text));
    expect(offen).toHaveLength(1);
    expect(offen[0].text).toMatch(/^AEP ITB 2\.5: .* -X5 rechnet ohne sie\.$/);
    expect(leiste(r, "-X3").laengeMm).toBe(6 + 12 + 16 * 5.1 + 2 + 6);
    expect(leiste(r, "-X3").unbekannteBreiten).toBe(0);
    expect(leiste(r, "-X5").unbekannteBreiten).toBe(1);
  });
});
