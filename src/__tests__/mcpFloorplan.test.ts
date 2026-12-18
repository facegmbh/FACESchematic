/**
 * Handler-level tests for the Ship-10 floorplan MCP tools. The bridge handlers own the
 * metres → paper-mm conversion, the per-item batch semantics and the input validation;
 * the store actions underneath are exercised through them. Same in-memory localStorage
 * bootstrap as mcpEditing.test.ts.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { floorplanKindPreset } from "../floorplan";
import type { DeviceData, FloorplanPage, SchematicNode } from "../types";

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

let useSchematicStore: typeof import("../store")["useSchematicStore"];
let handlers: typeof import("../mcpBridge")["handlers"];

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
  ({ handlers } = await import("../mcpBridge"));
});

/** A device that is no speaker: its symbol keeps the line it is given instead of taking its
 *  amplifier channel's. */
function plainDevice(id: string): SchematicNode {
  return { id, type: "device", position: { x: 0, y: 0 }, data: { label: `Box ${id}`, deviceType: "other", ports: [] } as DeviceData } as SchematicNode;
}

function device(id: string): SchematicNode {
  return {
    id,
    type: "device",
    position: { x: 0, y: 0 },
    data: { label: `Speaker ${id}`, deviceType: "speaker", ports: [] } as DeviceData,
  } as SchematicNode;
}

function floorplans(): FloorplanPage[] {
  return useSchematicStore.getState().pages.filter((p): p is FloorplanPage => p.type === "floorplan");
}

// Only the shape we assert on — keeps the casts below readable.
type Summary = {
  pageId: string; label: string; scaleDenominator: number; scale: string;
  coversM: { width: number; height: number };
  underlay: { present: boolean; calibrated?: boolean };
  groups: { groupId: string; label: string; color: string; shape: string; symbolCount: number }[];
  symbols: { symbolId: string; label: string; deviceId?: string; deviceLabel: string | null; xM: number; yM: number }[];
  legend: { title: string; notes: string[]; notesTitle?: string };
  drawingBlock: { title: string; fields: { label: string; value: string; wide: boolean }[]; revisions: { index: string; date: string; description: string }[]; revisionHeaders: string[] };
  notes: { noteId: string; text: string; xM: number; yM: number }[];
};

beforeEach(() => {
  useSchematicStore.setState({ nodes: [device("device-1"), device("device-2"), plainDevice("plain-1")], edges: [], pages: [] });
});

describe("create_floorplan / list_floorplans / update_floorplan", () => {
  it("creates an A1 landscape 1:50 page by default and reports the real-world extent", () => {
    const res = handlers.create_floorplan({ label: "Erdgeschoss" }) as Summary;
    expect(res.label).toBe("Erdgeschoss");
    expect(res.scale).toBe("1:50");
    expect(res.underlay.present).toBe(false);
    // A1 landscape drawing area ≈ 820.7 × 573.8 mm → ×50 → ~41 × 28.7 m
    expect(res.coversM.width).toBeCloseTo(41.0, 0);
    expect(res.coversM.height).toBeCloseTo(28.7, 0);
    expect(floorplans()).toHaveLength(1);
    const list = handlers.list_floorplans({}) as { pageCount: number; pages: Summary[] };
    expect(list.pageCount).toBe(1);
    expect(list.pages[0].pageId).toBe(res.pageId);
  });

  it("honors paper, orientation and scale on create and rejects nonsense", () => {
    const res = handlers.create_floorplan({ paperId: "iso-a3", orientation: "portrait", scaleDenominator: 100 }) as Summary;
    expect(res.scaleDenominator).toBe(100);
    expect(floorplans()[0].paperId).toBe("iso-a3");
    expect(floorplans()[0].orientation).toBe("portrait");
    expect(() => handlers.create_floorplan({ paperId: "napkin" })).toThrow(/paperId must be one of/);
    expect(() => handlers.create_floorplan({ scaleDenominator: 0 })).toThrow(/scaleDenominator/);
    expect(() => handlers.create_floorplan({ scaleDenominator: 2.5 })).toThrow(/whole number/);
  });

  it("update_floorplan renames and rescales", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const res = handlers.update_floorplan({ pageId, label: "1. OG", scaleDenominator: 100 }) as Summary;
    expect(res.label).toBe("1. OG");
    expect(res.scaleDenominator).toBe(100);
    expect(() => handlers.update_floorplan({ pageId: "nope" })).toThrow(/No floorplan page/);
  });
});

describe("symbol groups and symbols", () => {
  it("adds a group with validated color/shape and places numbered symbols at metre positions", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({
      pageId, label: "LS Gastro", color: "#E11D1D", shape: "circle",
      description: "Bose DM6SE schwarz | Kabel: 2x2,5 mm²", labelPrefix: "1.1",
    }) as { groupId: string; color: string; shape: string };
    expect(g.color).toBe("#e11d1d");
    expect(g.shape).toBe("circle");

    const res = handlers.place_floorplan_symbols({
      pageId,
      symbols: [
        { groupId: g.groupId, deviceId: "device-1", xM: 5, yM: 3 },
        { groupId: g.groupId, deviceId: "device-2", xM: 8.5, yM: 3 },
        { deviceId: "device-1", groupId: g.groupId, xM: 12, yM: 6, label: "2.1" },
        { deviceId: "device-1", groupId: g.groupId, xM: 14, yM: 6 },
      ],
    }) as { succeeded: number; failed: number; results: { ok: boolean; result?: { symbolId: string; label: string } }[] };
    expect(res.succeeded).toBe(4);
    expect(res.results.map((r) => r.result?.label)).toEqual(["1.1", "1.2", "2.1", "2.2"]);

    const page = floorplans()[0];
    // 5 m at 1:50 = 100 mm on paper, measured from the drawing area's corner (10.16 mm margin)
    expect(page.symbols[0].positionMm.x).toBeCloseTo(10.16 + 100, 1);
    expect(page.symbols[0].positionMm.y).toBeCloseTo(10.16 + 60, 1);
    expect(page.symbols[0].deviceNodeId).toBe("device-1");

    const list = handlers.list_floorplans({}) as { pages: Summary[] };
    const s0 = list.pages[0].symbols[0];
    expect(s0.xM).toBeCloseTo(5);
    expect(s0.yM).toBeCloseTo(3);
    expect(s0.deviceLabel).toBe("Speaker device-1");
    expect(list.pages[0].groups[0].symbolCount).toBe(4);
  });

  it("never places a bare symbol: without a device or a template it is refused, and nothing is added", () => {
    // Reported 01.12.2026: "Der MCP soll Geräte nie ohne Geräte im Schema anlegen."
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "Kameras" }) as { groupId: string };
    const nodesBefore = useSchematicStore.getState().nodes.length;
    const res = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId: g.groupId, xM: 1, yM: 1 }] }) as { failed: number; results: { error?: string }[] };
    expect(res.failed).toBe(1);
    expect(res.results[0].error).toMatch(/has to stand for a device on the schematic/);
    expect(floorplans()[0].symbols).toHaveLength(0);
    expect(useSchematicStore.getState().nodes).toHaveLength(nodesBefore);
  });

  it("adds the device to the schematic with the symbol — from the symbol's template or its group's", async () => {
    // Existing gear under ids the store's own counter cannot hand out again.
    useSchematicStore.setState({
      nodes: [{ ...device("amp-main"), position: { x: 100, y: 40 } }],
      customTemplates: [{ id: "tpl-dome", label: "Dome X", deviceType: "camera", ports: [] }] as never,
    });
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const plain = handlers.add_floorplan_group({ pageId, label: "Kameras" }) as { groupId: string };
    const withTemplate = handlers.add_floorplan_group({ pageId, label: "Dome", templateId: "tpl-dome" }) as { groupId: string };
    const res = await handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId: plain.groupId, templateId: "tpl-dome", deviceLabel: "Kamera Eingang", xM: 1, yM: 1 },
      { groupId: withTemplate.groupId, xM: 2, yM: 1 },
      { groupId: withTemplate.groupId, xM: 5000, yM: 1 }, // refused before a device is added
    ] }) as { succeeded: number; results: { ok: boolean; result?: { deviceId: string; deviceCreated?: boolean } }[] };
    expect(res.results.map((r) => (r as { error?: string }).error ?? "ok")).toEqual(["ok", "ok", expect.stringMatching(/millimetres|off the sheet/)]);
    expect(res.succeeded).toBe(2);
    const [a, b] = res.results.map((r) => r.result);
    expect(a?.deviceCreated).toBe(true);
    expect(b?.deviceCreated).toBe(true);
    const nodes = useSchematicStore.getState().nodes;
    const devA = nodes.find((n) => n.id === a!.deviceId)!;
    const devB = nodes.find((n) => n.id === b!.deviceId)!;
    expect((devA.data as DeviceData).label).toBe("Kamera Eingang");
    expect(devB).toBeDefined();
    // Side by side below the existing gear, not stacked on one spot.
    expect(devA.position).not.toEqual(devB.position);
    expect(devA.position.y).toBeGreaterThan(40);
    expect(nodes.filter((n) => (n.data as DeviceData).deviceType === "camera")).toHaveLength(2);
    expect(floorplans()[0].symbols.map((s) => s.deviceNodeId)).toEqual([a!.deviceId, b!.deviceId]);
  });

  it("rejects per item without aborting the batch: bad group, unknown device, off-sheet, millimetre typo", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "Subs" }) as { groupId: string };
    const res = handlers.place_floorplan_symbols({
      pageId,
      symbols: [
        { deviceId: "device-1", groupId: "fpgroup-nope", xM: 1, yM: 1 },
        { groupId: g.groupId, deviceId: "device-99", xM: 1, yM: 1 },
        { deviceId: "device-1", groupId: g.groupId, xM: 60, yM: 1 }, // A1 landscape at 1:50 covers ~41 m
        { deviceId: "device-1", groupId: g.groupId, xM: 5000, yM: 1 },
        { deviceId: "device-1", groupId: g.groupId, xM: 2, yM: 2 },
      ],
    }) as { succeeded: number; failed: number; results: { ok: boolean; error?: string }[] };
    expect(res.succeeded).toBe(1);
    expect(res.failed).toBe(4);
    expect(res.results[0].error).toMatch(/No symbol group/);
    expect(res.results[1].error).toMatch(/No device found/);
    expect(res.results[2].error).toMatch(/off the sheet/);
    expect(res.results[3].error).toMatch(/millimetres/);
    expect(floorplans()[0].symbols).toHaveLength(1);
  });

  it("rejects an invalid color, shape or empty label on a group", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    expect(() => handlers.add_floorplan_group({ pageId, label: "X", color: "red" })).toThrow(/hex color/);
    expect(() => handlers.add_floorplan_group({ pageId, label: "X", shape: "star" })).toThrow(/shape must be one of/);
    expect(() => handlers.add_floorplan_group({ pageId, label: "  " })).toThrow(/label is required/);
  });

  it("update_floorplan_symbol moves, renumbers and relinks; remove_floorplan_symbol deletes", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId: g.groupId, deviceId: "device-1", xM: 1, yM: 1 }] }) as { results: { result: { symbolId: string } }[] };
    const symbolId = placed.results[0].result.symbolId;
    const upd = handlers.update_floorplan_symbol({ pageId, symbolId, xM: 4, label: "7.3", deviceId: "device-2" }) as { xM: number; yM: number; label: string; deviceId?: string };
    expect(upd.xM).toBeCloseTo(4);
    expect(upd.yM).toBeCloseTo(1); // untouched axis keeps its value
    expect(upd.label).toBe("7.3");
    expect(upd.deviceId).toBe("device-2");
    // A symbol keeps standing for a device: relinking yes, unlinking no (asked for 01.12.2026).
    expect(() => handlers.update_floorplan_symbol({ pageId, symbolId, deviceId: null })).toThrow(/cannot be unlinked/);
    expect(() => handlers.update_floorplan_symbol({ pageId, symbolId })).toThrow(/Nothing to update/);
    handlers.remove_floorplan_symbol({ pageId, symbolId });
    expect(floorplans()[0].symbols).toHaveLength(0);
    expect(() => handlers.remove_floorplan_symbol({ pageId, symbolId })).toThrow(/No symbol/);
  });

  it("update_floorplan_group changes only what is passed", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", description: "keep me" }) as { groupId: string };
    const res = handlers.update_floorplan_group({ pageId, groupId: g.groupId, color: "#0f0" }) as { color: string; description?: string };
    expect(res.color).toBe("#00ff00");
    expect(res.description).toBe("keep me");
    expect(() => handlers.update_floorplan_group({ pageId, groupId: g.groupId })).toThrow(/Nothing to update/);
  });
});

