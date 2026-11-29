/**
 * DIN-rail devices for the Verteilerplan (SPEC-verteilerplan.md, „REG-Geräte“, Task 60b): the
 * terminal layout read from a manufacturer's CAD front view, the standard actuator, and the
 * strict check of what Claude may store.
 *
 * The DXF here is our own, built like MDT's front views (the device as one block with its
 * filled-in attributes on a layer "Klemmen", the attribute templates in another block, the
 * width as "4 SU"); MDT's own files are not part of the repository.
 */
import { describe, expect, it } from "vitest";
import { klemmenbildAusDxf, mtextKlar, standardAktor } from "../verteiler/klemmenDxf";
import { parseTemplateInput } from "../mcp/templateValidation";

/** A minimal DXF: one pair of group codes per line pair. */
function dxf(sections: { blocks: string[][]; entities: string[][] }): string {
  const ent = (rows: string[][]) => rows.flat().join("\n");
  return [
    "0", "SECTION", "2", "BLOCKS",
    ent(sections.blocks),
    "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ent(sections.entities),
    "0", "ENDSEC",
    "0", "EOF",
  ].filter((line) => line !== "").join("\n");
}
const attrib = (text: string, x: number, y: number, layer = "Klemmen") => ["0", "ATTRIB", "8", layer, "10", String(x), "20", String(y), "1", text, "2", "TAG"];
const attdef = (text: string, x: number, y: number) => ["0", "ATTDEF", "8", "Klemmen", "10", String(x), "20", String(y), "1", text, "2", "TAG"];
const mtext = (text: string, x: number, y: number, layer: string) => ["0", "MTEXT", "8", layer, "10", String(x), "20", String(y), "1", text];
const block = (name: string, body: string[][]) => [["0", "BLOCK", "8", "0", "2", name], ...body, ["0", "ENDBLK"]];

/** Like MDT's AKS-0416.03: channels A … D, input and output on top. */
function schaltaktor4(): string {
  return dxf({
    blocks: [
      ...block("Terminal_8er", ["←", "→", "3", "4"].map((t, i) => attdef(t, i * 7.6, -9.7))),
      ...block("Gehäuse_4_TE", [mtext("4 SU", 36, 73, "Gehäuse")]),
      ...block("AKS-0416.03", [
        ...["A", "A'", "B", "B'", "C", "C'", "D", "D'"].map((t, i) => attrib(t, 10.5 + i * 7.6, 81.3)),
        mtext("AKS-0416.03\\PSwitch Actuator 4x\\P230V AC", 17.7, 34.1, "Beschriftung"),
      ]),
    ],
    entities: [["0", "INSERT", "8", "0", "2", "AKS-0416.03", "10", "0", "20", "0"]],
  });
}

describe("terminal layout from a CAD front view", () => {
  it("reads type, name, width, terminals and channels of a 4-fold switch actuator", () => {
    const r = klemmenbildAusDxf(schaltaktor4());
    expect(r.typ).toBe("AKS-0416.03");
    expect(r.bezeichnung).toBe("Switch Actuator 4x · 230V AC");
    expect(r.spec.teBreite).toBe(4);
    expect(r.spec.klemmen.map((k) => `${k.name}:${k.seite}${k.pos}:${k.funktion}:${k.kanal ?? ""}`)).toEqual([
      "A:oben1:kanal-ein:A", "A':oben2:kanal-aus:A", "B:oben3:kanal-ein:B", "B':oben4:kanal-aus:B",
      "C:oben5:kanal-ein:C", "C':oben6:kanal-aus:C", "D:oben7:kanal-ein:D", "D':oben8:kanal-aus:D",
    ]);
    expect(r.spec.kanaele).toEqual(["A", "B", "C", "D"].map((nr) => ({ nr, art: "schliesser" })));
    // The attribute templates (ATTDEF "←", "→", "3" …) are not terminals.
    expect(r.spec.klemmen.some((k) => k.name === "←" || k.name === "3")).toBe(false);
    expect(r.hinweise.join(" ")).toMatch(/Busklemme/);
  });

  it("puts a lower row underneath, keeps empty places, sees blind channels by ▲▼", () => {
    const text = dxf({
      blocks: [],
      entities: [
        attrib("A (▲)", 5.8, 81.3), attrib("A' (▲)", 12.8, 81.3), attrib("", 19.8, 81.3), attrib("L", 26.8, 81.3), attrib("N", 33.8, 81.3),
        attrib("B (▼)", 5.8, 10), attrib("B' (▼)", 12.8, 10), attrib("+", 19.8, 10), attrib("-", 26.8, 10),
      ],
    });
    const r = klemmenbildAusDxf(text);
    const by = (name: string) => r.spec.klemmen.find((k) => k.name === name)!;
    expect(by("A (▲)")).toMatchObject({ seite: "oben", pos: 1, funktion: "kanal-ein", kanal: "A" });
    expect(by("L")).toMatchObject({ seite: "oben", pos: 4, funktion: "L" });
    expect(by("N")).toMatchObject({ pos: 5, funktion: "N" });
    expect(by("B' (▼)")).toMatchObject({ seite: "unten", pos: 2, funktion: "kanal-aus", kanal: "B" });
    expect(by("+")).toMatchObject({ funktion: "bus+" });
    expect(by("-")).toMatchObject({ funktion: "bus-" });
    expect(r.spec.kanaele).toEqual([{ nr: "A", art: "jalousie" }, { nr: "B", art: "jalousie" }]);
    expect(r.hinweise.join(" ")).toMatch(/Breite in TE/);
  });

  it("reads L and N with a primed partner as channels, as on a 24-fold actuator", () => {
    const names = ["K", "K'", "L", "L'", "M", "M'", "N", "N'"];
    const r = klemmenbildAusDxf(dxf({ blocks: [], entities: names.map((t, i) => attrib(t, i * 7, 50)) }));
    expect(r.spec.klemmen.filter((k) => k.funktion === "kanal-ein").map((k) => k.kanal)).toEqual(["K", "L", "M", "N"]);
  });

  it("refuses a file without a terminal layer", () => {
    expect(() => klemmenbildAusDxf(dxf({ blocks: [], entities: [mtext("Nur Text", 0, 0, "0")] }))).toThrow(/Klemmen/);
  });

  it("strips MTEXT formatting", () => {
    expect(mtextKlar("{\\fArial|b0;AKS}\\P2\\~TE")).toBe("AKS\n2 TE");
  });
});

