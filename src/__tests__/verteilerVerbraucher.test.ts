/**
 * Circuits on the floor plan (SPEC-verteiler-grundriss.md, Task 85): what a symbol's
 * reference resolves to, what hangs on a circuit, what is dangling, and the new circuit
 * made from a selection.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __setSymbolLibraryForTests } from "../symbolLibrary";
import type { FloorplanPage, SchematicPage, VerteilerPage } from "../types";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, elementEntfernen, findElement, kennzeichen, VerteilerFehler } from "../verteiler/model";
import {
  stromkreisAusAuswahl, stromkreise, stromkreisFarben, stromkreisName, stromkreisPlaetze, stromkreisVon, toteVerweise,
  verbraucherJeAbgang, verbraucherText, verbraucherTexte, verknuepfungsBefunde, vorlageFuer,
} from "../verteiler/verbraucher";

function verteiler(): { page: VerteilerPage; fi: string; ls: string[] } {
  let page = createVerteilerPage("v1", "UV EG");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "fi", pole: "3P+N", bezeichnung: "FI", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" } }]);
  page = r.page;
  const fi = r.ids[0];
  r = elementeHinzufuegen(page, fi, [
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 }, abgaenge: [{ ziel: "Steckdosen Küche", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }] }] },
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 10 }, abgaenge: [{ ziel: "Licht Küche", klemmleiste: "-X1", klemmen: [{ nr: "2", leiter: "L1" }] }] },
  ]);
  return { page: r.page, fi, ls: r.ids };
}

const abgang = (page: VerteilerPage, elementId: string) => findElement(page, elementId)!.abgaenge[0].id;

function plan(id: string, label: string, symbols: { id: string; groupId: string; pageId?: string; abgangId?: string }[]): FloorplanPage {
  return {
    id, label, type: "floorplan",
    groups: [{ id: "g1", label: "Steckdose" }, { id: "g2", label: "Leuchte" }],
    symbols: symbols.map((s) => ({
      id: s.id, groupId: s.groupId, label: s.id, positionMm: { x: 0, y: 0 },
      stromkreis: s.abgangId ? { pageId: s.pageId ?? "v1", abgangId: s.abgangId } : undefined,
    })),
  } as unknown as FloorplanPage;
}

describe("Stromkreis am Symbol", () => {
  it("resolves the reference to breaker, cable and Kennzeichen", () => {
    const { page, ls } = verteiler();
    const a = abgang(page, ls[0]);
    const eg = plan("fp1", "EG", [{ id: "s1", groupId: "g1", abgangId: a }, { id: "s2", groupId: "g1" }]);
    const pages: SchematicPage[] = [page, eg];
    const sk = stromkreisVon(eg.symbols[0], pages)!;
    expect(sk.kennzeichen).toBe(kennzeichen(page).get(ls[0]));
    expect(sk.abgang.ziel).toBe("Steckdosen Küche");
    expect(stromkreisName(sk)).toBe(`${sk.kennzeichen} · Steckdosen Küche`);
    expect(stromkreisVon(eg.symbols[1], pages)).toBeNull();
    expect(stromkreise(pages)).toHaveLength(2);
  });

  it("collects the consumers of a circuit over all floor plans", () => {
    const { page, ls } = verteiler();
    const a = abgang(page, ls[0]);
    const b = abgang(page, ls[1]);
    const eg = plan("fp1", "EG", [{ id: "s1", groupId: "g1", abgangId: a }, { id: "s2", groupId: "g1", abgangId: a }, { id: "l1", groupId: "g2", abgangId: a }]);
    const og = plan("fp2", "OG", [{ id: "s3", groupId: "g1", abgangId: a }, { id: "l2", groupId: "g2", abgangId: b }]);
    const pages: SchematicPage[] = [page, eg, og];
    const je = verbraucherJeAbgang(pages);
    expect(je.get(`v1:${a}`)!.map((v) => v.symbol.id)).toEqual(["s1", "s2", "l1", "s3"]);
    expect(verbraucherText(je.get(`v1:${a}`)!)).toBe("3 × Steckdose, 1 × Leuchte · EG, OG");
    expect(verbraucherTexte(page, pages).get(b)).toBe("1 × Leuchte · OG");
    expect(stromkreisFarben(pages).size).toBe(2);
  });

  it("reports a reference whose cable or Verteiler is gone, and keeps the symbol", () => {
    const { page, ls } = verteiler();
    const a = abgang(page, ls[0]);
    const eg = plan("fp1", "EG", [{ id: "s1", groupId: "g1", abgangId: a }, { id: "s2", groupId: "g1", pageId: "weg", abgangId: "ab1" }]);
    expect(toteVerweise([page, eg])).toEqual([{ planId: "fp1", symbolId: "s2" }]);
    const ohne = elementEntfernen(page, ls[0]);
    expect(toteVerweise([ohne, eg]).map((v) => v.symbolId)).toEqual(["s1", "s2"]);
    expect(stromkreisVon(eg.symbols[0], [ohne, eg])).toBeNull();
    expect(verbraucherJeAbgang([ohne, eg]).size).toBe(0);
  });

  it("names the cables nothing hangs on, once the Verteiler is linked at all", () => {
    const { page, ls } = verteiler();
    const leer = plan("fp1", "EG", [{ id: "s1", groupId: "g1" }]);
    expect(verknuepfungsBefunde(page, [page, leer])).toEqual([]);
    const eg = plan("fp1", "EG", [{ id: "s1", groupId: "g1", abgangId: abgang(page, ls[0]) }]);
    const befunde = verknuepfungsBefunde(page, [page, eg]);
    expect(befunde).toHaveLength(1);
    expect(befunde[0]).toMatchObject({ elementId: ls[1], abgangId: abgang(page, ls[1]) });
  });
});

describe("Verbraucher in einer Ebene „Elektro“ (SPEC-plansymbole-je-symbol.md §4)", () => {
  beforeEach(() => __setSymbolLibraryForTests([{
    id: "qet:11-13-steckdosen", no: "11-13", label: "Steckdosen", section: "", library: "qet",
    symbols: [{ id: "qet:11-13-steckdosen/en-60617-11-13-04", name: "Schutzkontaktsteckdose" }],
  }, {
    id: "qet:11-15-leuchten", no: "11-15", label: "Leuchten", section: "", library: "qet",
    symbols: [{ id: "qet:11-15-leuchten/en-60617-11-15-03", name: "Leuchte, allgemein" }],
  }]));
  afterEach(() => __setSymbolLibraryForTests([]));

  it("counts by picture and knows a socket by its picture", () => {
    const { page, ls } = verteiler();
    const a = abgang(page, ls[0]);
    const sd = "qet:11-13-steckdosen/en-60617-11-13-04";
    const eg = {
      id: "fp1", label: "EG", type: "floorplan",
      groups: [{ id: "e", label: "Elektro", symbolLibraryId: sd }],
      symbols: ["s1", "s2", "s3"].map((id) => ({ id, groupId: "e", label: "", positionMm: { x: 0, y: 0 }, stromkreis: { pageId: "v1", abgangId: a } }))
        .concat([{ id: "l1", groupId: "e", label: "", positionMm: { x: 0, y: 0 }, stromkreis: { pageId: "v1", abgangId: a }, symbolLibraryId: "qet:11-15-leuchten/en-60617-11-15-03" } as never]),
    } as unknown as FloorplanPage;
    const list = verbraucherJeAbgang([page, eg]).get(`v1:${a}`)!;
    expect(verbraucherText(list)).toBe("3 × Schutzkontaktsteckdose, 1 × Leuchte, allgemein · EG");
    expect(list.map((v) => v.art)).toEqual(["steckdose", "steckdose", "steckdose", "leuchte"]);
  });

  it("keeps the layer's name while a layer holds one picture", () => {
    const { page, ls } = verteiler();
    const a = abgang(page, ls[0]);
    const eg = plan("fp1", "EG", [{ id: "s1", groupId: "g1", abgangId: a }]);
    expect(verbraucherText(verbraucherJeAbgang([page, eg]).get(`v1:${a}`)!)).toBe("1 × Steckdose · EG");
  });
});

describe("Neuer Stromkreis aus der Auswahl", () => {
  it("picks the template from what the symbol is", () => {
    expect(vorlageFuer("steckdose")).toBe("steckdose");
    expect(vorlageFuer("leuchte")).toBe("leuchte");
    expect(vorlageFuer("schalter")).toBe("leuchte");
    expect(vorlageFuer("herd")).toBe("herd");
    expect(vorlageFuer(undefined)).toBe("steckdose");
  });

  it("adds a B16 with 3×2,5 on the next free terminal behind the RCD", () => {
    const { page, fi } = verteiler();
    const r = stromkreisAusAuswahl(page, fi, "steckdose", "Steckdosen Büro");
    const e = findElement(r.page, r.elementId)!;
    expect(e).toMatchObject({ art: "ls", pole: "1P", parentId: fi, kennwerte: { charakteristik: "B", nennstromA: 16 } });
    expect(e.abgaenge[0]).toMatchObject({ id: r.abgangId, ziel: "Steckdosen Büro", klemmleiste: "-X1", leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } });
    expect(e.abgaenge[0].klemmen.map((k) => k.nr || k.leiter)).toEqual(["3", "N", "PE"]);
    expect(stromkreisPlaetze(page).map((p) => p.id)).toEqual([fi]);
  });

  it("makes light a B10 with 3×1,5 and a cooker three-phase with 5×2,5", () => {
    const { page, fi } = verteiler();
    const licht = stromkreisAusAuswahl(page, fi, "leuchte", "Licht");
    expect(findElement(licht.page, licht.elementId)).toMatchObject({ kennwerte: { nennstromA: 10 }, abgaenge: [{ leitung: { adern: 3, querschnittMm2: 1.5 } }] });
    const herd = stromkreisAusAuswahl(page, fi, "herd", "Herd");
    const e = findElement(herd.page, herd.elementId)!;
    expect(e.pole).toBe("3P");
    expect(e.abgaenge[0].leitung).toMatchObject({ adern: 5, querschnittMm2: 2.5 });
    expect(e.abgaenge[0].klemmen.map((k) => k.nr || k.leiter)).toEqual(["3", "4", "5", "N", "PE"]);
  });

  it("refuses three phases behind a single-phase RCD", () => {
    let page = createVerteilerPage("v", "UV");
    const r = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "fi", pole: "1P+N", kennwerte: {} }]);
    page = r.page;
    expect(() => stromkreisAusAuswahl(page, r.ids[0], "herd", "Herd")).toThrow(VerteilerFehler);
  });
});
