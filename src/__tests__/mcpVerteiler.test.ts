/**
 * Handler-level tests for the Verteiler MCP tools (SPEC-verteiler-mcp.md). The handlers
 * reuse the model of src/verteiler/model.ts through the store actions; these tests check
 * what Claude sees and that a call does what the same clicks in the editor would.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { VerteilerPage } from "../types";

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
let handlers: typeof import("../mcpBridge")["handlers"];

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  ({ useSchematicStore } = await import("../store"));
  ({ handlers } = await import("../mcpBridge"));
});

beforeEach(() => {
  useSchematicStore.setState({ nodes: [], edges: [], pages: [] });
});

function verteiler(id: string): VerteilerPage {
  return useSchematicStore.getState().pages.find((p): p is VerteilerPage => p.id === id && p.type === "verteiler")!;
}

type AbgangSummary = { abgangId: string; ziel: string; klemmleiste?: string; klemmen: string; leitung?: string; stufe?: string };
type ElementSummary = {
  elementId: string; kennzeichen: string; kennzeichenFest: boolean; art: string; pole: string; phase?: string;
  schutz?: string; bezeichnung?: string; templateId?: string;
  abgaenge: AbgangSummary[]; kanaele?: { nr: string; abgaenge: AbgangSummary[] }[]; children: ElementSummary[];
};
type Summary = {
  pageId: string; label: string; titel: string; darstellung: string;
  einspeisung: { netzform: string; leiter: string };
  elementCount: number; abgangCount: number;
  elements: ElementSummary[];
  knxLinien: unknown[];
  aufbau: { gehaeuse?: string; reihen: unknown[]; reserveProzent: number; standard: boolean };
  befunde: { art: string; text: string; elementId?: string }[];
};

/** FI with two LS, each LS one cable — the way the editor builds it. */
function beispiel(): string {
  const s = useSchematicStore.getState();
  const pageId = s.addVerteilerPage("UV Küche");
  const [fi] = s.addVerteilerElemente(pageId, "einspeisung", [
    { art: "fi", pole: "4P", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" } },
  ]);
  s.addVerteilerElemente(pageId, fi, [
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 }, bezeichnung: "Steckdosen",
      abgaenge: [{ ziel: "Küche Steckdosen", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }] },
    { art: "ls", pole: "3P", kennwerte: { charakteristik: "B", nennstromA: 16 }, bezeichnung: "Herd" },
  ]);
  return pageId;
}

describe("list_verteiler", () => {
  it("lists nothing when there is no Verteiler", () => {
    const res = handlers.list_verteiler({}) as { pageCount: number; pages: Summary[] };
    expect(res.pageCount).toBe(0);
    expect(res.pages).toEqual([]);
  });

  it("reports the tree with derived Kennzeichen, protection, phases and cables", () => {
    const pageId = beispiel();
    const res = handlers.list_verteiler({}) as { pageCount: number; pages: Summary[] };
    expect(res.pageCount).toBe(1);
    const p = res.pages[0];
    expect(p.pageId).toBe(pageId);
    expect(p.label).toBe("UV Küche");
    expect(p.einspeisung).toMatchObject({ netzform: "TN-S", leiter: "L1L2L3NPE" });
    expect(p.elementCount).toBe(3);
    expect(p.abgangCount).toBe(1);
    expect(p.elements).toHaveLength(1);
    const fi = p.elements[0];
    expect(fi).toMatchObject({ kennzeichen: "-Q1", kennzeichenFest: false, art: "fi", pole: "4P" });
    expect(fi.schutz).toBe("40 A / 30 mA / Typ A");
    expect(fi.children.map((c) => c.kennzeichen)).toEqual(["-F1.1", "-F1.2"]);
    const [steckdosen, herd] = fi.children;
    expect(steckdosen).toMatchObject({ art: "ls", pole: "1P", phase: "L1", schutz: "B16 A", bezeichnung: "Steckdosen" });
    expect(steckdosen.abgaenge).toEqual([
      expect.objectContaining({ ziel: "Küche Steckdosen", klemmleiste: "-X1", klemmen: "1, N, PE", leitung: "NYM-J 3×2,5" }),
    ]);
    expect(herd.phase).toBeUndefined();
    expect(herd.abgaenge).toEqual([]);
  });

  it("says when the enclosure is the proposed standard and names hand-set Kennzeichen", () => {
    const pageId = beispiel();
    const s = useSchematicStore.getState();
    const ls = verteiler(pageId).elemente.find((e) => e.bezeichnung === "Herd")!;
    s.updateVerteilerElement(pageId, ls.id, { kennzeichen: "-F9" });
    const p = (handlers.list_verteiler({ pageId }) as { pages: Summary[] }).pages[0];
    expect(p.aufbau.standard).toBe(true);
    expect(p.aufbau.reihen.length).toBeGreaterThan(0);
    const herd = p.elements[0].children.find((c) => c.bezeichnung === "Herd")!;
    expect(herd).toMatchObject({ kennzeichen: "-F9", kennzeichenFest: true });
  });

  it("reports findings of the check, with their element", () => {
    const pageId = beispiel();
    const s = useSchematicStore.getState();
    const [a, b] = verteiler(pageId).elemente.filter((e) => e.art === "ls");
    s.updateVerteilerElement(pageId, a.id, { kennzeichen: "-F7" });
    s.updateVerteilerElement(pageId, b.id, { kennzeichen: "-F7" });
    const p = (handlers.list_verteiler({ pageId }) as { pages: Summary[] }).pages[0];
    expect(p.befunde).toContainEqual(expect.objectContaining({ art: "fehler", elementId: b.id, text: expect.stringContaining("-F7") }));
  });

  it("filters to one page and rejects an unknown one", () => {
    beispiel();
    const other = useSchematicStore.getState().addVerteilerPage("UV Keller");
    const res = handlers.list_verteiler({ pageId: other }) as { pageCount: number; pages: Summary[] };
    expect(res.pageCount).toBe(1);
    expect(res.pages[0].label).toBe("UV Keller");
    expect(() => handlers.list_verteiler({ pageId: "verteiler-99" })).toThrow(/list_verteiler/);
  });
});

