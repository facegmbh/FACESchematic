/** Rooms on the sheet (SPEC-raeume.md, Task 106): area, what stands where, taking over a detection. */
import { describe, expect, it } from "vitest";
import { raeumeAusPlan, raeumeUebernehmen, raeumeZaehler, planRaumJeGeraet, raumAn, raumAusWaenden, raumFlaecheM2, raumFuerBeschallung, raumHoeheAn, raumTitel } from "../raeume";
import type { FloorplanCable, FloorplanPage, FloorplanRoom } from "../types";
import { kabelLaenge, type KabelKontext } from "../floorplanCables";
import { kabelzugliste } from "../kabelzugliste";
import { computePackList } from "../packList";
import { datenStrecken, sortiert } from "../catVerkabelung";

const eck = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const raum = (id: string, name: string, umriss: { x: number; y: number }[] | undefined, rest: Partial<FloorplanRoom> = {}): FloorplanRoom =>
  ({ id, name, umrissMm: umriss, ortMm: umriss?.[0] ?? { x: 0, y: 0 }, quelle: "erkannt", ...rest });

describe("rooms on the sheet", () => {
  it("measures the outline at the plan's scale", () => {
    // 80 × 60 mm on paper at 1:50 is 4 × 3 m.
    expect(raumFlaecheM2({ umrissMm: eck(10, 10, 80, 60) }, 50)).toBe(12);
    expect(raumFlaecheM2({}, 50)).toBeUndefined();
    expect(raumTitel({ nummer: "0.03", name: "Küche" })).toBe("0.03 Küche");
    expect(raumTitel({ name: "Flur" })).toBe("Flur");
  });

  it("finds the room a point stands in: the innermost, never a mere offer", () => {
    const page = { deckenhoeheM: 3, rooms: [
      raum("a", "Halle", eck(0, 0, 200, 100), { hoeheM: 5 }),
      raum("b", "Regie", eck(10, 10, 40, 30)),
      raum("c", "", eck(100, 10, 40, 30), { vorschlag: true }),
    ] };
    expect(raumAn(page, { x: 20, y: 20 })?.name).toBe("Regie");
    expect(raumAn(page, { x: 120, y: 20 })?.name).toBe("Halle");
    expect(raumAn(page, { x: 300, y: 20 })).toBeUndefined();
    // The control room states no height: the plan's applies; the hall has its own.
    expect(raumHoeheAn(page, { x: 20, y: 20 })).toBe(3);
    expect(raumHoeheAn(page, { x: 150, y: 80 })).toBe(5);
    expect(raeumeZaehler(page.rooms)).toEqual({ raeume: 2, pruefen: 0, vorschlaege: 1 });
  });

  it("takes a detection over without touching what was made or changed by hand", () => {
    const alt = [
      raum("raum-1", "Küche", eck(0, 0, 50, 50)),
      raum("raum-2", "Büro Chef", eck(60, 0, 50, 50), { geaendert: true }),
      raum("raum-3", "Lager", eck(120, 0, 50, 50), { quelle: "hand" }),
    ];
    const neu = [
      { name: "Küche", ortMm: { x: 25, y: 25 }, umrissMm: eck(0, 0, 50, 52), quelle: "erkannt" as const },
      { name: "Büro", ortMm: { x: 80, y: 20 }, umrissMm: eck(60, 0, 50, 50), quelle: "erkannt" as const },
      { name: "WC", ortMm: { x: 200, y: 20 }, umrissMm: eck(180, 0, 30, 30), quelle: "erkannt" as const },
    ];
    const r = raeumeUebernehmen(alt, neu);
    expect(r.map((x) => x.name)).toEqual(["Büro Chef", "Lager", "Küche", "WC"]);
    expect(new Set(r.map((x) => x.id)).size).toBe(4);
    expect(r.find((x) => x.name === "Küche")!.umrissMm![2].y).toBe(52);
  });

  it("puts what the page yields onto the sheet, wherever the plan lies", () => {
    // A 4 × 3 m room at 1:50, drawn on a page of 400 × 300 pt that lies 20 mm in on a 200 mm wide underlay.
    const mm = 72 / 25.4; // points per paper mm
    const s = (x1: number, y1: number, x2: number, y2: number) => ({ a: { x: x1 * mm, y: y1 * mm }, b: { x: x2 * mm, y: y2 * mm }, lineWidthMm: 0.2, filled: false, layerId: "w" });
    const geometry = {
      widthPt: 200 * mm, heightPt: 150 * mm,
      segments: [s(20, 20, 100, 20), s(100, 20, 100, 80), s(100, 80, 20, 80), s(20, 80, 20, 20)],
      texts: [
        { str: "0.01", x: 50 * mm, y: 40 * mm, h: 8, w: 20, rotationDeg: 0 },
        { str: "Büro", x: 50 * mm, y: 40 * mm + 11, h: 8, w: 20, rotationDeg: 0 },
        { str: "F: 12,00 m2", x: 50 * mm, y: 40 * mm + 22, h: 8, w: 50, rotationDeg: 0 },
        { str: "RH: 2,75 m", x: 50 * mm, y: 40 * mm + 33, h: 8, w: 50, rotationDeg: 0 },
      ],
    };
    const underlay = { positionMm: { x: 20, y: 30 }, sizeMm: { w: 200, h: 150 }, rotationDeg: 0 };
    const [r] = raeumeAusPlan(geometry, { underlay, scaleDenominator: 50, layerIds: new Set(["w"]) });
    expect(r).toMatchObject({ nummer: "0.01", name: "Büro", hoeheM: 2.75, flaecheStempelM2: 12, quelle: "erkannt" });
    expect(r.pruefen).toBeUndefined();
    expect(raumFlaecheM2(r, 50)).toBeCloseTo(12, 0);
    const xs = r.umrissMm!.map((p) => p.x), ys = r.umrissMm!.map((p) => p.y);
    // The outline runs along the inner side of the wall's raster cell: within 1 mm on paper (5 cm on site).
    expect(Math.abs(Math.min(...xs) - 40)).toBeLessThan(1);
    expect(Math.abs(Math.max(...xs) - 120)).toBeLessThan(1);
    expect(Math.abs(Math.min(...ys) - 50)).toBeLessThan(1);
    // Without a wall layer the stamp still makes a room, marked as without outline.
    expect(raeumeAusPlan(geometry, { underlay, scaleDenominator: 50 })[0]).toMatchObject({ name: "Büro", pruefen: "ohne-umriss" });
  });
});

