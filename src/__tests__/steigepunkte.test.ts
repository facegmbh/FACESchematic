/**
 * Riser points (SPEC-geschoss-uebergaenge.md, Task 100): storeys and their heights, where a
 * new point lands on the neighbouring plans, and the climb in a cable's length.
 */
import { describe, expect, it } from "vitest";
import type { FloorplanCable, FloorplanPage, FloorplanSteigepunkt, KabelBezug, SchematicPage } from "../types";
import {
  alleSteigepunkte, bodenM, geschossAusName, geschossHoeheM, geschossName, nachbarOrt, naechsterName, plaeneImBereich, steigepunktBereich, steigepunktOrte,
} from "../steigepunkte";
import { bezugVorschlaege, endeText, kabelFang, kabelLaenge, kabelPunkte, laengenJeBezug, bezugKey, spruengeJeBezug, symbolEnde, type KabelKontext } from "../floorplanCables";
import { datenLaengen } from "../catPanels";
import { kabelzugZeilen } from "../kabelzugliste";

function plan(id: string, label: string, geschoss: number | undefined, deckenhoeheM: number | undefined, rest: Partial<FloorplanPage> = {}): FloorplanPage {
  return { id, label, type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6, geschoss, deckenhoeheM, groups: [], symbols: [], ...rest } as unknown as FloorplanPage;
}
const st = (id: string, x: number, y: number, ausgerichtet = true, name = id.toUpperCase()): FloorplanSteigepunkt => ({ id, name, positionMm: { x, y }, ausgerichtet });
const bezug: KabelBezug = { art: "verbindung", edgeId: "e1" };
const kabel = (id: string, x1: number, y1: number, x2: number, y2: number, rest: Partial<FloorplanCable> = {}): FloorplanCable => ({
  id, punkteMm: [{ x: x1, y: y1 }, { x: x2, y: y2 }], verlegung: "decke", bezug, ...rest,
});

describe("Geschosse", () => {
  it("reads the storey off a plan's name", () => {
    expect(geschossAusName("EG")).toBe(0);
    expect(geschossAusName("Erdgeschoss Gastraum")).toBe(0);
    expect(geschossAusName("OG")).toBe(1);
    expect(geschossAusName("1. OG")).toBe(1);
    expect(geschossAusName("2.OG Büros")).toBe(2);
    expect(geschossAusName("OG 3")).toBe(3);
    expect(geschossAusName("UG")).toBe(-1);
    expect(geschossAusName("Keller")).toBe(-1);
    expect(geschossAusName("2. UG")).toBe(-2);
    expect(geschossAusName("Katalog")).toBeUndefined();
    expect(geschossAusName("Zugang")).toBeUndefined();
    expect(geschossAusName("Halle")).toBeUndefined();
  });

  it("names a storey", () => {
    expect([0, 1, 3, -1, -2].map(geschossName)).toEqual(["EG", "1. OG", "3. OG", "UG", "2. UG"]);
  });

  // UG 2,50 m, EG 3,00 m, OG 2,80 m, slabs 0,30 m.
  const haus: SchematicPage[] = [plan("ug", "UG", -1, 2.5), plan("eg", "EG", 0, 3), plan("og", "1. OG", 1, 2.8)];

  it("adds room height and slab, and stacks the storeys from the ground floor", () => {
    expect(geschossHoeheM(haus, 0)).toBeCloseTo(3.3);
    expect(geschossHoeheM(haus, 0, { deckeM: 0.25 })).toBeCloseTo(3.25);
    expect(bodenM(haus, 0)).toEqual({ m: 0, fehlt: false });
    expect(bodenM(haus, 1)).toEqual({ m: 3.3, fehlt: false });
    expect(bodenM(haus, -1)).toEqual({ m: -2.8, fehlt: false });
  });

  it("says when a storey on the way has no room height", () => {
    const luecke: SchematicPage[] = [plan("eg", "EG", 0, undefined), plan("og2", "2. OG", 2, 2.8)];
    expect(bodenM(luecke, 2)).toEqual({ m: 0, fehlt: true });
    expect(geschossHoeheM(luecke, 1)).toBeUndefined();
  });
});

