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
import { klemmenbildAusDxf, mtextKlar, standardAktor, teAusDxf, typAusDateiname } from "../verteiler/klemmenDxf";
import { layoutVerteiler } from "../verteiler/layout";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen } from "../verteiler/model";
import type { VerteilerGeraetSpec } from "../types";
import { parseTemplateInput, verteilerProblem } from "../mcp/templateValidation";
import { ansichtLesen } from "../verteiler/dxfAnsicht";

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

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

/** One row of terminal names on the layer "Klemmen", a label, a width. */
function front(names: string[], label?: string, te = "2 SU"): string {
  return dxf({
    blocks: [],
    entities: [
      ...names.map((t, i) => attrib(t, 5 + i * 6, 80)),
      ...(label ? [mtext(label, 10, 30, "Beschriftung")] : []),
      mtext(te, 10, 70, "Gehäuse"),
    ],
  });
}
const kurz = (spec: VerteilerGeraetSpec) => spec.klemmen.map((k) => `${k.name}:${k.pos}:${k.funktion}:${k.kanal ?? ""}`);

describe("MDT's conventions (Task 65)", () => {
  it("reads ← as the common supply and bare letters as outputs; the type off its line", () => {
    const r = klemmenbildAusDxf(front(["A", "←", "B"], "AKK-0216.03  230V AC / 16A\\PSwitch Actuator 2x"));
    expect(r.typ).toBe("AKK-0216.03");
    expect(r.bezeichnung).toBe("Switch Actuator 2x · 230V AC / 16A");
    expect(kurz(r.spec)).toEqual(["A:1:kanal-aus:A", "←:2:L:", "B:3:kanal-aus:B"]);
    expect(r.spec.kanaele).toEqual([{ nr: "A", art: "schliesser" }, { nr: "B", art: "schliesser" }]);
  });

  it("reads a binary input's letters as inputs, L and N included, and ← as their reference", () => {
    const r = klemmenbildAusDxf(front(["K", "←", "L", "M", "←", "N"], "BE-16000.02\\PBinary Input 16x"));
    expect(kurz(r.spec)).toEqual(["K:1:eingang:K", "←:2:eingang:", "L:3:eingang:L", "M:4:eingang:M", "← (5):5:eingang:", "N:6:eingang:N"]);
    expect(r.spec.kanaele?.every((k) => k.art === "eingang")).toBe(true);
  });

  it("gives a dimmer channel its unlabelled output, a blind channel both outputs, and drops ---", () => {
    const dim = klemmenbildAusDxf(front(["N (A)", "L (A)", "", "N (B)", "L (B)", ""], "AKD-0201.02\\PDimming Actuator"));
    expect(kurz(dim.spec)).toEqual(["N (A):1:N:", "L (A):2:kanal-ein:A", "A:3:kanal-aus:A", "N (B):4:N:", "L (B):5:kanal-ein:B", "B:6:kanal-aus:B"]);
    expect(dim.spec.kanaele?.map((k) => k.art)).toEqual(["dimmer", "dimmer"]);
    expect(dim.hinweise.join(" ")).toMatch(/Ausgang von Kanal A/);
    const jal = klemmenbildAusDxf(front(["A ▲", "A ▼", "←", "---", "N1"], "JAL-0210.02\\PShutter Actuator 2x"));
    expect(kurz(jal.spec)).toEqual(["A ▲:1:kanal-aus:A", "A ▼:2:kanal-aus:A", "←:3:L:", "N1:5:N:"]);
  });

  it("keeps repeated names unique within 12 characters", () => {
    const r = klemmenbildAusDxf(front(["DC -", "A ▲", "A ▼", "B ▲", "B ▼", "C ▲", "C ▼", "D ▲", "D ▼", "DC -", "DC -"], "JAL-0410D.02"));
    const names = r.spec.klemmen.map((k) => k.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => n.length <= 12)).toBe(true);
    expect(names).toContain("DC - (10)");
  });

  it("takes the type from the file name, and the width from a file without terminals", () => {
    expect(typAusDateiname("MDT_CAD_SCN-DA641P04S.dxf")).toBe("SCN-DA641P.04S");
    expect(typAusDateiname("ordner/MDT_CAD_AKS-041603.dxf")).toBe("AKS-0416.03");
    expect(klemmenbildAusDxf(front(["L", "N"]), { datei: "MDT_CAD_STV-016002.dxf" }).typ).toBe("STV-0160.02");
    expect(teAusDxf(dxf({ blocks: [], entities: [mtext("4 SU", 0, 0, "Gehäuse")] }))).toBe(4);
  });

  it("feeds no binary input and a blind actuator at its common supply", () => {
    const zeichne = (spec: VerteilerGeraetSpec) => {
      let page = createVerteilerPage("v", "V");
      const ls = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "ls", pole: "1P", kennwerte: {} }]);
      const a = elementeHinzufuegen(ls.page, ls.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "t", kanaele: (spec.kanaele ?? []).map((k) => ({ nr: k.nr, abgaenge: [] })) }]);
      page = a.page;
      return layoutVerteiler(page, { vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: spec }) });
    };
    // A binary input gets no phase: nothing ends at its terminals from above.
    const be = zeichne(klemmenbildAusDxf(front(["A", "←", "B"], "BE-04000.02")).spec);
    const a = be.ansichten[0];
    expect(be.leiter.some((l) => near(l.pts.at(-1)!.y, a.y))).toBe(false);
    // A blind actuator's common supply "←" is fed.
    const jal = zeichne(klemmenbildAusDxf(front(["A ▲", "A ▼", "←"], "JAL-0210.02")).spec);
    expect(jal.leiter.filter((l) => near(l.pts.at(-1)!.y, jal.ansichten[0].y))).toHaveLength(1);
  });
});