describe("the room around a point, from the plan's walls", () => {
  // 1:100 — two rooms of 4 × 3 m and 5 × 3 m (axis to axis), 20 cm walls, a 1 m door between.
  const wand = (id: string, ...pointsMm: { x: number; y: number }[]) => ({ id, pointsMm, material: "brick" as never, thicknessMm: 200 });
  const page = { scaleDenominator: 100, walls: [
    wand("a", { x: 100, y: 100 }, { x: 190, y: 100 }, { x: 190, y: 130 }, { x: 100, y: 130 }, { x: 100, y: 100 }),
    wand("b", { x: 140, y: 100 }, { x: 140, y: 110 }),
    wand("c", { x: 140, y: 120 }, { x: 140, y: 130 }),
  ] };
  it("fills one room up to the wall faces, and stops at the door", () => {
    const umriss = raumAusWaenden(page, { x: 120, y: 115 })!;
    // 3.8 × 2.8 m between the faces.
    expect(raumFlaecheM2({ umrissMm: umriss }, 100)!).toBeGreaterThan(10.64 * 0.95);
    expect(raumFlaecheM2({ umrissMm: umriss }, 100)!).toBeLessThan(10.64 * 1.05);
    expect(Math.max(...umriss.map((p) => p.x))).toBeLessThan(141);
    const rechts = raumAusWaenden(page, { x: 170, y: 115 })!;
    expect(raumFlaecheM2({ umrissMm: rechts }, 100)!).toBeGreaterThan(13.44 * 0.95);
    expect(raumFlaecheM2({ umrissMm: rechts }, 100)!).toBeLessThan(13.44 * 1.05);
  });
  it("fills nothing outside the walls or without walls", () => {
    expect(raumAusWaenden(page, { x: 90, y: 90 })).toBeUndefined();
    expect(raumAusWaenden(page, { x: 900, y: 900 })).toBeUndefined();
    expect(raumAusWaenden({ scaleDenominator: 100, walls: [] }, { x: 120, y: 115 })).toBeUndefined();
  });
});

describe("the room column of the parts list", () => {
  const geraet = (id: string, parentId?: string) => ({ id, type: "device", position: { x: 0, y: 0 }, parentId, data: { label: id, model: "Box", deviceType: "speaker", ports: [] } });
  const plan = {
    id: "fp", type: "floorplan", label: "EG", scaleDenominator: 50,
    rooms: [raum("a", "Gastraum", eck(0, 0, 200, 100), { nummer: "0.01" })],
    symbols: [
      { id: "s1", groupId: "g", positionMm: { x: 50, y: 50 }, deviceNodeId: "d1" },
      { id: "s2", groupId: "g", positionMm: { x: 500, y: 50 }, deviceNodeId: "d2" },
      { id: "s3", groupId: "g", positionMm: { x: 60, y: 50 }, deviceNodeId: "d3" },
    ],
  };
  it("names the plan room a device stands in", () => {
    const m = planRaumJeGeraet([plan, { type: "schematic" }]);
    expect(m.get("d1")).toBe("0.01 Gastraum");
    expect(m.has("d2")).toBe(false);
  });
  it("fills the column where the schematic names no room, and leaves the schematic's room alone", () => {
    const nodes = [
      { id: "r", type: "room", position: { x: 0, y: 0 }, data: { label: "Regie" } },
      geraet("d1"), geraet("d2"), geraet("d3", "r"),
    ];
    const pack = computePackList(nodes as never, [], [plan] as never);
    expect(pack.devices.map((d) => [d.room, d.count]).sort()).toEqual([["", 1], ["0.01 Gastraum", 1], ["Regie", 1]]);
  });
});

