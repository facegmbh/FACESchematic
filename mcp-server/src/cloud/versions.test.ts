// SPEC-zeichnung-versionen.md, Task 75: making, listing and loading versions against a mock Odoo.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./server.js";
import { loadConfig } from "./config.js";
import { startMockOdoo, MOCK_USER, MOCK_USER_2, type MockOdoo, type MockOdooOptions } from "./mockOdoo.js";
import { extractBlobs } from "../drawingBlobs.generated.js";
import { blobRecordFor, dataUrlFromBlob, hashText, sha256Hex } from "./versions.js";

let odoo: MockOdoo;
let server: Server;
let base: string;

async function start(options: MockOdooOptions = {}) {
  odoo = await startMockOdoo({}, {}, options);
  const config = loadConfig({
    FACE_SECRET: "s".repeat(40),
    FACE_PUBLIC_URL: "http://localhost:5173",
    ODOO_URL: odoo.url,
    DATA_DIR: mkdtempSync(path.join(tmpdir(), "face-versions-")),
  });
  server = createApp(config).listen(0);
  base = `http://[::1]:${(server.address() as AddressInfo).port}`;
}

beforeEach(() => start());
afterEach(async () => {
  server.close();
  await odoo.close();
});

const headers = { "Content-Type": "application/json", "X-FACE-Request": "1" };

