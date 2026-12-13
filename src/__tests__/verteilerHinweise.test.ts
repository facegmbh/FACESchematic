/**
 * Planning hints (SPEC-verteiler-hinweise.md, Task 95): one worked example per rule, the
 * limits per board, and ticking a hint off.
 */
import { describe, expect, it } from "vitest";
import type { FloorplanPage, SchematicPage, VerteilerAbgang, VerteilerPage } from "../types";
import { createVerteilerPage, EINSPEISUNG, elementAendern, elementeHinzufuegen, findElement, pruefen, type NeuesElement } from "../verteiler/model";
import {
  alleHinweise, hinweisAbhaken, hinweise, hinweisKontext, spannungsfaelle, spannungsfallProzent, spannungsfallTexte, strombelastbarkeit,
} from "../verteiler/hinweise";

type Ab = Omit<VerteilerAbgang, "id">;
const ab = (ziel: string, querschnittMm2?: number, laengeM?: number, mehr: Partial<Ab> = {}): Ab => ({
  ziel, klemmen: [], leitung: { typ: "NYM-J", adern: 3, querschnittMm2, laengeM }, ...mehr,
});
const ls = (nennstromA: number, abgaenge: Ab[], pole: NeuesElement["pole"] = "1P"): NeuesElement => ({ art: "ls", pole, kennwerte: { charakteristik: "B", nennstromA }, abgaenge });

/** A board with one RCD (or none) and these breakers behind it. */
function board(elemente: NeuesElement[], fi: NeuesElement | null = { art: "fi", pole: "3P+N", kennwerte: { nennstromA: 63, differenzstromMa: 30 } }) {
  let page = createVerteilerPage("v1", "UV EG");
  let parent = EINSPEISUNG;
  let fiId = "";
  if (fi) {
    const r = elementeHinzufuegen(page, EINSPEISUNG, [fi]);
    page = r.page;
    parent = fiId = r.ids[0];
  }
  const r = elementeHinzufuegen(page, parent, elemente);
  return { page: r.page, ids: r.ids, fiId };
}

const regeln = (page: VerteilerPage, ctx = {}) => hinweise(page, ctx).map((b) => b.regel);
const abgangId = (page: VerteilerPage, elementId: string) => findElement(page, elementId)!.abgaenge[0].id;

function plan(symbols: { id: string; gruppe: "g1" | "g2"; abgangId: string; deviceNodeId?: string }[]): FloorplanPage {
  return {
    id: "fp1", label: "EG", type: "floorplan",
    groups: [{ id: "g1", label: "Steckdose" }, { id: "g2", label: "Beamer" }],
    symbols: symbols.map((s) => ({ id: s.id, groupId: s.gruppe, label: s.id, positionMm: { x: 0, y: 0 }, deviceNodeId: s.deviceNodeId, stromkreis: { pageId: "v1", abgangId: s.abgangId } })),
  } as unknown as FloorplanPage;
}

