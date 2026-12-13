/**
 * Verteiler pages in the store (SPEC-verteilerplan.md): every edit is one undo step, an
 * edit that would make the Verteiler wrong changes nothing, and the page survives save and
 * load unchanged.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { VerteilerPage } from "../types";
import { EINSPEISUNG, kennzeichen, kinder, VerteilerFehler } from "../verteiler/model";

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

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
});

const st = () => useSchematicStore.getState();
const page = (id: string) => st().pages.find((p): p is VerteilerPage => p.id === id && p.type === "verteiler")!;

beforeEach(() => {
  st().newSchematic();
});

const B16 = { art: "ls" as const, pole: "1P" as const, kennwerte: { charakteristik: "B" as const, nennstromA: 16 } };
const FI = { art: "fi" as const, pole: "3P+N" as const, kennwerte: { nennstromA: 40, differenzstromMa: 30 } };

describe("Verteiler pages", () => {
  it("are added, opened, renamed, duplicated and removed, each step undoable", () => {
    const id = st().addVerteilerPage();
    expect(id).toMatch(/^verteiler-\d+$/);
    expect(st().activePage).toBe(id);
    expect(page(id).label).toBe("Verteiler 1");
    st().renameVerteilerPage(id, "UV Faxbüro");
    expect(page(id).label).toBe("UV Faxbüro");
    st().undo();
    expect(page(id).label).toBe("Verteiler 1");

    const [q1] = st().addVerteilerElemente(id, EINSPEISUNG, [FI]);
    st().addVerteilerElemente(id, q1, [B16, B16]);
    const copy = st().duplicateVerteilerPage(id);
    expect(copy).not.toBe(id);
    expect(page(copy).label).toBe("Verteiler 1 (Kopie)");
    expect(page(copy).elemente).toEqual(page(id).elemente);

    st().removeVerteilerPage(copy);
    expect(st().pages.some((p) => p.id === copy)).toBe(false);
    st().undo();
    expect(page(copy)).toBeTruthy();
  });

  it("add several circuits as one undo step", () => {
    const id = st().addVerteilerPage();
    const [q1] = st().addVerteilerElemente(id, EINSPEISUNG, [FI]);
    const ids = st().addVerteilerElemente(id, q1, Array.from({ length: 8 }, () => B16));
    expect(ids).toHaveLength(8);
    expect(kinder(page(id), q1)).toHaveLength(8);
    st().undo();
    expect(kinder(page(id), q1)).toHaveLength(0);
    st().redo();
    expect(kinder(page(id), q1)).toHaveLength(8);
  });

  it("change nothing and push no undo step when an edit is refused", () => {
    const id = st().addVerteilerPage();
    const [q1] = st().addVerteilerElemente(id, EINSPEISUNG, [FI]);
    const [f] = st().addVerteilerElemente(id, q1, [B16]);
    const before = page(id);
    const undoSize = st().undoSize;
    expect(() => st().addVerteilerElemente(id, f, [{ art: "schuetz", pole: "3P", kennwerte: {} }])).toThrow(VerteilerFehler);
    expect(() => st().moveVerteilerElement(id, q1, f)).toThrow(VerteilerFehler);
    expect(page(id)).toBe(before);
    expect(st().undoSize).toBe(undoSize);
  });

  it("move, change and remove elements; hand changes for removed ones go too", () => {
    const id = st().addVerteilerPage();
    const [q1, q2] = st().addVerteilerElemente(id, EINSPEISUNG, [FI, FI]);
    const [a, b] = st().addVerteilerElemente(id, q1, [B16, B16]);
    st().moveVerteilerElement(id, b, q1, 0);
    expect(kinder(page(id), q1).map((e) => e.id)).toEqual([b, a]);
    st().updateVerteilerElement(id, a, { bezeichnung: "Licht Faxbüro" });
    expect(page(id).elemente.find((e) => e.id === a)?.bezeichnung).toBe("Licht Faxbüro");
    st().setVerteilerLayout(id, { abstandVorMm: { [q2]: 4, [a]: 2 }, umbruchVor: [q2] });
    st().removeVerteilerElement(id, q1);
    expect(page(id).elemente.map((e) => e.id)).toEqual([q2]);
    expect(page(id).layout).toEqual({ abstandVorMm: { [q2]: 4 }, umbruchVor: [q2] });
  });

  it("write in the derived Kennzeichen in one step", () => {
    const id = st().addVerteilerPage();
    const [q1] = st().addVerteilerElemente(id, EINSPEISUNG, [FI]);
    st().addVerteilerElemente(id, q1, [B16, B16]);
    st().festschreibenVerteilerKennzeichen(id);
    expect(page(id).elemente.map((e) => e.kennzeichen)).toEqual(["-Q1", "-F1.1", "-F1.2"]);
    st().undo();
    expect(page(id).elemente.every((e) => !e.kennzeichen)).toBe(true);
  });

  it("keep notes", () => {
    const id = st().addVerteilerPage();
    const n = st().addVerteilerNotiz(id, { blatt: 4, xMm: 120, yMm: 80, text: "Auf A1 von K1", rahmen: true });
    st().updateVerteilerNotiz(id, n, { text: "Auf A1 von K1/K1.1.1" });
    expect(page(id).notizen).toEqual([{ id: n, blatt: 4, xMm: 120, yMm: 80, text: "Auf A1 von K1/K1.1.1", rahmen: true }]);
    st().removeVerteilerNotiz(id, n);
    expect(page(id).notizen).toEqual([]);
  });

  it("survive save and load unchanged, and a new page after loading gets a fresh id", () => {
    const id = st().addVerteilerPage("UV EG");
    const [q1] = st().addVerteilerElemente(id, EINSPEISUNG, [FI]);
    st().addVerteilerElemente(id, q1, [{ ...B16, abgaenge: [{ ziel: "Herren WC", klemmleiste: "-X3", klemmen: [{ nr: "6", leiter: "L1", farbe: "br" }] }] }]);
    const saved = page(id);
    const file = JSON.parse(JSON.stringify(st().exportToJSON()));
    st().newSchematic();
    expect(st().pages.some((p) => p.type === "verteiler")).toBe(false);
    st().importFromJSON(file);
    expect(page(id)).toEqual(saved);
    expect(kennzeichen(page(id)).get(q1)).toBe("-Q1");
    const next = st().addVerteilerPage();
    expect(next).not.toBe(id);
  });
});

describe("Circuits on the floor plan", () => {
  it("a new circuit from the selection is one undo step over both pages", () => {
    const v = st().addVerteilerPage();
    const [fi] = st().addVerteilerElemente(v, EINSPEISUNG, [FI]);
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Steckdose" });
    const a = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 50, y: 50 } });
    const b = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 80, y: 50 } });
    const symbols = () => (st().pages.find((p) => p.id === plan) as unknown as { symbols: { id: string; stromkreis?: { pageId: string; abgangId: string } }[] }).symbols;

    const abgangId = st().newStromkreisForSymbols(plan, [a, b], v, fi, "steckdose", "Steckdosen EG");
    expect(kinder(page(v), fi)).toHaveLength(1);
    expect(kinder(page(v), fi)[0].abgaenge[0]).toMatchObject({ id: abgangId, ziel: "Steckdosen EG" });
    expect(symbols().map((s) => s.stromkreis)).toEqual([{ pageId: v, abgangId }, { pageId: v, abgangId }]);

    st().undo();
    expect(kinder(page(v), fi)).toHaveLength(0);
    expect(symbols().every((s) => !s.stromkreis)).toBe(true);

    // Assigning the whole selection is one step as well.
    st().redo();
    st().updateFloorplanSymbols(plan, [a, b], { stromkreis: undefined });
    expect(symbols().every((s) => !s.stromkreis)).toBe(true);
    st().undo();
    expect(symbols().map((s) => s.stromkreis?.abgangId)).toEqual([abgangId, abgangId]);
  });

  it("a place that cannot feed the breaker changes nothing", () => {
    const v = st().addVerteilerPage();
    const [fi] = st().addVerteilerElemente(v, EINSPEISUNG, [{ art: "fi", pole: "1P+N", kennwerte: {} }]);
    const plan = st().addFloorplanPage("EG");
    const g = st().addFloorplanGroup(plan, { label: "Herd" });
    const a = st().addFloorplanSymbol(plan, { groupId: g, positionMm: { x: 50, y: 50 } });
    const before = st().pages;
    expect(() => st().newStromkreisForSymbols(plan, [a], v, fi, "herd", "Herd")).toThrow(VerteilerFehler);
    expect(st().pages).toBe(before);
  });
});