async function signIn(user: { login: string; apiKey: string }): Promise<string> {
  const res = await fetch(`${base}/face/api/login`, { method: "POST", headers, body: JSON.stringify({ login: user.login, apiKey: user.apiKey }) });
  assert.equal(res.status, 200);
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function call(cookie: string, method: string, p: string, body?: unknown) {
  const res = await fetch(`${base}/face/api${p}`, {
    method,
    headers: { ...headers, Cookie: cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}

const PDF = "data:application/pdf;base64," + Buffer.alloc(90_000, 7).toString("base64");
const drawingWith = (name: string, underlay = PDF) => ({
  version: 52,
  schematicName: name,
  nodes: [{ id: "n1", label: "Verstärker" }],
  edges: [],
  pages: [{ id: "p1", kind: "floorplan", underlay: { src: underlay } }],
});

/** Signed in as Jean-Luc, holding the lock on drawing 501 in tab A. */
async function editor() {
  const jl = await signIn(MOCK_USER);
  assert.equal((await call(jl, "POST", "/drawings/501/lock", { tabId: "jl-A" })).status, 200);
  return jl;
}

/** Take the contents out, upload what is missing, make the point — as the client will. */
async function makeVersion(cookie: string, drawing: unknown, extra: Record<string, unknown> = { reason: "manual" }) {
  const { data, blobs } = await extractBlobs(drawing, hashText);
  let res = await call(cookie, "POST", "/drawings/501/versions", { tabId: "jl-A", data, ...extra });
  if (res.status === 409 && res.body.reason === "missing") {
    for (const hash of res.body.missing as string[]) {
      const put = await call(cookie, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "jl-A", dataUrl: blobs.get(hash) });
      assert.equal(put.status, 200);
    }
    res = await call(cookie, "POST", "/drawings/501/versions", { tabId: "jl-A", data, ...extra });
  }
  return res;
}

test("a version needs the lock", async () => {
  const max = await signIn(MOCK_USER_2);
  const res = await call(max, "POST", "/drawings/501/versions", { tabId: "max-A", data: drawingWith("x"), reason: "manual" });
  assert.equal(res.status, 409);
  assert.equal(res.body.reason, "locked");
});

test("a version hangs on the drawing and shows up in the list, newest first", async () => {
  const jl = await editor();
  const first = await makeVersion(jl, { version: 52, nodes: [], edges: [] }, { reason: "save" });
  assert.equal(first.status, 201);
  const second = await makeVersion(jl, { version: 52, nodes: [{ id: "a" }], edges: [] }, { reason: "before-action", action: "Anordnen" });
  assert.equal(second.status, 201);

  const att = odoo.attachments.find((a) => a.id === second.body.version.id)!;
  assert.deepEqual([att.name, att.res_model, att.res_id], ["Beschallung EG.faceschematic-version.json", "ir.attachment", 501]);

  const max = await signIn(MOCK_USER_2); // reading needs no lock
  const list = await call(max, "GET", "/drawings/501/versions");
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.map((v: any) => [v.reason, v.action ?? null, v.by, v.named]), [
    ["before-action", "Anordnen", MOCK_USER.name, false],
    ["save", null, MOCK_USER.name, false],
  ]);
  assert.equal(typeof list.body[0].createdAt, "number");
  assert.ok(list.body[0].sizeBytes > 0);
});

test("the same state twice makes no new point; a name given then names the newest", async () => {
  const jl = await editor();
  const state = { version: 52, nodes: [{ id: "a" }], edges: [] };
  assert.equal((await makeVersion(jl, state, { reason: "save" })).status, 201);
  const again = await makeVersion(jl, state, { reason: "before-action", action: "Anordnen" });
  assert.equal(again.status, 200);
  assert.equal(again.body.unchanged, true);
  const named = await makeVersion(jl, state, { reason: "manual", label: "vor Umbau Bühne" });
  assert.equal(named.body.unchanged, true);
  assert.equal(named.body.version.label, "vor Umbau Bühne");
  const list = await call(jl, "GET", "/drawings/501/versions");
  assert.equal(list.body.length, 1);
  assert.deepEqual([list.body[0].named, list.body[0].label], [true, "vor Umbau Bühne"]);
});

test("the underlay is stored once and comes back byte-equal", async () => {
  const jl = await editor();
  const a = drawingWith("A");
  const b = drawingWith("B"); // same underlay, other content
  const first = await makeVersion(jl, a);
  const second = await makeVersion(jl, b);
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  const blobs = odoo.attachments.filter((x) => x.name.endsWith(".faceschematic-blob"));
  assert.equal(blobs.length, 1);
  assert.equal(blobs[0].name, `${sha256Hex(PDF)}.faceschematic-blob`);
  assert.equal(blobs[0].mimetype, "application/pdf");
  // the version itself stays small
  const version = odoo.attachments.find((x) => x.id === second.body.version.id)!;
  assert.ok(version.file_size < 1000, `version is ${version.file_size} bytes`);

  const loaded = await call(jl, "GET", `/drawings/501/versions/${first.body.version.id}`);
  assert.equal(loaded.status, 200);
  assert.equal(JSON.stringify(loaded.body.data), JSON.stringify(a));
});

test("missing contents are named, uploaded once, and checked against their hash", async () => {
  const jl = await editor();
  const { data, blobs } = await extractBlobs(drawingWith("A"), hashText);
  const [hash] = [...blobs.keys()];
  const first = await call(jl, "POST", "/drawings/501/versions", { tabId: "jl-A", data, reason: "manual" });
  assert.equal(first.status, 409);
  assert.deepEqual(first.body.missing, [hash]);

  const wrong = await call(jl, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "jl-A", dataUrl: "data:text/plain,anders" });
  assert.equal(wrong.status, 400);
  const ok = await call(jl, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "jl-A", dataUrl: blobs.get(hash) });
  assert.deepEqual([ok.status, ok.body], [200, { stored: true }]);
  const twice = await call(jl, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "jl-A", dataUrl: blobs.get(hash) });
  assert.deepEqual(twice.body, { stored: false });

  const max = await signIn(MOCK_USER_2);
  const foreign = await call(max, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "max-A", dataUrl: blobs.get(hash) });
  assert.equal(foreign.status, 409);
});

test("data URLs whose base64 is not canonical are kept whole and still come back byte-equal", () => {
  for (const url of [
    "data:image/png;base64,QUJD\nREVG", // line break inside
    "data:image/png;base64,QQ", // no padding
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>",
    "data:application/pdf;base64,QUJDREVG",
  ]) {
    const rec = blobRecordFor(url);
    assert.equal(dataUrlFromBlob(rec.datas, rec.head), url, url);
  }
  assert.equal(blobRecordFor("data:application/pdf;base64,QUJDREVG").head, "data:application/pdf;base64,");
  assert.equal(blobRecordFor("data:image/png;base64,QQ").head, "");
});

test("a version of another drawing, a content or a non-drawing is not found", async () => {
  const jl = await editor();
  const made = await makeVersion(jl, drawingWith("A"));
  const vid = made.body.version.id;
  const blob = odoo.attachments.find((x) => x.name.endsWith(".faceschematic-blob"))!;
  assert.equal((await call(jl, "GET", `/drawings/501/versions/${blob.id}`)).status, 404);
  assert.equal((await call(jl, "GET", `/drawings/501/versions/99999`)).status, 404);
  // the drawing 502 is a PDF, not a drawing
  assert.equal((await call(jl, "GET", `/drawings/502/versions/${vid}`)).status, 404);
  assert.equal((await call(jl, "GET", `/drawings/502/versions`)).status, 404);
});

