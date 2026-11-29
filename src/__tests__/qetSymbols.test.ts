import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { arcPath, elmtToSvg, parseStyle, parseXml, QetSkip } from "../../tools/qetElement.mjs";

/** A minimal element around the given primitives. */
function elmt(body: string, names = '<name lang="en">Socket</name><name lang="de">Steckdose</name>'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definition version="0.100.0" type="element" link_type="simple" width="30" height="50" hotspot_x="15" hotspot_y="25">
  <uuid uuid="{c5e9d327-c953-de67-3be2-75ec83309dfe}"/>
  <names>${names}</names>
  <informations>Author: test</informations>
  <description>
${body}
  </description>
</definition>`;
}

const STYLE = 'style="line-style:normal;line-weight:normal;filling:none;color:black"';

function viewBox(svg: string): number[] {
  const m = /viewBox="([^"]+)"/.exec(svg);
  if (!m) throw new Error("no viewBox");
  return m[1].split(" ").map(Number);
}

describe("parseXml", () => {
  it("reads attributes, entities and nesting", () => {
    const root = parseXml('<a x="1 &amp; 2" y=\'&#65;\'><b>t&lt;x</b><c/></a>');
    const a = root.children[0];
    expect(a.attrs).toEqual({ x: "1 & 2", y: "A" });
    expect(a.children.map((c) => c.tag)).toEqual(["b", "c"]);
    expect(a.children[0].text).toBe("t<x");
  });

  it("refuses DOCTYPE, unknown entities and unbalanced tags", () => {
    expect(() => parseXml('<!DOCTYPE x [<!ENTITY e "boom">]><a>&e;</a>')).toThrow(QetSkip);
    expect(() => parseXml("<a>&nbsp;</a>")).toThrow(QetSkip);
    expect(() => parseXml("<a><b></a>")).toThrow(QetSkip);
    expect(() => parseXml("<a>")).toThrow(QetSkip);
  });
});

describe("parseStyle", () => {
  it("maps weights, dashes, fillings and colours", () => {
    expect(parseStyle("line-style:dashed;line-weight:hight;filling:white;color:red")).toEqual({
      stroke: "#ff0000",
      width: 2,
      dash: "4 2",
      fill: "#ffffff",
    });
    expect(parseStyle("line-weight:thin").width).toBe(0.5);
    expect(parseStyle("color:none").stroke).toBe("none");
    expect(parseStyle("filling:bdiag").fill).toBe("url(#qet-hatch-bdiag)");
  });

  it("writes black as #000000, which symbolTint recolours", () => {
    expect(parseStyle("").stroke).toBe("#000000");
    expect(parseStyle("filling:black").fill).toBe("#000000");
  });

  it("refuses values it does not know", () => {
    expect(() => parseStyle("color:url(javascript:x)")).toThrow(QetSkip);
    expect(() => parseStyle("filling:HTMLPinkPink")).toThrow(QetSkip);
    expect(() => parseStyle("line-weight:huge")).toThrow(QetSkip);
    expect(() => parseStyle("opacity:0.5")).toThrow(QetSkip);
  });
});

describe("arcPath (Qt drawArc)", () => {
  // Unit circle around (0,0): rect -1,-1,2,2.
  const end = (start: number, span: number) => arcPath(-1, -1, 2, 2, start, span).points.at(-1)!;

  it("turns counter-clockwise on screen for a positive span, in every quadrant", () => {
    // 0° is three o'clock; +90° is twelve o'clock, which is UP (negative y).
    const cases: [number, number, number, number][] = [
      [0, 90, 0, -1],
      [90, 90, -1, 0],
      [180, 90, 0, 1],
      [270, 90, 1, 0],
    ];
    for (const [start, span, x, y] of cases) {
      const p = end(start, span);
      expect(p.x).toBeCloseTo(x, 6);
      expect(p.y).toBeCloseTo(y, 6);
    }
  });

  it("turns clockwise for a negative span and sets the SVG sweep flag to match", () => {
    const p = end(0, -90);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(1, 6);
    expect(arcPath(-1, -1, 2, 2, 0, -90).d).toBe("M1 0A1 1 0 0 1 0 1");
    expect(arcPath(-1, -1, 2, 2, 0, 90).d).toBe("M1 0A1 1 0 0 0 0 -1");
  });

  it("sets the large-arc flag beyond 180° and gives a full ellipse at 360°", () => {
    expect(arcPath(-1, -1, 2, 2, 0, 270).d).toContain(" 0 1 0 ");
    expect(arcPath(-1, -1, 2, 2, 0, 360).d).toBeNull();
  });
});

describe("elmtToSvg", () => {
  it("draws the EN 60617 socket: a lower half arc under a line, cropped to what is drawn", () => {
    const { name, svg } = elmtToSvg(
      elmt(`
    <dynamic_text x="5" y="12.5" text_from="ElementInfo" uuid="{f896190c-1331-4314-9cda-a44774965304}"><text></text><info_name>label</info_name></dynamic_text>
    <arc x="-20" y="-10" width="20" height="20" start="0" angle="180" ${STYLE} antialias="true"/>
    <line x1="-10" y1="-30" x2="-10" y2="-10" end1="none" end2="none" length1="1.5" length2="1.5" ${STYLE} antialias="false"/>
    <terminal uuid="{5e536f82-9940-4ce6-8f22-be21f94794f5}" name="" x="-10" y="-30" orientation="n" type="Generic"/>`),
    );
    expect(name).toBe("Steckdose");
    // Arc from 3 o'clock over the top (y = -10 at its highest point)…
    expect(svg).toContain('<path d="M0 0A10 10 0 0 0 -20 0"');
    expect(svg).toContain('<line x1="-10" y1="-30" x2="-10" y2="-10"');
    // …and the box hugs the drawing: x -20…0, y -30…0, plus half a pen and 1 margin.
    expect(viewBox(svg)).toEqual([-21.5, -31.5, 23, 33]);
    expect(svg).not.toMatch(/dynamic|terminal|label/);
  });

  it("draws rectangles with rounded corners, ellipses, circles and open polygons", () => {
    const { svg } = elmtToSvg(
      elmt(`
    <rect x="0" y="0" width="10" height="6" rx="2" ry="2" ${STYLE}/>
    <ellipse x="0" y="10" width="4" height="2" ${STYLE}/>
    <circle diameter="4" x="10" y="10" ${STYLE}/>
    <polygon x1="0" y1="20" x2="5" y2="25" x3="10" y3="20" closed="false" ${STYLE}/>`),
    );
    expect(svg).toContain('<rect x="0" y="0" width="10" height="6" rx="2" ry="2"');
    expect(svg).toContain('<ellipse cx="2" cy="11" rx="2" ry="1"');
    expect(svg).toContain('<ellipse cx="12" cy="12" rx="2" ry="2"');
    expect(svg).toContain('<polyline points="0,20 5,25 10,20"');
  });

  it("draws line ends the way QElectroTech does and shortens the line to meet them", () => {
    const { svg } = elmtToSvg(
      elmt(`<line x1="0" y1="0" x2="20" y2="0" end1="triangle" end2="circle" length1="2" length2="1.5" ${STYLE}/>`),
    );
    // Triangle: O at 2 in, B/C 2 either side, drawn O-B-end-C; the line starts at O.
    expect(svg).toContain('<polygon points="2,0 2,-2 0,0 2,2" ');
    // Circle: centre 1.5 in from the end, radius 1.5; the line stops at A (3 in), pulled
    // back by half a pen scaled the way partline.cpp does it (pointAt(0.5 / 20) of A→p1).
    expect(svg).toContain('<circle cx="18.5" cy="0" r="1.5"');
    expect(svg).toContain('<line x1="2" y1="0" x2="16.58" y2="0"');
  });

  it("writes static text at its baseline, escaped, with size in points and rotation", () => {
    const { svg } = elmtToSvg(
      elmt(
        `<text text="a&lt;b &amp; c" x="5" y="10" rotation="90" font="Liberation Sans,9,-1,5,50,0,0,0,0,0,Regular" color="#000000"/>
    <line x1="0" y1="0" x2="1" y2="1" ${STYLE}/>`,
      ),
    );
    expect(svg).toContain('font-size="12"');
    expect(svg).toContain('transform="rotate(90 5 10)"');
    expect(svg).toContain(">a&lt;b &amp; c</text>");
  });

  it("adds a hatch pattern only when a fill uses it", () => {
    const plain = elmtToSvg(elmt(`<rect x="0" y="0" width="4" height="4" ${STYLE}/>`)).svg;
    expect(plain).not.toContain("<defs>");
    const hatched = elmtToSvg(
      elmt('<rect x="0" y="0" width="4" height="4" style="line-style:normal;line-weight:normal;filling:ver;color:black"/>'),
    ).svg;
    expect(hatched).toContain('<pattern id="qet-hatch-ver"');
    expect(hatched).toContain('fill="url(#qet-hatch-ver)"');
  });

  it("falls back to the English name", () => {
    expect(elmtToSvg(elmt(`<line x1="0" y1="0" x2="1" y2="1" ${STYLE}/>`, '<name lang="en">Socket</name>')).name).toBe("Socket");
  });

  it("refuses unknown elements, scripts, non-numbers and empty drawings", () => {
    const refuse = (body: string) => expect(() => elmtToSvg(elmt(body))).toThrow(QetSkip);
    refuse(`<script>alert(1)</script>`);
    refuse(`<foreignObject/>`);
    refuse(`<line x1="0" y1="0" x2="1e3" y2="javascript:1" ${STYLE}/>`);
    refuse(`<line x1="0" y1="0" x2="1" y2="1" style="color:black;fill:url(http://x)"/>`);
    refuse(`<text text="&#7;" x="0" y="0" font="Liberation Sans,9" color="#000000"/>`);
    refuse(`<text text="x" x="0" y="0" font="Liberation Sans,9" color="red;onload=x"/>`);
    refuse("");
    expect(() => elmtToSvg(elmt("", ""))).toThrow(QetSkip);
  });

  it("gives the same bytes for the same input", () => {
    const src = elmt(`<arc x="-20" y="-10" width="20" height="20" start="0" angle="180" ${STYLE}/>`);
    expect(elmtToSvg(src).svg).toBe(elmtToSvg(src).svg);
  });
});

describe("the generated library", () => {
  const dir = join(__dirname, "../../public/symbols/qet");
  const catalog = JSON.parse(readFileSync(join(dir, "catalog.json"), "utf8")) as {
    commit: string;
    categories: { id: string; no: string; label: string; section: string; symbols: { id: string; name: string }[] }[];
  };
  const symbols = catalog.categories.flatMap((c) => c.symbols);

  it("holds the agreed scope: Architektur, Zähler and EN 60617-11 groups 03–17", () => {
    expect(symbols.length).toBe(211);
    expect(catalog.categories.map((c) => c.no).filter(Boolean)).toEqual(
      Array.from({ length: 15 }, (_, i) => `11-${String(i + 3).padStart(2, "0")}`),
    );
    expect(catalog.categories.slice(0, 2).map((c) => c.label)).toEqual(["Architektur", "Zähler"]);
    expect(readFileSync(join(dir, "LICENSE.md"), "utf8")).toContain(catalog.commit);
  });

  it("has unique, prefixed ids, each with its file", () => {
    const ids = symbols.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^qet:[a-z0-9-]+\/[a-z0-9-]+$/);
    const files = catalog.categories.flatMap((c) =>
      readdirSync(join(dir, c.id.slice(4))).map((f) => `${c.id}/${f.replace(/\.svg$/, "")}`),
    );
    expect(files.sort()).toEqual([...ids].sort());
  });

  it("contains only the SVG the converter writes", () => {
    const allowed = new Set(["svg", "defs", "pattern", "g", "path", "line", "rect", "ellipse", "circle", "polygon", "polyline", "text", "tspan"]);
    for (const s of symbols) {
      const svg = readFileSync(join(dir, `${s.id.slice(4)}.svg`), "utf8");
      for (const m of svg.matchAll(/<([a-zA-Z]+)/g)) expect(allowed.has(m[1]), `${s.id}: <${m[1]}>`).toBe(true);
      expect(svg).not.toMatch(/on[a-z]+=|javascript:|href/i);
    }
  });
});