describe("legend, drawing block, revisions, notes", () => {
  it("set_floorplan_legend fills headline and installation notes", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const res = handlers.set_floorplan_legend({
      pageId, title: "BESCHALLUNG – LEGENDE & MONTAGE", notesTitle: "MONTAGEHINWEISE",
      notes: ["DM6SE: Montage an der Decke.", "MB210: Decke verstärken."],
    }) as Summary["legend"];
    expect(res.title).toBe("BESCHALLUNG – LEGENDE & MONTAGE");
    expect(res.notesTitle).toBe("MONTAGEHINWEISE");
    expect(res.notes).toHaveLength(2);
    expect(() => handlers.set_floorplan_legend({ pageId, notes: "not a list" })).toThrow(/array of strings/);
    expect(() => handlers.set_floorplan_legend({ pageId })).toThrow(/Nothing to update/);
  });

  it("set_floorplan_drawing_block replaces fields and revisions, with auto index/date", () => {
    const { pageId } = handlers.create_floorplan({ label: "Erdgeschoss" }) as Summary;
    const res = handlers.set_floorplan_drawing_block({
      pageId,
      title: "{{pageLabel}}",
      subtitle: "Lautsprecherplanung Gastraum EG",
      fields: [
        { label: "Bauvorhaben", value: "Cafe & Bar Celona Osnabrück", wide: true },
        { label: "Maßstab", value: "{{scale}}" },
        { label: "Blattgröße", value: "{{sheetSize}}" },
      ],
      revisionHeaders: ["Index", "Datum", "Änderungen", "Bearb.", "Gepr."],
      revisions: [{ description: "Lautsprecher Planung Gastraum EG", author: "SP" }, { description: "Subwoofer ergänzt" }],
      disclaimer: "Sämtliche Maße sind am Bau zu prüfen.",
    }) as Summary["drawingBlock"];
    expect(res.title).toBe("{{pageLabel}}");
    expect(res.fields.map((f) => f.label)).toEqual(["Bauvorhaben", "Maßstab", "Blattgröße"]);
    expect(res.fields[0].wide).toBe(true);
    expect(res.revisions.map((r) => r.index)).toEqual(["A", "B"]);
    expect(res.revisions[0].date).toMatch(/^\d\d\.\d\d\.\d\d$/);
    expect(res.revisionHeaders[2]).toBe("Änderungen");
    expect(() => handlers.set_floorplan_drawing_block({ pageId, revisionHeaders: ["a", "b"] })).toThrow(/five strings/);
    expect(() => handlers.set_floorplan_drawing_block({ pageId, fields: [{ label: "", value: "x" }] })).toThrow(/fields\[0\]\.label/);
  });

  it("add_floorplan_revision appends and continues the index sequence", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    handlers.add_floorplan_revision({ pageId, description: "First issue", date: "01.09.26" });
    const res = handlers.add_floorplan_revision({ pageId, description: "Speakers moved" }) as { revision: { index: string; date: string }; revisionCount: number };
    expect(res.revision.index).toBe("B");
    expect(res.revisionCount).toBe(2);
    expect(floorplans()[0].drawingBlock.revisions[0].date).toBe("01.09.26");
    expect(() => handlers.add_floorplan_revision({ pageId, description: "" })).toThrow(/description is required/);
  });

  it("notes: add in batch at metre positions, update, delete", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const res = handlers.add_floorplan_notes({
      pageId,
      notes: [
        { text: "Automatiktür schließen", xM: 10, yM: 4 },
        { text: "Decke verstärken 1,2 × 0,6 m", xM: 12, yM: 8, widthMm: 40, fontSizeMm: 2.5, boxed: false, color: "#c00" },
        { text: "", xM: 1, yM: 1 },
      ],
    }) as { succeeded: number; failed: number; results: { ok: boolean; result?: { noteId: string }; error?: string }[] };
    expect(res.succeeded).toBe(2);
    expect(res.failed).toBe(1);
    expect(res.results[2].error).toMatch(/text is required/);
    const page = floorplans()[0];
    expect(page.notes).toHaveLength(2);
    expect(page.notes[0].boxed).toBe(true);
    expect(page.notes[1]).toMatchObject({ widthMm: 40, fontSizeMm: 2.5, boxed: false, color: "#cc0000" });
    expect(page.notes[0].positionMm.x).toBeCloseTo(10.16 + 200, 1);

    const noteId = res.results[0].result!.noteId;
    const upd = handlers.update_floorplan_note({ pageId, noteId, text: "Tür schließen", yM: 5 }) as { text: string; xM: number; yM: number };
    expect(upd.text).toBe("Tür schließen");
    expect(upd.xM).toBeCloseTo(10);
    expect(upd.yM).toBeCloseTo(5);
    expect(() => handlers.update_floorplan_note({ pageId, noteId, widthMm: 3 })).toThrow(/widthMm/);

    handlers.delete_floorplan_note({ pageId, noteId });
    expect(floorplans()[0].notes).toHaveLength(1);
    expect(() => handlers.delete_floorplan_note({ pageId, noteId })).toThrow(/No note/);

    const list = handlers.list_floorplans({}) as { pages: Summary[] };
    expect(list.pages[0].notes[0].text).toBe("Decke verstärken 1,2 × 0,6 m");
    expect(list.pages[0].notes[0].xM).toBeCloseTo(12);
  });
});

describe("images and covers", () => {
  it("accepts an https image reference on a group and rejects other schemes", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", imageUrl: "https://img.example/dm6se.png" }) as { groupId: string };
    expect(floorplans()[0].groups[0].imageUrl).toBe("https://img.example/dm6se.png");
    expect(() => handlers.update_floorplan_group({ pageId, groupId: g.groupId, imageUrl: "ftp://nope" })).toThrow(/https URL/);
    handlers.update_floorplan_group({ pageId, groupId: g.groupId, imageUrl: "" });
    expect(floorplans()[0].groups[0].imageUrl).toBeUndefined();
    const list = handlers.list_floorplans({}) as { pages: { groups: { hasUploadedImage: boolean }[] }[] };
    expect(list.pages[0].groups[0].hasUploadedImage).toBe(false);
  });

  it("set_floorplan_masks replaces the covers in paper mm and rejects off-sheet rects", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const res = handlers.set_floorplan_masks({ pageId, masks: [{ xMm: 600, yMm: 300, wMm: 150, hMm: 120 }, { xMm: 10, yMm: 10, wMm: 20, hMm: 20 }] }) as { maskCount: number };
    expect(res.maskCount).toBe(2);
    expect(floorplans()[0].masks).toHaveLength(2);
    expect(floorplans()[0].masks[0]).toMatchObject({ positionMm: { x: 600, y: 300 }, sizeMm: { w: 150, h: 120 } });
    // A1 landscape is 841 × 594 mm
    expect(() => handlers.set_floorplan_masks({ pageId, masks: [{ xMm: 800, yMm: 10, wMm: 100, hMm: 10 }] })).toThrow(/off the sheet/);
    expect(() => handlers.set_floorplan_masks({ pageId, masks: [{ xMm: 0, yMm: 0, wMm: 0, hMm: 10 }] })).toThrow(/positive/);
    handlers.set_floorplan_masks({ pageId, masks: [] });
    expect(floorplans()[0].masks).toHaveLength(0);
    const list = handlers.list_floorplans({}) as { pages: { masks: unknown[] }[] };
    expect(list.pages[0].masks).toEqual([]);
  });
});

describe("library symbol fill", () => {
  it("sets, checks and removes the fill colour", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "Kameras", symbolFill: "#ffcc00" }) as { groupId: string };
    expect(floorplans()[0].groups.find((x) => x.id === g.groupId)?.symbolFill).toBe("#ffcc00");
    expect(() => handlers.update_floorplan_group({ pageId, groupId: g.groupId, symbolFill: "gelb" })).toThrow();
    const r = handlers.update_floorplan_group({ pageId, groupId: g.groupId, symbolFill: "" }) as { symbolFill: string | null };
    expect(r.symbolFill).toBeNull();
  });
});

describe("legend text from the library", () => {
  it("a group bound to a template inherits model, install cable and install note", () => {
    useSchematicStore.setState({
      customTemplates: [{
        id: "tpl-dm6se", deviceType: "speaker", label: "Bose DM6SE", manufacturer: "Bose Professional", modelNumber: "DesignMax DM6SE",
        installCable: "Kabel aus Decke: 2x2,5 mm²", installNotes: "Montage an der Decke; Kabel 5 cm von der Wand.", ports: [],
      }],
    });
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS Gastro", templateId: "tpl-dm6se" }) as { description?: string; installNote: string | null };
    expect(g.description).toBe("Bose Professional DesignMax DM6SE | Kabel aus Decke: 2x2,5 mm²");
    // The mounting note stands at the group's own legend row, not in the notes block.
    expect(g.installNote).toBe("Montage an der Decke; Kabel 5 cm von der Wand.");
    expect(floorplans()[0].groups[0].installNote).toBe("Montage an der Decke; Kabel 5 cm von der Wand.");
    expect(floorplans()[0].legend.notes ?? []).toEqual([]);
    expect(floorplans()[0].groups[0].imageCaption).toBe("DesignMax DM6SE");
    // A second group of the same model carries it on its own row; explicit values win.
    const g2 = handlers.add_floorplan_group({ pageId, label: "LS Bar", templateId: "tpl-dm6se", description: "own text", installNote: "Nur an der Bar" }) as { groupId: string; description?: string; installNote: string | null };
    expect(g2.description).toBe("own text");
    expect(g2.installNote).toBe("Nur an der Bar");
    const g3 = handlers.update_floorplan_group({ pageId, groupId: g2.groupId, installNote: "" }) as { installNote: string | null };
    expect(g3.installNote).toBeNull();
    useSchematicStore.setState({ customTemplates: [] });
  });
});

describe("groups from a library model", () => {
  it("inherits symbol, legend line and install note from the template", () => {
    useSchematicStore.setState({
      customTemplates: [{
        id: "tpl-dm6se", deviceType: "speaker", label: "Bose DM6SE", manufacturer: "Bose", modelNumber: "DM6SE", ports: [],
        installCable: "Kabel aus Decke: 2x2,5 mm²", installNotes: "Montage an der Decke.",
        planSymbol: { shape: "circle", color: "#e11d1d", glyph: "L" },
      }],
    });
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS Gastro", templateId: "tpl-dm6se" }) as { shape: string; color: string; description: string; installNote: string | null };
    expect(g.shape).toBe("circle");
    expect(g.color).toBe("#e11d1d");
    expect(g.description).toBe("Bose DM6SE | Kabel aus Decke: 2x2,5 mm²");
    expect(g.installNote).toBe("Montage an der Decke.");
    const page = floorplans()[0];
    expect(page.groups[0].glyph).toBe("L");
    expect(page.groups[0].installNote).toBe("Montage an der Decke.");
    // Explicit choices still win
    const g2 = handlers.add_floorplan_group({ pageId, label: "Other", templateId: "tpl-dm6se", shape: "diamond", glyph: "X" }) as { shape: string };
    expect(g2.shape).toBe("diamond");
    expect(floorplans()[0].groups[1].glyph).toBe("X");
    useSchematicStore.setState({ customTemplates: [] });
  });

  it("starts a group drawn to scale when the model has a top view (Audac CENA506)", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    handlers.add_floorplan_group({ pageId, label: "Decke", templateId: "face-audac-cena506-0000-4000-8000-000000000002" });
    expect(floorplans()[0].groups[0]).toMatchObject({ trueSize: true, footprint: "height", shape: "circle" });
    // …with Audac's own drawing of it.
    expect(floorplans()[0].groups[0].symbolView?.w).toBeCloseTo(179.4);
    // The caller can still turn it off.
    handlers.add_floorplan_group({ pageId, label: "Klein", templateId: "face-audac-cena506-0000-4000-8000-000000000002", trueSize: false });
    expect(floorplans()[0].groups[1].trueSize).toBeFalsy();
  });
});

