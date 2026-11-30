/**
 * Task 67 (SPEC-verteiler-aufbau.md): terminal blocks and their accessories as library templates.
 * The `klemme` block is checked strictly — widths come off datasheets, so a part on the rail
 * without one must say why — and survives the JSON import and Claude's create/update.
 */
import { describe, expect, it } from "vitest";
import { klemmeProblem, parseTemplateInput, checkStoredTemplate } from "../mcp/templateValidation";
import { parseJsonImport } from "../import/parseJson";
import { KLEMMEN_ETAGEN, REIHENKLEMMEN_ARTEN, type ReihenklemmeSpec } from "../types";
import { DEVICE_TYPE_TO_CATEGORY } from "../deviceTypeCategories";

const ndt: ReihenklemmeSpec = {
  art: "klemme",
  serien: ["AITB 2.5 BB"],
  bestellNr: "2668950000",
  breiteMm: 5.1,
  etagen: ["NT", "L", "PE"],
  querschnittMm2: 2.5,
  sammelschiene: true,
  vpe: 50,
};

describe("the klemme block of a template", () => {
  it("accepts a terminal, an accessory and a part whose width is still open", () => {
    expect(klemmeProblem(ndt)).toBeNull();
    expect(klemmeProblem({ art: "querbruecke", serien: ["AITB 2.5 BB"], bestellNr: "1527540000", pole: 2, rasterMm: 5.1 })).toBeNull();
    expect(klemmeProblem({ art: "sammelschiene", serien: ["AITB 2.5 BB"], laengeMm: 1000 })).toBeNull();
    expect(klemmeProblem({ art: "endwinkel", serien: ["AITB 2.5 BB"], klaerung: "Quellen: 5,1 und 6,1 mm" })).toBeNull();
  });

  it("refuses a part on the rail without width and without a reason", () => {
    const { breiteMm: _, ...ohne } = ndt;
    expect(klemmeProblem(ohne)).toMatch(/breiteMm aus dem Datenblatt/);
    expect(klemmeProblem({ art: "abschlussplatte", serien: ["X"] })).toMatch(/breiteMm/);
  });

  it("demands what each kind needs", () => {
    expect(klemmeProblem({ art: "klemme", serien: ["X"], breiteMm: 5.1 })).toMatch(/braucht etagen/);
    expect(klemmeProblem({ art: "querbruecke", serien: ["X"], pole: 2 })).toMatch(/pole und rasterMm/);
    expect(klemmeProblem({ art: "sammelschiene", serien: ["X"] })).toMatch(/laengeMm/);
    expect(klemmeProblem({ serien: ["X"], breiteMm: 2 })).toMatch(/art und serien/);
    expect(klemmeProblem({ art: "klemme", breiteMm: 2, etagen: ["L"] })).toMatch(/art und serien/);
  });

  it("checks every value against its limits", () => {
    expect(klemmeProblem({ ...ndt, art: "schraube" })).toMatch(/art muss einer von/);
    expect(klemmeProblem({ ...ndt, etagen: ["L", "X"] })).toMatch(/etagen\[1\]/);
    expect(klemmeProblem({ ...ndt, etagen: [] })).toMatch(/1 bis 5 Etagen/);
    expect(klemmeProblem({ ...ndt, breiteMm: 0 })).toMatch(/breiteMm/);
    expect(klemmeProblem({ ...ndt, breiteMm: Number.NaN })).toMatch(/breiteMm/);
    expect(klemmeProblem({ ...ndt, serien: [] })).toMatch(/1 bis 8 Serien/);
    expect(klemmeProblem({ ...ndt, serien: [""] })).toMatch(/leer/);
    expect(klemmeProblem({ ...ndt, bestellNr: "<script>" })).toMatch(/bestellNr/);
    expect(klemmeProblem({ ...ndt, vpe: 2.5 })).toMatch(/ganze Zahl/);
    expect(klemmeProblem({ ...ndt, farbe: "beige" })).toMatch(/Unbekanntes Feld „farbe“/);
    expect(klemmeProblem("AITB")).toMatch(/Objekt/);
  });

  it("keeps the lists equal to the app's types", () => {
    for (const art of REIHENKLEMMEN_ARTEN) {
      const extra = art === "querbruecke" ? { pole: 2, rasterMm: 5 } : art === "sammelschiene" ? { laengeMm: 1000 } : {};
      expect(klemmeProblem({ art, serien: ["X"], breiteMm: 2, etagen: ["L"], ...extra }), art).toBeNull();
    }
    for (const e of KLEMMEN_ETAGEN) expect(klemmeProblem({ ...ndt, etagen: [e] }), e).toBeNull();
    expect(DEVICE_TYPE_TO_CATEGORY["terminal-block"]).toBe("Infrastructure");
  });
});

describe("terminal templates on their way into the library", () => {
  const vorlage = {
    label: "Weidmüller AITB 2.5 BB NDT-L-PE",
    deviceType: "terminal-block",
    manufacturer: "Weidmüller",
    modelNumber: "AITB 2.5 BB NDT-L-PE",
    referenceUrl: "https://eshop.weidmueller.com/de/p/2668950000",
    ports: [],
    klemme: ndt,
  };

  it("the JSON import keeps a valid klemme and refuses a broken one", () => {
    const ok = parseJsonImport(JSON.stringify(vorlage)).templates[0];
    expect(ok.template.klemme).toEqual(ndt);
    expect(ok.validation.ok).toBe(true);
    expect(checkStoredTemplate({ ...ok.template, id: "weidmueller-2668950000" })).toBeNull();
    const kaputt = parseJsonImport(JSON.stringify({ ...vorlage, klemme: { art: "klemme", serien: ["X"] } })).templates[0];
    expect(kaputt.template.klemme).toBeUndefined();
    expect(kaputt.validation.ok).toBe(false);
    expect(kaputt.validation.errors.join(" ")).toMatch(/^klemme: /);
  });

  it("Claude may create one without ports, and only with a valid klemme", () => {
    const { ports: _, ...ohnePorts } = vorlage;
    const r = parseTemplateInput(ohnePorts, { mode: "create" });
    expect("error" in r ? r.error : null).toBeNull();
    if (!("error" in r)) {
      expect(r.template.ports).toEqual([]);
      expect(r.template.klemme).toEqual(ndt);
    }
    const leer = parseTemplateInput(vorlage, { mode: "create" });
    expect("error" in leer).toBe(false);
    const falsch = parseTemplateInput({ ...vorlage, klemme: { ...ndt, breiteMm: -1 } }, { mode: "create" });
    expect("error" in falsch && falsch.error).toMatch(/breiteMm/);
    // An ordinary device still needs ports.
    const geraet = parseTemplateInput({ label: "X", deviceType: "terminal-block" }, { mode: "create" });
    expect("error" in geraet && geraet.error).toMatch(/ports fehlt/);
  });

  it("an update replaces the klemme block whole and null removes it", () => {
    const base = { ...vorlage, id: "weidmueller-2668950000", version: 1 };
    const neu = parseTemplateInput({ klemme: { ...ndt, breiteMm: 5.2 } }, { mode: "update", base });
    expect(!("error" in neu) && (neu.template.klemme as ReihenklemmeSpec).breiteMm).toBe(5.2);
    const weg = parseTemplateInput({ klemme: null, ports: [{ label: "L", signalType: "power", direction: "input" }] }, { mode: "update", base });
    expect(!("error" in weg) && weg.template.klemme).toBeUndefined();
  });
});
