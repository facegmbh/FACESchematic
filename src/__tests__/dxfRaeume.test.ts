/**
 * Rooms out of a DXF (SPEC-raeume.md): the stamps as architects' CAD writes them — centred
 * MTEXT, TEXT fitted between two points, a smaller number on top — and the outlines from the
 * wall layer. The drawing is written by hand; real plans were only looked at locally.
 */
import { describe, expect, it } from "vitest";
import { dxfText } from "../dxfImport/decode";
import { dxfGeometry } from "../dxfImport/geometry";
import { MM_PER_DXF_UNIT, parseDxf } from "../dxfImport/parse";
import { flattenDxf } from "../dxfImport/render";
import { dxfWandEbene, wandEbeneWaehlen } from "../raumErkennenAktion";
import { raeumeErkennen, raumStempel } from "../raumErkennung";

const dxf = (...pairs: [number | string, string | number][]) => pairs.map(([code, value]) => `${code}\n${value}`).join("\n") + "\n";
type Paar = [number | string, string | number];
const linie = (layer: string, x1: number, y1: number, x2: number, y2: number): Paar[] =>
  [[0, "LINE"], [8, layer], [10, x1], [20, y1], [11, x2], [21, y2]];
/** TEXT fitted between its two points (72 = 5), the way some CAD sets every label. */
const fit = (x: number, y: number, h: number, s: string): Paar[] =>
  [[0, "TEXT"], [8, "Text"], [10, x], [20, y], [40, h], [1, s], [72, 5], [11, x + s.length * h * 0.6], [21, y]];
/** MTEXT anchored at its middle (71 = 5). */
const mitte = (x: number, y: number, h: number, s: string): Paar[] =>
  [[0, "MTEXT"], [8, "Text"], [10, x], [20, y], [40, h], [71, 5], [1, s]];

/** Two rooms in metres: 4 × 3 and 5 × 3, a 1 m door between them, a sheet frame around. */
const PLAN = dxf(
  [0, "SECTION"], [2, "HEADER"], [9, "$INSUNITS"], [70, 6], [0, "ENDSEC"],
  [0, "SECTION"], [2, "TABLES"], [0, "TABLE"], [2, "LAYER"],
  [0, "LAYER"], [2, "Y-Wände-schraff"], [70, 0], [62, 8],
  [0, "LAYER"], [2, "Y-Wände"], [70, 0], [62, 7],
  [0, "LAYER"], [2, "Text"], [70, 0], [62, 7],
  [0, "LAYER"], [2, "Rahmen"], [70, 0], [62, 7],
  [0, "ENDTAB"], [0, "ENDSEC"],
  [0, "SECTION"], [2, "ENTITIES"],
  ...linie("Rahmen", -3, -3, 12, -3), ...linie("Rahmen", 12, -3, 12, 6), ...linie("Rahmen", 12, 6, -3, 6), ...linie("Rahmen", -3, 6, -3, -3),
  ...linie("Y-Wände", 0, 0, 9, 0), ...linie("Y-Wände", 9, 0, 9, 3), ...linie("Y-Wände", 9, 3, 0, 3), ...linie("Y-Wände", 0, 3, 0, 0),
  ...linie("Y-Wände", 4, 0, 4, 1), ...linie("Y-Wände", 4, 2, 4, 3),
  ...linie("Y-Wände-schraff", 0, 0, 0.1, 0.1),
  // The door swing: an arc, on the wall layer on purpose — it must not cut the room.
  [0, "ARC"], [8, "Y-Wände"], [10, 4], [20, 1], [40, 1], [50, 0], [51, 90],
  // Left: number (smaller), name, area — fitted TEXT, left edges under each other.
  ...fit(1, 2.2, 0.1, "EG-1"), ...fit(1, 2.0, 0.125, "Lager"), ...fit(1, 1.8, 0.125, "12.00 m²"),
  // Right: name over two areas, centred MTEXT with formatting codes.
  ...mitte(6.5, 1.7, 0.18, "\\W1.2;Gastraum"), ...mitte(6.5, 1.3, 0.16, "15.40 m² GF\\P15.00 m² NF"),
  [0, "ENDSEC"], [0, "EOF"],
);

describe("rooms out of a DXF", () => {
  it("reads the stamps and takes the outlines from the wall layer", async () => {
    const drawing = await parseDxf(PLAN);
    const g = dxfGeometry(drawing);
    expect(g.layers.find((l) => l.id === "Y-Wände")!.count).toBe(6);
    const layer = dxfWandEbene(g.layers);
    expect(layer).toBe("Y-Wände");

    const stempel = raumStempel(g.texts);
    expect(stempel.map((s) => [s.nummer, s.name, s.flaecheM2])).toEqual(expect.arrayContaining([
      ["EG-1", "Lager", 12],
      [undefined, "Gastraum", 15], // the net area, not the gross one
    ]));
    expect(stempel).toHaveLength(2);

    const raeume = raeumeErkennen(stempel, g.segments.filter((s) => s.layerId === layer), {
      mJeEinheit: MM_PER_DXF_UNIT[drawing.unit] / 1000, breite: g.widthPt, hoehe: g.heightPt,
    }).filter((r) => !r.ohneStempel);
    expect(raeume).toHaveLength(2);
    for (const r of raeume) {
      expect(r.umriss, r.name).toBeDefined();
      expect(r.pruefen, r.name).toBeUndefined();
    }
  });

  it("starts fitted text at its first point, not its second", async () => {
    const shapes = flattenDxf(await parseDxf(PLAN)).shapes.filter((s) => s.kind === "text");
    const lager = shapes.find((s) => s.kind === "text" && s.lines[0] === "Lager")!;
    expect(lager.kind === "text" && lager.at.x).toBe(1);
    expect(lager.layer).toBe("Text");
  });

  it("prefers the wall layer to its hatching, and finds none where none is named", () => {
    expect(dxfWandEbene([{ id: "a", name: "Wand-Schraffur", count: 900 }, { id: "b", name: "Wand", count: 40 }])).toBe("b");
    expect(dxfWandEbene([{ id: "a", name: "allgemeiner Layer", count: 900 }])).toBeUndefined();
    expect(dxfWandEbene([{ id: "a", name: "Wände", count: 0 }])).toBeUndefined();
  });

  it("takes the layer chosen by hand, by id or by name, and falls back to the guess", () => {
    const layers = [{ id: "L1", name: "allgemeiner Layer", count: 900 }, { id: "L2", name: "Wand", count: 40 }];
    expect(wandEbeneWaehlen(layers, "dxf", "L1")).toBe("L1");
    expect(wandEbeneWaehlen(layers, "dxf", "Allgemeiner layer")).toBe("L1");
    expect(wandEbeneWaehlen(layers, "dxf", "gibt es nicht")).toBe("L2");
    expect(wandEbeneWaehlen(layers, "dxf")).toBe("L2");
    expect(wandEbeneWaehlen([layers[0]], "pdf")).toBeUndefined();
  });

  it("reads a drawing older than AutoCAD 2007 in its Windows code page", async () => {
    // "5.67 m²" and "Küche" in Windows-1252: ² is B2, ü is FC — invalid as UTF-8.
    const alt = new Blob([new Uint8Array([0x35, 0x2e, 0x36, 0x37, 0x20, 0x6d, 0xb2, 0x20, 0x4b, 0xfc, 0x63, 0x68, 0x65])]);
    expect(await dxfText(alt)).toBe("5.67 m² Küche");
    expect(await dxfText(new Blob(["5.67 m² Küche"]))).toBe("5.67 m² Küche");
  });
});