describe("loudspeaker plans: lines and label placement", () => {
  it("numbers per amplifier line on a loudspeaker plan and applies the preset", () => {
    const res = handlers.create_floorplan({ label: "EG", kind: "loudspeaker" }) as Summary & { kind?: string; labelTemplate: string };
    // A plan keeps no kind (SPEC-plan-gewerke.md); the preset wrote its headings instead.
    expect(res.kind).toBeUndefined();
    expect(res.labelTemplate).toBe("{{line}}.{{n}}");
    expect(res.legend.title).toBe(floorplanKindPreset("loudspeaker").legendTitle);
    // The drawing block's labels are written into the page when it is created, so they do
    // carry the language of the moment.
    expect(res.drawingBlock.revisionHeaders).toHaveLength(5);
    expect(res.drawingBlock.fields[0].label.length).toBeGreaterThan(0);
    const g = handlers.add_floorplan_group({ pageId: res.pageId, label: "LS" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({
      pageId: res.pageId,
      symbols: [
        { deviceId: "device-1", groupId: g.groupId, lineNo: "4", xM: 1, yM: 1 },
        { deviceId: "device-1", groupId: g.groupId, lineNo: "4", xM: 2, yM: 1, labelPosition: "w", labelRotationDeg: 90 },
        { deviceId: "device-1", groupId: g.groupId, lineNo: "SB", xM: 3, yM: 1 },
        { deviceId: "device-1", groupId: g.groupId, lineNo: "4", xM: 4, yM: 1 },
      ],
    }) as { results: { result: { label: string; lineNo?: string; seq?: number } }[] };
    expect(placed.results.map((r) => r.result.label)).toEqual(["4.1", "4.2", "SB.1", "4.3"]);
    const page = floorplans()[0];
    expect(page.symbols[1].labelAlign).toBe("end");
    expect(page.symbols[1].labelOffsetMm!.x).toBeLessThan(0);
    expect(page.symbols[1].labelRotationDeg).toBe(90);

    // Moving a speaker to another line rebuilds its label; explicit labels still win.
    const upd = handlers.update_floorplan_symbol({ pageId: res.pageId, symbolId: page.symbols[3].id, lineNo: "5" }) as { label: string; lineNo?: string; seq?: number };
    expect(upd.label).toBe("5.3"); // seq kept until renumbered
    expect(() => handlers.place_floorplan_symbols({ pageId: res.pageId, symbols: [{ deviceId: "device-1", groupId: g.groupId, xM: 1, yM: 2, labelPosition: "up" }] })).not.toThrow();
    const bad = handlers.place_floorplan_symbols({ pageId: res.pageId, symbols: [{ deviceId: "device-1", groupId: g.groupId, xM: 1, yM: 2, labelPosition: "up" }] }) as { failed: number; results: { error?: string }[] };
    expect(bad.failed).toBe(1);
    expect(bad.results[0].error).toMatch(/labelPosition/);
  });

  it("update_floorplan applies a heading preset and sets the template", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    handlers.add_floorplan_group({ pageId, label: "LS" });
    const res = handlers.update_floorplan({ pageId, kind: "loudspeaker", labelTemplate: "L{{line}}-{{n}}" }) as Summary & { labelTemplate: string; groups: { numbering: string }[] };
    expect(res.labelTemplate).toBe("L{{line}}-{{n}}");
    expect(res.legend.title).toBe(floorplanKindPreset("loudspeaker").legendTitle);
    // The loudspeaker preset makes the groups already on the plan number per line.
    expect(res.groups[0].numbering).toBe("line");
    const wifi = handlers.update_floorplan({ pageId, kind: "wifi" }) as Summary;
    expect(wifi.legend.title).toBe(floorplanKindPreset("wifi").legendTitle);
    expect(floorplans()[0].heatmap?.visible).toBe(true);
    expect(() => handlers.update_floorplan({ pageId, kind: "wiring" })).toThrow(/kind must be/);
  });
});

describe("amplifier lines & load (Ship 11)", () => {
  const DM6 = { impedanceOhm: 8, rmsPowerW: 100, tapsW: [80, 40, 20, 10, 5, 2.5], profile: "FR" as const };
  const PSX = { channels: 4, ratedW: { ohm2: 1500, ohm4: 1200, ohm8: 1300, v70: 2100, v100: 2200 }, totalRatedW: 4800, maxBurstPerChannelW: 2200, maxBurstTotalW: 6000, maxAvgTotalW: 840, peakVoltageV: 139, peakCurrentA: 45, minImpedanceOhm: 2 };
  type Port = { id: string; label: string; direction: "input" | "output"; signalType: string };
  const spk = (id: string): SchematicNode => ({
    id, type: "device", position: { x: 0, y: 0 },
    data: {
      label: `LS ${id}`, deviceType: "speaker", speakerLoad: DM6,
      ports: [{ id: `${id}-in`, label: "Speaker In", direction: "input", signalType: "speaker-level" }, { id: `${id}-loop`, label: "Speaker Loop Out", direction: "output", signalType: "speaker-level" }] as Port[],
    } as unknown as DeviceData,
  } as SchematicNode);
  const ampNode: SchematicNode = {
    id: "amp-1", type: "device", position: { x: 0, y: 0 },
    data: { label: "PSX4804D", deviceType: "amplifier", ampLoad: PSX, ports: [1, 2, 3, 4].map((i) => ({ id: `amp-out${i}`, label: `Speaker Out ${i}`, direction: "output", signalType: "speaker-level" })) as Port[] } as unknown as DeviceData,
  } as SchematicNode;
  const wire = (id: string, s: string, sh: string, t: string, th: string) => ({ id, source: s, sourceHandle: sh, target: t, targetHandle: th, data: { signalType: "speaker-level" } });

  type LineRow = { lineNo: string; ampDeviceId?: string; ampPortLabel?: string; channel?: string; mode?: string; placedCount: number; wiredCount: number; load?: { requestedW: number; impedanceOhm?: number; status: string; headroomDb?: number; limitedBy?: string }; amplifierHasLoadData: boolean };
  type LinesResult = { lines: LineRow[]; amplifiers: { deviceId: string; status: string; totalRequestedW: number; channels: { channel: string; speakerCount: number; status: string }[] }[] };

  beforeEach(() => {
    useSchematicStore.setState({
      nodes: [ampNode, spk("s1"), spk("s2"), spk("s3"), spk("s4"), plainDevice("plain-1")],
      edges: [wire("e1", "amp-1", "amp-out1", "s1", "s1-in"), wire("e2", "s1", "s1-loop", "s2", "s2-in"), wire("e3", "amp-1", "amp-out3", "s3", "s3-in")] as unknown as typeof useSchematicStore extends never ? never : ReturnType<typeof useSchematicStore.getState>["edges"],
      pages: [],
    });
  });

  it("a speaker dropped on a loudspeaker plan lands on its amplifier channel's line automatically", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", numbering: "line" }) as { groupId: string };
    const res = handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId: g.groupId, deviceId: "s3", xM: 1, yM: 1 }, // CH3 → line 1 (first wired channel used)
      { groupId: g.groupId, deviceId: "s1", xM: 2, yM: 1 }, // CH1 → line 2
      { groupId: g.groupId, deviceId: "s2", xM: 3, yM: 1 }, // CH1 → line 2 again
      { groupId: g.groupId, deviceId: "s4", xM: 4, yM: 1 }, // unwired → no line
    ] }) as { results: { result?: { label?: string; lineNo?: string } }[] };
    expect(res.results.map((r) => r.result?.label)).toEqual(["1.1", "2.1", "2.2", "1"]);
    const page = floorplans()[0];
    expect(page.lines?.map((l) => [l.lineNo, l.ampPortId, l.mode])).toEqual([["1", "amp-out3", "lo-z"], ["2", "amp-out1", "lo-z"]]);
    const list = handlers.list_floorplans({}) as { pages: (Summary & { lines: { lineNo: string; ampDeviceId?: string }[] })[] };
    expect(list.pages[0].lines).toHaveLength(2);
    expect(list.pages[0].lines[0].ampDeviceId).toBe("amp-1");
  });

  it("list_floorplan_lines reports channel, counts and the load verdict; sync binds the rest", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", numbering: "line" }) as { groupId: string };
    // Place with an explicit line so nothing is bound yet, then sync.
    handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId: g.groupId, deviceId: "s1", xM: 1, yM: 1, lineNo: "7" }, { groupId: g.groupId, deviceId: "s2", xM: 2, yM: 1, lineNo: "7" }] });
    const before = handlers.list_floorplan_lines({ pageId }) as LinesResult;
    expect(before.lines).toEqual([expect.objectContaining({ lineNo: "7", placedCount: 2, wiredCount: 0, load: undefined })]);
    expect(before.amplifiers[0].channels.map((c) => c.speakerCount)).toEqual([2, 0, 1, 0]);

    const sync = handlers.sync_floorplan_lines({ pageId }) as { addedLineNos: string[]; relabeledCount: number; lines: LineRow[] };
    expect(sync.addedLineNos).toEqual(["1", "2"]); // CH1, CH3
    expect(sync.relabeledCount).toBe(2);
    const after = handlers.list_floorplan_lines({ pageId }) as LinesResult;
    const l1 = after.lines.find((l) => l.lineNo === "1")!;
    expect(l1.ampPortLabel).toBe("Speaker Out 1");
    expect(l1.channel).toBe("CH 1");
    expect(l1.placedCount).toBe(2);
    expect(l1.wiredCount).toBe(2);
    expect(l1.load).toMatchObject({ requestedW: 400, impedanceOhm: 4, status: "ok" });
    expect(l1.amplifierHasLoadData).toBe(true);
    expect(after.lines.find((l) => l.lineNo === "7")).toBeUndefined(); // emptied line vanishes (it was only implied)
    expect(floorplans()[0].symbols.map((s) => s.label).sort()).toEqual(["1.1", "1.2"]);
  });

  it("update_floorplan_line wires, sets mode/tap/name, renames, and validates", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", numbering: "line" }) as { groupId: string };
    handlers.place_floorplan_symbols({ pageId, symbols: [{ deviceId: "plain-1", groupId: g.groupId, xM: 1, yM: 1, lineNo: "4" }] });
    const wired = handlers.update_floorplan_line({ pageId, lineNo: "4", ampDeviceId: "amp-1", ampPort: "Speaker Out 3", name: "Terrasse" }) as LineRow & { name?: string };
    expect(wired).toMatchObject({ lineNo: "4", ampDeviceId: "amp-1", ampPortLabel: "Speaker Out 3", name: "Terrasse", wiredCount: 1 });
    expect(wired.load?.status).toBe("ok");

    const hiZ = handlers.update_floorplan_line({ pageId, lineNo: "4", mode: "100v", tapW: 20 }) as LineRow & { tapW?: number };
    expect(hiZ.mode).toBe("100v");
    expect(hiZ.tapW).toBe(20);
    expect(hiZ.load?.requestedW).toBe(20);

    const renamed = handlers.update_floorplan_line({ pageId, lineNo: "4", newLineNo: "SB" }) as LineRow;
    expect(renamed.lineNo).toBe("SB");
    expect(floorplans()[0].symbols[0].label).toBe("SB.1");

    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "9", name: "x" })).toThrow(/No line "9"/);
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "SB", ampDeviceId: "amp-1", ampPort: "Speaker Out 9" })).toThrow(/No speaker-level output/);
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "SB", ampDeviceId: "s1", ampPort: "Speaker Loop Out" })).not.toThrow(); // a speaker's loop-out is speaker-level too — allowed, the planner's call
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "SB", mode: "hi-z" })).toThrow(/mode must be/);
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "SB", tapW: -5 })).toThrow(/tapW/);
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "SB" })).toThrow(/Nothing to update/);

    const unwired = handlers.update_floorplan_line({ pageId, lineNo: "SB", ampDeviceId: null, ampPort: null }) as LineRow;
    expect(unwired.ampDeviceId).toBeUndefined();
    expect(unwired.load).toBeUndefined();
  });

  it("a channel cannot feed two lines", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", numbering: "line" }) as { groupId: string };
    handlers.place_floorplan_symbols({ pageId, symbols: [{ deviceId: "plain-1", groupId: g.groupId, xM: 1, yM: 1, lineNo: "1" }, { deviceId: "plain-1", groupId: g.groupId, xM: 2, yM: 1, lineNo: "2" }] });
    handlers.update_floorplan_line({ pageId, lineNo: "1", ampDeviceId: "amp-1", ampPort: "amp-out1" });
    expect(() => handlers.update_floorplan_line({ pageId, lineNo: "2", ampDeviceId: "amp-1", ampPort: "amp-out1" })).toThrow(/already feeds line "1"/);
  });

  it("speaker_load_report judges every amplifier on the schematic, with or without a plan", () => {
    const report = handlers.speaker_load_report({}) as { amplifierCount: number; amplifiers: { label: string; hasLoadData: boolean; status: string; totalRequestedW: number; channels: { channel: string; speakerCount: number; requestedW: number; status: string; limitedBy?: string }[] }[] };
    expect(report.amplifierCount).toBe(1);
    const a = report.amplifiers[0];
    expect(a.label).toBe("PSX4804D");
    expect(a.hasLoadData).toBe(true);
    expect(a.totalRequestedW).toBe(600); // 2 × DM6 on CH1 + 1 × DM6 on CH3, each 2 × 100 W
    expect(a.channels.map((c) => c.channel)).toEqual(["CH 1", "CH 2", "CH 3", "CH 4"]);
    expect(a.channels.map((c) => c.status)).toEqual(["ok", "empty", "ok", "empty"]);

    // A plan's line mode is honored when its pageId is passed.
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    handlers.sync_floorplan_lines({ pageId });
    handlers.update_floorplan_line({ pageId, lineNo: "1", mode: "70v" });
    const withPlan = handlers.speaker_load_report({ pageId }) as typeof report & { pageId: string };
    expect(withPlan.pageId).toBe(pageId);
    expect(withPlan.amplifiers[0].channels[0].requestedW).toBe(160); // 2 × 80 W tap
    expect(() => handlers.speaker_load_report({ pageId: "floorplan-999" })).toThrow(/No floorplan page/);
  });

  it("rewiring a speaker on the schematic moves its symbol to the new channel's line at once", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", numbering: "line" }) as { groupId: string };
    handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId: g.groupId, deviceId: "s1", xM: 1, yM: 1 }, // CH1 → line 1
      { groupId: g.groupId, deviceId: "s2", xM: 2, yM: 1 }, // CH1 → 1.2
      { groupId: g.groupId, deviceId: "s3", xM: 3, yM: 1 }, // CH3 → line 2
    ] });
    expect(floorplans()[0].symbols.map((s) => s.label)).toEqual(["1.1", "1.2", "2.1"]);
    const undoBefore = useSchematicStore.getState().undoSize;

    // Move s2 from CH1 onto CH3 by editing the connection — the plan follows without a sync call.
    const edges = useSchematicStore.getState().edges;
    useSchematicStore.setState({ edges: edges.map((e) => (e.id === "e2" ? { ...e, source: "amp-1", sourceHandle: "amp-out3" } : e)) });
    const labels = Object.fromEntries(floorplans()[0].symbols.map((s) => [s.deviceNodeId, s.label]));
    expect(labels).toEqual({ s1: "1.1", s3: "2.1", s2: "2.2" });
    expect(useSchematicStore.getState().undoSize).toBe(undoBefore); // no extra undo step

    // Rewire s2 onto the unused CH2: a new line appears for it.
    useSchematicStore.setState({ edges: useSchematicStore.getState().edges.map((e) => (e.id === "e2" ? { ...e, sourceHandle: "amp-out2" } : e)) });
    const page = floorplans()[0];
    expect(page.symbols.find((s) => s.deviceNodeId === "s2")?.label).toBe("3.1");
    expect(page.lines?.find((l) => l.lineNo === "3")).toMatchObject({ ampPortId: "amp-out2" });

    // A node drag changes nothing.
    const nodes = useSchematicStore.getState().nodes;
    useSchematicStore.setState({ nodes: nodes.map((n) => ({ ...n, position: { x: 50, y: 50 } })) as typeof nodes });
    expect(floorplans()[0]).toBe(page);
  });

  it("sync_floorplan_lines complains when the schematic has no amplifier", () => {
    useSchematicStore.setState({ nodes: [spk("s1")], edges: [] });
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    expect(() => handlers.sync_floorplan_lines({ pageId })).toThrow(/No amplifier on the schematic/);
  });

  it("set_floorplan_legend toggles the line table and its heading", () => {
    const { pageId } = handlers.create_floorplan({ kind: "loudspeaker" }) as Summary;
    const legend = handlers.set_floorplan_legend({ pageId, showLines: false, linesTitle: "LINIEN" }) as { showLines?: boolean; linesTitle?: string };
    expect(legend.showLines).toBe(false);
    expect(legend.linesTitle).toBe("LINIEN");
  });
});

