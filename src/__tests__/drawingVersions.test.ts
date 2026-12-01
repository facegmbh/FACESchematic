/**
 * Version points from the editor (SPEC-zeichnung-versionen.md, Task 77), against a fake backend:
 * only the editing tab makes them, big actions at most every 2 minutes, Claude after 10 quiet
 * minutes, contents uploaded when the backend asks, and restoring is one ⌘Z step.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { createHash } from "node:crypto";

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
let fd: typeof import("../faceDrawings");
let dv: typeof import("../drawingVersions");

const fetchMock = vi.fn();
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${(init as RequestInit | undefined)?.method ?? "GET"} ${url}`);
const bodyOf = (i: number) => JSON.parse((fetchMock.mock.calls[i][1] as RequestInit).body as string);

function respond(status: number, body?: unknown) {
  return Promise.resolve(
    new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
}

const VERSION = { id: 900, createdAt: 1, by: "Jean-Luc Doijen", reason: "before-action", named: false, sizeBytes: 10 };
const DRAWING = { id: 501, name: "Beschallung EG", projectId: 101, projectName: "Pier 99", writeDate: "2026-10-21 16:40:00", writtenBy: null, sizeBytes: 20 };
let fileFixture: unknown;
let now = 1_000_000;

beforeAll(async () => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  const { CURRENT_SCHEMA_VERSION } = await import("../migrations");
  localStorage.setItem("easyschematic-autosave", JSON.stringify({ version: CURRENT_SCHEMA_VERSION, name: "x", nodes: [], edges: [] }));
  ({ useSchematicStore: store } = await import("../store"));
  store.getState().loadFromLocalStorage();
  fd = await import("../faceDrawings");
  dv = await import("../drawingVersions");
  dv.versionClock.now = () => now;
  dv.startDrawingVersions();
  store.getState().newSchematic();
  store.getState().setSchematicName("Beschallung EG");
  fileFixture = store.getState().exportToJSON();
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReturnValue(respond(204));
  store.getState().newSchematic();
  fd.stopOdooPresence();
  dv.resetVersionThrottles();
  fetchMock.mockReset();
});

async function openAs(role: "editor" | "viewer") {
  fetchMock.mockReturnValueOnce(respond(200, { ...DRAWING, data: fileFixture }));
  if (role === "editor") fetchMock.mockReturnValueOnce(respond(200, { ok: true, viewers: [] }));
  else {
    fetchMock
      .mockReturnValueOnce(respond(409, { reason: "locked", holder: { name: "Max", since: 1, sameUser: false }, viewers: [], error: "x" }))
      .mockReturnValueOnce(respond(200, { holder: { name: "Max", since: 1, sameUser: false }, viewers: [] }));
  }
  await fd.openOdooDrawing(501);
  fetchMock.mockReset();
}

describe("points before big actions", () => {
  it("do nothing without an Odoo drawing or without the lock", async () => {
    expect(dv.beforeBigAction("Anordnen")).toBeNull();
    await openAs("viewer");
    expect(dv.beforeBigAction("Anordnen")).toBeNull();
    store.getState().beforeBigAction("Anordnen");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("send the state before the action, at most once every 2 minutes", async () => {
    await openAs("editor");
    fetchMock.mockReturnValue(respond(201, { created: true, version: VERSION }));
    store.getState().setSchematicName("vorher"); // not in the content, just proves the sync snapshot
    const before = store.getState().exportToJSON();
    const sent = dv.beforeBigAction("Anordnen");
    store.getState().newSchematic(); // the action changes everything right away
    await sent;
    expect(calls().filter((c) => c.includes("/versions"))).toEqual(["POST /face/api/drawings/501/versions"]);
    const i = calls().indexOf("POST /face/api/drawings/501/versions");
    expect(bodyOf(i)).toMatchObject({ reason: "before-action", action: "Anordnen", data: JSON.parse(JSON.stringify(before)) });

    // (the drawing link went with newSchematic — open again, same drawing, same throttle)
    await openAs("editor");
    fetchMock.mockReturnValue(respond(201, { created: true, version: VERSION }));
    now += 60_000;
    expect(dv.beforeBigAction("Ausrichten")).toBeNull();
    now += 61_000;
    await dv.beforeBigAction("Ausrichten");
    expect(calls()).toEqual(["POST /face/api/drawings/501/versions"]);
  });

  it("go through the store's hook", async () => {
    await openAs("editor");
    fetchMock.mockReturnValue(respond(201, { created: true, version: VERSION }));
    now += 10 * 60_000;
    store.getState().beforeBigAction("Seite löschen");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(bodyOf(0).action).toBe("Seite löschen");
  });

  it("a failed point shows a notice; the action is not held up", async () => {
    await openAs("editor");
    fetchMock.mockReturnValue(respond(502, { error: "Odoo weg" }));
    now += 10 * 60_000;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await dv.beforeBigAction("Anordnen");
    expect(store.getState().toasts.at(-1)).toMatchObject({ type: "error" });
  });
});

describe("contents and Claude", () => {
  it("uploads exactly the contents the backend is missing, then makes the point", async () => {
    await openAs("editor");
    const pdf = "data:application/pdf;base64," + "Q".repeat(70_000);
    const page = { id: "fp1", kind: "floorplan", label: "EG", underlay: { src: pdf } };
    store.setState({ pages: [page as never] });
    const hash = createHash("sha256").update(pdf).digest("hex");
    fetchMock
      .mockReturnValueOnce(respond(409, { reason: "missing", missing: [hash], error: "x" }))
      .mockReturnValueOnce(respond(200, { stored: true }))
      .mockReturnValueOnce(respond(201, { created: true, version: VERSION }));
    const result = await dv.makeVersionNow("vor Umbau");
    expect(result).toMatchObject({ created: true });
    expect(calls()).toEqual([
      "POST /face/api/drawings/501/versions",
      `PUT /face/api/drawings/501/blobs/${hash}`,
      "POST /face/api/drawings/501/versions",
    ]);
    expect(JSON.stringify(bodyOf(0).data)).toContain(`face-blob:${hash}`);
    expect(JSON.stringify(bodyOf(0).data)).not.toContain("QQQQ");
    expect(bodyOf(1).dataUrl).toBe(pdf);
    expect(bodyOf(2)).toMatchObject({ reason: "manual", label: "vor Umbau" });
  });

  it("Claude gets a point before the first change and after 10 quiet minutes", async () => {
    await openAs("editor");
    fetchMock.mockReturnValue(respond(201, { created: true, version: VERSION }));
    await dv.beforeClaudeChange();
    now += 5 * 60_000;
    expect(dv.beforeClaudeChange()).toBeNull();
    now += 9 * 60_000; // 9 min after the last change — still busy
    expect(dv.beforeClaudeChange()).toBeNull();
    now += 10 * 60_000;
    await dv.beforeClaudeChange();
    expect(calls()).toEqual(["POST /face/api/drawings/501/versions", "POST /face/api/drawings/501/versions"]);
    expect(bodyOf(0).reason).toBe("claude");
  });
});

describe("restoring", () => {
  it("keeps the state before as a point, loads the version, and ⌘Z takes it back", async () => {
    await openAs("editor");
    const device = { id: "device-1", type: "device", position: { x: 0, y: 0 }, data: { label: "Vorher" } };
    store.setState({ nodes: [device as never] });
    const seq = store.getState().loadSeq;
    const old = { ...(fileFixture as object), nodes: [{ id: "device-9", type: "device", position: { x: 0, y: 0 }, data: { label: "Alt" } }] };
    fetchMock
      .mockReturnValueOnce(respond(201, { created: true, version: { ...VERSION, reason: "restore" } }))
      .mockReturnValueOnce(respond(200, { ...VERSION, id: 777, data: old }));
    await dv.restoreVersion(777);
    expect(calls()).toEqual(["POST /face/api/drawings/501/versions", "GET /face/api/drawings/501/versions/777"]);
    expect(bodyOf(0).reason).toBe("restore");
    expect(bodyOf(0).data.nodes).toHaveLength(1);

    const s = store.getState();
    expect(s.nodes.map((n) => n.id)).toEqual(["device-9"]);
    expect(s.odooDrawing?.drawingId).toBe(501); // still linked …
    expect(s.loadSeq).toBe(seq); // … as the same document
    expect(fd.useOdooPresence.getState().role).toBe("editor"); // lock kept
    expect(calls()).not.toContain("POST /face/api/drawings/501/unlock");
    expect(fd.isChangedSinceOdooSave()).toBe(true);

    s.undo();
    expect(store.getState().nodes.map((n) => n.id)).toEqual(["device-1"]);
  });

  it("only the editing tab restores", async () => {
    await openAs("viewer");
    await expect(dv.restoreVersion(777)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saving", () => {
  it("says so when the save worked but its point did not", async () => {
    await openAs("editor");
    fetchMock.mockReturnValueOnce(respond(200, { ...DRAWING, writeDate: "2026-10-23 09:00:00", versionError: "Odoo weg" }));
    await fd.saveOdooDrawing();
    expect(store.getState().toasts.at(-1)).toMatchObject({ type: "info" });
    expect(store.getState().toasts.at(-1)?.message).toContain("Odoo weg");
  });
});
