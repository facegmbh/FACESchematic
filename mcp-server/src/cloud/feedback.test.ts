// SPEC-feedback.md — bug reports and wishes from the app as tickets in the helpdesk team
// "Intern", filed with the reporter's own Odoo key, against a mock Odoo.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./server.js";
import { loadConfig } from "./config.js";
import { startMockOdoo, MOCK_USER, MOCK_USER_2, type MockOdoo } from "./mockOdoo.js";
import { parseFeedback, ticketDescription, FeedbackBadRequest } from "./feedback.js";

let odoo: MockOdoo;
let server: Server;
let base: string;

async function start(errors: Record<string, [string, string]> = {}, env: Record<string, string> = {}) {
  odoo = await startMockOdoo({}, errors);
  const config = loadConfig({
    FACE_SECRET: "s".repeat(40),
    FACE_PUBLIC_URL: "http://localhost:5173",
    ODOO_URL: odoo.url,
    DATA_DIR: mkdtempSync(path.join(tmpdir(), "face-feedback-")),
    ...env,
  });
  server = createApp(config).listen(0);
  base = `http://[::1]:${(server.address() as AddressInfo).port}`;
}

beforeEach(() => start());

afterEach(async () => {
  server.close();
  await odoo.close();
});

async function restartWith(errors: Record<string, [string, string]>, env: Record<string, string> = {}) {
  server.close();
  await odoo.close();
  await start(errors, env);
}

const json = { "Content-Type": "application/json", "X-FACE-Request": "1" };

async function signIn(user: { login: string; apiKey: string }): Promise<string> {
  const res = await fetch(`${base}/face/api/login`, { method: "POST", headers: json, body: JSON.stringify({ login: user.login, apiKey: user.apiKey }) });
  assert.equal(res.status, 200);
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function call(cookie: string | null, method: string, p: string, body?: unknown, headers: Record<string, string> = json) {
  const res = await fetch(`${base}/face/api${p}`, {
    method,
    headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}

// A 1×1 PNG.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const report = (extra: Record<string, unknown> = {}) => ({
  kind: "bug",
  subject: "Planunterlage springt beim Drehen",
  description: "Nach dem Ausrichten <script> steht der Plan schief.\nZweite Zeile.",
  context: { Version: "0.45.0", Seite: "Grundriss · EG" },
  ...extra,
});

test("a report becomes a ticket in team Intern, filed by the reporter, with the screenshot attached", async () => {
  const cookie = await signIn(MOCK_USER);
  const res = await call(cookie, "POST", "/feedback", report({ screenshot: PNG }));
  assert.equal(res.status, 201);
  assert.equal(res.body.ref, "1001");
  assert.match(res.body.url, /model=helpdesk\.ticket/);

  const [t] = odoo.tickets;
  assert.equal(t.name, "Fehler: Planunterlage springt beim Drehen");
  assert.deepEqual(t.team_id, [4, "Intern"]);
  // The reporter is customer and contact, and the ticket is theirs.
  assert.equal(t.partner_id && t.partner_id[0], MOCK_USER.uid * 10);
  assert.equal(t.contact_person_id && t.contact_person_id[0], MOCK_USER.uid * 10);
  assert.deepEqual(t.create_uid, [MOCK_USER.uid, MOCK_USER.name]);
  // Text escaped, line breaks kept, technical details as a table.
  assert.match(t.description, /&lt;script&gt;/);
  assert.doesNotMatch(t.description, /<script>/);
  assert.match(t.description, /Zweite Zeile/);
  assert.match(t.description, /<td><b>Version<\/b><\/td><td>0\.45\.0<\/td>/);

  const shot = odoo.attachments.find((a) => a.res_model === "helpdesk.ticket");
  assert.ok(shot);
  assert.equal(shot.res_id, t.id);
  assert.equal(shot.mimetype, "image/png");
  assert.equal(shot.name, "Bildschirmfoto.png");
});

test("a wish goes in without a picture", async () => {
  const cookie = await signIn(MOCK_USER);
  const res = await call(cookie, "POST", "/feedback", report({ kind: "wish", subject: "Ebenen für Exporte" }));
  assert.equal(res.status, 201);
  assert.equal(odoo.tickets[0].name, "Wunsch: Ebenen für Exporte");
  assert.equal(odoo.attachments.filter((a) => a.res_model === "helpdesk.ticket").length, 0);
});

test("My reports lists only the reporter's own tickets in the team, newest first", async () => {
  const jl = await signIn(MOCK_USER);
  const max = await signIn(MOCK_USER_2);
  await call(jl, "POST", "/feedback", report({ subject: "Erste Meldung" }));
  await call(max, "POST", "/feedback", report({ subject: "Von Max" }));
  await call(jl, "POST", "/feedback", report({ kind: "wish", subject: "Zweite Meldung" }));
  const res = await call(jl, "GET", "/feedback");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((t: { subject: string }) => t.subject), ["Wunsch: Zweite Meldung", "Fehler: Erste Meldung"]);
  assert.equal(res.body[0].stage, "Neu");
  assert.match(res.body[0].url, /id=\d+/);
});