describe("set_floorplan_coverage / remove_floorplan_coverage", () => {
  type Cov = {
    coverageId: string; shape: string; rangeM: number; rangeFrom: "optics" | "typed"; apertureDeg?: number; widthM?: number;
    optics?: { megapixels: number; dori: string; aspectRatio?: number };
    rotationDeg: number; symbolId?: string; groupId?: string; label?: string; hidden: boolean;
  };
  const camera = (id: string): SchematicNode => ({
    id, type: "device", position: { x: 0, y: 0 },
    data: { label: `Cam ${id}`, deviceType: "ptz-camera", ports: [] } as DeviceData,
  } as SchematicNode);

  /** A plan with one camera symbol and one plain symbol. */
  function plan() {
    useSchematicStore.setState({ nodes: [camera("cam-1"), device("device-1")], edges: [], pages: [] });
    const { pageId } = handlers.create_floorplan({ label: "Kapelle" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kamera" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId, xM: 5, yM: 5, deviceId: "cam-1" },
      { groupId, xM: 8, yM: 5, deviceId: "device-1" },
    ] }) as { results: { result: { symbolId: string } }[] };
    return { pageId, groupId, camId: placed.results[0].result.symbolId, otherId: placed.results[1].result.symbolId };
  }
  const listed = (pageId: string) =>
    (handlers.list_floorplans({}) as { pages: { pageId: string; coverages: Cov[] }[] }).pages.find((p) => p.pageId === pageId)!.coverages;

  it("keeps a detector's shape, angle and reach as its model states them", () => {
    // Ajax MotionProtect: 12 m / 88.5°, no zoom and no setting.
    const pir: SchematicNode = { id: "pir-1", type: "device", position: { x: 0, y: 0 },
      data: { label: "BM 1", deviceType: "motion-detector", templateId: "c0a80101-0ba2-4000-8000-000000000110", ports: [] } as DeviceData } as SchematicNode;
    useSchematicStore.setState({ nodes: [pir, device("device-1")], edges: [], pages: [] });
    const { pageId } = handlers.create_floorplan({ label: "Flur" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Melder" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId, xM: 5, yM: 5, deviceId: "pir-1" }, { groupId, xM: 8, yM: 5, deviceId: "device-1" }] }) as { results: { result: { symbolId: string } }[] };
    const pirId = placed.results[0].result.symbolId;
    const area = handlers.set_floorplan_coverage({ pageId, symbolId: pirId }) as Cov;
    expect(area).toMatchObject({ shape: "sector", apertureDeg: 88.5, rangeM: 12 });
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: pirId, apertureDeg: 60 })).toThrow(/fixed by its device/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: pirId, shape: "circle" })).toThrow(/fixed by its device/);
    // The reach is the maker's too — a wall in the way cuts the drawing, not the figure.
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: pirId, rangeM: 8 })).toThrow(/fixed by its device \(sector, 88.5°, 12 m\)/);
    // Saying what it has is no change; direction and colour stay the plan's.
    expect(handlers.set_floorplan_coverage({ pageId, symbolId: pirId, rangeM: 12, apertureDeg: 88.5, color: "#ff0000" })).toMatchObject({ rangeM: 12, apertureDeg: 88.5 });
    // A device without such figures keeps every freedom.
    handlers.set_floorplan_coverage({ pageId, symbolId: placed.results[1].result.symbolId });
    expect(handlers.set_floorplan_coverage({ pageId, symbolId: placed.results[1].result.symbolId, apertureDeg: 60 })).toMatchObject({ apertureDeg: 60 });
  });

  it("keeps a fixed lens's angle and sensor, but lets the purpose change", () => {
    // Ajax TurretCam 5 MP / 2.8 mm: 100–110° horizontal, 2880 × 1620 px.
    const cam: SchematicNode = { id: "cam-fix", type: "device", position: { x: 0, y: 0 },
      data: { label: "K 1", deviceType: "ip-camera", templateId: "c0a80101-0ba2-4000-8000-000000000180", ports: [] } as DeviceData } as SchematicNode;
    useSchematicStore.setState({ nodes: [cam], edges: [], pages: [] });
    const { pageId } = handlers.create_floorplan({ label: "Hof" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kameras" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId, xM: 5, yM: 5, deviceId: "cam-fix" }] }) as { results: { result: { symbolId: string } }[] };
    const camId = placed.results[0].result.symbolId;
    expect(handlers.set_floorplan_coverage({ pageId, symbolId: camId })).toMatchObject({ shape: "sector", apertureDeg: 105, rangeFrom: "optics" });
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 60 })).toThrow(/fixed lens/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, optics: { megapixels: 8 } })).toThrow(/fixed lens/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, rangeM: 20 })).toThrow(/fixed lens/);
    expect(handlers.set_floorplan_coverage({ pageId, symbolId: camId, optics: { megapixels: 4.67, dori: "identify" } })).toMatchObject({ apertureDeg: 105 });
  });

  it("gives a camera symbol its area: a lens whose reach follows from angle and megapixels", () => {
    const { pageId, camId, groupId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 72.8, optics: { megapixels: 8 } }) as Cov;
    expect(c.symbolId).toBe(camId);
    expect(c.groupId).toBe(groupId);
    expect(c.shape).toBe("sector");
    expect(c.apertureDeg).toBe(72.8);
    expect(c.optics).toMatchObject({ megapixels: 8, dori: "recognise" });
    expect(c.rangeFrom).toBe("optics");
    // 8 MP at 16:9 is about 3771 px wide; 125 px/m across 72.8° reaches about 20 m.
    expect(c.rangeM).toBeGreaterThan(19);
    expect(c.rangeM).toBeLessThan(22);
    expect(listed(pageId)).toHaveLength(1);
  });

  it("updates the area of a symbol instead of adding a second one", () => {
    const { pageId, camId } = plan();
    const first = handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 72.8 }) as Cov;
    const second = handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 20, rotationDeg: 15 }) as Cov;
    expect(second.coverageId).toBe(first.coverageId);
    expect(second.apertureDeg).toBe(20);
    expect(second.rotationDeg).toBe(15);
    expect(listed(pageId)).toHaveLength(1);
  });

  it("a typed reach replaces the lens, and says so", () => {
    const { pageId, camId } = plan();
    const lens = handlers.set_floorplan_coverage({ pageId, symbolId: camId }) as Cov;
    expect(lens.rangeFrom).toBe("optics");
    const typed = handlers.set_floorplan_coverage({ pageId, coverageId: lens.coverageId, rangeM: 12 }) as Cov;
    expect(typed.rangeFrom).toBe("typed");
    expect(typed.rangeM).toBe(12);
    expect(typed.optics).toBeUndefined();
    // And back: optics switch the reach to computed again.
    const back = handlers.set_floorplan_coverage({ pageId, coverageId: lens.coverageId, optics: { megapixels: 4, dori: "identify" } }) as Cov;
    expect(back.rangeFrom).toBe("optics");
    expect(back.optics).toMatchObject({ megapixels: 4, dori: "identify" });
    expect(() => handlers.set_floorplan_coverage({ pageId, coverageId: lens.coverageId, rangeM: 10, optics: { megapixels: 4 } })).toThrow(/rangeM or optics/);
  });

  it("a device that is no camera gets a wedge with a reach in metres", () => {
    const { pageId, otherId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: otherId, apertureDeg: 90, rangeM: 12 }) as Cov;
    expect(c.rangeFrom).toBe("typed");
    expect(c.optics).toBeUndefined();
    expect(c.rangeM).toBe(12);
  });

  it("places a free-standing area by metres and moves it", () => {
    const { pageId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, xM: 3, yM: 4, shape: "rect", rangeM: 10, widthM: 2.5, label: "Zufahrt" }) as Cov & { xM: number; yM: number };
    expect(c.symbolId).toBeUndefined();
    expect(c.shape).toBe("rect");
    expect(c.widthM).toBe(2.5);
    expect(c.label).toBe("Zufahrt");
    expect(c.xM).toBeCloseTo(3, 2);
    expect(c.yM).toBeCloseTo(4, 2);
    const moved = handlers.set_floorplan_coverage({ pageId, coverageId: c.coverageId, xM: 6 }) as Cov & { xM: number; yM: number };
    expect(moved.xM).toBeCloseTo(6, 2);
    expect(moved.yM).toBeCloseTo(4, 2);
  });

  it("rejects what it cannot draw", () => {
    const { pageId, camId } = plan();
    expect(() => handlers.set_floorplan_coverage({ pageId })).toThrow(/symbolId|xM/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: "nope" })).toThrow(/No symbol/);
    expect(() => handlers.set_floorplan_coverage({ pageId, coverageId: "nope", rangeM: 3 })).toThrow(/No coverage/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 0 })).toThrow(/apertureDeg/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 400 })).toThrow(/apertureDeg/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, rangeM: 0 })).toThrow(/rangeM/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, shape: "blob" })).toThrow(/shape/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, optics: { megapixels: 0 } })).toThrow(/megapixels/);
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, optics: { megapixels: 4, dori: "see" } })).toThrow(/dori/);
    // An anchored area sits on its device; it has no position of its own.
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, xM: 1, yM: 1 })).toThrow(/follows its symbol/);
    expect(listed(pageId)).toHaveLength(0);
  });

  it("asks which one when a symbol carries two areas", () => {
    const { pageId, camId } = plan();
    const first = handlers.set_floorplan_coverage({ pageId, symbolId: camId }) as Cov;
    useSchematicStore.getState().addFloorplanCoverage(pageId, { shape: "sector", positionMm: { x: 0, y: 0 }, rangeM: 5, symbolId: camId });
    expect(() => handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 30 })).toThrow(/coverageId/);
    expect((handlers.set_floorplan_coverage({ pageId, coverageId: first.coverageId, apertureDeg: 30 }) as Cov).apertureDeg).toBe(30);
  });

  it("clears a caption with null, hides and removes an area", () => {
    const { pageId, camId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: camId, label: "Altar", hidden: true }) as Cov;
    expect(c.label).toBe("Altar");
    expect(c.hidden).toBe(true);
    const cleared = handlers.set_floorplan_coverage({ pageId, coverageId: c.coverageId, label: null, hidden: false }) as Cov;
    expect(cleared.label).not.toBe("Altar");
    expect(cleared.hidden).toBe(false);
    expect(handlers.remove_floorplan_coverage({ pageId, coverageId: c.coverageId })).toEqual({ removed: c.coverageId });
    expect(listed(pageId)).toHaveLength(0);
    expect(() => handlers.remove_floorplan_coverage({ pageId, coverageId: c.coverageId })).toThrow(/No coverage/);
  });
});

