/**
 * Cables on the floor plan (SPEC-grundriss-kabel.md, Task 88): length per way of laying,
 * missing heights, extras, sum and longest way of a trunk with branches, the reference.
 */
import { describe, expect, it } from "vitest";
import type { FloorplanCable, FloorplanPage, SchematicPage, VerteilerPage } from "../types";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, elementEntfernen, findElement } from "../verteiler/model";
import {
  abgangLaengen, bezugKey, bezugVorschlaege, kabelAngaben, kabelBeschriftung, kabelFang, kabelInTrasse, kabelLaenge, kabelLegende,
  kabelLegendeZeilen, kabelMitBezug, kabelPunkte, kabelZeilen, kabelZeilenCsv, laengenJeBezug, mitGrundrissLaengen, toteBezuege, verbindungLaengen, type KabelKontext, type VerbindungInfo,
} from "../floorplanCables";

function verteiler(): { page: VerteilerPage; ls: string; abgangId: string } {
  const page = createVerteilerPage("v1", "UV EG");
  const r = elementeHinzufuegen(page, EINSPEISUNG, [
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 }, abgaenge: [{ ziel: "Steckdosen Büro", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }] },
  ]);
  return { page: r.page, ls: r.ids[0], abgangId: findElement(r.page, r.ids[0])!.abgaenge[0].id };
}

/** 1:100, room 3,00 m; sockets at 0,30 m, a rack symbol at 1,00 m. */
function plan(cables: FloorplanCable[], extra: Partial<FloorplanPage> = {}): FloorplanPage {
  return {
    id: "fp1", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6, deckenhoeheM: 3,
    groups: [{ id: "g1", label: "Steckdose" }, { id: "g2", label: "Rack" }],
    symbols: [
      { id: "a", groupId: "g1", label: "1", positionMm: { x: 100, y: 0 }, montagehoeheM: 0.3 },
      { id: "b", groupId: "g1", label: "2", positionMm: { x: 20, y: 30 }, montagehoeheM: 0.3 },
      { id: "c", groupId: "g1", label: "3", positionMm: { x: 50, y: 30 } },
      { id: "r", groupId: "g2", label: "R1", positionMm: { x: 0, y: 50 }, montagehoeheM: 1, deviceNodeId: "n1" },
      { id: "ap", groupId: "g1", label: "AP", positionMm: { x: 40, y: 50 }, montagehoeheM: 3, deviceNodeId: "n2" },
    ],
    cables,
    ...extra,
  } as unknown as FloorplanPage;
}

const ctxOf = (pages: SchematicPage[], extra: Partial<KabelKontext> = {}): KabelKontext => ({ pages, ...extra });
const gerade = (id: string, x1: number, y1: number, x2: number, y2: number, rest: Partial<FloorplanCable> = {}): FloorplanCable => ({
  id, punkteMm: [{ x: x1, y: y1 }, { x: x2, y: y2 }], verlegung: "decke", ...rest,
});

