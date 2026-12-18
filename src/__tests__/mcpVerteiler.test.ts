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

type AddResult = {
  added: number; failed: number;
  results: ({ index: number; ok: true; elementId: string; kennzeichen: string; children?: AddResult["results"] } | { index: number; ok: false; error: string })[];
};

describe("add_verteiler_elements", () => {
  function leer(): string {
    return (handlers.create_verteiler({ label: "UV" }) as Summary).pageId;
  }

  it("builds an FI with four LS and their cables in one call and one undo step, as the editor would", () => {
    const pageId = leer();
    const before = useSchematicStore.getState().undoSize;
    const res = handlers.add_verteiler_elements({
      pageId,
      elements: [{
        art: "fi", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" },
        children: ["Küche", "Bad", "Flur", "Wohnen"].map((ziel) => ({
          art: "ls", kennwerte: { charakteristik: "B", nennstromA: 16 }, bezeichnung: ziel, abgaenge: [{ ziel }],
        })),
      }],
    }) as AddResult;
    expect(useSchematicStore.getState().undoSize).toBe(before + 1);
    expect(res).toMatchObject({ added: 5, failed: 0 });
    const fi = res.results[0] as Extract<AddResult["results"][number], { ok: true }>;
    expect(fi.kennzeichen).toBe("-Q1");
    expect(fi.children!.map((c) => (c.ok ? c.kennzeichen : c.error))).toEqual(["-F1.1", "-F1.2", "-F1.3", "-F1.4"]);
    const page = verteiler(pageId);
    expect(page.elemente.find((e) => e.art === "fi")!.pole).toBe("3P+N");
    const ls = page.elemente.filter((e) => e.art === "ls");
    expect(ls.map((e) => e.pole)).toEqual(["1P", "1P", "1P", "1P"]);
    expect(ls.map((e) => e.abgaenge[0].klemmen.map((k) => k.nr || k.leiter).join(","))).toEqual(["1,N,PE", "2,N,PE", "3,N,PE", "4,N,PE"]);
    expect(ls[0].abgaenge[0]).toMatchObject({ ziel: "Küche", klemmleiste: "-X1", leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 1.5 } });
  });

  it("takes strip, terminals and cable as given, three-phase too", () => {
    const pageId = leer();
    handlers.add_verteiler_elements({
      pageId,
      elements: [
        { art: "ls", pole: "3P", kennwerte: { charakteristik: "B", nennstromA: 16 }, abgaenge: [{ ziel: "Herd", klemmleiste: "X2" }] },
        { art: "ls", abgaenge: [{ ziel: "Licht", klemmleiste: "-X2", klemmen: "7, N", leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 1.5, laengeM: 18 }, stufe: "A" }] },
      ],
    });
    const [herd, licht] = verteiler(pageId).elemente;
    expect(herd.abgaenge[0].klemmleiste).toBe("-X2");
    expect(herd.abgaenge[0].klemmen.map((k) => `${k.nr}${k.leiter}`)).toEqual(["1L1", "2L2", "3L3", "N", "PE"]);
    expect(herd.abgaenge[0].leitung).toMatchObject({ adern: 5 });
    expect(licht.abgaenge[0].klemmen.map((k) => `${k.nr}${k.leiter}`)).toEqual(["7L1", "N"]);
    expect(licht.abgaenge[0]).toMatchObject({ stufe: "A", leitung: { laengeM: 18 } });
  });

  it("addresses the feeder by Kennzeichen and inserts at an index", () => {
    const pageId = leer();
    handlers.add_verteiler_elements({ pageId, elements: [{ art: "fi", children: [{ art: "ls", bezeichnung: "a" }, { art: "ls", bezeichnung: "c" }] }] });
    const res = handlers.add_verteiler_elements({ pageId, parent: "Q1", index: 1, elements: [{ art: "ls", bezeichnung: "b" }] }) as AddResult;
    expect(res.results[0]).toMatchObject({ ok: true, kennzeichen: "-F1.2" });
    const fi = verteiler(pageId).elemente.find((e) => e.art === "fi")!;
    expect(verteiler(pageId).elemente.filter((e) => e.parentId === fi.id).map((e) => e.bezeichnung)).toEqual(["a", "b", "c"]);
    expect(() => handlers.add_verteiler_elements({ pageId, parent: "-Q7", elements: [{ art: "ls" }] })).toThrow(/list_verteiler/);
  });

  it("refuses a template on an LS with a clear word, but keeps the other entries", () => {
    const pageId = leer();
    const res = handlers.add_verteiler_elements({
      pageId,
      elements: [{ art: "ls", templateId: "abb-s201-b16" }, { art: "ls", bezeichnung: "ok" }],
    }) as AddResult;
    expect(res).toMatchObject({ added: 1, failed: 1 });
    const err = res.results[0] as { error: string };
    expect(err.error).toMatch(/built-in kind/);
    expect(err.error).toMatch(/elements\[0\]/);
    expect(verteiler(pageId).elemente.map((e) => e.bezeichnung)).toEqual(["ok"]);
  });

  it("takes width, maker and channels from a DIN-rail template", () => {
    useSchematicStore.setState({
      customTemplates: [{
        id: "mdt-akk-0416", deviceType: "other", label: "MDT AKK-0416.03", manufacturer: "MDT", modelNumber: "AKK-0416.03", ports: [],
        verteiler: { teBreite: 4, klemmen: [], kanaele: ["A", "B", "C", "D"].map((nr) => ({ nr, art: "schliesser" as const })) },
      }],
    } as never);
    const pageId = leer();
    const res = handlers.add_verteiler_elements({
      pageId,
      elements: [{ art: "aktor", system: "knx", templateId: "mdt-akk-0416", kanaele: [{ nr: "B", bezeichnung: "Licht Flur", abgaenge: [{ ziel: "Flur" }] }] }],
    }) as AddResult;
    expect(res.failed).toBe(0);
    const aktor = verteiler(pageId).elemente[0];
    expect(aktor).toMatchObject({ templateId: "mdt-akk-0416", hersteller: "MDT", artikel: "AKK-0416.03", teBreite: 4 });
    expect(aktor.kanaele!.map((k) => k.nr)).toEqual(["A", "B", "C", "D"]);
    expect(aktor.kanaele![1]).toMatchObject({ bezeichnung: "Licht Flur", abgaenge: [expect.objectContaining({ ziel: "Flur" })] });
    const bad = handlers.add_verteiler_elements({ pageId, elements: [{ art: "aktor", templateId: "mdt-akk-0416", kanaele: [{ nr: "E" }] }] }) as AddResult;
    expect((bad.results[0] as { error: string }).error).toMatch(/A, B, C, D/);
    useSchematicStore.setState({ customTemplates: [] } as never);
  });

  it("reports what the model refuses (more poles than the feeder has) and skips that entry's children", () => {
    const pageId = leer();
    handlers.update_verteiler({ pageId, einspeisung: { leiter: "L1NPE" } });
    const res = handlers.add_verteiler_elements({ pageId, elements: [{ art: "ls", pole: "3P", children: [{ art: "aktor" }] }] }) as AddResult;
    expect(res).toMatchObject({ added: 0, failed: 1 });
    expect((res.results[0] as { error: string }).error).toMatch(/Phase/);
    expect(verteiler(pageId).elemente).toEqual([]);
  });

  it("refuses an empty or oversized call and nonsense values", () => {
    const pageId = leer();
    expect(() => handlers.add_verteiler_elements({ pageId, elements: [] })).toThrow(/non-empty/);
    expect(() => handlers.add_verteiler_elements({ pageId, elements: Array.from({ length: 101 }, () => ({ art: "ls" })) })).toThrow(/At most 100/);
    const res = handlers.add_verteiler_elements({ pageId, elements: [{ art: "rcd" }, { art: "ls", kennwerte: { charakteristik: "X" } }, { art: "ls", pole: "3P", phase: "L2" }] }) as AddResult;
    expect(res.failed).toBe(3);
  });
});
