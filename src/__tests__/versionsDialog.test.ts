/**
 * The versions dialog (SPEC-zeichnung-versionen.md, Task 79): grouped by day, why and who,
 * and a reader sees restore and naming greyed out with the reason — copying stays open.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { VersionSummary } from "../drawingVersions";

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

let vd: typeof import("../components/VersionsDialog");
let i18n: typeof import("../i18n");

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = memoryStorage();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = memoryStorage();
  i18n = await import("../i18n");
  i18n.setLocale("de");
  vd = await import("../components/VersionsDialog");
});

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 1, 15, 0);
const v = (id: number, createdAt: number, extra: Partial<VersionSummary> = {}): VersionSummary => ({
  id, createdAt, by: "Jean-Luc Doijen", reason: "save", named: false, sizeBytes: 2048, ...extra,
});

const VERSIONS = [
  v(1, at(2026, 11, 28, 9, 30), { reason: "manual", named: true, label: "Abnahme" }),
  v(2, at(2026, 11, 30, 17, 5), { reason: "claude", by: "Max Mustermann" }),
  v(3, at(2026, 12, 1, 8, 15), { reason: "before-action", action: "Arrange rooms" }),
  v(4, at(2026, 12, 1, 14, 40), { sizeBytes: 3_500_000 }),
];

describe("helpers", () => {
  it("groups by local day, newest first", () => {
    const groups = vd.groupByDay(VERSIONS);
    expect(groups.map((g) => g.items.map((x) => x.id))).toEqual([[4, 3], [2], [1]]);
  });

  it("says why, in German", () => {
    const t = i18n.t;
    expect(VERSIONS.map((x) => vd.reasonText(x, t))).toEqual([
      "Von Hand angelegt",
      "Vor Änderungen durch Claude",
      "Vor: Orte anordnen",
      "Gespeichert",
    ]);
    expect(vd.dayHeading(at(2026, 12, 1, 0), NOW, t)).toBe("Heute");
    expect(vd.dayHeading(at(2026, 11, 30, 0), NOW, t)).toBe("Gestern");
    expect(vd.dayHeading(at(2026, 11, 28, 0), NOW, t)).toContain("28. November 2026");
  });

  it("gives sizes a reader can take in", () => {
    expect(vd.formatSize(900)).toBe("900 B");
    expect(vd.formatSize(2048)).toBe("2 KB");
    expect(vd.formatSize(3_500_000)).toBe("3,3 MB");
  });
});

describe("the list", () => {
  const render = (editing: boolean) =>
    renderToStaticMarkup(
      createElement(vd.VersionsList, {
        versions: VERSIONS,
        editing,
        busy: false,
        now: NOW,
        onRestore: () => undefined,
        onName: () => undefined,
        onCopy: () => undefined,
      }),
    );
  const buttons = (html: string, action: string) => [...html.matchAll(new RegExp(`<button[^>]*data-action="${action}"[^>]*>`, "g"))].map((m) => m[0]);

  it("shows day, time, why, who and size, the name in bold", () => {
    const html = render(true);
    expect(html).toContain("Heute");
    expect(html).toContain("Gestern");
    expect(html).toContain("14:40");
    expect(html).toContain("<strong>Abnahme</strong>");
    expect(html).toContain("Max Mustermann");
    expect(html).toContain("3,3 MB");
    expect(buttons(html, "restore").every((b) => !b.includes(" disabled=\"\""))).toBe(true);
  });

  it("a reader sees restore and naming greyed out with the reason, copying open", () => {
    const html = render(false);
    const restore = buttons(html, "restore");
    expect(restore).toHaveLength(4);
    expect(restore.every((b) => b.includes(" disabled=\"\"") && b.includes("Das kann nur der Tab, der die Zeichnung bearbeitet."))).toBe(true);
    expect(buttons(html, "name").every((b) => b.includes(" disabled=\"\""))).toBe(true);
    expect(buttons(html, "copy").every((b) => !b.includes(" disabled=\"\""))).toBe(true);
  });

  it("says what to do when there is nothing yet", () => {
    const html = renderToStaticMarkup(
      createElement(vd.VersionsList, { versions: [], editing: true, busy: false, now: NOW, onRestore: () => {}, onName: () => {}, onCopy: () => {} }),
    );
    expect(html).toContain("jedes Speichern nach Odoo legt eine an");
  });
});