describe("Orte in den Nachbarplänen", () => {
  it("reaches one storey up and one down by default, a chosen range otherwise", () => {
    const ug = plan("ug", "UG", -1, 2.5);
    const eg = plan("eg", "EG", 0, 3);
    const egB = plan("egb", "EG Bauteil B", 0, 3);
    const og = plan("og", "1. OG", 1, 2.8);
    const og2 = plan("og2", "2. OG", 2, 2.8);
    const ohne = plan("x", "Detail", undefined, 3);
    const pages = [ug, eg, egB, og, og2, ohne];
    expect(plaeneImBereich(pages, eg).map((p) => p.id)).toEqual(["ug", "eg", "og"]);
    expect(plaeneImBereich(pages, eg, { von: 0, bis: 2 }).map((p) => p.id)).toEqual(["eg", "og", "og2"]);
    // A plan without a storey keeps its point to itself.
    expect(plaeneImBereich(pages, ohne).map((p) => p.id)).toEqual(["x"]);
  });

  it("puts the first point at the same sheet position, to be moved", () => {
    const eg = plan("eg", "EG", 0, 3);
    const og = plan("og", "1. OG", 1, 2.8);
    const orte = steigepunktOrte([eg, og], eg, { x: 40, y: 60 }, "st1", "ST1");
    expect(orte.get("eg")).toEqual({ id: "st1", name: "ST1", positionMm: { x: 40, y: 60 }, ausgerichtet: true });
    expect(orte.get("og")).toEqual({ id: "st1", name: "ST1", positionMm: { x: 40, y: 60 }, ausgerichtet: false });
  });

  it("places every further point through an aligned one, also at another scale", () => {
    // ST1 stands at (40|60) on the EG at 1:100 and at (30|20) on the OG at 1:50.
    const eg = plan("eg", "EG", 0, 3, { steigepunkte: [st("st1", 40, 60)] });
    const og = plan("og", "1. OG", 1, 2.8, { scaleDenominator: 50, steigepunkte: [st("st1", 30, 20)] });
    // 10 mm right and 5 mm up on the EG are 1,0 m and 0,5 m: 20 mm and 10 mm on the OG.
    expect(nachbarOrt(eg, { x: 50, y: 55 }, og)).toEqual({ positionMm: { x: 50, y: 10 }, ausgerichtet: true });
    expect(nachbarOrt(og, { x: 50, y: 10 }, eg)).toEqual({ positionMm: { x: 50, y: 55 }, ausgerichtet: true });
  });

  it("does not align through a point that still waits to be moved", () => {
    const eg = plan("eg", "EG", 0, 3, { steigepunkte: [st("st1", 40, 60)] });
    const og = plan("og", "1. OG", 1, 2.8, { steigepunkte: [st("st1", 40, 60, false)] });
    expect(nachbarOrt(eg, { x: 50, y: 55 }, og)).toEqual({ positionMm: { x: 50, y: 55 }, ausgerichtet: false });
  });

  it("collects a point over its plans and counts the names on", () => {
    const eg = plan("eg", "EG", 0, 3, { steigepunkte: [st("st1", 40, 60), st("a", 1, 1, true, "Schacht Nord")] });
    const og = plan("og", "1. OG", 1, 2.8, { steigepunkte: [st("st1", 30, 20)] });
    const alle = alleSteigepunkte([og, eg]);
    expect(alle.map((s) => [s.name, s.orte.map((o) => o.plan.id)])).toEqual([["ST1", ["eg", "og"]], ["Schacht Nord", ["eg"]]]);
    expect(steigepunktBereich(alle[0])).toEqual({ von: 0, bis: 1 });
    expect(naechsterName([eg, og])).toBe("ST2");
    expect(naechsterName([])).toBe("ST1");
  });
});

