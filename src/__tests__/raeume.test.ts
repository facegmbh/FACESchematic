/** Rooms on the sheet (SPEC-raeume.md, Task 106): area, what stands where, taking over a detection. */
import { describe, expect, it } from "vitest";
import { raeumeAusPlan, raeumeUebernehmen, raeumeZaehler, raumAn, raumFlaecheM2, raumHoeheAn, raumTitel } from "../raeume";
import type { FloorplanRoom } from "../types";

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