describe("Spannungsfall", () => {
  it("1,5 mm², 16 A, 30 m gives 4,97 % and a hint; 2,5 mm² gives 2,98 % and none", () => {
    expect(spannungsfallProzent(30, 16, 1.5, false)).toBeCloseTo(4.97, 2);
    expect(spannungsfallProzent(30, 16, 2.5, false)).toBeCloseTo(2.98, 2);
    const { page, ids } = board([ls(16, [ab("Steckdosen Büro", 1.5, 30)]), ls(16, [ab("Steckdosen Flur", 2.5, 30)])]);
    const h = hinweise(page).filter((b) => b.regel === "spannungsfall");
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ elementId: ids[0], art: "hinweis" });
    expect(h[0].text).toBe("Steckdosen Büro: Spannungsfall 4,97 % über 3 % (30 m, 1,5 mm², 16 A – Nennstrom des Schutzorgans).");
    expect([...spannungsfallTexte(page).values()]).toEqual(["4,97", "2,98"]);
  });

  it("three-phase works with √3 against 400 V", () => {
    // √3 · 50 m · 16 A / (56 · 2,5 mm²) = 9,90 V = 2,47 %
    const { page, ids } = board([ls(16, [ab("Herd", 2.5, 50)], "3P")]);
    const s = spannungsfaelle(page).get(abgangId(page, ids[0]))!;
    expect(s.dreiphasig).toBe(true);
    expect(s.volt).toBeCloseTo(9.9, 1);
    expect(s.prozent).toBeCloseTo(2.47, 2);
  });

  it("takes the limit of the board", () => {
    const { page } = board([ls(16, [ab("Steckdosen Flur", 2.5, 30)])]);
    expect(regeln(page)).not.toContain("spannungsfall");
    expect(regeln({ ...page, hinweisWerte: { spannungsfallProzent: 2 } })).toContain("spannungsfall");
  });

  it("without a length there is no voltage drop, only missing data", () => {
    const { page } = board([ls(16, [ab("Steckdosen Büro", 1.5)])]);
    expect(regeln(page)).toEqual(["angaben"]);
    expect(spannungsfaelle(page).size).toBe(0);
  });

  it("takes the longest way from the floor plan when no length is typed in", () => {
    const { page, ids } = board([ls(16, [ab("Steckdosen Büro", 1.5)])]);
    const a = abgangId(page, ids[0]);
    const ctx = hinweisKontext(page, [page], [], new Map([[a, { laengsterWegM: 30 }]]));
    expect(regeln(page, ctx)).toEqual(["spannungsfall"]);
  });

  it("devices of the schematic alone count with their load current; a socket brings the rated current back", () => {
    const { page, ids } = board([ls(16, [ab("Beamer", 1.5, 30)])]);
    const a = abgangId(page, ids[0]);
    const nodes = [{ id: "n1", data: { powerDrawW: 460 } }];
    // 460 W / 230 V = 2 A → 2 · 30 · 2 / (56 · 1,5) = 1,43 V = 0,62 %
    const geraet = hinweisKontext(page, [page, plan([{ id: "s1", gruppe: "g2", abgangId: a, deviceNodeId: "n1" }])], nodes);
    const s = spannungsfaelle(page, geraet).get(a)!;
    expect(s.quelle).toBe("geraete");
    expect(s.stromA).toBeCloseTo(2, 5);
    expect(s.prozent).toBeCloseTo(0.62, 2);
    expect(regeln(page, geraet)).toEqual([]);

    const gemischt = hinweisKontext(page, [page, plan([{ id: "s1", gruppe: "g2", abgangId: a, deviceNodeId: "n1" }, { id: "s2", gruppe: "g1", abgangId: a }])], nodes);
    expect(spannungsfaelle(page, gemischt).get(a)).toMatchObject({ quelle: "nenn", stromA: 16 });
  });

  it("a load current typed at the Abgang wins", () => {
    const { page, ids } = board([ls(16, [ab("Pumpe", 1.5, 30, { betriebsstromA: 6 })])]);
    expect(spannungsfaelle(page).get(abgangId(page, ids[0]))).toMatchObject({ quelle: "hand", stromA: 6 });
    expect(regeln(page)).toEqual([]);
  });
});

