/**
 * The Verteiler as data (SPEC-verteilerplan.md). The structure follows the Vorbild, the
 * Verteilerdokumentation 1002: a Vorsicherung -F1 feeding -Q1 (20 LS, -F1.1 … -F1.20) and
 * -Q2, a second Vorsicherung -F2 feeding -Q3, and -Q4 straight off the Einspeisung with a
 * fuse -F3 behind it.
 */
import { describe, expect, it } from "vitest";
import type { VerteilerPage } from "../types";
import {
  artWechsel,
  aufSchiene,
  createVerteilerPage,
  EINSPEISUNG,
  elementAendern,
  elementEntfernen,
  elementeHinzufuegen,
  elementVerschieben,
  kennzeichen,
  kennzeichenFestschreiben,
  kanaeleUebernehmen,
  kinder,
  naechsteKlemme,
  type NeuesElement,
  phasen,
  phasenSummen,
  planOrdnung,
  potentiale,
  pruefen,
  VerteilerFehler,
} from "../verteiler/model";

const ls = (bezeichnung: string, extra: Partial<NeuesElement> = {}): NeuesElement => ({
  art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 }, ...extra,
});
const fi = (bezeichnung: string): NeuesElement => ({
  art: "fi", pole: "3P+N", bezeichnung, kennwerte: { nennstromA: 63, differenzstromMa: 30, fiTyp: "A" },
});
const sicherung = (bezeichnung: string): NeuesElement => ({ art: "sicherung", pole: "3P", bezeichnung, kennwerte: { nennstromA: 40 } });

function add(page: VerteilerPage, parentId: string, ...neu: NeuesElement[]): { page: VerteilerPage; ids: string[] } {
  return elementeHinzufuegen(page, parentId, neu);
}

/** The Vorbild's tree, without its outgoing cables. */
function vorbild() {
  let page = createVerteilerPage("verteiler-1", "UV Beispiel");
  let r = add(page, EINSPEISUNG, sicherung("Vorsicherung Q1 + Q2"));
  page = r.page;
  const f1 = r.ids[0];
  r = add(page, f1, fi("RCD Beleuchtung"), fi("RCD Steckdosen"));
  page = r.page;
  const [q1, q2] = r.ids;
  r = add(page, q1, ...Array.from({ length: 20 }, (_, i) => ls(`Kreis ${i + 1}`)));
  page = r.page;
  const q1ls = r.ids;
  r = add(page, q2, ...Array.from({ length: 7 }, (_, i) => ls(`Steckdose ${i + 1}`)));
  page = r.page;
  r = add(page, EINSPEISUNG, sicherung("Vorsicherung Q3"));
  page = r.page;
  const f2 = r.ids[0];
  r = add(page, f2, fi("RCD Notlicht"));
  page = r.page;
  const q3 = r.ids[0];
  r = add(page, q3, ...Array.from({ length: 5 }, (_, i) => ls(`Notlicht ${i + 1}`)));
  page = r.page;
  r = add(page, EINSPEISUNG, fi("RCD Kühlhaus"));
  page = r.page;
  const q4 = r.ids[0];
  r = add(page, q4, sicherung("Sicherung Kühlhaus"));
  page = r.page;
  return { page, f1, q1, q2, q1ls, f2, q3, q4, f3: r.ids[0] };
}

describe("a new Verteiler", () => {
  it("starts as the Vorbild does: A4 landscape, allpolig, cover sheet, TN-S", () => {
    const p = createVerteilerPage("verteiler-1", "UV EG");
    expect(p).toMatchObject({ type: "verteiler", paperId: "iso-a4", orientation: "landscape", darstellung: "allpolig", deckblatt: true });
    expect(p.einspeisung.netzform).toBe("TN-S");
    expect(p.titel).toBe("Verteilerdokumentation - Klemmleistenplan 230V/400V Netz");
  });
});

