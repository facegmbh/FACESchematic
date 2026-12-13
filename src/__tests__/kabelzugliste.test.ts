/**
 * The cable pulling list (SPEC-grundriss-kabel.md, Task 93): rows over all plans, what is
 * not drawn, grouping, sums per type, CSV and the PDF with its tick boxes.
 */
import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import type { FloorplanCable, FloorplanPage, SchematicPage } from "../types";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, findElement } from "../verteiler/model";
import type { KabelKontext, VerbindungInfo } from "../floorplanCables";
import { kabelzugliste, kabelzuglisteCsv, kabelzugZeilen, summeText, zeichneKabelzugliste } from "../kabelzugliste";

const t = (s: string) => s;

function projekt(): KabelKontext {
  let v = createVerteilerPage("v1", "UV EG");
  const r = elementeHinzufuegen(v, EINSPEISUNG, [
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 }, abgaenge: [{ ziel: "Steckdosen Büro", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5 } }] },
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 10 }, abgaenge: [{ ziel: "Licht Flur", klemmleiste: "-X1", klemmen: [{ nr: "2", leiter: "L1" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 1.5, laengeM: 18 } }] },
  ]);
  v = r.page;
  const abgang = findElement(v, r.ids[0])!.abgaenge[0].id;
  const kabel = (id: string, x: number, rest: Partial<FloorplanCable>): FloorplanCable => ({ id, punkteMm: [{ x: 0, y: 0 }, { x, y: 0 }], verlegung: "decke", ...rest });
  const plan = (id: string, label: string, cables: FloorplanCable[]): FloorplanPage => ({
    id, label, type: "floorplan", scaleDenominator: 100, symbolSizeMm: 6, deckenhoeheM: 3,
    groups: [{ id: "g1", label: "Steckdose" }],
    symbols: [{ id: "a", groupId: "g1", label: "1", positionMm: { x: 100, y: 0 }, montagehoeheM: 0.3 }],
    cables,
  } as unknown as FloorplanPage);
  const pages: SchematicPage[] = [
    v,
    plan("fp1", "EG", [
      kabel("k1", 100, { bezug: { art: "abgang", pageId: "v1", abgangId: abgang }, nach: { art: "symbol", symbolId: "a" } }),
      kabel("k2", 200, { bezug: { art: "verbindung", edgeId: "e1" }, verlegung: "buehne" }),
    ]),
    plan("fp2", "OG", [kabel("k3", 50, { nummer: "K9", typ: "Cat 7", von: { art: "verweis", text: "Rack 1" } })]),
  ];
  const verbindungen = new Map<string, VerbindungInfo>([
    ["e1", { nummer: "E001", typ: "Cat 7", farbe: "#2563eb", von: "Technik · Switch · 3", nach: "Büro · AP · LAN" }],
    ["e2", { nummer: "E002", typ: "Cat 7", farbe: "#2563eb", von: "Technik · Switch · 4", nach: "Flur · AP 2 · LAN", feld: true, laenge: "30 m" }],
    ["e3", { nummer: "E003", typ: "Patch", farbe: "#2563eb", von: "Technik · Switch · 5", nach: "Technik · Server · 1" }],
  ]);
  return { pages, verbindungen };
}

describe("Kabelzugliste", () => {
  it("has one row per cable over all plans, then what is not drawn", () => {
    const zeilen = kabelzugZeilen(projekt(), t);
    expect(zeilen.map((z) => [z.nr, z.typ, z.von, z.nach, z.verlegung, z.laengeM, z.bemerkung, z.plan])).toEqual([
      ["-W1", "NYM-J 3×2,5", "UV EG · -F1 · -X1", "Steckdose 1", "Ceiling", 13.97, "", "EG"],
      ["E001", "Cat 7", "Technik · Switch · 3", "Büro · AP · LAN", "Cable tray", 22, "", "EG"],
      ["K9", "Cat 7", "Rack 1", "", "Ceiling", 7.5, "", "OG"],
      ["-W2", "NYM-J 3×1,5", "UV EG · -F2 · -X1", "Licht Flur", "", 18, "not on a plan", ""],
      ["E002", "Cat 7", "Technik · Switch · 4", "Flur · AP 2 · LAN", "", 30, "not on a plan", ""],
    ]);
  });

  it("groups by start or by plan and sums the metres per type", () => {
    const start = kabelzugliste(projekt(), t);
    expect(start.gruppen.map((g) => [g.titel, g.zeilen.length])).toEqual([["UV EG", 2], ["Technik", 2], ["Rack 1", 1]]);
    expect(start.summen).toEqual([
      { typ: "Cat 7", meter: 59.5, kabel: 3 },
      { typ: "NYM-J 3×1,5", meter: 18, kabel: 1 },
      { typ: "NYM-J 3×2,5", meter: 14, kabel: 1 },
    ]);
    expect(summeText(start.gruppen[1].summen)).toBe("Cat 7: 52,0 m");
    const raum = kabelzugliste(projekt(), t, { gruppierung: "raum" });
    expect(raum.gruppen.map((g) => [g.titel, g.zeilen.length])).toEqual([["EG", 2], ["OG", 1], ["not on a plan", 2]]);
    expect(kabelzugliste(projekt(), t, { planId: "fp2" }).kabel).toBe(1);
    expect(kabelzugliste(projekt(), t, { typ: "Cat 7" }).kabel).toBe(3);
  });

  it("exports CSV with empty tick columns and the totals", () => {
    const csv = kabelzuglisteCsv(kabelzugliste(projekt(), t), t).split("\r\n");
    expect(csv[0]).toBe("﻿Group;No.;Type;From;To;Laying;Length (m);Remark;Plan;pulled;connected;tested");
    expect(csv[1]).toBe("UV EG;-W1;NYM-J 3×2,5;UV EG · -F1 · -X1;Steckdose 1;Ceiling;14,0;;EG;;;");
    expect(csv).toContain("Total;;Cat 7;;;;59,5;3 ×");
  });

  it("draws the PDF with three boxes per row and breaks onto further pages", () => {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const texte: string[] = [];
    let kaesten = 0;
    const text = doc.text.bind(doc);
    const rect = doc.rect.bind(doc);
    doc.text = ((s: string | string[], ...rest: unknown[]) => { texte.push(String(s)); return (text as (...a: unknown[]) => jsPDF)(s, ...rest); }) as typeof doc.text;
    doc.rect = ((x: number, y: number, w: number, h: number, style?: string | null) => { if (style === "S") kaesten += 1; return rect(x, y, w, h, style); }) as typeof doc.rect;
    const liste = kabelzugliste(projekt(), t);
    expect(zeichneKabelzugliste(doc, liste, { projekt: "Testprojekt", datum: "13.12.2026" }, t, "helvetica")).toBe(1);
    expect(kaesten).toBe(5 * 3);
    expect(texte).toEqual(expect.arrayContaining(["Cable pulling list", "Testprojekt", "-W1", "E002", "not on a plan", "Total per cable type (order quantity)", "59,5 m", "1 / 1"]));
    const lang = { ...liste, gruppen: [{ ...liste.gruppen[0], zeilen: Array.from({ length: 80 }, () => liste.gruppen[0].zeilen[0]) }] };
    const doc2 = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    expect(zeichneKabelzugliste(doc2, lang, { projekt: "P", datum: "" }, t, "helvetica")).toBe(4);
    expect(doc2.getNumberOfPages()).toBe(4);
  });
});