describe("Kabel am Steigepunkt", () => {
  // UG 2,50 m, EG 3,00 m, slabs 0,30 m; ST1 at (100|0) on every plan.
  const haus = (cables: Record<string, FloorplanCable[]>): FloorplanPage[] => [
    plan("ug", "UG", -1, 2.5, { steigepunkte: [st("st1", 100, 0)], cables: cables.ug ?? [] }),
    plan("eg", "EG", 0, 3, { steigepunkte: [st("st1", 100, 0)], cables: cables.eg ?? [] }),
    plan("og", "1. OG", 1, 2.8, { steigepunkte: [st("st1", 100, 0)], cables: cables.og ?? [] }),
  ];
  const ende = { art: "steigepunkt", id: "st1" } as const;

  it("catches the point, names the end, and follows the point when it is moved", () => {
    const [ug] = haus({});
    expect(kabelFang(ug, { x: 101, y: 0.5 }, 1)).toEqual({ art: "steigepunkt", punkt: { x: 100, y: 0 }, id: "st1" });
    expect(symbolEnde(ug, { x: 100, y: 0 })).toEqual(ende);
    expect(endeText(ende, ug)).toBe("ST1");
    const c = kabel("k", 0, 0, 100, 0, { nach: ende });
    const verschoben = { ...ug, steigepunkte: [st("st1", 120, 10)] };
    expect(kabelPunkte(c, verschoben).at(-1)).toEqual({ x: 120, y: 10 });
  });

  it("UG to OG: the climb is slab, the ground floor and its slab — 3,60 m above the way in the UG", () => {
    // Under the ceiling in the UG, on the floor in the OG; nothing drawn on the EG.
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })], og: [kabel("b", 100, 0, 150, 0, { von: ende, verlegung: "boden" })] });
    const ctx: KabelKontext = { pages, einstellungen: { zuschlagProzent: 0, zuschlagEndeM: 2, zoneAbstandM: 0.3 } };
    const s = spruengeJeBezug(ctx).get(bezugKey(bezug))!;
    expect(s).toEqual({ m: 3.6, fehlt: false, ueber: ["ST1"], offen: [] });
    // 10 m in the UG, 5 m in the OG, 3,6 m between them.
    expect(laengenJeBezug(ctx).get(bezugKey(bezug))).toEqual({ summeM: 18.6, laengsterWegM: 18.6, kabel: 2, ohneHoehe: false });
  });

  it("the percentage counts on the climb too, the end at the point is no cabinet", () => {
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })], eg: [kabel("b", 100, 0, 150, 0, { von: ende })] });
    const ctx: KabelKontext = { pages };
    // Ceiling to ceiling: 0,3 m slab + 3,0 m room = 3,3 m, 10 % on top.
    expect(spruengeJeBezug(ctx).get(bezugKey(bezug))!.m).toBe(3.63);
    expect(kabelLaenge(pages[0].cables![0], pages[0], ctx)).toMatchObject({ streckeM: 10, hoeheM: 0, zuschlagM: 1, gesamtM: 11 });
    expect(laengenJeBezug(ctx).get(bezugKey(bezug))!.summeM).toBe(11 + 5.5 + 3.63);
  });

  it("a section that ends at a point with nothing going on is open and adds no climb", () => {
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })] });
    const ctx: KabelKontext = { pages };
    expect(spruengeJeBezug(ctx).get(bezugKey(bezug))).toEqual({ m: 0, fehlt: false, ueber: [], offen: ["ST1"] });
    expect(laengenJeBezug(ctx).get(bezugKey(bezug))!.summeM).toBe(11);
  });

  it("marks the length when a room height on the way is missing", () => {
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })], og: [kabel("b", 100, 0, 150, 0, { von: ende, verlegung: "boden" })] });
    pages[1] = { ...pages[1], deckenhoeheM: undefined };
    const ctx: KabelKontext = { pages };
    expect(spruengeJeBezug(ctx).get(bezugKey(bezug))).toMatchObject({ m: 0, fehlt: true });
    expect(laengenJeBezug(ctx).get(bezugKey(bezug))!.ohneHoehe).toBe(true);
  });

  it("a cable drawn from the point on the next storey is offered what arrives there", () => {
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })] });
    expect(bezugVorschlaege({ von: ende, nach: undefined }, pages[1], { pages })).toEqual([bezug]);
    expect(bezugVorschlaege({ von: undefined, nach: undefined }, pages[1], { pages })).toEqual([]);
  });

  it("the pulling list puts the climb on the cable's first section and names the point", () => {
    const pages = haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })], og: [kabel("b", 100, 0, 150, 0, { von: ende, verlegung: "boden" })] });
    const ctx = { pages, einstellungen: { zuschlagProzent: 0, zuschlagEndeM: 2, zoneAbstandM: 0.3 }, verbindungen: new Map([["e1", { nummer: "W1", typ: "CAT7", von: "", nach: "", farbe: "#000" }]]) } as unknown as KabelKontext;
    const z = kabelzugZeilen(ctx, (s, v) => (v ? s.replace("{namen}", String(v.namen)) : s));
    expect(z.map((r) => [r.plan, r.nach || r.von, r.laengeM, r.bemerkung])).toEqual([
      ["UG", "ST1", 13.6, "via ST1"],
      ["1. OG", "ST1", 5, ""],
    ]);
    // A cable that reaches the point and goes on nowhere says so.
    const offen = { ...ctx, pages: haus({ ug: [kabel("a", 0, 0, 100, 0, { nach: ende })] }) };
    expect(kabelzugZeilen(offen, (s, v) => (v ? s.replace("{namen}", String(v.namen)) : s)).map((r) => [r.laengeM, r.bemerkung])).toEqual([[10, "ends at ST1"]]);
  });
});