test("signed out, without the request header, or with a bad body, nothing reaches Odoo", async () => {
  assert.equal((await call(null, "POST", "/feedback", report())).status, 401);
  const cookie = await signIn(MOCK_USER);
  assert.equal((await call(cookie, "POST", "/feedback", report(), { "Content-Type": "application/json" })).status, 403);
  const bad = await call(cookie, "POST", "/feedback", report({ subject: "x" }));
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /Betreff/);
  assert.equal((await call(cookie, "POST", "/feedback", report({ screenshot: "data:image/gif;base64,AAAA" }))).status, 400);
  assert.equal(odoo.tickets.length, 0);
});

test("without helpdesk rights the reporter is told who can grant them", async () => {
  await restartWith({ "helpdesk.ticket.create": ["odoo.exceptions.AccessError", "You are not allowed to create 'Ticket'"] });
  const cookie = await signIn(MOCK_USER);
  const res = await call(cookie, "POST", "/feedback", report());
  assert.equal(res.status, 403);
  assert.match(res.body.error, /Kundendienst \/ Benutzer/);
});

test("FACE_FEEDBACK_TEAM picks the team without looking it up", async () => {
  await restartWith({ "helpdesk.team.search_read": ["builtins.Exception", "must not be asked"] }, { FACE_FEEDBACK_TEAM: "3" });
  const cookie = await signIn(MOCK_USER);
  assert.equal((await call(cookie, "POST", "/feedback", report())).status, 201);
  assert.deepEqual(odoo.tickets[0].team_id, [3, "Buchhaltung"]);
});

test("parseFeedback holds the limits", () => {
  assert.throws(() => parseFeedback({ ...report(), kind: "rant" }), FeedbackBadRequest);
  assert.throws(() => parseFeedback({ ...report(), description: "   " }), FeedbackBadRequest);
  assert.throws(() => parseFeedback({ ...report(), description: "x".repeat(10_001) }), FeedbackBadRequest);
  assert.throws(() => parseFeedback({ ...report(), context: { a: { nested: true } } }), FeedbackBadRequest);
  assert.throws(() => parseFeedback({ ...report(), context: { a: "x".repeat(5000) } }), FeedbackBadRequest);
  const big = "data:image/jpeg;base64," + Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64");
  assert.throws(() => parseFeedback({ ...report(), screenshot: big }), /4 MB/);
  const ok = parseFeedback({ ...report(), subject: "  Mit Leerraum  ", screenshot: PNG });
  assert.equal(ok.subject, "Mit Leerraum");
  assert.equal(ok.screenshot?.mimetype, "image/png");
});

test("ticketDescription keeps paragraphs and leaves out an empty details table", () => {
  const html = ticketDescription({ description: "Absatz eins\n\nAbsatz zwei", context: {} });
  assert.equal((html.match(/<p>/g) ?? []).length, 3);
  assert.doesNotMatch(html, /Technische Angaben/);
});
