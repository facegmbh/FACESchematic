import { describe, it, expect } from "vitest";
import { migrateSchematic, CURRENT_SCHEMA_VERSION, STUB_LABEL_Z_INDEX } from "../migrations";

describe("stub-label z-index normalization (#178)", () => {
  it("stamps a z-index on a stub-label node that lacks one (current-version file)", () => {
    const out = migrateSchematic({
      version: CURRENT_SCHEMA_VERSION,
      nodes: [
        { id: "s1", type: "stub-label", position: { x: 0, y: 0 }, data: {} },
        { id: "d1", type: "device", position: { x: 0, y: 0 }, data: {} },
      ],
      edges: [],
    });
    const stub = out.nodes.find((n: { id: string }) => n.id === "s1");
    const device = out.nodes.find((n: { id: string }) => n.id === "d1");
    expect(stub.zIndex).toBe(STUB_LABEL_Z_INDEX);
    expect(device.zIndex).toBeUndefined(); // only stub-labels are touched
  });

  it("leaves an already-correct z-index untouched (no needless rewrite)", () => {
    const nodes = [{ id: "s1", type: "stub-label", position: { x: 0, y: 0 }, zIndex: STUB_LABEL_Z_INDEX, data: {} }];
    const out = migrateSchematic({ version: CURRENT_SCHEMA_VERSION, nodes, edges: [] });
    expect(out.nodes).toBe(nodes); // same reference — nothing changed
  });
});

describe("v39→v40 bundles migration", () => {
  it("adds an empty bundles map and bumps version", () => {
    const out = migrateSchematic({ version: 39, nodes: [], edges: [] });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(out.bundles).toEqual({});
  });

  it("drops a dangling bundleId and dissolves <2-member bundles", () => {
    const out = migrateSchematic({
      version: 39,
      nodes: [],
      edges: [
        { id: "e1", data: { signalType: "sdi", bundleId: "ghost" } }, // no such bundle
        { id: "e2", data: { signalType: "sdi", bundleId: "b1" } }, // bundle with only 1 member
      ],
      bundles: { b1: { id: "b1" } },
    });
    expect(out.edges[0].data.bundleId).toBeUndefined();
    expect(out.edges[1].data.bundleId).toBeUndefined();
    expect(out.bundles).toEqual({});
  });

  it("keeps a valid ≥2-member bundle", () => {
    const out = migrateSchematic({
      version: 39,
      nodes: [],
      edges: [
        { id: "e1", data: { signalType: "sdi", bundleId: "b1" } },
        { id: "e2", data: { signalType: "hdmi", bundleId: "b1" } },
      ],
      bundles: { b1: { id: "b1", label: "Snake A" } },
    });
    expect(out.edges[0].data.bundleId).toBe("b1");
    expect(out.edges[1].data.bundleId).toBe("b1");
    expect(out.bundles.b1.label).toBe("Snake A");
  });
});

describe("v43→v44 floorplan drawing block migration", () => {
  it("gives a floorplan page saved before v44 a drawing block and an empty notes list", () => {
    const out = migrateSchematic({
      version: 43,
      nodes: [],
      edges: [],
      pages: [
        { id: "floorplan-1", type: "floorplan", label: "EG", paperId: "iso-a1", orientation: "landscape", scaleDenominator: 50, groups: [], symbols: [], legend: { visible: true } },
        { id: "rackpage-1", type: "rack-elevation", label: "Racks", racks: [], placements: [], accessories: [] },
      ],
    });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    const fp = out.pages[0];
    expect(fp.drawingBlock.visible).toBe(true);
    expect(fp.drawingBlock.fields.length).toBeGreaterThan(0);
    expect(fp.notes).toEqual([]);
    // Other page types are untouched
    expect(out.pages[1]).not.toHaveProperty("drawingBlock");
  });

  it("keeps an existing drawing block", () => {
    const block = { visible: false, positionMm: { x: 1, y: 2 }, widthMm: 80, title: "T", fields: [], revisions: [], revisionHeaders: ["a", "b", "c", "d", "e"], showLogo: false, showNorthArrow: false, northRotationDeg: 0 };
    const out = migrateSchematic({ version: 43, nodes: [], edges: [], pages: [{ id: "floorplan-1", type: "floorplan", drawingBlock: block, notes: [{ id: "fpnote-1" }] }] });
    expect(out.pages[0].drawingBlock).toBe(block);
    expect(out.pages[0].notes).toHaveLength(1);
  });
});