describe("the standard actuator", () => {
  it("has an input and an output per channel on top and the bus underneath", () => {
    const s = standardAktor(4);
    expect(s.teBreite).toBe(4);
    expect(s.kanaele?.map((k) => k.nr)).toEqual(["A", "B", "C", "D"]);
    expect(s.klemmen.filter((k) => k.seite === "oben")).toHaveLength(8);
    expect(s.klemmen.filter((k) => k.funktion.startsWith("bus"))).toHaveLength(2);
    expect("error" in parseTemplateInput({ label: "Aktor", deviceType: "knx-actuator", ports: [{ label: "KNX", signalType: "knx", direction: "bidirectional" }], verteiler: s }, { mode: "create" })).toBe(false);
  });
});

describe("what Claude may store as verteiler", () => {
  const base = { label: "MDT AKS-0416.03", deviceType: "knx-actuator", ports: [{ label: "KNX", signalType: "knx", direction: "bidirectional" }] };
  const fails = (verteiler: unknown, pattern: RegExp) => {
    const r = parseTemplateInput({ ...base, verteiler }, { mode: "create" });
    expect("error" in r ? r.error : "").toMatch(pattern);
  };

  it("accepts a terminal layout read from a front view", () => {
    const spec = klemmenbildAusDxf(schaltaktor4()).spec;
    const r = parseTemplateInput({ ...base, verteiler: spec }, { mode: "create" });
    if ("error" in r) throw new Error(r.error);
    expect(r.template.verteiler).toEqual(spec);
  });

  it("refuses what would not draw: missing parts, doubles, unknown channels and functions", () => {
    fails({ klemmen: [] }, /teBreite|1 bis 96/);
    fails({ teBreite: 4, klemmen: [{ name: "1", seite: "oben", pos: 1, funktion: "L" }, { name: "1", seite: "oben", pos: 2, funktion: "N" }] }, /doppelt/);
    fails({ teBreite: 4, klemmen: [{ name: "1", seite: "oben", pos: 1, funktion: "L" }, { name: "2", seite: "oben", pos: 1, funktion: "N" }] }, /zwei Klemmen/);
    fails({ teBreite: 4, klemmen: [{ name: "A", seite: "oben", pos: 1, funktion: "kanal-ein" }] }, /braucht kanal/);
    fails({ teBreite: 4, klemmen: [{ name: "A", seite: "oben", pos: 1, funktion: "kanal-ein", kanal: "Z" }], kanaele: [] }, /Kanal „Z“/);
    fails({ teBreite: 4, klemmen: [{ name: "A", seite: "links", pos: 1, funktion: "L" }] }, /oben oder unten/);
    fails({ teBreite: 4, klemmen: [{ name: "A", seite: "oben", pos: 1, funktion: "phase" }] }, /funktion/);
    fails({ teBreite: 4, klemmen: [{ name: "A", seite: "oben", pos: 1, funktion: "L", farbe: "rot" }] }, /Unbekanntes Feld/);
  });
});