describe("list_floorplans reports displays", () => {
  it("names each display with its size and the symbol it hangs on", async () => {
    const { defaultDisplayFor } = await import("../projection");
    const { pageId } = handlers.create_floorplan({ label: "Besprechung" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Display", shape: "display" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId, deviceId: "device-1", xM: 4, yM: 2 }] }) as { results: { result: { symbolId: string } }[] };
    const symbolId = placed.results[0].result.symbolId;
    const symbol = floorplans()[0].symbols.find((s) => s.id === symbolId)!;
    useSchematicStore.getState().addFloorplanProjection(pageId, { ...defaultDisplayFor(symbol, 75), screenBottomM: 1.1 });

    const page = (handlers.list_floorplans({}) as { pages: { displays: { symbolId: string; diagonalIn: number; widthM: number; heightM: number; lowerEdgeM?: number; hasAudienceArea: boolean }[] }[] }).pages[0];
    expect(page.displays).toEqual([expect.objectContaining({ symbolId, diagonalIn: 75, widthM: 1.66, heightM: 0.93, lowerEdgeM: 1.1, hasAudienceArea: false })]);
  });
});

describe("set_floorplan_display / remove_floorplan_display", () => {
  type Disp = {
    symbolId: string; diagonalIn: number; widthM: number; heightM: number; aspect: string; lowerEdgeM?: number; pixelsV?: number; model?: string;
    hasAudienceArea: boolean;
    viewing: { task: string; farthestM: number | null; closestM: number | null; audience: { nearestM: number; farthestM: number } | null; issues: { kind: string }[]; requiredHeightM?: number };
  };
  function plan() {
    const { pageId } = handlers.create_floorplan({ label: "Besprechung" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Display", shape: "display" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId, deviceId: "device-1", xM: 6, yM: 2 }] }) as { results: { result: { symbolId: string } }[] };
    return { pageId, symbolId: placed.results[0].result.symbolId };
  }
  const displays = (pageId: string) =>
    (handlers.list_floorplans({}) as { pages: { pageId: string; displays: { symbolId: string; diagonalIn: number }[] }[] }).pages.find((p) => p.pageId === pageId)!.displays;

  it("gives a symbol its display size and reports the viewing distances", () => {
    const { pageId, symbolId } = plan();
    const d = handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 75, lowerEdgeM: 1.1, model: "QM75C" }) as Disp;
    expect(d).toMatchObject({ symbolId, diagonalIn: 75, widthM: 1.66, heightM: 0.93, aspect: "16:9", lowerEdgeM: 1.1, model: "QM75C", hasAudienceArea: false });
    // 3 % characters: six picture heights.
    expect(d.viewing.task).toBe("bdm");
    expect(d.viewing.farthestM).toBeCloseTo(5.6, 1);
    expect(d.viewing.closestM).toBeCloseTo((0.934 + 1.1 - 1.2) * 1.732, 1);
    expect(d.viewing.audience).toBeNull();
    expect(displays(pageId)).toHaveLength(1);
  });

  it("changes only what is passed, and does not add a second display", () => {
    const { pageId, symbolId } = plan();
    handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 75, lowerEdgeM: 1.1 });
    const d = handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 98 }) as Disp;
    expect(d.diagonalIn).toBe(98);
    expect(d.lowerEdgeM).toBe(1.1);
    expect(displays(pageId)).toHaveLength(1);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId })).toThrow(/Nothing to update/);
  });

  it("takes a video wall by width and height", () => {
    const { pageId, symbolId } = plan();
    const d = handlers.set_floorplan_display({ pageId, symbolId, widthM: 4.8, heightM: 1.35, aspect: "32:9" }) as Disp;
    expect(d.widthM).toBeCloseTo(4.8, 2);
    expect(d.heightM).toBeCloseTo(1.35, 2);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, widthM: 2 })).toThrow(/widthM and heightM/);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55, widthM: 2, heightM: 1 })).toThrow(/diagonalIn or/);
  });

  it("detail work needs the resolution", () => {
    const { pageId, symbolId } = plan();
    const without = handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 75, task: "adm" }) as Disp;
    expect(without.viewing.farthestM).toBeNull();
    const withPx = handlers.set_floorplan_display({ pageId, symbolId, pixelsV: 2160 }) as Disp;
    expect(withPx.viewing.farthestM).toBeCloseTo((0.934 * 3438) / 2160, 1);
    expect(withPx.pixelsV).toBe(2160);
  });

  it("places the audience area in front of the display and says what does not fit", () => {
    const { pageId, symbolId } = plan();
    const fits = handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 75, audience: { nearM: 2, depthM: 3, widthM: 3 } }) as Disp;
    expect(fits.hasAudienceArea).toBe(true);
    expect(fits.viewing.audience!.nearestM).toBeCloseTo(2, 2);
    expect(fits.viewing.issues).toEqual([]);

    const far = handlers.set_floorplan_display({ pageId, symbolId, audience: { nearM: 2, depthM: 8, widthM: 3 } }) as Disp;
    expect(far.viewing.issues.map((i) => i.kind)).toContain("too-far");
    expect(far.viewing.requiredHeightM).toBeGreaterThan(0.934);

    const none = handlers.set_floorplan_display({ pageId, symbolId, audience: null }) as Disp;
    expect(none.hasAudienceArea).toBe(false);
    expect(none.viewing.audience).toBeNull();
  });

  it("the audience area lies where the display faces", () => {
    const { pageId, symbolId } = plan();
    handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 75, audience: { nearM: 2, depthM: 2, widthM: 2 } });
    const page = floorplans()[0];
    const symbol = page.symbols.find((s) => s.id === symbolId)!;
    const audience = page.projections!.find((p) => p.symbolId === symbolId)!.audience!;
    // An unturned display faces down the sheet: 3 m to the middle of the area at 1:50 is 60 mm.
    expect(audience.centerMm.x).toBeCloseTo(symbol.positionMm.x, 6);
    expect(audience.centerMm.y).toBeCloseTo(symbol.positionMm.y + 60, 6);
    expect(audience.rotationDeg).toBe(90);
  });

  it("rejects what it cannot draw", () => {
    const { pageId, symbolId } = plan();
    expect(() => handlers.set_floorplan_display({ pageId, symbolId: "nope", diagonalIn: 55 })).toThrow(/No symbol/);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 5 })).toThrow(/diagonalIn/);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55, aspect: "wide" })).toThrow(/aspect/);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55, task: "watch" })).toThrow(/task/);
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55, audience: { nearM: 2, depthM: 0, widthM: 2 } })).toThrow(/audience/);
    expect(displays(pageId)).toHaveLength(0);
  });

  it("refuses a symbol that carries a projector's projection", async () => {
    const { defaultProjectionFor } = await import("../projection");
    const { pageId, symbolId } = plan();
    const symbol = floorplans()[0].symbols.find((s) => s.id === symbolId)!;
    useSchematicStore.getState().addFloorplanProjection(pageId, defaultProjectionFor(symbol, { throwMin: 1.5, throwMax: 2 }, 50));
    expect(() => handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55 })).toThrow(/projector/);
  });

  it("removes the display size; the symbol stays", () => {
    const { pageId, symbolId } = plan();
    handlers.set_floorplan_display({ pageId, symbolId, diagonalIn: 55 });
    expect(handlers.remove_floorplan_display({ pageId, symbolId })).toEqual({ removed: symbolId });
    expect(displays(pageId)).toHaveLength(0);
    expect(floorplans()[0].symbols.some((s) => s.id === symbolId)).toBe(true);
    expect(() => handlers.remove_floorplan_display({ pageId, symbolId })).toThrow(/no display/);
  });
});

describe("symbol groups in true size", () => {
  type Group = { groupId: string; trueSize: boolean; footprint: string; symbolsWithoutSize?: string[] };
  const groups = () => (handlers.list_floorplans({}) as { pages: { groups: Group[] }[] }).pages[0].groups;

  it("switches a group to true size and names the symbols that cannot follow", () => {
    const sized: SchematicNode = {
      id: "amp-1", type: "device", position: { x: 0, y: 0 },
      data: { label: "Amp", deviceType: "amplifier", ports: [], widthMm: 483, heightMm: 88, depthMm: 400 } as DeviceData,
    } as SchematicNode;
    useSchematicStore.setState({ nodes: [sized, device("device-1")], edges: [], pages: [] });
    const { pageId } = handlers.create_floorplan({ label: "Technik" }) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Verstärker", shape: "square", trueSize: true }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId, xM: 2, yM: 2, deviceId: "amp-1" },
      { groupId, xM: 4, yM: 2, deviceId: "device-1" },
      { groupId, deviceId: "device-1", xM: 6, yM: 2 },
    ] }) as { results: { result: { symbolId: string } }[] };
    const [, noSize, noDevice] = placed.results.map((r) => r.result.symbolId);

    let g = groups().find((x) => x.groupId === groupId)!;
    expect(g.trueSize).toBe(true);
    expect(g.footprint).toBe("depth");
    expect(g.symbolsWithoutSize).toEqual([noSize, noDevice]);

    // Seen flat from above the amplifier needs its height, which it has.
    handlers.update_floorplan_group({ pageId, groupId, footprint: "height" });
    g = groups().find((x) => x.groupId === groupId)!;
    expect(g.footprint).toBe("height");
    expect(g.symbolsWithoutSize).toEqual([noSize, noDevice]);

    handlers.update_floorplan_group({ pageId, groupId, trueSize: false });
    g = groups().find((x) => x.groupId === groupId)!;
    expect(g.trueSize).toBe(false);
    expect(g.symbolsWithoutSize).toBeUndefined();
    expect(() => handlers.update_floorplan_group({ pageId, groupId, footprint: "side" })).toThrow(/footprint/);
  });
});