describe("v44→v45 floorplan masks migration", () => {
  it("adds an empty masks list to floorplan pages and leaves others alone", () => {
    const out = migrateSchematic({
      version: 44, nodes: [], edges: [],
      pages: [
        { id: "floorplan-1", type: "floorplan", drawingBlock: {}, notes: [] },
        { id: "printsheet-1", type: "print-sheet", viewports: [] },
      ],
    });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(out.pages[0].masks).toEqual([]);
    expect(out.pages[1]).not.toHaveProperty("masks");
  });
});

describe("v46→v47 floorplan walls migration", () => {
  it("adds an empty wall list to floorplan pages and leaves others alone", () => {
    const out = migrateSchematic({
      version: 46, nodes: [], edges: [],
      pages: [
        { id: "floorplan-1", type: "floorplan", drawingBlock: {}, notes: [], masks: [], coverages: [] },
        { id: "printsheet-1", type: "print-sheet", viewports: [] },
      ],
    });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(out.pages[0].walls).toEqual([]);
    expect(out.pages[1]).not.toHaveProperty("walls");
  });

  it("keeps walls a newer file already carries", () => {
    const walls = [{ id: "fpwall-1", material: "concrete", thicknessMm: 240, pointsMm: [{ x: 0, y: 0 }, { x: 50, y: 0 }] }];
    const out = migrateSchematic({
      version: 46, nodes: [], edges: [],
      pages: [{ id: "floorplan-1", type: "floorplan", drawingBlock: {}, notes: [], masks: [], coverages: [], walls }],
    });
    expect(out.pages[0].walls).toBe(walls);
  });
});

describe("v45→v46 floorplan coverage migration", () => {
  it("adds an empty coverage list to floorplan pages and leaves others alone", () => {
    const out = migrateSchematic({
      version: 45, nodes: [], edges: [],
      pages: [
        { id: "floorplan-1", type: "floorplan", drawingBlock: {}, notes: [], masks: [] },
        { id: "printsheet-1", type: "print-sheet", viewports: [] },
      ],
    });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(out.pages[0].coverages).toEqual([]);
    expect(out.pages[1]).not.toHaveProperty("coverages");
  });

  it("keeps coverage areas a newer file already carries", () => {
    const areas = [{ id: "fpcov-1", shape: "sector", positionMm: { x: 1, y: 2 }, rangeM: 12, apertureDeg: 90 }];
    const out = migrateSchematic({
      version: 45, nodes: [], edges: [],
      pages: [{ id: "floorplan-1", type: "floorplan", drawingBlock: {}, notes: [], masks: [], coverages: areas }],
    });
    expect(out.pages[0].coverages).toBe(areas);
  });
});