describe("Länge eines Kabels", () => {
  it("adds the course at scale, the height at each end and the extras", () => {
    const c = gerade("k1", 0, 0, 100, 0, { von: { art: "verweis", text: "UV EG", hoeheM: 1.5 }, nach: { art: "symbol", symbolId: "a" } });
    const page = plan([c]);
    // 10 m on the sheet, 1,5 m to the board and 3,0 − 0,3 down to the socket; 10 % and 2 m at the board.
    expect(kabelLaenge(c, page, ctxOf([page]))).toEqual({ streckeM: 10, hoeheM: 4.2, zuschlagM: 3.42, gesamtM: 17.62, ohneHoehe: false });
  });

  it("measures the height by the way of laying", () => {
    const hoehe = (rest: Partial<FloorplanCable>, extra: Partial<FloorplanPage> = {}) => {
      const c = gerade("k", 0, 0, 100, 0, { nach: { art: "symbol", symbolId: "a" }, ...rest });
      const page = plan([c], extra);
      return kabelLaenge(c, page, ctxOf([page])).hoeheM;
    };
    expect(hoehe({ verlegung: "decke" })).toBe(2.7);
    expect(hoehe({ verlegung: "boden" })).toBe(0.3);
    expect(hoehe({ verlegung: "wand" })).toBe(2.4);        // 3,0 − 0,3 − 0,3
    expect(hoehe({ verlegung: "kanal" })).toBe(0.8);       // duct at 1,10 m
    expect(hoehe({ verlegung: "kanal", hoeheM: 0 })).toBe(0.3);
    expect(hoehe({ verlegung: "buehne" })).toBe(2.4);      // tray 0,30 m below the ceiling
    // A duct drawn on the plan gives its height to the cable that runs along it.
    expect(hoehe({ verlegung: "kanal" }, { trassen: [{ id: "t1", art: "kanal", punkteMm: [{ x: 0, y: 0 }, { x: 100, y: 0 }], hoeheM: 2.3 }] })).toBe(2);
  });

  it("counts an end without a height as 0 and says so", () => {
    const c = gerade("k", 0, 0, 50, 30, { nach: { art: "symbol", symbolId: "c" } });
    const page = plan([c]);
    const l = kabelLaenge(c, page, ctxOf([page]));
    expect(l.hoeheM).toBe(0);
    expect(l.ohneHoehe).toBe(true);
    const ohneDecke = plan([gerade("k", 0, 0, 100, 0, { nach: { art: "symbol", symbolId: "a" } })], { deckenhoeheM: undefined });
    expect(kabelLaenge(ohneDecke.cables![0], ohneDecke, ctxOf([ohneDecke])).ohneHoehe).toBe(true);
  });

  it("takes the extras from the project and adds the one by hand", () => {
    const c = gerade("k", 0, 50, 40, 50, { von: { art: "symbol", symbolId: "r" }, nach: { art: "symbol", symbolId: "ap" }, zuschlagM: 3 });
    const page = plan([c]);
    // 4 m, 2 m up from the rack, 0 at the access point on the ceiling.
    expect(kabelLaenge(c, page, ctxOf([page])).gesamtM).toBe(6 + 0.6 + 2 + 3);
    expect(kabelLaenge(c, page, ctxOf([page], { einstellungen: { zuschlagProzent: 0, zuschlagEndeM: 0.5, zoneAbstandM: 0.3 } })).gesamtM).toBe(6 + 0.5 + 3);
  });
});

describe("Summe und längster Weg", () => {
  it("works out a trunk with three branches on one Abgang", () => {
    const v = verteiler();
    const bezug = { art: "abgang" as const, pageId: "v1", abgangId: v.abgangId };
    const page = plan([
      gerade("stamm", 0, 0, 100, 0, { bezug, von: { art: "verweis", text: "UV EG", hoeheM: 1.5 }, nach: { art: "symbol", symbolId: "a" } }),
      gerade("s1", 20, 0, 20, 30, { bezug, nach: { art: "symbol", symbolId: "b" } }),
      gerade("s2", 50, 0, 50, 30, { bezug, nach: { art: "symbol", symbolId: "b2" } }),
      gerade("s3", 80, 0, 80, 30, { bezug, nach: { art: "symbol", symbolId: "b3" } }),
    ]);
    page.symbols.push(
      { id: "b2", groupId: "g1", label: "4", positionMm: { x: 50, y: 30 }, montagehoeheM: 0.3 },
      { id: "b3", groupId: "g1", label: "5", positionMm: { x: 80, y: 30 }, montagehoeheM: 0.3 },
    );
    const l = laengenJeBezug(ctxOf([v.page, page])).get(bezugKey(bezug))!;
    // Trunk 17,62 m; each branch (3 + 2,7) × 1,1 = 6,27 m.
    expect(l.summeM).toBe(36.43);
    // Farthest socket: 8 m along the trunk, 3 m branch, 1,5 + 2,7 m height, 10 %, 2 m at the board.
    expect(l.laengsterWegM).toBe(18.72);
    expect(l.kabel).toBe(4);
    expect(abgangLaengen(v.page, ctxOf([v.page, page])).get(v.abgangId)?.summeM).toBe(36.43);
  });

  it("adds the sections on two storeys", () => {
    const v = verteiler();
    const bezug = { art: "abgang" as const, pageId: "v1", abgangId: v.abgangId };
    const eg = plan([gerade("k1", 0, 0, 100, 0, { bezug })]);
    const og = { ...plan([gerade("k2", 0, 0, 50, 0, { bezug })]), id: "fp2", label: "OG" } as FloorplanPage;
    const l = laengenJeBezug(ctxOf([v.page, eg, og])).get(bezugKey(bezug))!;
    expect(l.summeM).toBe(16.5);
    expect(l.laengsterWegM).toBe(16.5);
    expect(kabelMitBezug([v.page, eg, og], bezug).map((x) => [x.page.id, x.ids])).toEqual([["fp1", ["k1"]], ["fp2", ["k2"]]]);
  });
});