describe("plan symbols over the connector (SPEC-plansymbole-elektro.md)", () => {
  type Hit = { id: string; name: string; chapter: string; library: string };
  type Search = { results: Hit[]; libraries: Record<string, { label: string; installed: boolean }> };
  type GroupResult = { groupId: string; symbolLibraryId?: string; symbolName?: string; tintSymbol?: boolean };
  const SOCKET = "qet:11-13-steckdosen/en-60617-11-13-04";

  let lib: typeof import("../symbolLibrary");
  let qet: import("../symbolLibrary").SymbolLibraryCategory[];
  const BHE = [
    {
      id: "9-1-kameras", no: "9.1", label: "Kameras", section: "Video-Überwachungstechnik",
      symbols: [{ id: "9-1-kameras/fix-dome", name: "Fix-Dome" }],
    },
  ];

  beforeAll(async () => {
    lib = await import("../symbolLibrary");
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const catalog = JSON.parse(readFileSync(join(__dirname, "../../public/symbols/qet/catalog.json"), "utf8")) as { categories: typeof qet };
    qet = catalog.categories.map((c) => ({ ...c, library: "qet" as const }));
  });
  beforeEach(() => lib.__setSymbolLibraryForTests([...BHE, ...qet]));

  const newPage = () => (handlers.create_floorplan({ label: "EG" }) as Summary).pageId;

  it("search_plan_symbols finds by German name, narrows to a library and says what is loaded", async () => {
    const res = (await handlers.search_plan_symbols({ query: "Schutzkontakt" })) as Search;
    expect(res.results[0]).toEqual({ id: SOCKET, name: "Schutzkontaktsteckdose", chapter: "11-13 Steckdosen", library: "qet" });
    expect(res.libraries.bhe.installed).toBe(true);
    expect(res.libraries.qet.installed).toBe(true);

    const cams = (await handlers.search_plan_symbols({ query: "Kamera", library: "bhe" })) as Search;
    expect(cams.results.map((h) => h.library)).toEqual(["bhe"]);
    const chapter = (await handlers.search_plan_symbols({ query: "11-14", library: "qet", limit: 5 })) as Search;
    expect(chapter.results).toHaveLength(5);
    expect(chapter.results.every((h) => h.chapter === "11-14 Schalter")).toBe(true);
  });

  it("search_plan_symbols refuses an empty query, an unknown library and a silly limit", async () => {
    await expect(handlers.search_plan_symbols({ query: " " })).rejects.toThrow(/query is required/);
    await expect(handlers.search_plan_symbols({ query: "x", library: "din" })).rejects.toThrow(/library must be/);
    await expect(handlers.search_plan_symbols({ query: "x", limit: 500 })).rejects.toThrow(/limit/);
  });

  it("add_floorplan_group stores a symbol id and names it; list_floorplans shows it", () => {
    const pageId = newPage();
    const res = handlers.add_floorplan_group({ pageId, label: "Steckdosen", symbolLibraryId: SOCKET, symbolFill: "#FFFFFF" }) as GroupResult;
    expect(res.symbolLibraryId).toBe(SOCKET);
    expect(res.symbolName).toBe("Schutzkontaktsteckdose");
    const group = floorplans()[0].groups[0];
    expect(group.symbolLibraryId).toBe(SOCKET);
    expect(group.symbolFill).toBe("#ffffff");
    const list = handlers.list_floorplans({}) as { pages: { groups: GroupResult[] }[] };
    expect(list.pages[0].groups[0]).toMatchObject({ symbolLibraryId: SOCKET, symbolName: "Schutzkontaktsteckdose", symbolFill: "#ffffff" });
    expect(list.pages[0].groups[0]).not.toHaveProperty("tintSymbol");
  });

  it("a norm symbol stays black: tint and a coloured fill are refused with the reason", () => {
    const pageId = newPage();
    expect(() => handlers.add_floorplan_group({ pageId, label: "Steckdosen", symbolLibraryId: SOCKET, tintSymbol: true }))
      .toThrow(/"Schutzkontaktsteckdose" is a norm symbol .*always drawn black.*tintSymbol/);
    expect(floorplans()[0].groups).toHaveLength(0);
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Steckdosen", symbolLibraryId: SOCKET }) as GroupResult;
    expect(() => handlers.update_floorplan_group({ pageId, groupId, symbolFill: "#ffcc00" }))
      .toThrow(/only fill is "#ffffff" \(white background\), not #ffcc00/);
    expect(() => handlers.update_floorplan_group({ pageId, groupId, tintSymbol: true })).toThrow(/norm symbol/);
    // The layer colour is not the symbol's — it still marks the layer on screen.
    handlers.update_floorplan_group({ pageId, groupId, color: "#ff0000" });
    const g = floorplans()[0].groups[0];
    expect(g.color).toBe("#ff0000");
    expect(g.tintSymbol).toBeUndefined();
    expect(g.symbolFill).toBeUndefined();
  });

  it("a shape group's colouring is dropped when it gets a norm symbol", () => {
    const pageId = newPage();
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kameras", symbolFill: "#ffcc00" }) as GroupResult;
    handlers.update_floorplan_group({ pageId, groupId, symbolLibraryId: SOCKET });
    expect(floorplans()[0].groups[0].symbolFill).toBeUndefined();
  });

  it("refuses an id that draws nothing, with the closest names", () => {
    const pageId = newPage();
    expect(() => handlers.add_floorplan_group({ pageId, label: "X", symbolLibraryId: "qet:11-13-steckdosen/schutzkontakt" }))
      .toThrow(/No plan symbol .*Closest: qet:11-13-steckdosen\/en-60617-11-13-04 \(Schutzkontaktsteckdose\)/);
    expect(floorplans()[0].groups).toHaveLength(0);
  });

  it("says so when BHE is not loaded in the tab, instead of storing a BHE id blind", () => {
    lib.__setSymbolLibraryForTests(qet);
    const pageId = newPage();
    expect(() => handlers.add_floorplan_group({ pageId, label: "Kameras", symbolLibraryId: "9-1-kameras/fix-dome" }))
      .toThrow(/BHE symbol library is not loaded/);
  });

  it("update_floorplan_group changes the symbol, and an empty id removes it with its colouring", () => {
    const pageId = newPage();
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kameras", symbolLibraryId: "9-1-kameras/fix-dome", symbolFill: "#ffffff" }) as GroupResult;
    const changed = handlers.update_floorplan_group({ pageId, groupId, symbolLibraryId: "qet:11-14-schalter/en-60617-11-14-01" }) as GroupResult;
    expect(changed.symbolName).toBe("Schalter, allgemein");
    const removed = handlers.update_floorplan_group({ pageId, groupId, symbolLibraryId: "" }) as GroupResult;
    expect(removed.symbolLibraryId).toBeUndefined();
    expect(floorplans()[0].groups[0].symbolLibraryId).toBeUndefined();
    expect(floorplans()[0].groups[0].symbolFill).toBeUndefined();
  });

  it("one layer „Elektro“: socket and switch each with their own symbol (SPEC-plansymbole-je-symbol.md §1)", () => {
    const SWITCH = "qet:11-14-schalter/en-60617-11-14-01";
    const pageId = newPage();
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Elektro", symbolLibraryId: SOCKET }) as GroupResult;
    type Placed = { results: { result?: { symbolId: string; symbolLibraryId?: string; symbolName?: string }; error?: string }[] };
    const res = handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId, deviceId: "device-1", xM: 1, yM: 1, symbolLibraryId: SOCKET },
      { groupId, deviceId: "device-2", xM: 2, yM: 1, symbolLibraryId: SWITCH },
    ] }) as Placed;
    // The group's own symbol is not stored again; the switch carries its own.
    expect(res.results.map((r) => r.result?.symbolName)).toEqual([undefined, "Schalter, allgemein"]);
    expect(floorplans()[0].symbols.map((s) => s.symbolLibraryId)).toEqual([undefined, SWITCH]);
    const list = handlers.list_floorplans({}) as { pages: { symbols: { symbolLibraryId?: string; symbolName?: string }[] }[] };
    expect(list.pages[0].symbols.map((s) => s.symbolName)).toEqual([undefined, "Schalter, allgemein"]);

    const [sock, sw] = floorplans()[0].symbols.map((s) => s.id);
    handlers.update_floorplan_symbol({ pageId, symbolId: sock, symbolLibraryId: SWITCH });
    handlers.update_floorplan_symbol({ pageId, symbolId: sw, symbolLibraryId: null });
    expect(floorplans()[0].symbols.map((s) => s.symbolLibraryId)).toEqual([SWITCH, undefined]);
    expect(() => handlers.update_floorplan_symbol({ pageId, symbolId: sw, symbolLibraryId: "qet:11-14-schalter/x" })).toThrow(/No plan symbol/);
  });

  it("a group made for a model draws the model's symbol: no own symbol for its symbols", () => {
    const pageId = newPage();
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kameras", templateId: "tpl-x", symbolLibraryId: "9-1-kameras/fix-dome" }) as GroupResult;
    const res = handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId, deviceId: "device-1", xM: 1, yM: 1, symbolLibraryId: SOCKET }] }) as { failed: number; results: { error?: string }[] };
    expect(res.failed).toBe(1);
    expect(res.results[0].error).toMatch(/draws its device model's symbol/);
    expect(floorplans()[0].symbols).toHaveLength(0);
  });
});

describe("one plan, several trades (SPEC-plan-gewerke.md)", () => {
  it("numbers speakers per line, access points AP1 … and cameras 1 … on the same plan, no type switched", async () => {
    const { legendShowsRssiScale } = await import("../floorplan");
    const { legendShowsLines } = await import("../speakerLines");
    useSchematicStore.setState({
      customTemplates: [
        { id: "tpl-spk", deviceType: "speaker", label: "DM6SE", ports: [] },
        { id: "tpl-ap", deviceType: "access-point", label: "U7 Pro", ports: [], wifi: { bands: ["5"], txDbm: { "5": 23 }, gainDbi: { "5": 6 } } },
        { id: "tpl-cam", deviceType: "camera", label: "Dome", ports: [] },
      ],
      nodes: [
        { id: "spk-1", type: "device", position: { x: 0, y: 0 }, data: { label: "LS 1", deviceType: "speaker", templateId: "tpl-spk", ports: [] } },
        { id: "spk-2", type: "device", position: { x: 0, y: 0 }, data: { label: "LS 2", deviceType: "speaker", templateId: "tpl-spk", ports: [] } },
        { id: "ap-1", type: "device", position: { x: 0, y: 0 }, data: { label: "AP 1", deviceType: "access-point", templateId: "tpl-ap", ports: [] } },
        { id: "ap-2", type: "device", position: { x: 0, y: 0 }, data: { label: "AP 2", deviceType: "access-point", templateId: "tpl-ap", ports: [] } },
        { id: "cam-1", type: "device", position: { x: 0, y: 0 }, data: { label: "Cam", deviceType: "camera", templateId: "tpl-cam", ports: [] } },
      ] as SchematicNode[],
    });
    const { pageId } = handlers.create_floorplan({ label: "EG" }) as Summary;
    const spk = handlers.add_floorplan_group({ pageId, label: "LS", templateId: "tpl-spk" }) as { groupId: string };
    const ap = handlers.add_floorplan_group({ pageId, label: "WLAN", templateId: "tpl-ap" }) as { groupId: string };
    const cam = handlers.add_floorplan_group({ pageId, label: "Kamera", templateId: "tpl-cam" }) as { groupId: string };
    const groups = floorplans()[0].groups;
    expect(groups.map((g) => [g.numbering, g.labelPrefix])).toEqual([["line", undefined], [undefined, "AP"], [undefined, undefined]]);
    // Nothing touched the heatmap yet.
    expect(floorplans()[0].heatmap).toBeUndefined();

    const placed = handlers.place_floorplan_symbols({
      pageId,
      symbols: [
        { groupId: spk.groupId, deviceId: "spk-1", lineNo: "4", xM: 1, yM: 1 },
        { groupId: ap.groupId, deviceId: "ap-1", xM: 2, yM: 1 },
        { groupId: spk.groupId, deviceId: "spk-2", lineNo: "4", xM: 3, yM: 1 },
        { groupId: cam.groupId, deviceId: "cam-1", xM: 4, yM: 1 },
        { groupId: ap.groupId, deviceId: "ap-2", xM: 5, yM: 1 },
      ],
    }) as { results: { result: { label: string } }[] };
    expect(placed.results.map((r) => r.result.label)).toEqual(["4.1", "AP1", "4.2", "1", "AP2"]);

    // The first access point switched the heatmap on; the legend carries both the line
    // table and the signal colour key, side by side.
    const page = floorplans()[0];
    expect(page.heatmap?.visible).toBe(true);
    expect(legendShowsLines(page)).toBe(true);
    expect(legendShowsRssiScale(page)).toBe(true);

    // Switched off by hand, the heatmap stays off when the next AP lands.
    useSchematicStore.setState({ pages: useSchematicStore.getState().pages.map((p) => p.id === pageId ? { ...p, heatmap: { ...(p as FloorplanPage).heatmap!, visible: false } } : p) });
    handlers.place_floorplan_symbols({ pageId, symbols: [{ groupId: ap.groupId, deviceId: "ap-1", xM: 6, yM: 1 }] });
    expect(floorplans()[0].heatmap?.visible).toBe(false);
    useSchematicStore.setState({ customTemplates: [] });
  });

  it("an explicit numbering beats the template's, and the group can be switched", () => {
    useSchematicStore.setState({ customTemplates: [{ id: "tpl-spk", deviceType: "speaker", label: "DM6SE", ports: [] }] });
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "LS", templateId: "tpl-spk", numbering: "sequence" }) as { groupId: string };
    expect(floorplans()[0].groups[0].numbering).toBeUndefined();
    handlers.update_floorplan_group({ pageId, groupId: g.groupId, numbering: "line" });
    expect(floorplans()[0].groups[0].numbering).toBe("line");
    expect(() => handlers.update_floorplan_group({ pageId, groupId: g.groupId, numbering: "zigzag" })).toThrow(/numbering must be/);
    useSchematicStore.setState({ customTemplates: [] });
  });
});