test("unknown reasons and non-drawings are refused", async () => {
  const jl = await editor();
  const res = await call(jl, "POST", "/drawings/501/versions", { tabId: "jl-A", data: { nodes: [] }, reason: "weil" });
  assert.equal(res.status, 400);
  const notASchematic = await call(jl, "POST", "/drawings/501/versions", { tabId: "jl-A", data: { a: 1 }, reason: "manual" });
  assert.equal(notASchematic.status, 400);
});

test("a project reader makes versions through the drawing store", async () => {
  server.close();
  await odoo.close();
  await start({ drawingStore: true, projectReaders: [MOCK_USER_2.uid] });
  const max = await signIn(MOCK_USER_2);
  assert.equal((await call(max, "POST", "/drawings/501/lock", { tabId: "max-A" })).status, 200);
  const { data, blobs } = await extractBlobs(drawingWith("M"), hashText);
  const [hash] = [...blobs.keys()];
  assert.equal((await call(max, "PUT", `/drawings/501/blobs/${hash}`, { tabId: "max-A", dataUrl: blobs.get(hash) })).status, 200);
  const made = await call(max, "POST", "/drawings/501/versions", { tabId: "max-A", data, reason: "manual" });
  assert.equal(made.status, 201);
  assert.equal(made.body.version.by, MOCK_USER_2.name);
});

// --- Task 76: a point on every save, thinning, naming, copies ---------------------------------

/** Odoo's "YYYY-MM-DD HH:MM:SS" for a moment `days` before the mock Odoo's clock start. */
const MOCK_START = Date.parse("2026-10-22T10:00:00Z");
const odooDate = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19);
const daysAgo = (days: number, hours = 0) => odooDate(MOCK_START - days * 86400_000 - hours * 3600_000);

/** Put an old version (and its contents) straight into the mock, as if made long ago. */
function oldVersion(created: string, meta: { named?: boolean; blobs?: string[]; label?: string } = {}) {
  const id = Math.max(...odoo.attachments.map((a) => a.id)) + 1;
  odoo.attachments.push({
    id, name: "Beschallung EG.faceschematic-version.json", res_model: "ir.attachment", res_id: 501,
    mimetype: "application/json", datas: Buffer.from(JSON.stringify({ nodes: [], old: id })).toString("base64"),
    write_date: created, write_uid: [MOCK_USER.uid, MOCK_USER.name], file_size: 30,
    create_date: created, create_uid: [MOCK_USER.uid, MOCK_USER.name],
    description: JSON.stringify({ v: 1, reason: "save", named: Boolean(meta.named), label: meta.label, blobs: meta.blobs ?? [], fp: `old-${id}` }),
  });
  return id;
}
function oldBlob(hash: string, created: string) {
  const id = Math.max(...odoo.attachments.map((a) => a.id)) + 1;
  odoo.attachments.push({
    id, name: `${hash}.faceschematic-blob`, res_model: "ir.attachment", res_id: 501, mimetype: "application/pdf",
    datas: "QUJD", write_date: created, write_uid: [MOCK_USER.uid, MOCK_USER.name], file_size: 3,
    create_date: created, create_uid: [MOCK_USER.uid, MOCK_USER.name], description: JSON.stringify({ v: 1, head: "data:application/pdf;base64," }),
  });
  return id;
}
const exists = (id: number) => odoo.attachments.some((a) => a.id === id);

async function save(cookie: string, data: unknown, tabId = "jl-A") {
  const current = odoo.attachments.find((a) => a.id === 501)!;
  return call(cookie, "PUT", "/drawings/501", { tabId, data, baseWriteDate: current.write_date });
}

test("every save makes a point with the saved state, underlay included", async () => {
  const jl = await editor();
  const drawing = drawingWith("Gespeichert");
  const saved = await save(jl, drawing);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.versionError, undefined);
  const list = await call(jl, "GET", "/drawings/501/versions");
  assert.deepEqual(list.body.map((v: any) => v.reason), ["save"]);
  const loaded = await call(jl, "GET", `/drawings/501/versions/${list.body[0].id}`);
  assert.equal(JSON.stringify(loaded.body.data), JSON.stringify(drawing));
  // saving the same state again adds nothing
  await save(jl, drawing);
  assert.equal((await call(jl, "GET", "/drawings/501/versions")).body.length, 1);
});