describe("Querschnitt und Schutzorgan", () => {
  it("reads the table of DIN VDE 0298-4", () => {
    expect(strombelastbarkeit("C", 1.5, 2)).toBe(19.5);
    expect(strombelastbarkeit("C", 16, 3)).toBe(76);
    expect(strombelastbarkeit("A2", 1.5, 3)).toBe(13);
    expect(strombelastbarkeit("E", 10, 2)).toBe(70);
    expect(strombelastbarkeit("C", 0.75, 2)).toBeUndefined();
  });

  it("1,5 mm² on B16 is fine on the wall (C: 19,5 A) and a hint in an insulated wall (A2: 15,5 A)", () => {
    const { page } = board([ls(16, [ab("Licht", 1.5, 10)])]);
    expect(regeln(page)).toEqual([]);
    const gedaemmt = { ...page, hinweisWerte: { verlegeart: "A2" as const } };
    const h = hinweise(gedaemmt);
    expect(h.map((b) => b.regel)).toEqual(["querschnitt"]);
    expect(h[0].text).toBe("Licht: 1,5 mm² trägt bei Verlegeart A2 und 2 belasteten Adern 15,5 A, das Schutzorgan hat 16 A.");
  });

  it("the Abgang's own method wins over the board's, three poles load three cores", () => {
    const { page } = board([ls(20, [ab("Durchlauferhitzer", 2.5, 5)], "3P"), ls(20, [ab("Ofen", 2.5, 5, { leitung: { typ: "NYM-J", adern: 5, querschnittMm2: 2.5, laengeM: 5, verlegeart: "A1" } })], "3P")]);
    // C, 3 cores: 24 A ≥ 20 A; A1, 3 cores: 18 A < 20 A.
    const h = hinweise(page).filter((b) => b.regel === "querschnitt");
    expect(h.map((b) => b.text)).toEqual(["Ofen: 2,5 mm² trägt bei Verlegeart A1 und 3 belasteten Adern 18 A, das Schutzorgan hat 20 A."]);
  });

  it("says nothing for a cross-section the table does not list", () => {
    const { page } = board([ls(16, [ab("Sonder", 0.75, 5)])]);
    expect(regeln(page)).toEqual([]);
  });
});

describe("FI", () => {
  const vier = () => board(
    [ls(16, [ab("A", 2.5, 5)]), ls(16, [ab("B", 2.5, 5)]), ls(16, [ab("C", 2.5, 5)]), ls(16, [ab("D", 2.5, 5)])],
    { art: "fi", pole: "1P+N", kennwerte: { nennstromA: 40, differenzstromMa: 30 } },
  );

  it("four B16 behind a single-phase 40 A RCD: 64 A against 40 A", () => {
    const { page, fiId } = vier();
    const h = hinweise(page).filter((b) => b.regel === "fi-last");
    expect(h).toHaveLength(1);
    expect(h[0].elementId).toBe(fiId);
    expect(h[0].text).toBe("Hinter dem FI 40 A stehen auf L1 Schutzorgane mit zusammen 64 A, eine Vorsicherung bis 40 A ist nicht eingetragen.");
  });

  it("an upstream fuse no larger than the RCD settles it", () => {
    const { page } = vier();
    expect(regeln({ ...page, einspeisung: { ...page.einspeisung, vorsicherung: "1×35 A gL in HV" } })).not.toContain("fi-last");
    expect(regeln({ ...page, einspeisung: { ...page.einspeisung, vorsicherung: "3×63 A gL" } })).toContain("fi-last");
  });

  it("spread over three phases the same four breakers stay under 40 A", () => {
    const { page } = board(
      [ls(16, [ab("A", 2.5, 5)]), ls(16, [ab("B", 2.5, 5)]), ls(16, [ab("C", 2.5, 5)]), ls(16, [ab("D", 2.5, 5)])],
      { art: "fi", pole: "3P+N", kennwerte: { nennstromA: 40, differenzstromMa: 30 } },
    );
    expect(regeln(page)).not.toContain("fi-last");
  });

  it("more than six circuits behind one RCD, and the limit of the board", () => {
    const sieben = Array.from({ length: 7 }, (_, i) => ls(10, [ab(`Kreis ${i + 1}`, 1.5, 5)]));
    const { page, fiId } = board(sieben, { art: "fi", pole: "3P+N", kennwerte: { nennstromA: 63, differenzstromMa: 30 } });
    const h = hinweise(page).filter((b) => b.regel === "ls-je-fi");
    expect(h.map((b) => [b.elementId, b.text])).toEqual([[fiId, "Hinter dem FI hängen 7 Stromkreise, als Richtwert gelten höchstens 6."]]);
    expect(regeln({ ...page, hinweisWerte: { lsJeFi: 8 } })).not.toContain("ls-je-fi");
  });

  it("sockets on a circuit without an RCD up to 30 mA", () => {
    const ohne = board([ls(16, [ab("Steckdosen Werkstatt", 2.5, 5)])], null);
    const a = abgangId(ohne.page, ohne.ids[0]);
    const pages = (p: VerteilerPage): SchematicPage[] => [p, plan([{ id: "s1", gruppe: "g1", abgangId: a }])];
    expect(regeln(ohne.page, hinweisKontext(ohne.page, pages(ohne.page), []))).toEqual(["steckdose-ohne-fi"]);
    // Without a socket on the plan nothing is said.
    expect(regeln(ohne.page)).toEqual([]);

    const traege = board([ls(16, [ab("Steckdosen Werkstatt", 2.5, 5)])], { art: "fi", pole: "3P+N", kennwerte: { nennstromA: 63, differenzstromMa: 300 } });
    const b = abgangId(traege.page, traege.ids[0]);
    const ctx = hinweisKontext(traege.page, [traege.page, plan([{ id: "s1", gruppe: "g1", abgangId: b }])], []);
    expect(regeln(traege.page, ctx)).toEqual(["steckdose-ohne-fi"]);
    const mit = elementAendern(traege.page, traege.fiId, { kennwerte: { nennstromA: 63, differenzstromMa: 30 } });
    expect(regeln(mit, ctx)).toEqual([]);
  });
});