describe("turning symbols and aiming cameras over MCP (reported 30.11.2026)", () => {
  // "wenn ich Symbole per MCP ausrichten lasse bzw. Kameras mit Abdeckung sind die Symbole
  // nicht richtig ausgerichtet" — the bridge could not turn a symbol, and aiming a camera's
  // area turned only the area, so the camera on the sheet looked somewhere else.
  const camera = (id: string): SchematicNode => ({
    id, type: "device", position: { x: 0, y: 0 },
    data: { label: `Cam ${id}`, deviceType: "ptz-camera", ports: [] } as DeviceData,
  } as SchematicNode);
  type Listed = { symbols: { symbolId: string; rotationDeg: number }[]; coverages: { coverageId: string; rotationDeg: number; offsetDeg: number }[] };
  const listed = (pageId: string) =>
    (handlers.list_floorplans({}) as { pages: (Listed & { pageId: string })[] }).pages.find((p) => p.pageId === pageId)!;
  const symbolOf = (id: string) => floorplans()[0].symbols.find((s) => s.id === id)!;

  function plan() {
    useSchematicStore.setState({ nodes: [camera("cam-1"), device("device-1")], edges: [], pages: [] });
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const { groupId } = handlers.add_floorplan_group({ pageId, label: "Kamera" }) as { groupId: string };
    const placed = handlers.place_floorplan_symbols({ pageId, symbols: [
      { groupId, xM: 5, yM: 5, deviceId: "cam-1", rotationDeg: 45 },
      { groupId, xM: 8, yM: 5, deviceId: "device-1" },
    ] }) as { results: { result: { symbolId: string; rotationDeg: number } }[] };
    return { pageId, groupId, camId: placed.results[0].result.symbolId, otherId: placed.results[1].result.symbolId, placed };
  }

  it("places and turns a symbol, and reports which way it faces", () => {
    const { pageId, camId, otherId, placed } = plan();
    expect(placed.results[0].result.rotationDeg).toBe(45);
    expect(symbolOf(camId).rotationDeg).toBe(45);
    const upd = handlers.update_floorplan_symbol({ pageId, symbolId: otherId, rotationDeg: -90 }) as { rotationDeg: number };
    expect(upd.rotationDeg).toBe(270);
    expect(listed(pageId).symbols.map((s) => s.rotationDeg)).toEqual([45, 270]);
    expect(() => handlers.update_floorplan_symbol({ pageId, symbolId: otherId, rotationDeg: "north" })).toThrow(/rotationDeg/);
  });

  it("aiming a camera's area turns the camera, as dragging the aim dot does in the editor", () => {
    const { pageId, camId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: camId, apertureDeg: 90, rangeM: 10, rotationDeg: 90 }) as { coverageId: string; rotationDeg: number; offsetDeg: number };
    // The area looks down the sheet, and so does the camera — no offset between them.
    expect(c.rotationDeg).toBe(90);
    expect(c.offsetDeg).toBe(0);
    expect(symbolOf(camId).rotationDeg).toBe(90);
    // Re-aimed: the camera follows again.
    handlers.set_floorplan_coverage({ pageId, coverageId: c.coverageId, rotationDeg: 180 });
    expect(symbolOf(camId).rotationDeg).toBe(180);
    expect(listed(pageId).coverages[0].rotationDeg).toBe(180);
  });

  it("an off-axis lens keeps its offset and the camera takes the rest", () => {
    const { pageId, camId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: camId, rangeM: 10, offsetDeg: 15, rotationDeg: 90 }) as { rotationDeg: number; offsetDeg: number };
    expect(c.offsetDeg).toBe(15);
    expect(c.rotationDeg).toBe(90);
    expect(symbolOf(camId).rotationDeg).toBe(75);
  });

  it("an area without a rotation keeps the camera as it was placed", () => {
    const { pageId, camId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, symbolId: camId, rangeM: 10 }) as { rotationDeg: number };
    expect(symbolOf(camId).rotationDeg).toBe(45);
    expect(c.rotationDeg).toBe(45);
  });

  it("a free-standing area still carries its own direction", () => {
    const { pageId } = plan();
    const c = handlers.set_floorplan_coverage({ pageId, xM: 2, yM: 2, rangeM: 5, rotationDeg: 30 }) as { rotationDeg: number; offsetDeg: number };
    expect(c.rotationDeg).toBe(30);
    expect(c.offsetDeg).toBe(0);
  });

  it("turning a group can turn the symbols already placed", () => {
    const { pageId, groupId, camId, otherId } = plan();
    handlers.update_floorplan_group({ pageId, groupId, rotationDeg: 180 });
    // By default only new symbols face the group's way …
    expect(symbolOf(otherId).rotationDeg ?? 0).toBe(0);
    handlers.update_floorplan_group({ pageId, groupId, rotationDeg: 180, turnPlacedSymbols: true });
    expect(symbolOf(camId).rotationDeg).toBe(180);
    expect(symbolOf(otherId).rotationDeg).toBe(180);
  });
});

describe("beams and trusses", () => {
  type StructureOut = { structureId: string; kind: string; trussType?: string; widthMm: number; lengthM: number; heightM?: number; groupId?: string; hidden?: boolean };

  it("draws a truss and a beam by metres, with type, width, length and underside height", () => {
    const { pageId } = handlers.create_floorplan({ scaleDenominator: 50 }) as Summary;
    const res = handlers.add_floorplan_structures({ pageId, structures: [
      { kind: "truss", points: [{ xM: 2, yM: 2 }, { xM: 14, yM: 2 }], heightM: 4.5 },
      { kind: "beam", points: [{ xM: 2, yM: 6 }, { xM: 8, yM: 6 }, { xM: 8, yM: 10 }], widthMm: 300, label: "HEB 300" },
      { kind: "truss", points: [{ xM: 1, yM: 1 }] }, // one point is no run
      { kind: "truss", points: [{ xM: 1, yM: 1 }, { xM: 2, yM: 1 }], trussType: "F99" },
    ] }) as { succeeded: number; failed: number; results: { ok: boolean; error?: string; result?: StructureOut }[] };
    expect(res.succeeded).toBe(2);
    expect(res.results[2].error).toMatch(/at least two/);
    expect(res.results[3].error).toMatch(/trussType must be one of/);
    const [truss, beam] = res.results.map((r) => r.result!);
    expect(truss).toMatchObject({ kind: "truss", trussType: "F34", widthMm: 290, heightM: 4.5 });
    expect(truss.lengthM).toBeCloseTo(12, 1);
    expect(beam).toMatchObject({ kind: "beam", widthMm: 300 });
    expect(beam.trussType).toBeUndefined();
    expect(beam.lengthM).toBeCloseTo(10, 1);
    const list = handlers.list_floorplans({}) as { pages: { structures: StructureOut[] }[] };
    expect(list.pages[0].structures).toHaveLength(2);
  });

  it("changes, files under a layer, hides and removes one", () => {
    const { pageId } = handlers.create_floorplan({}) as Summary;
    const g = handlers.add_floorplan_group({ pageId, label: "Rigging" }) as { groupId: string };
    const added = handlers.add_floorplan_structures({ pageId, structures: [{ kind: "beam", points: [{ xM: 1, yM: 1 }, { xM: 5, yM: 1 }] }] }) as { results: { result: StructureOut }[] };
    const id = added.results[0].result.structureId;
    const asTruss = handlers.update_floorplan_structure({ pageId, structureId: id, kind: "truss", trussType: "F44", groupId: g.groupId, hidden: true }) as StructureOut;
    expect(asTruss).toMatchObject({ kind: "truss", trussType: "F44", widthMm: 400, groupId: g.groupId, hidden: true });
    expect(() => handlers.update_floorplan_structure({ pageId, structureId: id })).toThrow(/Nothing to update/);
    expect(() => handlers.update_floorplan_structure({ pageId, structureId: id, heightM: -1 })).toThrow(/heightM/);
    expect(() => handlers.update_floorplan_structure({ pageId, structureId: "nope", label: "x" })).toThrow(/No structure/);
    // How it is drawn, and its caption.
    const styled = handlers.update_floorplan_structure({ pageId, structureId: id, color: "#c00000", lineStyle: "dashed", fillColor: "#ffcc00", showCaption: false }) as StructureOut & { color?: string; fillColor?: string; showCaption?: boolean };
    expect(styled).toMatchObject({ color: "#c00000", lineStyle: "dashed", fillColor: "#ffcc00", showCaption: false });
    expect(() => handlers.update_floorplan_structure({ pageId, structureId: id, lineWidthMm: 9 })).toThrow(/lineWidthMm/);
    const unfilled = handlers.update_floorplan_structure({ pageId, structureId: id, fillColor: null, showCaption: true }) as { fillColor?: string; showCaption?: boolean };
    expect(unfilled.fillColor).toBeUndefined();
    expect(unfilled.showCaption).toBeUndefined();
    // The legend lists them unless switched off.
    const legend = handlers.set_floorplan_legend({ pageId, showStructures: false }) as unknown;
    expect(legend).toBeDefined();
    expect(floorplans()[0].legend.showStructures).toBe(false);
    handlers.remove_floorplan_structure({ pageId, structureId: id });
    expect(floorplans()[0].structures).toHaveLength(0);
  });
});

describe("cables, ducts and trays", () => {
  type CableOut = { cableId: string; number: string; type: string; laying: string; from: string; to: string; lengthM: number; heightMissing: boolean; abgang?: { abgangId: string }; referenceGone: boolean };
  type Batch = { succeeded: number; failed: number; results: { ok: boolean; error?: string; result?: { cableId: string; kind: string; lengthM: number } }[] };

  it("draws a cable between two symbols on an Abgang, a duct, and lists them with their length", () => {
    const st = () => useSchematicStore.getState();
    const v = st().addVerteilerPage("UV EG");
    const [ls] = st().addVerteilerElemente(v, "einspeisung", [{
      art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Steckdosen", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }],
    }]);
    const abgangId = (st().pages.find((p) => p.id === v) as unknown as { elemente: { id: string; abgaenge: { id: string }[] }[] }).elemente.find((e) => e.id === ls)!.abgaenge[0].id;
    const { pageId } = handlers.create_floorplan({ scaleDenominator: 100 }) as Summary;
    const g = st().addFloorplanGroup(pageId, { label: "Steckdose" });
    const a = st().addFloorplanSymbol(pageId, { groupId: g, positionMm: { x: 60, y: 60 } });
    const b = st().addFloorplanSymbol(pageId, { groupId: g, positionMm: { x: 160, y: 60 } });
    st().updateFloorplanSymbols(pageId, [a, b], { montagehoeheM: 0.3 });
    st().updateFloorplanPage(pageId, { deckenhoeheM: 3 });

    const res = handlers.add_floorplan_cables({ pageId, cables: [
      { fromSymbolId: a, toSymbolId: b, abgang: { pageId: v, abgangId } },
      { kind: "duct", points: [{ xM: 1, yM: 2 }, { xM: 9, yM: 2 }], heightM: 1.1, widthMm: 130, label: "BRK" },
      { points: [{ xM: 1, yM: 1 }] },
      { fromSymbolId: a, toSymbolId: "nope" },
      { fromSymbolId: a, toSymbolId: b, abgang: { pageId: v, abgangId: "nope" } },
      { fromSymbolId: a, toSymbolId: b, laying: "air" as never },
    ] }) as Batch;
    expect(res.succeeded).toBe(2);
    expect(res.results[2].error).toMatch(/at least two/);
    expect(res.results[3].error).toMatch(/not a symbol/);
    expect(res.results[4].error).toMatch(/No outgoing cable/);
    expect(res.results[5].error).toMatch(/laying must be one of/);
    // 10 m on the sheet, 2 × 2,7 m down to the outlets, 10 %.
    expect(res.results[0].result!.lengthM).toBeCloseTo(16.94, 2);
    expect(res.results[1].result).toMatchObject({ kind: "duct", lengthM: 8 });

    const list = handlers.list_floorplans({}) as { pages: { roomHeightM: number; cables: CableOut[]; ducts: { cableId: string; kind: string; label: string; cablesInIt: string[] }[] }[] };
    const page = list.pages.find((p) => p.cables.length > 0)!;
    expect(page.roomHeightM).toBe(3);
    expect(page.cables[0]).toMatchObject({ number: "-W1", type: "NYM-J 3×2,5", laying: "ceiling", from: "Steckdose 1", to: "Steckdose 2", heightMissing: false, referenceGone: false });
    expect(page.ducts[0]).toMatchObject({ kind: "duct", label: "BRK", cablesInIt: [] });

    const id = page.cables[0].cableId;
    const changed = handlers.update_floorplan_cable({ pageId, cableId: id, laying: "floor", clearReference: true, type: "NYM-J 5×2,5", number: "K1", extraM: 1 }) as CableOut;
    expect(changed).toMatchObject({ laying: "floor", number: "K1", type: "NYM-J 5×2,5" });
    expect(changed.abgang).toBeUndefined();
    expect(changed.lengthM).toBeCloseTo((10 + 0.6) * 1.1 + 1, 2);
    expect(() => handlers.update_floorplan_cable({ pageId, cableId: id })).toThrow(/Nothing to update/);
    expect(() => handlers.update_floorplan_cable({ pageId, cableId: id, abgang: { pageId: v, abgangId }, connectionId: "e" })).toThrow(/not both/);
    expect(() => handlers.update_floorplan_cable({ pageId, cableId: "nope", laying: "wall" })).toThrow(/No cable, duct or tray/);
    const tray = handlers.update_floorplan_cable({ pageId, cableId: page.ducts[0].cableId, kind: "tray" }) as { kind: string };
    expect(tray.kind).toBe("tray");
    handlers.remove_floorplan_cable({ pageId, cableId: id });
    handlers.remove_floorplan_cable({ pageId, cableId: page.ducts[0].cableId });
    expect(floorplans().find((p) => p.id === pageId)!.cables).toHaveLength(0);
    expect(floorplans().find((p) => p.id === pageId)!.trassen).toHaveLength(0);
  });
});