describe("Kennzeichen", () => {
  it("count hierarchically as in the Vorbild", () => {
    const v = vorbild();
    const kz = kennzeichen(v.page);
    expect(kz.get(v.f1)).toBe("-F1");
    expect(kz.get(v.q1)).toBe("-Q1");
    expect(v.q1ls.map((id) => kz.get(id))).toEqual(Array.from({ length: 20 }, (_, i) => `-F1.${i + 1}`));
    expect(kz.get(v.q2)).toBe("-Q2");
    expect(kinder(v.page, v.q2).map((e) => kz.get(e.id))[6]).toBe("-F2.7");
    expect(kz.get(v.f2)).toBe("-F2");
    expect(kz.get(v.q3)).toBe("-Q3");
    expect(kinder(v.page, v.q3).map((e) => kz.get(e.id))).toEqual(["-F3.1", "-F3.2", "-F3.3", "-F3.4", "-F3.5"]);
    expect(kz.get(v.q4)).toBe("-Q4");
    expect(kz.get(v.f3)).toBe("-F3");
  });

  it("keep a hand-set one and count around it", () => {
    const v = vorbild();
    const page = elementAendern(v.page, v.q1ls[1], { kennzeichen: "F1.3" });
    const kz = kennzeichen(page);
    expect(kz.get(v.q1ls[1])).toBe("-F1.3");
    expect(kz.get(v.q1ls[0])).toBe("-F1.1");
    expect(kz.get(v.q1ls[2])).toBe("-F1.2");
    expect(kz.get(v.q1ls[3])).toBe("-F1.4");
  });

  it("follow a hand-set group number", () => {
    const v = vorbild();
    const page = elementAendern(v.page, v.q3, { kennzeichen: "-Q7" });
    expect(kinder(page, v.q3).map((e) => kennzeichen(page).get(e.id))[0]).toBe("-F7.1");
  });

  it("give schalter -S, aktor -K, zaehler -P, netzteil -T", () => {
    const v = vorbild();
    let r = add(v.page, v.q1ls[4], { art: "aktor", system: "shelly", pole: "1P", bezeichnung: "Shelly Umfeld", kennwerte: {} });
    r = add(r.page, v.q1ls[5], { art: "schalter", pole: "1P", bezeichnung: "ZVB", kennwerte: {} });
    r = add(r.page, EINSPEISUNG, { art: "zaehler", pole: "3P+N", kennwerte: {} }, { art: "netzteil", pole: "1P+N", kennwerte: {} });
    const kz = kennzeichen(r.page);
    const by = (art: string) => r.page.elemente.filter((e) => e.art === art).map((e) => kz.get(e.id));
    expect(by("aktor")).toEqual(["-K1"]);
    expect(by("schalter")).toEqual(["-S1"]);
    expect(by("zaehler")).toEqual(["-P1"]);
    expect(by("netzteil")).toEqual(["-T1"]);
  });

  it("renumber in panel order until written in, then stay", () => {
    const v = vorbild();
    const before = kennzeichen(v.page).get(v.q1ls[5]);
    expect(before).toBe("-F1.6");
    // A circuit inserted in front shifts the derived numbers …
    const shifted = elementeHinzufuegen(v.page, v.q1, [ls("Neu")], 0).page;
    expect(kennzeichen(shifted).get(v.q1ls[5])).toBe("-F1.7");
    // … but not once they are written in.
    const fixed = elementeHinzufuegen(kennzeichenFestschreiben(v.page), v.q1, [ls("Neu")], 0);
    expect(kennzeichen(fixed.page).get(v.q1ls[5])).toBe("-F1.6");
    expect(kennzeichen(fixed.page).get(fixed.ids[0])).toBe("-F1.21");
  });
});

describe("phases", () => {
  it("go round L1, L2, L3 behind each multi-phase element, and a switch keeps its LS's", () => {
    const v = vorbild();
    const ph = phasen(v.page);
    expect(v.q1ls.slice(0, 5).map((id) => ph.get(id))).toEqual(["L1", "L2", "L3", "L1", "L2"]);
    expect(ph.get(kinder(v.page, v.q3)[0].id)).toBe("L1");
    const r = add(v.page, v.q1ls[2], { art: "schalter", pole: "1P", kennwerte: {} });
    expect(phasen(r.page).get(r.ids[0])).toBe("L3");
  });

  it("take a hand-set phase without moving the others", () => {
    const v = vorbild();
    const page = elementAendern(v.page, v.q1ls[0], { phase: "L3" });
    const ph = phasen(page);
    expect(ph.get(v.q1ls[0])).toBe("L3");
    expect(ph.get(v.q1ls[1])).toBe("L1");
  });

  it("are all L1 on a single-phase supply", () => {
    let page = createVerteilerPage("verteiler-1", "Garage");
    page = { ...page, einspeisung: { netzform: "TN-S", leiter: "L1NPE" } };
    const r = add(page, EINSPEISUNG, ls("a"), ls("b"));
    expect(r.ids.map((id) => phasen(r.page).get(id))).toEqual(["L1", "L1"]);
  });

  it("sum the circuits' rated currents per phase", () => {
    const v = vorbild();
    // 20 + 7 + 5 single-phase B16 circuits, spread per group.
    const sum = phasenSummen(v.page);
    expect(sum.L1 + sum.L2 + sum.L3).toBe(32 * 16);
    expect(sum.L1).toBe((7 + 3 + 2) * 16);
  });
});