describe("v47→v48: coverage captions stop being copies", () => {
  /** One floorplan page at v47 whose areas carry captions copied when they were made. */
  const plan = (coverages: Record<string, unknown>[]) => ({
    version: 47,
    nodes: [],
    edges: [],
    pages: [{
      type: "floorplan",
      id: "p1",
      symbols: [{ id: "s1", label: "K7" }],
      coverages,
    }],
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- reading a migrated file
  const areas = (out: any) => out.pages[0].coverages;

  it("drops a caption that is a copy of the device's number", () => {
    const out = migrateSchematic(plan([
      { id: "c1", symbolId: "s1", label: "K1" },   // stale: the device is K7 by now
      { id: "c2", symbolId: "s1", label: "4.12" },
      { id: "c3", symbolId: "s1", label: "BM 3" },
    ]));
    expect(areas(out).map((c: { label?: string }) => c.label)).toEqual([undefined, undefined, undefined]);
    expect(areas(out).every((c: { ownLabel?: boolean }) => !c.ownLabel)).toBe(true);
  });

  it("keeps the planner's own words, and marks them as theirs", () => {
    const out = migrateSchematic(plan([{ id: "c1", symbolId: "s1", label: "Zufahrt Nord" }]));
    expect(areas(out)[0]).toMatchObject({ label: "Zufahrt Nord", ownLabel: true });
  });

  it("leaves a free-standing area its text — it has no device to read from", () => {
    const out = migrateSchematic(plan([
      { id: "c1", label: "Hof" },
      { id: "c2", label: "1.2" },
      { id: "c3" },
    ]));
    expect(areas(out)[0]).toMatchObject({ label: "Hof", ownLabel: true });
    expect(areas(out)[1]).toMatchObject({ label: "1.2", ownLabel: true });
    expect(areas(out)[2].ownLabel).toBeUndefined();
  });
});

// FACE: upstream numbers the custom-types step v43→v44; in FACE that number belongs to the
// floorplan drawing block. The step is a no-op, so the file just reaches FACE's current version.
describe("custom types survive migration (upstream v44)", () => {
  it("is a no-op that bumps the version and keeps customTypes", () => {
    const customTypes = {
      signals: [{ id: "x-show-comms-k3f9", label: "Show Comms", color: "#008848", group: "Control", defaultConnector: "xlr-3", cable: "Comms", cablePrefix: "SC" }],
    };
    const nodes = [{ id: "d1", type: "device", position: { x: 0, y: 0 }, data: { ports: [{ id: "p1", signalType: "x-show-comms-k3f9" }] } }];
    const out = migrateSchematic({ version: 43, nodes, edges: [], customTypes });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(out.customTypes).toEqual(customTypes);
  });

  it("leaves a v43 file without customTypes without one", () => {
    const out = migrateSchematic({ version: 43, nodes: [], edges: [] });
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    expect("customTypes" in out).toBe(false);
  });
});

describe("v49→v50: a floorplan has no kind any more (SPEC-plan-gewerke.md)", () => {
  const legend = { positionMm: { x: 0, y: 0 }, widthMm: 100, notes: [] };
  const fp = (over: Record<string, unknown>) => ({
    id: "floorplan-1", type: "floorplan", groups: [{ id: "g1", label: "LS" }], symbols: [], legend, ...over,
  });
  const run = (page: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw migrated page
    (migrateSchematic({ version: 49, nodes: [], edges: [], pages: [page] }) as any).pages[0];

  it("keeps a loudspeaker plan numbering per line, under its own heading", () => {
    const out = run(fp({ kind: "loudspeaker", symbols: [{ id: "s1", groupId: "g1", lineNo: "4", label: "4.1" }] }));
    expect(out.kind).toBeUndefined();
    expect(out.groups[0].numbering).toBe("line");
    expect(out.legend.title).toMatch(/SOUND SYSTEM|BESCHALLUNG/);
    // Its line table printed before and still does — no switch needed.
    expect(out.legend.showLines).toBeUndefined();
    expect(out.labelTemplate).toBeUndefined();
    expect(out.symbols[0].label).toBe("4.1");
  });

  it("keeps a Wi-Fi plan's heading and colour key", () => {
    const out = run(fp({ kind: "wifi", heatmap: { visible: true } }));
    expect(out.kind).toBeUndefined();
    expect(out.legend.title).toMatch(/WI-FI|WLAN/);
    expect(out.legend.showRssiScale).toBeUndefined(); // the new default shows it with the heatmap on
    expect(out.groups[0].numbering).toBeUndefined();
  });

  it("keeps a heading someone typed", () => {
    const out = run(fp({ kind: "loudspeaker", legend: { ...legend, title: "Schallplan Erdgeschoss" } }));
    expect(out.legend.title).toBe("Schallplan Erdgeschoss");
  });

  it("does not add a line table or a colour key to a plan that never printed one", () => {
    const out = run(fp({ heatmap: { visible: true }, lines: [{ lineNo: "1" }], symbols: [{ id: "s1", groupId: "g1", lineNo: "1", label: "1" }] }));
    expect(out.legend.showLines).toBe(false);
    expect(out.legend.showRssiScale).toBe(false);
    // A symbol with a line kept the old plain template.
    expect(out.labelTemplate).toBe("{{n}}");
    expect(out.legend.title).toBeUndefined();
  });

  it("leaves a plain plan as it was, apart from the kind", () => {
    const out = run(fp({ kind: "generic" }));
    expect(out.kind).toBeUndefined();
    expect(out.legend).toEqual(legend);
    expect(out.labelTemplate).toBeUndefined();
    expect(out.groups[0].numbering).toBeUndefined();
  });
});

describe("v50→v51: a camera points where its area looks", () => {
  const fp = (symbols: Record<string, unknown>[], coverages: Record<string, unknown>[], extra: Record<string, unknown> = {}) => ({
    id: "floorplan-1", type: "floorplan", groups: [], symbols, coverages, legend: { notes: [] }, ...extra,
  });
  const run = (page: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw migrated page
    (migrateSchematic({ version: 50, nodes: [], edges: [], pages: [page] }) as any).pages[0];
  const sector = (id: string, symbolId: string, rotationDeg?: number, more: Record<string, unknown> = {}) =>
    ({ id, symbolId, shape: "sector", positionMm: { x: 0, y: 0 }, rangeM: 10, apertureDeg: 60, ...(rotationDeg === undefined ? {} : { rotationDeg }), ...more });

  it("moves an area's offset into its camera, so the area stays and the camera turns", () => {
    const out = run(fp([{ id: "s1", rotationDeg: 30 }], [sector("c1", "s1", 90)]));
    expect(out.symbols[0].rotationDeg).toBe(120);
    expect(out.coverages[0].rotationDeg).toBeUndefined();
  });

  it("wraps past a full turn", () => {
    const out = run(fp([{ id: "s1", rotationDeg: 300 }], [sector("c1", "s1", 90)]));
    expect(out.symbols[0].rotationDeg).toBe(30);
  });

  it("leaves what is not unambiguous alone", () => {
    const page = fp(
      [{ id: "two" }, { id: "mic" }, { id: "proj" }, { id: "ring" }, { id: "aimed", rotationDeg: 45 }],
      [
        sector("a", "two", 90), sector("b", "two", 0),
        { ...sector("m", "mic", 30), shape: "box", mic: { mountHeightM: 2.7 } },
        sector("p", "proj", 20),
        { ...sector("r", "ring", 40), shape: "circle" },
        sector("ok", "aimed"),
        { ...sector("free", "", 70), symbolId: undefined },
      ],
      { projections: [{ id: "pr1", symbolId: "proj" }] },
    );
    const out = run(page);
    expect(out.symbols.map((s: { rotationDeg?: number }) => s.rotationDeg)).toEqual([undefined, undefined, undefined, undefined, 45]);
    expect(out.coverages.map((c: { rotationDeg?: number }) => c.rotationDeg)).toEqual([90, 0, 30, 20, 40, undefined, 70]);
  });
});

describe("v51→v52: a model's mounting note moves to its legend row", () => {
  const run = (page: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw migrated page
    (migrateSchematic({ version: 51, nodes: [], edges: [], pages: [page] }) as any).pages[0];
  const fp = (groups: Record<string, unknown>[], notes: string[]) => ({
    id: "floorplan-1", type: "floorplan", groups, symbols: [], coverages: [], legend: { notes },
  });

  it("moves a note named after a group's model to that group, and keeps the planner's own", () => {
    const out = run(fp(
      [{ id: "g1", label: "LS Gastro", imageCaption: "DM6SE" }, { id: "g2", label: "Kamera" }],
      ["DM6SE: Montage an der Decke.", "Kabel bauseits", "Kamera: Montagehöhe 2,5 m"],
    ));
    expect(out.groups[0].installNote).toBe("Montage an der Decke.");
    expect(out.groups[1].installNote).toBe("Montagehöhe 2,5 m");
    expect(out.legend.notes).toEqual(["Kabel bauseits"]);
  });

  it("gives every group of the same model its note", () => {
    const out = run(fp(
      [{ id: "g1", label: "LS Gastro", imageCaption: "DM6SE" }, { id: "g2", label: "LS Bar", imageCaption: "DM6SE" }],
      ["DM6SE: Montage an der Decke."],
    ));
    expect(out.groups.map((g: { installNote?: string }) => g.installNote)).toEqual(["Montage an der Decke.", "Montage an der Decke."]);
    expect(out.legend.notes).toEqual([]);
  });

  it("leaves notes alone that name no group", () => {
    const page = fp([{ id: "g1", label: "LS Gastro" }], ["Hinweis: Decke abgehängt", "Ohne Doppelpunkt"]);
    const out = run(page);
    expect(out.groups[0].installNote).toBeUndefined();
    expect(out.legend.notes).toEqual(["Hinweis: Decke abgehängt", "Ohne Doppelpunkt"]);
  });
});

describe("v54→v55: a data outlet names its panel port, not a running number", () => {
  const port = (id: string, direction = "passthrough") => ({ id, label: id, signalType: "custom", direction });
  const nodes = [
    // Port p2 is hidden: number 2 was p3, number 3 was p4 — as the panel list counted.
    { id: "pp1", type: "device", position: { x: 0, y: 0 }, data: { label: "PP1", deviceType: "patch-panel", ports: [port("p1"), port("p2"), port("p3"), port("p4")], hiddenPorts: ["p2"] } },
    // A legacy panel without passthrough ports: its numbers are the rear (input) ports only.
    { id: "alt", type: "device", position: { x: 0, y: 0 }, data: { label: "ALT", deviceType: "patch-panel", ports: [port("o1", "output"), port("i1", "input")] } },
  ];
  const page = {
    id: "fp1", type: "floorplan", groups: [], cables: [],
    symbols: [
      { id: "d1", groupId: "g", positionMm: { x: 0, y: 0 }, daten: { ports: [{ panelNodeId: "pp1", nr: 1 }, { panelNodeId: "pp1", nr: 2 }] } },
      { id: "d2", groupId: "g", positionMm: { x: 0, y: 0 }, daten: { ports: [{ panelNodeId: "pp1", nr: 9 }, { panelNodeId: "weg", nr: 1 }] } },
      { id: "d3", groupId: "g", positionMm: { x: 0, y: 0 }, daten: { ports: [{ panelNodeId: "alt", nr: 1 }, { panelNodeId: "alt", nr: 2 }] } },
      { id: "s", groupId: "g", positionMm: { x: 0, y: 0 } },
    ],
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const run = () => migrateSchematic({ version: 54, nodes, edges: [], pages: [page] }) as any;

  it("turns each number into the port that carried it, so the label stays the same", () => {
    const out = run();
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    const [d1, , d3, s] = out.pages[0].symbols;
    expect(d1.daten.ports).toEqual([{ panelNodeId: "pp1", portId: "p1" }, { panelNodeId: "pp1", portId: "p3" }]);
    // Number 2 was the legacy panel's front port, counted twice: it turns into a check entry.
    expect(d3.daten.ports).toEqual([{ panelNodeId: "alt", portId: "i1" }, { panelNodeId: "alt", portId: "", altNr: 2 }]);
    expect(s.daten).toBeUndefined();
  });

  it("keeps a number that found no port, for the check to name", () => {
    const d2 = run().pages[0].symbols[1];
    expect(d2.daten.ports).toEqual([{ panelNodeId: "pp1", portId: "", altNr: 9 }, { panelNodeId: "weg", portId: "", altNr: 1 }]);
  });
});

describe("v55→v56: norm symbols lose tint and coloured fill, a white background stays", () => {
  const page = {
    id: "fp1", type: "floorplan", symbols: [], cables: [],
    groups: [
      { id: "a", label: "Kameras", symbolLibraryId: "9-1-kameras/fix-dome", tintSymbol: true, symbolFill: "#ff0000", color: "#00f" },
      { id: "b", label: "Steckdosen", symbolLibraryId: "qet:11-13-steckdosen/x", symbolFill: "#FFFFFF" },
      { id: "c", label: "Form", shape: "circle", color: "#0a0" },
    ],
  };
  it("removes tint and every fill but white", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out = migrateSchematic({ version: 55, nodes: [], edges: [], pages: [page] }) as any;
    expect(out.version).toBe(CURRENT_SCHEMA_VERSION);
    const [a, b, c] = out.pages[0].groups;
    expect(a).toEqual({ id: "a", label: "Kameras", symbolLibraryId: "9-1-kameras/fix-dome", color: "#00f" });
    expect(b).toEqual({ id: "b", label: "Steckdosen", symbolLibraryId: "qet:11-13-steckdosen/x", symbolFill: "#ffffff" });
    expect(c).toBe(page.groups[2]);
  });
});
