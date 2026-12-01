/**
 * The level map's data in the store and at the edges of the app: settings on the page, the
 * device behind a symbol, templates going to Odoo and coming in from a file
 * (SPEC-lautsprecher-pegel.md, Task 4).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { templates as audacTemplates } from "../devices/audac-speakers";
import { loadSpeakerAcoustics } from "../speakerAcousticsData";
import { collectSpeakers } from "../speakerPlacement";
import { datasheetAcoustics, speakerVoltageV } from "../speakerSpl";
import { checkStoredTemplate, parseTemplateInput } from "../mcp/templateValidation";
import { parseJsonImport } from "../import/parseJson";
import { DEFAULT_SPL_MAP, type DeviceData, type FloorplanPage, type SchematicNode } from "../types";

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

let store: typeof import("../store");

beforeAll(async () => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  store = await import("../store");
  await loadSpeakerAcoustics(["audac"]);
});

const viro5 = audacTemplates.find((t) => t.modelNumber === "VIRO5")!;
const cira = audacTemplates.find((t) => t.planSymbol?.footprint === "height" && t.speakerLoad?.tapsW?.length)!;

function deviceNode(id: string, data: Partial<DeviceData>): SchematicNode {
  return { id, type: "device", position: { x: 0, y: 0 }, data: { label: id, deviceType: "speaker", ports: [], ...data } as DeviceData } as SchematicNode;
}

describe("speakerDeviceLookup", () => {
  it("finds a library loudspeaker's acoustics, load and mounting through its template", () => {
    const nodes = [deviceNode("n1", { templateId: viro5.id })];
    const info = store.speakerDeviceLookup({ customTemplates: [], nodes })("n1")!;
    expect(info.isSpeaker).toBe(true);
    expect(info.acoustics?.source).toBe("gll");
    expect(info.acoustics?.origin?.file).toBe("VIRO5-V10.gll");
    expect(info.load).toEqual(viro5.speakerLoad);
    expect(info.planSymbol?.shape).toBe("square");
  });

  it("puts a VIRO5 on a 100 V line with a 15 W transformer at the right voltage", () => {
    const nodes = [deviceNode("n1", { templateId: viro5.id })];
    const { speakers } = collectSpeakers(
      {
        symbols: [{ id: "s1", groupId: "g", deviceNodeId: "n1", positionMm: { x: 0, y: 0 }, label: "1.1", lineNo: "1" }],
        groups: [{ id: "g" }],
        lines: [{ lineNo: "1", mode: "100v", tapW: 15 }],
      },
      store.speakerDeviceLookup({ customTemplates: [], nodes }),
    );
    // 15 W into the VIRO5's 8 Ω: 10.95 V at the driver.
    expect(speakers[0].voltageV).toBeCloseTo(speakerVoltageV({ powerW: 15, impedanceOhm: 8 }), 6);
    expect(speakers[0].voltageV).toBeCloseTo(10.954, 3);
    expect(speakers[0].aim).toBe("horizontal");
  });

  it("lets the device's own data win over the template's", () => {
    const own = datasheetAcoustics({ sensitivityDb: 99, coverageDeg: 60 });
    const nodes = [deviceNode("n1", { templateId: viro5.id, speakerAcoustics: own })];
    expect(store.speakerDeviceLookup({ customTemplates: [], nodes })("n1")!.acoustics).toBe(own);
  });

  it("knows a ceiling speaker lies in the ceiling, and a loudspeaker without data as one without", () => {
    const nodes = [deviceNode("c", { templateId: cira.id }), deviceNode("x", { manufacturer: "Acme", modelNumber: "X1" })];
    const lookup = store.speakerDeviceLookup({ customTemplates: [], nodes });
    expect(lookup("c")!.planSymbol?.footprint).toBe("height");
    expect(lookup("x")).toMatchObject({ isSpeaker: true, acoustics: undefined });
    expect(lookup("gone")).toBeUndefined();
  });
});

describe("updateFloorplanSplMap", () => {
  const page = (id: string) => store.useSchematicStore.getState().pages.find((p) => p.id === id) as FloorplanPage;

  it("leaves a plan without a level map alone until it is switched on", () => {
    const id = store.useSchematicStore.getState().addFloorplanPage("Saal", "loudspeaker");
    expect(page(id).splMap).toBeUndefined();
    expect(page(id).listeningAreas).toBeUndefined();

    store.useSchematicStore.getState().updateFloorplanSplMap(id, { visible: true });
    expect(page(id).splMap).toEqual({ ...DEFAULT_SPL_MAP, visible: true });

    store.useSchematicStore.getState().updateFloorplanSplMap(id, { quantity: 2000, earHeightM: 1.7 });
    expect(page(id).splMap).toEqual({ ...DEFAULT_SPL_MAP, visible: true, quantity: 2000, earHeightM: 1.7 });
  });

  it("is one step for undo", () => {
    const id = store.useSchematicStore.getState().addFloorplanPage("Foyer", "loudspeaker");
    store.useSchematicStore.getState().updateFloorplanSplMap(id, { visible: true });
    store.useSchematicStore.getState().undo();
    expect(page(id).splMap).toBeUndefined();
  });
});

describe("listening areas", () => {
  const st = () => store.useSchematicStore.getState();
  const page = (id: string) => st().pages.find((p) => p.id === id) as FloorplanPage;
  const rect = [{ x: 10, y: 10 }, { x: 60, y: 10 }, { x: 60, y: 40 }, { x: 10, y: 40 }];

  it("are added, numbered within their plan, changed and removed", () => {
    const id = st().addFloorplanPage("Gastraum", "loudspeaker");
    const a = st().addFloorplanListeningArea(id, { pointsMm: rect });
    const b = st().addFloorplanListeningArea(id, { pointsMm: rect, name: "Bar" });
    expect([a, b]).toEqual(["la-1", "la-2"]);
    expect(page(id).listeningAreas!.map((x) => x.name)).toEqual([undefined, "Bar"]);
    // The outline is the plan's own copy.
    expect(page(id).listeningAreas![0].pointsMm).not.toBe(rect);

    st().updateFloorplanListeningArea(id, a, { name: "Saal", pointsMm: [...rect, { x: 5, y: 25 }] });
    expect(page(id).listeningAreas![0]).toMatchObject({ id: "la-1", name: "Saal" });
    expect(page(id).listeningAreas![0].pointsMm).toHaveLength(5);
    st().updateFloorplanListeningArea(id, a, { name: "  " });
    expect(page(id).listeningAreas![0].name).toBeUndefined();

    st().removeFloorplanListeningArea(id, a);
    expect(page(id).listeningAreas!.map((x) => x.id)).toEqual(["la-2"]);
    // A new one does not take the number of the one still there.
    expect(st().addFloorplanListeningArea(id, { pointsMm: rect })).toBe("la-3");
  });

  it("leave no empty list behind, and every change is one step for undo", () => {
    const id = st().addFloorplanPage("Foyer 2", "loudspeaker");
    const a = st().addFloorplanListeningArea(id, { pointsMm: rect });
    st().removeFloorplanListeningArea(id, a);
    expect("listeningAreas" in page(id)).toBe(false);
    st().undo();
    expect(page(id).listeningAreas).toHaveLength(1);
    st().undo();
    expect(page(id).listeningAreas).toBeUndefined();
  });
});

describe("templates with acoustic data", () => {
  const acoustics = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });
  const template = { id: "t1", label: "Box", deviceType: "speaker", ports: [], speakerAcoustics: acoustics };

  it("may be stored in the central library", () => {
    expect(checkStoredTemplate(template)).toBeNull();
    // A whole GLL-derived pattern still fits the size limit.
    const full = { ...template, speakerAcoustics: store.speakerDeviceLookup({ customTemplates: [], nodes: [deviceNode("n", { templateId: viro5.id })] })("n")!.acoustics };
    expect(checkStoredTemplate(JSON.parse(JSON.stringify(full)))).toBeNull();
  });

  it("keep their data when Claude changes something else about them", () => {
    const result = parseTemplateInput({ templateId: "t1", baseVersion: 0, shortName: "Box 2" }, { mode: "update", base: { ...template, version: 0 } });
    expect("template" in result && result.template.speakerAcoustics).toEqual(acoustics);
  });

  it("cannot have a pattern typed in through the connector", () => {
    const result = parseTemplateInput({ label: "Box", deviceType: "speaker", speakerAcoustics: acoustics }, { mode: "create" });
    expect("error" in result && result.error).toContain("speakerAcoustics");
  });

  it("survive the JSON import, with a missing band coming back as not carried", () => {
    const raw = JSON.parse(JSON.stringify({ ...template, speakerAcoustics: { ...acoustics, sensitivityDb: [null, ...acoustics.sensitivityDb.slice(1)] } }));
    const parsed = parseJsonImport(JSON.stringify([raw]));
    const imported = parsed.templates[0].template.speakerAcoustics!;
    expect(imported.sensitivityDb[0]).toBeNaN();
    expect(imported.polarH).toEqual(acoustics.polarH);
  });

  it("lose data that is not a pattern on import, not the template", () => {
    const parsed = parseJsonImport(JSON.stringify([{ ...template, speakerAcoustics: { source: "gll", sensitivityDb: [90] } }]));
    expect(parsed.templates).toHaveLength(1);
    expect(parsed.templates[0].template.speakerAcoustics).toBeUndefined();
  });
});