describe("Bezug", () => {
  const verbindungen = new Map<string, VerbindungInfo>([
    ["e1", { nummer: "E001", typ: "Cat 6A", farbe: "#2563eb", von: "Switch", nach: "AP", vonNodeId: "n1", nachNodeId: "n2" }],
  ]);

  it("reads number, type and colour through the reference", () => {
    const v = verteiler();
    const page = plan([
      gerade("k1", 0, 0, 10, 0, { bezug: { art: "abgang", pageId: "v1", abgangId: v.abgangId }, nummer: "alt", typ: "alt" }),
      gerade("k2", 0, 0, 10, 0, { bezug: { art: "verbindung", edgeId: "e1" } }),
      gerade("k3", 0, 0, 10, 0, { nummer: "K7", typ: "LiYY 2×0,75" }),
    ]);
    const ctx = ctxOf([v.page, page], { verbindungen });
    expect(kabelAngaben(page.cables![0], ctx)).toMatchObject({ nummer: "-W1", typ: "NYM-J 3×2,5", tot: false });
    expect(kabelAngaben(page.cables![0], ctx).bezugText).toContain("Steckdosen Büro");
    expect(kabelAngaben(page.cables![1], ctx)).toMatchObject({ nummer: "E001", typ: "Cat 6A", farbe: "#2563eb", tot: false });
    expect(kabelAngaben(page.cables![2], ctx)).toMatchObject({ nummer: "K7", typ: "LiYY 2×0,75", tot: false });
    expect(verbindungLaengen(ctx).get("e1")).toBe(1.1);
  });

  it("keeps the cable when what it points at is gone", () => {
    const v = verteiler();
    const page = plan([
      gerade("k1", 0, 0, 10, 0, { bezug: { art: "abgang", pageId: "v1", abgangId: v.abgangId } }),
      gerade("k2", 0, 0, 10, 0, { bezug: { art: "verbindung", edgeId: "weg" } }),
    ]);
    const ohne = elementEntfernen(v.page, v.ls);
    const ctx = ctxOf([ohne, page], { verbindungen });
    expect(toteBezuege(ctx).map((x) => x.cable.id)).toEqual(["k1", "k2"]);
    expect(kabelBeschriftung(kabelZeilen(page, ctx)[0])).toBe("?");
    expect(toteBezuege(ctxOf([v.page, page], { verbindungen })).map((x) => x.cable.id)).toEqual(["k2"]);
  });

  it("suggests the circuit of the end symbol and the connection between the two devices", () => {
    const v = verteiler();
    const page = plan([]);
    page.symbols[0].stromkreis = { pageId: "v1", abgangId: v.abgangId };
    const ctx = ctxOf([v.page, page], { verbindungen });
    expect(bezugVorschlaege({ nach: { art: "symbol", symbolId: "a" } }, page, ctx)).toEqual([{ art: "abgang", pageId: "v1", abgangId: v.abgangId }]);
    expect(bezugVorschlaege({ von: { art: "symbol", symbolId: "ap" }, nach: { art: "symbol", symbolId: "r" } }, page, ctx)).toEqual([{ art: "verbindung", edgeId: "e1" }]);
    expect(bezugVorschlaege({ von: { art: "symbol", symbolId: "b" }, nach: { art: "symbol", symbolId: "c" } }, page, ctx)).toEqual([]);
  });
});