test("a save stands even when its point cannot be made", async () => {
  server.close();
  await odoo.close();
  odoo = await startMockOdoo({}, { "ir.attachment.create": ["odoo.exceptions.AccessError", "Anhänge anlegen verboten."] });
  const config = loadConfig({ FACE_SECRET: "s".repeat(40), FACE_PUBLIC_URL: "http://localhost:5173", ODOO_URL: odoo.url, DATA_DIR: mkdtempSync(path.join(tmpdir(), "face-versions-")) });
  server = createApp(config).listen(0);
  base = `http://[::1]:${(server.address() as AddressInfo).port}`;
  const jl = await editor();
  const saved = await save(jl, drawingWith("trotzdem"));
  assert.equal(saved.status, 200);
  assert.match(saved.body.versionError, /ließ sich nicht anlegen/);
  const att = odoo.attachments.find((a) => a.id === 501)!;
  assert.equal(JSON.parse(Buffer.from(att.datas, "base64").toString("utf8")).schematicName, "trotzdem");
});

test("a new point thins out older ones and clears contents nobody refers to", async () => {
  const kept = "1".repeat(64), dropped = "2".repeat(64), fresh = "3".repeat(64), orphan = "4".repeat(64);
  // two days back: three points on one day → the newest stays
  const d2early = oldVersion(daysAgo(2, 5)), d2mid = oldVersion(daysAgo(2, 3), { blobs: [dropped] }), d2late = oldVersion(daysAgo(2, 1));
  // 60 days back, one ISO week: two points → the newest stays; a named one always
  const wOld = oldVersion(daysAgo(61)), wNew = oldVersion(daysAgo(60), { blobs: [kept] });
  const named = oldVersion(daysAgo(62), { named: true, label: "Abnahme" });
  const bKept = oldBlob(kept, daysAgo(60)), bDropped = oldBlob(dropped, daysAgo(2)), bOrphanOld = oldBlob(orphan, daysAgo(1));
  const bFresh = oldBlob(fresh, odooDate(MOCK_START)); // just uploaded for a point to come

  const jl = await editor();
  assert.equal((await makeVersion(jl, { version: 52, nodes: [{ id: "neu" }], edges: [] })).status, 201);

  assert.deepEqual([d2early, d2mid, d2late].map(exists), [false, false, true]);
  assert.deepEqual([wOld, wNew, named].map(exists), [false, true, true]);
  assert.deepEqual([bKept, bDropped, bOrphanOld, bFresh].map(exists), [true, false, false, true]);
});

test("naming a version needs the lock; an empty name makes it automatic again", async () => {
  const jl = await editor();
  const made = await makeVersion(jl, { version: 52, nodes: [], edges: [] }, { reason: "save" });
  const vid = made.body.version.id;
  const max = await signIn(MOCK_USER_2);
  assert.equal((await call(max, "PATCH", `/drawings/501/versions/${vid}`, { tabId: "max-A", label: "meins" })).status, 409);
  const named = await call(jl, "PATCH", `/drawings/501/versions/${vid}`, { tabId: "jl-A", label: "  vor Umbau  " });
  assert.deepEqual([named.status, named.body.label, named.body.named], [200, "vor Umbau", true]);
  const plain = await call(jl, "PATCH", `/drawings/501/versions/${vid}`, { tabId: "jl-A", label: "" });
  assert.deepEqual([plain.body.label, plain.body.named], [undefined, false]);
});

test("anyone who sees the project copies a version into a drawing of its own", async () => {
  const jl = await editor();
  const drawing = drawingWith("Stand Montag");
  const made = await makeVersion(jl, drawing);
  const max = await signIn(MOCK_USER_2); // no lock, someone else holds it
  const copy = await call(max, "POST", `/drawings/501/versions/${made.body.version.id}/copy`, { name: "Stand Montag" });
  assert.equal(copy.status, 201);
  assert.equal(copy.body.projectId, 101);
  const att = odoo.attachments.find((a) => a.id === copy.body.id)!;
  assert.equal(att.name, "Stand Montag.faceschematic.json");
  assert.equal(Buffer.from(att.datas, "base64").toString("utf8"), JSON.stringify(drawing));
  const again = await call(max, "POST", `/drawings/501/versions/${made.body.version.id}/copy`, { name: "Stand Montag" });
  assert.deepEqual([again.status, again.body.reason], [409, "exists"]);
});