describe("create_verteiler / update_verteiler", () => {
  it("creates a page with its head in one undo step", () => {
    const before = useSchematicStore.getState().undoSize;
    const res = handlers.create_verteiler({
      label: "UV Küche",
      zeichnungsnummer: "UV-01",
      paperId: "iso-a3",
      einspeisung: { netzform: "TN-C-S", vorsicherung: "3×35 A gL in HV", zuleitung: { typ: "NYM-J", adern: 5, querschnittMm2: 10 } },
    }) as Summary & { zeichnungsnummer: string; paperId: string };
    expect(useSchematicStore.getState().undoSize).toBe(before + 1);
    const page = verteiler(res.pageId);
    expect(page.label).toBe("UV Küche");
    expect(page.zeichnungsnummer).toBe("UV-01");
    expect(page.paperId).toBe("iso-a3");
    expect(page.einspeisung).toEqual({ netzform: "TN-C-S", leiter: "L1L2L3NPE", vorsicherung: "3×35 A gL in HV", zuleitung: { typ: "NYM-J", adern: 5, querschnittMm2: 10 } });
    expect(page.titel).toContain("Verteilerdokumentation");
    expect(res.elements).toEqual([]);
  });

  it("refuses a page without a name and values it does not know", () => {
    expect(() => handlers.create_verteiler({})).toThrow(/label/);
    expect(() => handlers.create_verteiler({ label: "X", paperId: "iso-a1" })).toThrow(/paperId/);
    expect(() => handlers.create_verteiler({ label: "X", einspeisung: { netzform: "IT" } })).toThrow(/netzform/);
    expect(useSchematicStore.getState().pages).toHaveLength(0);
  });

  it("changes only the fields given, merges the Einspeisung and keeps hand placements", () => {
    const pageId = beispiel();
    const s = useSchematicStore.getState();
    s.updateVerteilerPage(pageId, { aufbau: { reihen: [{ teLaenge: 12, art: "geraete" }], reserveProzent: 20, platz: { "el-2": { reihe: 0 } } } });
    const before = useSchematicStore.getState().undoSize;
    handlers.update_verteiler({
      pageId,
      darstellung: "einpolig",
      einspeisung: { leiter: "L1L2L3PEN" },
      aufbau: { gehaeuse: "Hager Volta VA48N", reihen: [{ teLaenge: 12 }, { teLaenge: 12, art: "klemmen" }] },
      listen: { aktoren: false },
    });
    expect(useSchematicStore.getState().undoSize).toBe(before + 1);
    const page = verteiler(pageId);
    expect(page.darstellung).toBe("einpolig");
    expect(page.label).toBe("UV Küche");
    expect(page.einspeisung).toEqual({ netzform: "TN-S", leiter: "L1L2L3PEN" });
    expect(page.aufbau).toEqual({
      gehaeuse: "Hager Volta VA48N",
      reihen: [{ teLaenge: 12, art: "geraete" }, { teLaenge: 12, art: "klemmen" }],
      reserveProzent: 20,
      platz: { "el-2": { reihe: 0 } },
    });
    expect(page.listen).toEqual({ aktoren: false });
  });

  it("replaces the KNX lines, keeping ids that are passed", () => {
    const pageId = beispiel();
    handlers.update_verteiler({ pageId, knxLinien: [{ adresse: "1.1", geraete: [{ art: "netzteil", kennzeichen: "-T1" }] }] });
    const [linie] = verteiler(pageId).knxLinien;
    expect(linie).toEqual({ id: "knx-1", adresse: "1.1", geraete: [{ id: "knx-1-g-1", art: "netzteil", kennzeichen: "-T1" }] });
    handlers.update_verteiler({ pageId, knxLinien: [{ id: "knx-1", adresse: "1.2" }, { adresse: "1.3" }] });
    expect(verteiler(pageId).knxLinien.map((l) => [l.id, l.adresse])).toEqual([["knx-1", "1.2"], ["knx-2", "1.3"]]);
  });

  it("refuses an update without changes or for an unknown page", () => {
    const pageId = beispiel();
    expect(() => handlers.update_verteiler({ pageId })).toThrow(/Nothing to change/);
    expect(() => handlers.update_verteiler({ pageId: "nope", label: "x" })).toThrow(/list_verteiler/);
    expect(() => handlers.update_verteiler({ pageId, aufbau: { reihen: [] } })).toThrow(/at least one rail/);
  });
});