describe("Liste, Legende, Fang", () => {
  it("takes an end along with the symbol it hangs on", () => {
    const c = gerade("k", 0, 0, 90, 0, { nach: { art: "symbol", symbolId: "a" } });
    const page = plan([c]);
    expect(kabelPunkte(c, page)[1]).toEqual({ x: 100, y: 0 });
    expect(kabelLaenge(c, page, ctxOf([page])).streckeM).toBe(10);
  });

  it("fills a Verteiler's missing cable lengths from the plans, for reading", () => {
    const v = verteiler();
    const page = plan([gerade("k1", 0, 0, 100, 0, { bezug: { art: "abgang", pageId: "v1", abgangId: v.abgangId } })]);
    const ctx = ctxOf([v.page, page]);
    expect(findElement(mitGrundrissLaengen(v.page, ctx), v.ls)!.abgaenge[0].leitung?.laengeM).toBe(11);
    const hand = { ...v.page, elemente: v.page.elemente.map((e) => ({ ...e, abgaenge: e.abgaenge.map((a) => ({ ...a, leitung: { ...a.leitung, laengeM: 25 } })) })) };
    expect(findElement(mitGrundrissLaengen(hand, ctxOf([hand, page])), v.ls)!.abgaenge[0].leitung?.laengeM).toBe(25);
    expect(kabelLegendeZeilen(page, ctx, (x) => x).map((z) => [z.titel, z.detail])).toEqual([
      ["Cable · Ceiling", "1 × · 11,0 m"],
      ["NYM-J 3×2,5", "1 × · 11,0 m total"],
    ]);
    expect(kabelLegendeZeilen({ ...page, hideCables: true }, ctx, (x) => x)).toEqual([]);
  });

  it("lists the cables with ends, laying and length, and sums metres per type", () => {
    const page = plan([
      gerade("k1", 0, 50, 40, 50, { von: { art: "symbol", symbolId: "r" }, nach: { art: "symbol", symbolId: "ap" }, nummer: "D1", typ: "Cat 7" }),
      gerade("k2", 0, 50, 100, 50, { verlegung: "kanal", nummer: "D2", typ: "Cat 7" }),
      gerade("k3", 0, 0, 10, 0, { verlegung: "wand" }),
    ], { trassen: [{ id: "t1", art: "kanal", punkteMm: [{ x: 0, y: 50 }, { x: 100, y: 50 }], breiteMm: 130 }] });
    const ctx = ctxOf([page]);
    const zeilen = kabelZeilen(page, ctx);
    expect(zeilen.map((z) => [z.nummer, z.von, z.nach, z.verlegung, z.laenge.gesamtM])).toEqual([
      ["D1", "Rack R1", "Steckdose AP", "decke", 8.6],
      ["D2", "", "", "kanal", 11],
      ["", "", "", "wand", 1.1],
    ]);
    expect(kabelBeschriftung(zeilen[0])).toBe("D1 · Cat 7 · 8,6 m");
    expect(kabelLegende(page, ctx)).toEqual({
      typen: [{ typ: "", meter: 1.1, kabel: 1 }, { typ: "Cat 7", meter: 19.6, kabel: 2 }],
      verlegungen: ["decke", "wand", "kanal"],
      trassen: [{ art: "kanal", meter: 10, strecken: 1 }],
    });
    expect(kabelInTrasse(page.trassen![0], page).map((c) => c.id)).toEqual(["k1", "k2"]);
    const csv = kabelZeilenCsv(zeilen, (s) => s).split("\r\n");
    expect(csv[0]).toBe("No.;Type;From;To;Laying;Length (m);Reference");
    expect(csv[1]).toBe("D1;Cat 7;Rack R1;Steckdose AP;Ceiling;8,6;");
  });

  it("catches a symbol, then the end of a cable, a duct, the course of a cable", () => {
    const page = plan([gerade("k1", 10, 10, 60, 10)], { trassen: [{ id: "t1", art: "buehne", punkteMm: [{ x: 0, y: 80 }, { x: 100, y: 80 }] }] });
    expect(kabelFang(page, { x: 99, y: 1 }, 2)).toEqual({ art: "symbol", punkt: { x: 100, y: 0 }, symbolId: "a" });
    expect(kabelFang(page, { x: 60.5, y: 10.5 }, 2)).toEqual({ art: "kabelende", punkt: { x: 60, y: 10 }, cableId: "k1", ende: "ende" });
    expect(kabelFang(page, { x: 30, y: 81 }, 2)).toEqual({ art: "trasse", punkt: { x: 30, y: 80 }, trasseId: "t1" });
    expect(kabelFang(page, { x: 30, y: 11 }, 2)).toEqual({ art: "kabel", punkt: { x: 30, y: 10 }, cableId: "k1" });
    expect(kabelFang(page, { x: 30, y: 20 }, 2)).toBeNull();
  });
});