describe("the room a sound system plays in", () => {
  const page = { scaleDenominator: 50, deckenhoeheM: 3, rooms: [
    raum("a", "Gastraum", eck(0, 0, 200, 100), { hoeheM: 4 }),
    raum("b", "Küche", eck(200, 0, 80, 60)),
  ] };
  it("is where most loudspeakers stand, with area times height as its volume", () => {
    const r = raumFuerBeschallung(page, [{ x: 20, y: 20 }, { x: 150, y: 50 }, { x: 220, y: 20 }])!;
    expect(r.room.name).toBe("Gastraum");
    expect(r.flaecheM2).toBe(50);
    expect(r.hoeheM).toBe(4);
    expect(r.volumenM3).toBe(200);
  });
  it("falls back to the plan's height, and gives no volume without any", () => {
    expect(raumFuerBeschallung(page, [{ x: 220, y: 20 }])!.volumenM3).toBe(36);
    const ohne = raumFuerBeschallung({ ...page, deckenhoeheM: undefined }, [{ x: 220, y: 20 }])!;
    expect(ohne.flaecheM2).toBe(12);
    expect(ohne.volumenM3).toBeUndefined();
  });
  it("is none when no loudspeaker stands in a room", () => {
    expect(raumFuerBeschallung(page, [{ x: 500, y: 500 }])).toBeUndefined();
    expect(raumFuerBeschallung(page, [])).toBeUndefined();
  });
});

describe("what the room is used for", () => {
  // 1:100. A hall 5 m high on the left, an office on the right that states no height; the plan says 3 m.
  const rooms = [
    raum("r1", "Halle", eck(0, 0, 100, 100), { nummer: "0.02", hoeheM: 5 }),
    raum("r2", "Büro", eck(100, 0, 100, 100), { nummer: "0.01" }),
  ];
  const sym = (id: string, x: number, y: number, rest: object = {}) => ({ id, groupId: "g", label: id.toUpperCase(), positionMm: { x, y }, montagehoeheM: 1, ...rest });
  const plan = (rest: object = {}) => ({
    id: "eg", label: "EG", type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6, deckenhoeheM: 3, rooms,
    groups: [{ id: "g", label: "Datendose" }], symbols: [sym("a", 50, 50), sym("b", 150, 50), sym("c", 150, 20), sym("d", 20, 80)], ...rest,
  }) as unknown as FloorplanPage;
  const ohne = { zuschlagProzent: 0, zuschlagEndeM: 0, zoneAbstandM: 0.3 };
  const kabel = (id: string, nach: string, x: number): FloorplanCable => ({ id, punkteMm: [{ x: 100, y: 50 }, { x, y: 50 }], verlegung: "decke", nach: { art: "symbol", symbolId: nach }, nummer: id });

  it("drops from the ceiling of the room the end stands in", () => {
    const page = plan({ cables: [kabel("k1", "a", 50), kabel("k2", "b", 150)] });
    const ctx: KabelKontext = { pages: [page], einstellungen: ohne };
    // 5 m along the ceiling each; in the hall 4 m down to the outlet, in the office 2 m.
    expect(kabelLaenge(page.cables![0], page, ctx).gesamtM).toBe(9);
    expect(kabelLaenge(page.cables![1], page, ctx).gesamtM).toBe(7);
  });

  it("files the pulling list by plan and room", () => {
    const page = plan({ cables: [kabel("k1", "a", 50), kabel("k2", "b", 150)] });
    const liste = kabelzugliste({ pages: [page], einstellungen: ohne }, (s) => s, { gruppierung: "raum" });
    expect(liste.gruppen.map((g) => [g.titel, g.zeilen.map((z) => z.nr)])).toEqual([["EG · 0.02 Halle", ["k1"]], ["EG · 0.01 Büro", ["k2"]]]);
    // A plan without rooms is filed by plan alone, as before.
    const kahl = kabelzugliste({ pages: [plan({ rooms: undefined, cables: [kabel("k1", "a", 50)] })], einstellungen: ohne }, (s) => s, { gruppierung: "raum" });
    expect(kahl.gruppen.map((g) => g.titel)).toEqual(["EG"]);
  });

  it("numbers outlets room by room and names the room on the label", () => {
    const page = plan();
    // By room number: the office (0.01) first, top to bottom, then the hall (0.02).
    expect(sortiert(page.symbols, "raum", page).map((s) => s.id)).toEqual(["c", "b", "a", "d"]);
    expect(sortiert(page.symbols, "raum", { rooms: [] }).map((s) => s.id)).toEqual(["a", "b", "c", "d"].sort((x, y) => page.symbols.find((s) => s.id === x)!.positionMm.y - page.symbols.find((s) => s.id === y)!.positionMm.y));
    const mitDose = plan({ symbols: [sym("b", 150, 50, { daten: { ports: [{ panelNodeId: "pp", portId: "p1" }] } })] });
    expect(datenStrecken([mitDose], [{ id: "pp", label: "PP1", ports: ["p1"], imSchema: new Set<string>() }])[0]).toMatchObject({ nummer: "PP1.01", raum: "0.01 Büro" });
  });
});

