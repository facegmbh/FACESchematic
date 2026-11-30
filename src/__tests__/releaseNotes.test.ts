import { describe, expect, it } from "vitest";
import {
  RELEASE_NOTES,
  newestNoteId,
  notesToShow,
  noteDate,
  type ReleaseNote,
} from "../releaseNotes";

const NOTES: ReleaseNote[] = [
  { id: "2026-11-30b", items: [{ area: "Grundriss", text: "c" }] },
  { id: "2026-11-30", items: [{ area: "Grundriss", text: "b" }] },
  { id: "2026-11-10", items: [{ area: "Verteiler", text: "a" }] },
];

describe("notesToShow", () => {
  it("shows only what came after the last seen note", () => {
    expect(notesToShow(NOTES, "2026-11-30", true, "2026-12-01").map((n) => n.id)).toEqual(["2026-11-30b"]);
    expect(notesToShow(NOTES, "2026-11-10", true, "2026-12-01").map((n) => n.id)).toEqual(["2026-11-30b", "2026-11-30"]);
  });

  it("shows nothing when the user has seen the newest note", () => {
    expect(notesToShow(NOTES, "2026-11-30b", true, "2026-12-01")).toEqual([]);
  });

  it("shows nothing to someone opening the app for the first time", () => {
    expect(notesToShow(NOTES, null, false, "2026-12-01")).toEqual([]);
  });

  it("shows the last 14 days to a returning user who has never seen a note", () => {
    // The day this feature ships: everyone is returning, nobody has a marker yet.
    expect(notesToShow(NOTES, null, true, "2026-12-01").map((n) => n.id)).toEqual(["2026-11-30b", "2026-11-30"]);
    expect(notesToShow(NOTES, null, true, "2026-11-24").map((n) => n.id)).toEqual(["2026-11-30b", "2026-11-30", "2026-11-10"]);
  });
});

describe("helpers", () => {
  it("newest id is the first entry", () => {
    expect(newestNoteId(NOTES)).toBe("2026-11-30b");
    expect(newestNoteId([])).toBeNull();
  });

  it("date of an id drops the same-day suffix", () => {
    expect(noteDate("2026-11-30b")).toBe("2026-11-30");
  });
});

describe("RELEASE_NOTES (the real list)", () => {
  it("has well-formed, unique ids, newest first", () => {
    const ids = RELEASE_NOTES.map((n) => n.id);
    for (const id of ids) expect(id).toMatch(/^\d{4}-\d{2}-\d{2}[b-z]?$/);
    for (let i = 1; i < ids.length; i++) expect(ids[i - 1] > ids[i]).toBe(true);
  });

  it("every entry says something", () => {
    for (const n of RELEASE_NOTES) {
      expect(n.items.length).toBeGreaterThan(0);
      for (const item of n.items) {
        expect(item.area.trim()).not.toBe("");
        expect(item.text.trim()).not.toBe("");
      }
    }
  });
});
