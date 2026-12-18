/**
 * Big actions make a version point first (SPEC-zeichnung-versionen.md, Task 78): the hook is
 * called before the change, so what it takes is the old content. Small edits make none.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

let store: typeof import("../store").useSchematicStore;
let setHook: typeof import("../store").setBigActionHook;
let bridge: typeof import("../mcpBridge");

/** What the hook saw: the action, and the content at that moment. */
let seen: { action: string; file: import("../types").SchematicFile }[] = [];
const st = () => store.getState();
const pageOf = (file: { pages?: unknown[] }, id: string) => (file.pages ?? []).find((p) => (p as { id: string }).id === id);

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = memoryStorage();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = memoryStorage();
  ({ useSchematicStore: store, setBigActionHook: setHook } = await import("../store"));
  bridge = await import("../mcpBridge");
});

beforeEach(() => {
  st().newSchematic();
  seen = [];
  setHook((action) => seen.push({ action, file: st().exportToJSON() }));
});

const underlay = (src: string) => ({
  src, kind: "image" as const, naturalWidthPx: 100, naturalHeightPx: 100, positionMm: { x: 0, y: 0 }, sizeMm: { w: 100, h: 100 },
});

describe("store actions", () => {
  it("deleting a floor plan, rack or distribution board page", () => {
    const fp = st().addFloorplanPage("EG");
    const rack = st().addRackPage("Rack");
    const vt = st().addVerteilerPage("UV1");
    for (const [remove, id] of [[st().removeFloorplanPage, fp], [st().removeRackPage, rack], [st().removeVerteilerPage, vt]] as const) {
      seen = [];
      remove(id);
      expect(seen.map((x) => x.action)).toEqual(["Delete page"]);
      expect(pageOf(seen[0].file, id)).toBeTruthy(); // the page is still in the point
      expect(pageOf(st().exportToJSON(), id)).toBeFalsy();
    }
  });

  it("replacing or removing the plan underlay, but not adjusting it", () => {
    const fp = st().addFloorplanPage("EG");
    st().setFloorplanUnderlay(fp, underlay("data:image/png;base64,AAAA"));
    expect(seen).toEqual([]); // the first underlay replaces nothing
    st().setFloorplanUnderlay(fp, { ...underlay("data:image/png;base64,AAAA"), opacity: 0.5 });
    expect(seen).toEqual([]);
    st().setFloorplanUnderlay(fp, underlay("data:image/png;base64,BBBB"));
    expect(seen.map((x) => x.action)).toEqual(["Replace plan underlay"]);
    expect(JSON.stringify(pageOf(seen[0].file, fp))).toContain("AAAA");
    st().setFloorplanUnderlay(fp, undefined);
    expect(seen.map((x) => x.action)).toEqual(["Replace plan underlay", "Remove plan underlay"]);
    expect(JSON.stringify(pageOf(seen[1].file, fp))).toContain("BBBB");
  });

  it("deleting a symbol group with its symbols, but not when they move to another group", () => {
    const fp = st().addFloorplanPage("EG");
    const a = st().addFloorplanGroup(fp, { label: "Kameras" });
    const b = st().addFloorplanGroup(fp, { label: "Lautsprecher" });
    st().addFloorplanSymbol(fp, { groupId: a, positionMm: { x: 10, y: 10 } });
    st().removeFloorplanGroup(fp, a, b);
    expect(seen).toEqual([]);
    st().removeFloorplanGroup(fp, b);
    expect(seen.map((x) => x.action)).toEqual(["Delete symbol group"]);
    expect(JSON.stringify(pageOf(seen[0].file, fp))).toContain("Lautsprecher");
  });

  it("importing into the open drawing", () => {
    st().importCsvData([{ id: "device-77", type: "device", position: { x: 0, y: 0 }, data: { label: "Neu" } } as never], []);
    expect(seen.map((x) => x.action)).toEqual(["Import into drawing"]);
    expect(seen[0].file.nodes.some((n) => n.id === "device-77")).toBe(false);
  });

  it("small edits make no point", () => {
    const fp = st().addFloorplanPage("EG");
    st().addFloorplanGroup(fp, { label: "Kameras" });
    st().setSchematicName("anders");
    expect(seen).toEqual([]);
  });
});

describe("Claude's layout commands", () => {
  function twoRooms() {
    st().addRoom("Bühne", { x: 0, y: 0 }, { width: 400, height: 300 });
    st().addRoom("Regie", { x: 100, y: 100 }, { width: 400, height: 300 }); // overlapping
    return st().nodes.filter((n) => n.type === "room").map((n) => n.id);
  }

  it("arrange_rooms, arrange_room and fit_room take the point before moving anything", async () => {
    const [bühne] = twoRooms();
    const positionsNow = () => st().nodes.map((n) => `${n.id}:${n.position.x},${n.position.y}`);
    const before = positionsNow();
    const r = await bridge.runCommand("arrange_rooms", {});
    expect(r.ok).toBe(true);
    expect(seen.map((x) => x.action)).toEqual(["Arrange rooms"]);
    expect(seen[0].file.nodes.map((n) => `${n.id}:${n.position.x},${n.position.y}`)).toEqual(before);

    expect((await bridge.runCommand("arrange_room", { roomId: bühne })).ok).toBe(true);
    expect((await bridge.runCommand("fit_room", { roomId: bühne })).ok).toBe(true);
    expect(seen.map((x) => x.action)).toEqual(["Arrange rooms", "Arrange room", "Fit room"]);
  });
});

describe("which of Claude's commands change the drawing", () => {
  it("every command either changes the content or not — and those that do not are exactly these", () => {
    const names = Object.keys(bridge.handlers);
    const readOnly = names.filter((n) => !bridge.commandChangesDrawing(n)).sort();
    // A new command lands in one of the two lists; if it only looks, its name should say so.
    expect(readOnly).toEqual(
      [
        "check_layout",
        "get_device",
        "get_device_template",
        "get_editor_status",
        "get_floorplan_simulation",
        "get_schematic",
        "list_devices",
        "list_floorplan_lines",
        "list_floorplans",
        "list_racks",
        "list_slot_cards",
        "list_verteiler",
        "new_odoo_drawing",
        "open_odoo_drawing",
        "render_schematic",
        "save_odoo_drawing",
        "search_plan_symbols",
        "search_templates",
        "speaker_load_report",
      ].sort(),
    );
    expect(bridge.commandChangesDrawing("arrange_rooms")).toBe(true);
    expect(bridge.commandChangesDrawing("connect_devices")).toBe(true);
  });
});