describe("Phasen und Angaben", () => {
  it("three circuits on one phase: 48 A against nothing", () => {
    const { page, ids } = board([ls(16, [ab("A", 2.5, 5)]), ls(16, [ab("B", 2.5, 5)]), ls(16, [ab("C", 2.5, 5)])]);
    let einseitig = page;
    for (const id of ids) einseitig = elementAendern(einseitig, id, { phase: "L1" });
    const h = hinweise(einseitig).filter((b) => b.regel === "phasen");
    expect(h.map((b) => b.text)).toEqual(["Phasen ungleich belastet: L1 48 A, L2 0 A, L3 0 A (Summe der Nennströme)."]);
    // Spread by the automatic rule the same three are even.
    expect(regeln(page)).not.toContain("phasen");
  });

  it("four equal circuits on three phases (32/16/16 A) cannot be spread better: no hint", () => {
    const { page } = board([ls(16, [ab("A", 2.5, 5)]), ls(16, [ab("B", 2.5, 5)]), ls(16, [ab("C", 2.5, 5)]), ls(16, [ab("D", 2.5, 5)])]);
    expect(regeln(page)).not.toContain("phasen");
  });

  it("names what is missing at an Abgang", () => {
    const { page } = board([ls(16, [{ ziel: "", klemmen: [] }]), ls(16, [ab("Licht", 1.5)])]);
    expect(hinweise(page).map((b) => b.text)).toEqual(["Abgang: Ziel, Leitungstyp, Querschnitt, Länge fehlen.", "Licht: Länge fehlt."]);
  });
});

describe("Abhaken und Abschalten", () => {
  it("a hint ticked off is gone, the others stay, and it comes back", () => {
    const { page } = board([ls(16, [ab("Steckdosen Büro", 1.5, 30)]), ls(16, [ab("Steckdosen Lager", 1.5, 30)])]);
    const [erster] = hinweise(page);
    const ab1 = { ...page, hinweiseAus: hinweisAbhaken(page, erster, true) };
    expect(ab1.hinweiseAus).toEqual({ [erster.abgangId!]: ["spannungsfall"] });
    expect(hinweise(ab1).map((b) => b.text.split(":")[0])).toEqual(["Steckdosen Lager"]);
    expect(alleHinweise(ab1)).toHaveLength(2);
    const wieder = { ...ab1, hinweiseAus: hinweisAbhaken(ab1, erster, false) };
    expect(wieder.hinweiseAus).toBeUndefined();
    expect(hinweise(wieder)).toHaveLength(2);
  });

  it("a rule switched off for the board says nothing", () => {
    const { page } = board([ls(16, [ab("Steckdosen Büro", 1.5, 30)])]);
    expect(regeln({ ...page, hinweisWerte: { aus: ["spannungsfall"] } })).toEqual([]);
  });

  it("hints are no errors: pruefen() stays as it is", () => {
    const { page } = board([ls(16, [ab("Steckdosen Büro", 1.5, 30)])]);
    expect(pruefen(page)).toEqual([]);
    expect(hinweise(page).every((b) => b.art === "hinweis")).toBe(true);
  });
});