describe("the JSON import of device templates (Task 65)", () => {
  it("keeps a terminal layout that would draw, and refuses one that would not", async () => {
    const { parseJsonImport } = await import("../import/parseJson");
    const verteiler = standardAktor(2);
    const ok = parseJsonImport(JSON.stringify({ label: "MDT AKS-0216.03", deviceType: "knx-actuator", ports: [], verteiler }));
    expect(ok.templates[0].template.verteiler).toEqual(verteiler);
    expect(ok.templates[0].validation.errors.filter((e) => e.startsWith("verteiler"))).toEqual([]);
    const kaputt = parseJsonImport(JSON.stringify({ label: "X", deviceType: "knx-actuator", ports: [], verteiler: { teBreite: 2, klemmen: [{ name: "A", seite: "oben", pos: 1, funktion: "kanal-aus" }] } }));
    expect(kaputt.templates[0].template.verteiler).toBeUndefined();
    expect(kaputt.templates[0].validation.ok).toBe(false);
    expect(kaputt.templates[0].validation.errors.join(" ")).toMatch(/verteiler: .*braucht kanal/);
  });
});

describe("the front view from the CAD file", () => {
  const rechteck = (x1: number, y1: number, x2: number, y2: number, layer: string) => [
    "0", "LWPOLYLINE", "8", layer, "90", "4", "70", "1",
    "10", String(x1), "20", String(y1), "10", String(x2), "20", String(y1), "10", String(x2), "20", String(y2), "10", String(x1), "20", String(y2),
  ];
  const kreis = (x: number, y: number, r: number) => ["0", "CIRCLE", "8", "Klemmen", "10", String(x), "20", String(y), "40", String(r)];
  const linie = (x1: number, y1: number, x2: number, y2: number) => ["0", "LINE", "8", "Klemmen", "10", String(x1), "20", String(y1), "11", String(x2), "21", String(y2)];
  /** A 2 TE device like MDT draws it: housing, two terminal cells on top with their names
   *  (off-centre, as rotated texts sit), the bus terminal as a drawn block — − left, + right
   *  with its vertical stroke under the screw — and the device inserted off the origin. */
  function geraet(): string {
    return dxf({
      blocks: [
        ...block("KNX_Terminal", [kreis(0, 0, 0.5), kreis(6, 0, 0.5), linie(5.5, -2, 6.5, -2), linie(6, -1.5, 6, -2.5)]),
        ...block("Gerät", [
          rechteck(0, 0, 36, 91, "Gehäuse"),
          rechteck(4, 80, 11.6, 90, "Klemmen"),
          rechteck(11.6, 80, 19.2, 90, "Klemmen"),
          attrib("L", 9, 82),
          attrib("A", 16.6, 82),
          ["0", "INSERT", "8", "0", "2", "KNX_Terminal", "10", "8", "20", "6"],
          mtext("2 SU", 18, 70, "Gehäuse"),
        ]),
      ],
      entities: [["0", "INSERT", "8", "0", "2", "Gerät", "10", "100", "20", "50"]],
    });
  }

  it("reads the housing in mm, y down, from the top-left", () => {
    const { ansicht } = ansichtLesen(geraet());
    expect(ansicht!.w).toBe(36);
    expect(ansicht!.h).toBe(91);
    expect(ansicht!.linien[0].slice(0, 4)).toEqual([0, 91, 36, 91]);
    expect(ansicht!.texte.filter((t) => t.klemme).map((t) => t.t)).toEqual(["L", "A"]);
  });

  it("puts each terminal at the centre of its cell and finds the bus terminal's − and +", () => {
    const { orte } = ansichtLesen(geraet());
    expect(orte.texte.map((t) => `${t.t}@${t.x}`)).toEqual(["L@7.8", "A@15.4"]);
    expect(orte.bus.map((b) => `${b.pol}@${b.x}`)).toEqual(["-@8", "+@14"]);
  });

  it("gives the terminal layout its front view, every terminal its place, and the bus", () => {
    const r = klemmenbildAusDxf(geraet());
    expect(r.spec.ansicht?.w).toBe(36);
    expect(r.spec.klemmen.map((k) => `${k.name}:${k.seite}:${k.funktion}@${k.x}`)).toEqual(["L:oben:L@7.8", "A:oben:sonstiges@15.4", "KNX −:unten:bus-@8", "KNX +:unten:bus+@14"]);
    expect(r.hinweise.join(" ")).not.toMatch(/Busklemme/);
    expect(verteilerProblem(r.spec)).toBeNull();
  });

  it("refuses a front view that is not plain numbers and short texts", () => {
    const spec = standardAktor(1);
    expect(verteilerProblem({ ...spec, ansicht: { w: 36, h: 91, linien: [[0, 0, "x", 1]], flaechen: [], texte: [] } })).toMatch(/Koordinate/);
    expect(verteilerProblem({ ...spec, ansicht: { w: 36, h: 91, linien: [], flaechen: [], texte: [{ x: 0, y: 0, s: 2, t: "<script>", onclick: 1 }] } })).toMatch(/Unbekanntes Feld/);
    expect(verteilerProblem({ ...spec, ansicht: { w: 36, h: 91, linien: [[1, 2, 3]], flaechen: [], texte: [] } })).toMatch(/Paaren/);
  });
});