describe("potentials", () => {
  it("name the busbars as the Vorbild does: L1 v. F1 but N stays N behind a 3-pole fuse", () => {
    const v = vorbild();
    const pot = potentiale(v.page);
    expect(pot.get(v.f1)).toEqual({ L1: "L1 v. F1", L2: "L2 v. F1", L3: "L3 v. F1", N: "N", PE: "PE" });
    expect(pot.get(v.q1)).toEqual({ L1: "L1 v. Q1", L2: "L2 v. Q1", L3: "L3 v. Q1", N: "N v. Q1", PE: "PE" });
    expect(pot.get(v.q1ls[0])?.L1).toBe("L1 v. F1.1");
    expect(pot.get(v.q1ls[0])?.N).toBe("N v. Q1");
  });
});

describe("terminals", () => {
  it("suggest the next number on a strip and flag a number used twice", () => {
    const v = vorbild();
    let page = elementAendern(v.page, v.q1ls[0], {
      abgaenge: [{ id: "", ziel: "Herren WC", klemmleiste: "-X3", klemmen: [{ nr: "6", leiter: "L1", farbe: "br" }, { nr: "8", leiter: "L2" }, { nr: "", leiter: "N" }] }],
    });
    expect(naechsteKlemme(page, "X3")).toBe("9");
    expect(naechsteKlemme(page, "-X5")).toBe("1");
    expect(pruefen(page)).toEqual([]);
    page = elementAendern(page, v.q1ls[1], {
      abgaenge: [{ id: "", ziel: "Damen WC", klemmleiste: "X3", klemmen: [{ nr: "8", leiter: "L1" }] }],
    });
    const befunde = pruefen(page);
    expect(befunde).toHaveLength(1);
    expect(befunde[0].text).toContain("-X3:8");
  });

  it("give new Abgänge their own ids", () => {
    const v = vorbild();
    const page = elementAendern(v.page, v.q1ls[0], {
      abgaenge: [{ id: "", ziel: "a", klemmen: [] }, { id: "", ziel: "b", klemmen: [] }],
    });
    const ids = page.elemente.find((e) => e.id === v.q1ls[0])!.abgaenge.map((a) => a.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => /^ab-\d+$/.test(id))).toBe(true);
    // In an Aktor's channels too, never reusing an id of the element's own Abgänge.
    const r = elementeHinzufuegen(page, v.q1ls[4], [{ art: "aktor", pole: "1P", kennwerte: {}, kanaele: [] }]);
    const withKanal = elementAendern(r.page, r.ids[0], {
      kanaele: [{ nr: "1", abgaenge: [{ id: "", ziel: "c", klemmen: [] }] }, { nr: "2", abgaenge: [{ id: "", ziel: "d", klemmen: [] }] }],
    });
    const kIds = withKanal.elemente.find((e) => e.id === r.ids[0])!.kanaele!.map((k) => k.abgaenge[0].id);
    expect(new Set([...kIds, ...ids]).size).toBe(4);
  });
});

describe("edits", () => {
  it("refuse an element wider than what feeds it", () => {
    const v = vorbild();
    expect(() => add(v.page, v.q1ls[0], { art: "schuetz", pole: "3P", kennwerte: {} })).toThrow(VerteilerFehler);
    // -F1 feeds the 3-phase -Q1: it cannot become single-phase. -Q1 itself may, with only
    // single-phase circuits behind it.
    expect(() => elementAendern(v.page, v.f1, { pole: "1P" })).toThrow(/Phasen/);
    expect(() => elementAendern(v.page, v.q1, { pole: "1P+N" })).not.toThrow();
  });

  it("refuse moving an element behind itself", () => {
    const v = vorbild();
    expect(() => elementVerschieben(v.page, v.q1, v.q1ls[0])).toThrow(VerteilerFehler);
  });

  it("move a circuit to another position and to another group", () => {
    const v = vorbild();
    let page = elementVerschieben(v.page, v.q1ls[3], v.q1, 0);
    expect(kinder(page, v.q1)[0].id).toBe(v.q1ls[3]);
    page = elementVerschieben(page, v.q1ls[3], v.q2);
    expect(kinder(page, v.q2).at(-1)!.id).toBe(v.q1ls[3]);
    expect(kennzeichen(page).get(v.q1ls[3])).toBe("-F2.8");
  });

  it("insert at a sibling position", () => {
    const v = vorbild();
    const r = elementeHinzufuegen(v.page, v.q1, [ls("x"), ls("y")], 2);
    expect(kinder(r.page, v.q1).slice(1, 5).map((e) => e.bezeichnung)).toEqual(["Kreis 2", "x", "y", "Kreis 3"]);
  });

  it("remove an element with everything it feeds, and its hand changes", () => {
    const v = vorbild();
    const page = {
      ...v.page,
      layout: { abstandVorMm: { [v.q1ls[0]]: 5, [v.q3]: 3 }, umbruchVor: [v.q1, v.q3] },
    };
    const after = elementEntfernen(page, v.q1);
    expect(after.elemente.some((e) => e.id === v.q1 || v.q1ls.includes(e.id))).toBe(false);
    expect(after.layout).toEqual({ abstandVorMm: { [v.q3]: 3 }, umbruchVor: [v.q3] });
    expect(planOrdnung(after).length).toBe(planOrdnung(v.page).length - 21);
  });

  it("finds nothing wrong with the Vorbild's tree", () => {
    expect(pruefen(vorbild().page)).toEqual([]);
  });
});