describe("storeys and riser points", () => {
  type Riser = { pageId: string; riserId: string; name: string; xM: number; yM: number; placed: boolean; fromStorey: number; toStorey: number; alsoOn: { pageId: string; storey: number; placed: boolean }[] };
  const st = () => useSchematicStore.getState();
  const plan = (id: string) => floorplans().find((p) => p.id === id)!;

  it("sets a point that appears on the next storey, moves it there, and a cable climbs over it", () => {
    const eg = st().addFloorplanPage("EG");
    const og = st().addFloorplanPage("Obergeschoss Büros");
    // The ground floor's name tells its storey; the upper floor is told, with both heights.
    expect(handlers.set_floorplan_storey({ pageId: eg, roomHeightM: 3 })).toMatchObject({ roomHeightM: 3, slabM: 0.3 });
    expect(handlers.set_floorplan_storey({ pageId: og, storey: 1, roomHeightM: 2.8 })).toMatchObject({ storey: 1, roomHeightM: 2.8 });
    expect(() => handlers.set_floorplan_storey({ pageId: og })).toThrow(/Nothing to set/);
    expect(() => handlers.set_floorplan_storey({ pageId: og, storey: 1.5 })).toThrow(/whole number/);

    const r = handlers.set_floorplan_riser({ pageId: eg, xM: 5, yM: 4 }) as Riser;
    expect(r).toMatchObject({ name: "ST1", placed: true, fromStorey: 0, toStorey: 1, alsoOn: [{ pageId: og, storey: 1, placed: false }] });
    expect(plan(og).steigepunkte).toHaveLength(1);

    // On the upper floor it is moved to where it really is; the name changes on both plans.
    const moved = handlers.set_floorplan_riser({ pageId: og, riserId: r.riserId, xM: 6, yM: 4, name: "Schacht A" }) as Riser;
    expect(moved).toMatchObject({ name: "Schacht A", xM: 6, placed: true });
    expect(plan(eg).steigepunkte![0].name).toBe("Schacht A");
    expect(() => handlers.set_floorplan_riser({ pageId: og, riserId: r.riserId })).toThrow(/Nothing to update/);
    expect(() => handlers.set_floorplan_riser({ pageId: og, riserId: "nope", name: "x" })).toThrow(/No riser point/);

    // The cable runs to the point on one plan and on from it on the next.
    const g = st().addFloorplanGroup(og, { label: "Steckdose" });
    const dose = st().addFloorplanSymbol(og, { groupId: g, positionMm: { x: 160, y: 60 } });
    st().updateFloorplanSymbols(og, [dose], { montagehoeheM: 0.3 });
    const unten = handlers.add_floorplan_cables({ pageId: eg, cables: [{ points: [{ xM: 1, yM: 4 }, { xM: 5, yM: 4 }], toRiserId: r.riserId, number: "K1", type: "NYM-J 3×1,5" }] }) as { succeeded: number };
    const oben = handlers.add_floorplan_cables({ pageId: og, cables: [{ fromRiserId: r.riserId, toSymbolId: dose }, { fromRiserId: r.riserId, fromSymbolId: dose, toSymbolId: dose }] }) as { succeeded: number; failed: number; results: { error?: string }[] };
    expect(unten.succeeded).toBe(1);
    expect(oben).toMatchObject({ succeeded: 1, failed: 1 });
    expect(oben.results[1].error).toMatch(/not both/);
    expect(plan(eg).cables![0].nach).toEqual({ art: "steigepunkt", id: r.riserId });
    expect(plan(og).cables![0].von).toEqual({ art: "steigepunkt", id: r.riserId });
    const liste = (handlers.list_floorplans({}) as { pages: { pageId: string; storey: number; riserPoints: Riser[]; cables: { toRiserId?: string; fromRiserId?: string }[] }[] }).pages;
    expect(liste.find((p) => p.pageId === eg)).toMatchObject({ storey: 0, riserPoints: [{ riserId: r.riserId }], cables: [{ toRiserId: r.riserId }] });
    expect(liste.find((p) => p.pageId === og)!.cables[0].fromRiserId).toBe(r.riserId);

    // A shaft down to the basement must still include this plan; off one plan, then everywhere.
    expect(() => handlers.set_floorplan_riser({ pageId: eg, riserId: r.riserId, fromStorey: 1 })).toThrow(/must include/);
    expect(handlers.remove_floorplan_riser({ riserId: r.riserId, pageId: og })).toMatchObject({ pageIds: [og] });
    expect(plan(eg).steigepunkte).toHaveLength(1);
    expect(handlers.remove_floorplan_riser({ riserId: r.riserId })).toMatchObject({ removed: true, pageIds: [eg] });
    expect(() => handlers.remove_floorplan_riser({ riserId: r.riserId })).toThrow(/No riser point/);
  });

  it("asks for the storey when the plan's name does not tell it", () => {
    const halle = st().addFloorplanPage("Halle");
    expect(() => handlers.set_floorplan_riser({ pageId: halle, xM: 2, yM: 2 })).toThrow(/set_floorplan_storey/);
  });
});

describe("room boxes on the schematic", () => {
  const st = () => useSchematicStore.getState();
  const labelOf = (id: string | undefined) => (st().nodes.find((n) => n.id === id)?.data as { label?: string } | undefined)?.label;

  it("makes one box per room devices stand in, files them, leaves hand-filed ones, and undoes in one step", () => {
    const { pageId } = handlers.create_floorplan({ scaleDenominator: 100 }) as Summary;
    expect(() => handlers.floorplan_rooms_to_schematic({ pageId })).toThrow(/no rooms yet/);
    handlers.set_floorplan_room({ pageId, number: "0.01", name: "Büro", outline: [{ xM: 1, yM: 1 }, { xM: 5, yM: 1 }, { xM: 5, yM: 4 }, { xM: 1, yM: 4 }] });
    handlers.set_floorplan_room({ pageId, name: "Lager", outline: [{ xM: 6, yM: 1 }, { xM: 9, yM: 1 }, { xM: 9, yM: 4 }, { xM: 6, yM: 4 }] });
    const page = () => floorplans().find((p) => p.id === pageId)!;
    const [buero, lager] = page().rooms!;
    // Four devices: two in the office, one in the store, one in the office but filed in a rack box.
    st().addRoom("Rack", { x: 2000, y: 0 }, { width: 400, height: 300 });
    const rack = st().nodes.find((n) => n.type === "room" && labelOf(n.id) === "Rack")!;
    useSchematicStore.setState({ nodes: [...st().nodes, plainDevice("k1"), plainDevice("k2"), plainDevice("k3"), plainDevice("k4"), plainDevice("k5")] });
    expect(st().placeDeviceInRoom("k4", rack.id)).toBe(true);
    const g = st().addFloorplanGroup(pageId, { label: "Geräte" });
    const setze = (deviceNodeId: string, at: { x: number; y: number }, dx = 0) => st().addFloorplanSymbol(pageId, { groupId: g, positionMm: { x: at.x + dx, y: at.y }, deviceNodeId });
    setze("k1", buero.ortMm); setze("k2", buero.ortMm, 5); setze("k3", lager.ortMm); setze("k4", buero.ortMm, -5);
    setze("k5", { x: 5000, y: 5000 }); // in no room

    expect(handlers.floorplan_rooms_to_schematic({ pageId })).toMatchObject({ boxesMade: 2, devicesFiled: 3 });
    const eltern = (id: string) => labelOf(st().nodes.find((n) => n.id === id)!.parentId);
    expect([eltern("k1"), eltern("k2"), eltern("k3"), eltern("k4"), eltern("k5")]).toEqual(["0.01 Büro", "0.01 Büro", "Lager", "Rack", undefined]);

    // Again: nothing left to file, no second box of the same name.
    expect(handlers.floorplan_rooms_to_schematic({ pageId })).toMatchObject({ boxesMade: 0, devicesFiled: 0 });
    expect(st().nodes.filter((n) => n.type === "room" && labelOf(n.id) === "0.01 Büro")).toHaveLength(1);

    // One step back takes all of it back: both boxes, every device where it was.
    st().undo();
    expect(st().nodes.filter((n) => n.type === "room").map((n) => labelOf(n.id))).toEqual(["Rack"]);
    expect([eltern("k1"), eltern("k2"), eltern("k3"), eltern("k4")]).toEqual([undefined, undefined, undefined, "Rack"]);
  });
});

describe("rooms", () => {
  type Room = { roomId: string; number: string; name: string; heightM: number | null; areaM2: number; source: string; check: string | null; offered: boolean; symbolIds: string[] };
  const st = () => useSchematicStore.getState();

  it("makes a room from an outline, lists what stands in it, changes and removes it", async () => {
    const { pageId } = handlers.create_floorplan({ scaleDenominator: 100 }) as Summary;
    const g = st().addFloorplanGroup(pageId, { label: "Steckdose" });
    const r = handlers.set_floorplan_room({ pageId, number: "0.01", name: "Büro", heightM: 2.75, outline: [{ xM: 1, yM: 1 }, { xM: 5, yM: 1 }, { xM: 5, yM: 4 }, { xM: 1, yM: 4 }] }) as Room;
    expect(r).toMatchObject({ number: "0.01", name: "Büro", heightM: 2.75, areaM2: 12, source: "mcp", check: null, offered: false, symbolIds: [] });
    const page = () => floorplans().find((p) => p.id === pageId)!;
    const mitte = page().rooms![0].ortMm;
    const drin = st().addFloorplanSymbol(pageId, { groupId: g, positionMm: mitte });
    st().addFloorplanSymbol(pageId, { groupId: g, positionMm: { x: mitte.x + 200, y: mitte.y } });
    const liste = (handlers.list_floorplans({}) as { pages: { pageId: string; rooms: Room[] }[] }).pages.find((p) => p.pageId === pageId)!;
    expect(liste.rooms).toHaveLength(1);
    expect(liste.rooms[0].symbolIds).toEqual([drin]);

    // An offer without a name becomes a room once it is named; a check mark goes with checked.
    st().updateFloorplanRoom(pageId, r.roomId, { vorschlag: true, name: "", pruefen: "flaeche", quelle: "erkannt" });
    const benannt = handlers.set_floorplan_room({ pageId, roomId: r.roomId, name: "Lager", heightM: null, checked: true }) as Room;
    expect(benannt).toMatchObject({ name: "Lager", heightM: null, offered: false, check: null, source: "detected" });
    expect(page().rooms![0].geaendert).toBe(true);

    expect(() => handlers.set_floorplan_room({ pageId, name: "Flur" })).toThrow(/needs outline/);
    expect(() => handlers.set_floorplan_room({ pageId, outline: [{ xM: 1, yM: 1 }, { xM: 2, yM: 1 }, { xM: 2, yM: 2 }] })).toThrow(/needs a name/);
    expect(() => handlers.set_floorplan_room({ pageId, roomId: r.roomId })).toThrow(/Nothing to update/);
    expect(() => handlers.set_floorplan_room({ pageId, roomId: r.roomId, name: "" })).toThrow(/must not be empty/);
    expect(() => handlers.set_floorplan_room({ pageId, roomId: "nope", name: "x" })).toThrow(/No room/);
    expect(() => handlers.set_floorplan_room({ pageId, roomId: r.roomId, heightM: -1 })).toThrow(/room height/);
    // No PDF under this plan: there is nothing to detect from.
    await expect(handlers.detect_floorplan_rooms({ pageId })).rejects.toThrow(/vector PDF/);

    expect(handlers.remove_floorplan_room({ pageId, roomId: r.roomId })).toMatchObject({ removed: true });
    expect(page().rooms).toHaveLength(0);
    expect(() => handlers.remove_floorplan_room({ pageId, roomId: r.roomId })).toThrow(/No room/);
  });
});

