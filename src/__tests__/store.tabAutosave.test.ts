import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "../migrations";

/**
 * Two tabs, one autosave (reported 01.12.2026): Arnolds Hof open in one tab, Thoss in
 * another. Every tab wrote the same localStorage key, so the last tab to autosave owned it,
 * and a reload of the other tab — the silent reload after a deploy — brought up the wrong
 * drawing, Odoo link included. Each tab now also keeps its own copy in sessionStorage, which
 * survives a reload of that tab and belongs to no other; a new tab still starts from the
 * last saved state.
 */

const STORAGE_KEY = "easyschematic-autosave";

function makeStorage(initial: Record<string, string> = {}) {
  const backing: Record<string, string> = { ...initial };
  return {
    backing,
    getItem: vi.fn((k: string) => (k in backing ? backing[k] : null)),
    setItem: vi.fn((k: string, v: string) => { backing[k] = v; }),
    removeItem: vi.fn((k: string) => { delete backing[k]; }),
    clear: vi.fn(() => { for (const k of Object.keys(backing)) delete backing[k]; }),
  };
}

function drawing(name: string, drawingId: number): string {
  return JSON.stringify({
    version: CURRENT_SCHEMA_VERSION,
    name,
    nodes: [{ id: `n-${drawingId}`, type: "note", position: { x: 0, y: 0 }, data: { text: name } }],
    edges: [],
    odooDrawing: { drawingId, name, projectId: drawingId, projectName: name, baseWriteDate: "2026-12-01 09:44:00" },
  });
}

/** A tab: a fresh store on the shared localStorage and its own sessionStorage. */
async function openTab(local: ReturnType<typeof makeStorage>, session: ReturnType<typeof makeStorage>) {
  vi.resetModules();
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  const { useSchematicStore } = await import("../store");
  useSchematicStore.getState().loadFromLocalStorage();
  return useSchematicStore;
}

beforeEach(() => {
  if (!globalThis.crypto?.randomUUID) {
    vi.stubGlobal("crypto", { randomUUID: () => "test-" + Math.random().toString(36).slice(2) });
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("autosave with several tabs", { timeout: 20_000 }, () => {
  it("brings a reloaded tab back to its own drawing, not the one another tab saved last", async () => {
    const local = makeStorage({ [STORAGE_KEY]: drawing("ArnoldsHof_2026", 39299) });
    const tabA = makeStorage();
    const tabB = makeStorage();

    // Tab A opens Arnolds Hof and autosaves it.
    const a = await openTab(local, tabA);
    expect(a.getState().odooDrawing?.drawingId).toBe(39299);
    a.getState().saveToLocalStorage();

    // Tab B opens Thoss and autosaves after A.
    const b = await openTab(local, tabB);
    b.getState().importFromJSON(JSON.parse(drawing("Aussenanlage", 39222)), {
      odooDrawing: { drawingId: 39222, name: "Aussenanlage", projectId: 121, projectName: "Alex Thoss EMA privat", baseWriteDate: "2026-11-30 16:37:54" },
    } as never);
    b.getState().saveToLocalStorage();
    expect(JSON.parse(local.backing[STORAGE_KEY]).odooDrawing.drawingId).toBe(39222);

    // Tab A reloads (an update): still Arnolds Hof.
    const aAgain = await openTab(local, tabA);
    expect(aAgain.getState().odooDrawing?.drawingId).toBe(39299);
    expect(aAgain.getState().schematicName).toBe("ArnoldsHof_2026");
  });

  it("starts a new tab from the last saved state, as before", async () => {
    const local = makeStorage({ [STORAGE_KEY]: drawing("Aussenanlage", 39222) });
    const fresh = await openTab(local, makeStorage());
    expect(fresh.getState().odooDrawing?.drawingId).toBe(39222);
  });

  it("keeps working where sessionStorage is not available", async () => {
    const local = makeStorage({ [STORAGE_KEY]: drawing("ArnoldsHof_2026", 39299) });
    vi.resetModules();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", undefined);
    const { useSchematicStore } = await import("../store");
    useSchematicStore.getState().loadFromLocalStorage();
    expect(useSchematicStore.getState().odooDrawing?.drawingId).toBe(39299);
    useSchematicStore.getState().saveToLocalStorage();
    expect(JSON.parse(local.backing[STORAGE_KEY]).odooDrawing.drawingId).toBe(39299);
  });
});
