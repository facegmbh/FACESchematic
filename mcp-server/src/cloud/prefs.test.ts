import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import express from "express";
import { Store } from "./store.js";
import { createPrefsRouter, PREF_MAX_BYTES } from "./prefs.js";

const SECRET = "x".repeat(40);

/** The router behind a stand-in for requireUser: the header says who is signed in. */
function serve(dir: string) {
  const store = new Store(dir, SECRET);
  const app = express();
  app.use("/face/api", (req, res, next) => { res.locals.user = { uid: Number(req.header("x-uid")) }; next(); }, createPrefsRouter(store));
  const server = app.listen(0);
  const base = `http://[::1]:${(server.address() as AddressInfo).port}/face/api`;
  const call = async (uid: number, method: string, url: string, body?: unknown) => {
    const res = await fetch(base + url, { method, headers: { "x-uid": String(uid), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as { prefs?: Record<string, unknown>; error?: string } };
  };
  return { server, call };
}

test("a user's settings are kept per user, survive a restart, and can be taken away", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "face-prefs-"));
  const a = serve(dir);
  try {
    assert.deepEqual((await a.call(7, "GET", "/prefs")).body, { prefs: {} });
    const put = await a.call(7, "PUT", "/prefs/symbolFavoriten", { value: ["qet:a/b", "c/d"] });
    assert.equal(put.status, 200);
    assert.deepEqual(put.body.prefs, { symbolFavoriten: ["qet:a/b", "c/d"] });
    // Somebody else sees nothing of it.
    assert.deepEqual((await a.call(8, "GET", "/prefs")).body, { prefs: {} });
  } finally {
    a.server.close();
  }
  const b = serve(dir);
  try {
    assert.deepEqual((await b.call(7, "GET", "/prefs")).body.prefs, { symbolFavoriten: ["qet:a/b", "c/d"] });
    assert.deepEqual((await b.call(7, "PUT", "/prefs/symbolFavoriten", { value: null })).body.prefs, {});
  } finally {
    b.server.close();
  }
});

test("a setting with a strange name or too much in it is refused", async () => {
  const s = serve(mkdtempSync(path.join(tmpdir(), "face-prefs-")));
  try {
    assert.equal((await s.call(7, "PUT", "/prefs/__proto__", { value: 1 })).status, 400);
    assert.equal((await s.call(7, "PUT", "/prefs/Mit-Strich", { value: 1 })).status, 400);
    assert.equal((await s.call(7, "PUT", "/prefs/gross", { value: "x".repeat(PREF_MAX_BYTES + 1) })).status, 413);
    assert.deepEqual((await s.call(7, "GET", "/prefs")).body, { prefs: {} });
  } finally {
    s.server.close();
  }
});
