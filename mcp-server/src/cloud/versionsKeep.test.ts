// SPEC-zeichnung-versionen.md, „Ausdünnen“ (Task 74): 24 h all, then one a day up to
// 30 days, then one a week; named versions and the newest always stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, versionsToKeep, weekKey, type KeepCandidate } from "./versionsKeep.js";
import { blobRefsIn, extractBlobs, insertBlobs } from "../drawingBlobs.generated.js";
import { createHash } from "node:crypto";

const H = 3600 * 1000;
const D = 24 * H;
/** Monday 30.11.2026, 12:00 in Berlin (11:00 UTC). */
const NOW = Date.UTC(2026, 10, 30, 11, 0, 0);

let nextId = 1;
const v = (agoMs: number, named = false): KeepCandidate => ({ id: nextId++, createdAt: NOW - agoMs, named });
const kept = (vs: KeepCandidate[]) => [...versionsToKeep(vs, NOW)].sort((a, b) => a - b);

test("keeps everything from the last 24 hours", () => {
  const vs = [v(1000), v(2 * H), v(10 * H), v(23.9 * H)];
  assert.deepEqual(kept(vs), vs.map((x) => x.id));
});

test("keeps the newest of each day between 24 hours and 30 days", () => {
  // Saturday 28.11. in Berlin: 09:00, 14:00, 20:00 local (UTC+1).
  const sat = (h: number) => ({ id: nextId++, createdAt: Date.UTC(2026, 10, 28, h - 1), named: false });
  const a = sat(9), b = sat(14), c = sat(20);
  const older = v(5 * D);
  assert.deepEqual(kept([a, b, c, older]).sort(), [c.id, older.id].sort());
});

test("counts days in Berlin time, not UTC", () => {
  // 27.11. 23:30 UTC is already 28.11. 00:30 in Berlin — same day as 28.11. 10:00.
  const early = { id: nextId++, createdAt: Date.UTC(2026, 10, 27, 23, 30), named: false };
  const later = { id: nextId++, createdAt: Date.UTC(2026, 10, 28, 9, 0), named: false };
  assert.equal(dayKey(early.createdAt), "2026-11-28");
  assert.deepEqual(kept([early, later]), [later.id]);
});

test("keeps the newest of each ISO week beyond 30 days", () => {
  // Week 41/2026: Monday 05.10. to Sunday 11.10.
  const mon = { id: nextId++, createdAt: Date.UTC(2026, 9, 5, 10), named: false };
  const sun = { id: nextId++, createdAt: Date.UTC(2026, 9, 11, 10), named: false };
  const nextMon = { id: nextId++, createdAt: Date.UTC(2026, 9, 12, 10), named: false };
  assert.equal(weekKey(mon.createdAt), "2026-W41");
  assert.equal(weekKey(sun.createdAt), "2026-W41");
  assert.equal(weekKey(nextMon.createdAt), "2026-W42");
  const newest = v(0);
  assert.deepEqual(kept([mon, sun, nextMon, newest]).sort(), [sun.id, nextMon.id, newest.id].sort());
});

test("ISO weeks at the turn of the year", () => {
  assert.equal(weekKey(Date.UTC(2027, 0, 1, 12)), "2026-W53"); // Friday 01.01.2027
  assert.equal(weekKey(Date.UTC(2027, 0, 4, 12)), "2027-W01"); // Monday 04.01.2027
  assert.equal(weekKey(Date.UTC(2025, 11, 29, 12)), "2026-W01"); // Monday 29.12.2025
});

test("named versions always stay, beside the newest of their day", () => {
  const named = v(3 * D + 2 * H, true);
  const newestOfDay = v(3 * D);
  const plain = v(3 * D + 4 * H);
  const ancientNamed = v(400 * D, true);
  const ancientPlain = v(400 * D + H);
  assert.deepEqual(
    kept([named, newestOfDay, plain, ancientNamed, ancientPlain]).sort(),
    [named.id, newestOfDay.id, ancientNamed.id].sort(),
  );
});

test("the newest version stays even when it is old", () => {
  const only = v(90 * D);
  const before = v(90 * D + H);
  assert.deepEqual(kept([before, only]), [only.id]);
  assert.deepEqual(kept([]), []);
});

test("thinning a month of saves every 2 minutes during work hours", () => {
  const vs: KeepCandidate[] = [];
  for (let day = 0; day < 60; day++) {
    for (let min = 0; min < 8 * 60; min += 2) vs.push(v(day * D + min * 60 * 1000));
  }
  const keep = versionsToKeep(vs, NOW);
  // 24 h: one working day of points (240) plus at most one per day for 30 days and one
  // per week for the rest — far below the 14 400 points made.
  assert.ok(keep.size < 240 + 31 + 6, `kept ${keep.size}`);
  assert.ok(keep.size > 240);
});

test("the backend's copy of drawingBlobs puts contents back byte-equal", async () => {
  const hash = async (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
  const pdf = "data:application/pdf;base64," + "J".repeat(70_000);
  const drawing = { pages: [{ underlay: { src: pdf } }] };
  const { data, blobs } = await extractBlobs(drawing, hash);
  assert.deepEqual(blobRefsIn(data), [await hash(pdf)]);
  assert.equal(JSON.stringify(insertBlobs(data, (h) => blobs.get(h))), JSON.stringify(drawing));
});