describe("CAT über Geschosse", () => {
  const dose = { id: "d", groupId: "g", label: "D1", positionMm: { x: 150, y: 0 }, montagehoeheM: 0.3, daten: { ports: [{ panelNodeId: "pp1", portId: "p1" }] } };
  const rack = { id: "r", groupId: "g2", label: "R1", positionMm: { x: 0, y: 0 }, montagehoeheM: 1, deviceNodeId: "pp1" };
  const gruppen = [{ id: "g", label: "Datendose" }, { id: "g2", label: "Rack" }];
  const ende = { art: "steigepunkt", id: "st1" } as const;
  const ohne = { zuschlagProzent: 0, zuschlagEndeM: 0, zoneAbstandM: 0.3 };

  it("estimates over the riser point when the panel stands on another storey", () => {
    const ug = plan("ug", "UG", -1, 2.5, { groups: gruppen, symbols: [rack], steigepunkte: [st("st1", 100, 0)] } as never);
    const eg = plan("eg", "EG", 0, 3, { groups: gruppen, symbols: [dose], steigepunkte: [st("st1", 100, 0)] } as never);
    // 5 m to the point on the EG, 2,8 m between the two floors, 10 m from the point to the rack.
    expect(datenLaengen({ pages: [ug, eg], einstellungen: ohne }).get("d")).toEqual({ m: 17.8, geschaetzt: true });
    // Without a point that both plans share there is nothing to estimate along.
    expect(datenLaengen({ pages: [ug, { ...eg, steigepunkte: [] }], einstellungen: ohne }).has("d")).toBe(false);
  });

  it("measures a run drawn on two storeys: to the point, the climb, from the point to the rack", () => {
    const frei = (id: string, x1: number, x2: number, rest: Partial<FloorplanCable>): FloorplanCable => ({ id, punkteMm: [{ x: x1, y: 0 }, { x: x2, y: 0 }], verlegung: "decke", ...rest });
    const ug = plan("ug", "UG", -1, 2.5, { groups: gruppen, symbols: [rack], steigepunkte: [st("st1", 100, 0)], cables: [frei("a", 0, 100, { von: { art: "symbol", symbolId: "r" }, nach: ende })] } as never);
    const eg = plan("eg", "EG", 0, 3, { groups: gruppen, symbols: [dose], steigepunkte: [st("st1", 100, 0)], cables: [frei("b", 100, 150, { von: ende, nach: { art: "symbol", symbolId: "d" } })] } as never);
    // UG: 10 m and 1,5 m up from the rack. Climb ceiling to ceiling: 0,3 m + 3,0 m. EG: 5 m and 2,7 m down to the outlet.
    expect(datenLaengen({ pages: [ug, eg], einstellungen: ohne }).get("d")).toEqual({ m: 22.5, geschaetzt: false });
  });
});