describe("phases behind a two-pole element (review)", () => {
  function zweipolig() {
    const page = createVerteilerPage("verteiler-1", "UV");
    const hs = add(page, EINSPEISUNG, { art: "hauptschalter", pole: "2P", kennwerte: {} });
    return add(hs.page, hs.ids[0], ls("a"), ls("b"), ls("c"));
  }

  it("go round L1 and L2 only — L3 does not get through", () => {
    const r = zweipolig();
    expect(r.ids.map((id) => phasen(r.page).get(id))).toEqual(["L1", "L2", "L1"]);
  });

  it("flag a hand-set phase the feeder does not carry", () => {
    const r = zweipolig();
    const page = elementAendern(r.page, r.ids[0], { phase: "L3" });
    expect(pruefen(page).map((p) => p.elementId)).toEqual([r.ids[0]]);
    expect(pruefen(elementAendern(r.page, r.ids[0], { phase: "L2" }))).toEqual([]);
  });
});

describe("changing an element (review)", () => {
  const kabel = (id: string) => ({ id, ziel: id, klemmen: [] }) as unknown as VerteilerPage["elemente"][number]["abgaenge"][number];

  it("an actuator turned into a contactor keeps its channels' cables as its own", () => {
    const e = { id: "e1", parentId: EINSPEISUNG, art: "aktor", pole: "1P", kennwerte: {}, abgaenge: [kabel("x")], kanaele: [{ nr: "A", abgaenge: [kabel("a")] }, { nr: "B", abgaenge: [kabel("b")] }] } as unknown as VerteilerPage["elemente"][number];
    const p = artWechsel(e, "schuetz");
    expect(p.abgaenge?.map((a) => a.id)).toEqual(["x", "a", "b"]);
    expect("kanaele" in p && p.kanaele === undefined).toBe(true);
    expect(artWechsel(e, "aktor")).toEqual({ art: "aktor" });
  });

  it("a library device goes when the new kind cannot be one", () => {
    const e = { id: "e1", parentId: EINSPEISUNG, art: "aktor", pole: "1P", kennwerte: {}, abgaenge: [], templateId: "mdt", artikel: "AKS-0416", hersteller: "MDT", teBreite: 4 } as unknown as VerteilerPage["elemente"][number];
    expect(artWechsel(e, "fi")).toMatchObject({ templateId: undefined, artikel: undefined, hersteller: undefined, teBreite: undefined });
    expect(artWechsel(e, "netzteil")).not.toHaveProperty("templateId");
  });

  it("takes channels over by name, else by the next free one, and gives back the rest", () => {
    const alt = [{ nr: "A", abgaenge: [kabel("a")] }, { nr: "1", abgaenge: [kabel("1")] }, { nr: "2", abgaenge: [kabel("2")] }, { nr: "3", abgaenge: [kabel("3")] }];
    const r = kanaeleUebernehmen(alt, ["A", "B", "C"]);
    expect(r.kanaele.map((k) => [k.nr, k.abgaenge.map((a) => a.id)])).toEqual([["A", ["a"]], ["B", ["1"]], ["C", ["2"]]]);
    expect(r.uebrig.map((a) => a.id)).toEqual(["3"]);
  });

  it("offers space and a sheet break only for elements on a busbar", () => {
    const v = vorbild();
    const r = add(v.page, v.q1ls[0], { art: "schuetz", pole: "1P", kennwerte: {} });
    const el = (id: string) => r.page.elemente.find((e) => e.id === id)!;
    expect(aufSchiene(r.page, el(v.f1))).toBe(true);
    expect(aufSchiene(r.page, el(v.q1ls[0]))).toBe(true);
    expect(aufSchiene(r.page, el(r.ids[0]))).toBe(false);
  });
});
