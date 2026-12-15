/**
 * Data cabling from the floor plan (SPEC-cat-verkabelung.md, Task 97): which symbols are
 * outlets, laying them on panels in order, the running number per panel, the checks.
 */
import { describe, expect, it } from "vitest";
import type { DatenPort, FloorplanPage, SchematicPage } from "../types";
import {
  belegen, beschriftungsCsv, besetzt, datenPruefung, datenStrecken, dosen, dosenNummer, dosenSchild, istDatendose, portsAusName, sortiert,
  type Panel,
} from "../catVerkabelung";

const panel = (id: string, label: string, plaetze = 24, imSchema: number[] = []): Panel => ({
  id, label, ports: Array.from({ length: plaetze }, (_, i) => `p${i + 1}`), imSchema: new Set(imSchema.map((n) => `p${n}`)),
});

function plan(id: string, label: string, symbols: { id: string; x?: number; y?: number; ports?: DatenPort[] }[]): FloorplanPage {
  return {
    id, label, type: "floorplan",
    groups: [{ id: "g1", label: "Datendose 2-fach" }],
    symbols: symbols.map((s) => ({ id: s.id, groupId: "g1", label: s.id.toUpperCase(), positionMm: { x: s.x ?? 0, y: s.y ?? 0 }, daten: s.ports ? { ports: s.ports } : undefined })),
  } as unknown as FloorplanPage;
}

describe("Datendosen erkennen", () => {
  it("knows a data outlet by its group's name", () => {
    for (const n of ["Datendose", "Netzwerkdose 2-fach", "LAN", "RJ45 Dose", "Cat 6A Dose", "Data outlet", "Fernmeldesteckdose, allgemein", "Fernmeldesteckdose, Keystone 2-fach (Duplex)"]) expect(istDatendose(n), n).toBe(true);
    for (const n of ["Steckdose", "Leuchte", "Lautsprecher", "Landschaft"]) expect(istDatendose(n), n).toBe(false);
  });

  it("reads the connectors off the name", () => {
    expect(portsAusName("Datendose")).toBe(1);
    expect(portsAusName("Datendose 2-fach")).toBe(2);
    expect(portsAusName("Fernmeldesteckdose, Keystone 1-fach (Simplex)")).toBe(1);
    expect(portsAusName("Fernmeldesteckdose, Keystone 2-fach (Duplex)")).toBe(2);
    expect(portsAusName("Doppeldose Daten")).toBe(2);
    expect(portsAusName("Netzwerkdose 3fach")).toBe(3);
    expect(portsAusName("Datendose dreifach")).toBe(3);
  });
});

describe("Belegen", () => {
  it("48 connectors fill two 24-port panels in one step, numbered 1 to 24 on each", () => {
    const wunsch = Array.from({ length: 24 }, (_, i) => ({ symbolId: `d${i + 1}`, ports: 2 }));
    const r = belegen(wunsch, [panel("a", "PP1"), panel("b", "PP2")]);
    expect(r.ohnePlatz).toEqual([]);
    expect(r.ports.get("d1")).toEqual([{ panelNodeId: "a", portId: "p1" }, { panelNodeId: "a", portId: "p2" }]);
    expect(r.ports.get("d12")).toEqual([{ panelNodeId: "a", portId: "p23" }, { panelNodeId: "a", portId: "p24" }]);
    expect(r.ports.get("d13")).toEqual([{ panelNodeId: "b", portId: "p1" }, { panelNodeId: "b", portId: "p2" }]);
    expect(r.ports.get("d24")).toEqual([{ panelNodeId: "b", portId: "p23" }, { panelNodeId: "b", portId: "p24" }]);
  });

  it("skips numbers taken by other outlets and those wired in the schematic", () => {
    const r = belegen([{ symbolId: "d1", ports: 2 }, { symbolId: "d2", ports: 1 }], [panel("a", "PP1", 24, [3])], new Map([["a", new Set(["p1", "p4"])]]));
    expect(r.ports.get("d1")).toEqual([{ panelNodeId: "a", portId: "p2" }, { panelNodeId: "a", portId: "p5" }]);
    expect(r.ports.get("d2")).toEqual([{ panelNodeId: "a", portId: "p6" }]);
  });

  it("starts at the number asked for on the first panel", () => {
    const r = belegen([{ symbolId: "d1", ports: 2 }], [panel("a", "PP1")], new Map(), 13);
    expect(r.ports.get("d1")).toEqual([{ panelNodeId: "a", portId: "p13" }, { panelNodeId: "a", portId: "p14" }]);
  });

  it("never splits an outlet over two panels, and says what found no room", () => {
    const r = belegen([{ symbolId: "d1", ports: 2 }, { symbolId: "d2", ports: 2 }, { symbolId: "d3", ports: 2 }, { symbolId: "d4", ports: 2 }], [panel("a", "PP1", 3), panel("b", "PP2", 2)]);
    expect(r.ports.get("d1")).toEqual([{ panelNodeId: "a", portId: "p1" }, { panelNodeId: "a", portId: "p2" }]);
    // One number is left on PP1: the double outlet goes to PP2 whole.
    expect(r.ports.get("d2")).toEqual([{ panelNodeId: "b", portId: "p1" }, { panelNodeId: "b", portId: "p2" }]);
    expect(r.ohnePlatz).toEqual(["d3", "d4"]);
  });

  it("orders as the sheet reads: line by line, left to right", () => {
    const s = [
      { id: "c", positionMm: { x: 10, y: 52 } }, { id: "a", positionMm: { x: 80, y: 10 } },
      { id: "b", positionMm: { x: 20, y: 13 } }, { id: "d", positionMm: { x: 60, y: 50 } },
    ];
    expect(sortiert(s, "plan").map((x) => x.id)).toEqual(["b", "a", "c", "d"]);
    expect(sortiert(s, "auswahl").map((x) => x.id)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("Nummer und Schild", () => {
  const panels: Record<string, Panel> = { a: panel("a", "PP1"), b: panel("b", "PP2") };
  const label = (id: string) => panels[id];

  it("writes the panel and a two-digit running number", () => {
    expect(dosenNummer("PP1", 7)).toBe("PP1.07");
    expect(dosenNummer("A", 24)).toBe("A.24");
  });

  it("joins a run, lists the rest, and marks a panel that is gone", () => {
    expect(dosenSchild([{ panelNodeId: "a", portId: "p7" }], label)).toBe("PP1.07");
    expect(dosenSchild([{ panelNodeId: "a", portId: "p7" }, { panelNodeId: "a", portId: "p8" }], label)).toBe("PP1.07–08");
    expect(dosenSchild([{ panelNodeId: "a", portId: "p2" }, { panelNodeId: "a", portId: "p5" }], label)).toBe("PP1.02, PP1.05");
    expect(dosenSchild([{ panelNodeId: "x", portId: "p1" }], label)).toBe("?");
  });

  it("follows the port: a port that carries no number shows as PP1.?", () => {
    // Port 2 hidden: port 3 is number 2 now, and the outlet on it moves with its port.
    const ohne2: Panel = { ...panel("a", "PP1"), ports: panel("a", "PP1").ports.filter((p) => p !== "p2") };
    expect(dosenSchild([{ panelNodeId: "a", portId: "p3" }], () => ohne2)).toBe("PP1.02");
    expect(dosenSchild([{ panelNodeId: "a", portId: "p2" }], () => ohne2)).toBe("PP1.?");
    expect(dosenSchild([{ panelNodeId: "a", portId: "p1" }, { panelNodeId: "a", portId: "p3" }], () => ohne2)).toBe("PP1.01–02");
  });
});

describe("Bestand, Prüfung, Listen", () => {
  const eg = plan("fp1", "EG", [
    { id: "d1", ports: [{ panelNodeId: "a", portId: "p1" }, { panelNodeId: "a", portId: "p2" }] },
    { id: "d2", ports: [{ panelNodeId: "b", portId: "p1" }] },
    { id: "d3" },
  ]);
  const pages: SchematicPage[] = [eg];
  const panels = [panel("a", "PP1"), panel("b", "PP2")];

  it("collects the outlets that lie on a panel and what they take", () => {
    expect(dosen(pages).map((d) => d.symbol.id)).toEqual(["d1", "d2"]);
    expect([...besetzt(pages).get("a")!]).toEqual(["p1", "p2"]);
    expect(besetzt(pages, new Set(["d1"])).has("a")).toBe(false);
  });

  it("finds nothing on a clean plan", () => {
    expect(datenPruefung(pages, panels)).toEqual([]);
  });

  it("names a double number, a number beyond the panel, a wired port, a missing panel and a run over 90 m", () => {
    const krumm = plan("fp1", "EG", [
      { id: "d1", ports: [{ panelNodeId: "a", portId: "p1" }] },
      { id: "d2", ports: [{ panelNodeId: "a", portId: "p1" }] },
      { id: "d3", ports: [{ panelNodeId: "a", portId: "", altNr: 30 }] },
      { id: "d4", ports: [{ panelNodeId: "a", portId: "p5" }] },
      { id: "d5", ports: [{ panelNodeId: "weg", portId: "p1" }] },
      { id: "d6", ports: [{ panelNodeId: "a", portId: "p6" }] },
      { id: "d7", ports: [{ panelNodeId: "a", portId: "p25" }] },
    ]);
    const b = datenPruefung([krumm], [panel("a", "PP1", 24, [5])], new Map([["d6", 96.4], ["d1", 40]]));
    expect(b.map((x) => x.text)).toEqual([
      "D2: PP1.01 ist doppelt vergeben.",
      "D3: PP1.30 liegt über den 24 Ports des Panels.",
      "D4: PP1.05 ist im Schema schon verbunden.",
      "D5: Kein Patchpanel: gelöscht oder ein anderes Gerät.",
      "D6: 96,4 m, über 90 m Installationsstrecke.",
      "D7: PP1: Der Port der Dose ist ausgeblendet oder nicht mehr am Panel.",
    ]);
    expect(b[0]).toMatchObject({ planId: "fp1", symbolId: "d2" });
  });

  it("lists one row per connector, panel by panel, and the labels as CSV", () => {
    const s = datenStrecken(pages, panels, new Map([["d1", 23.46]]));
    expect(s.map((x) => [x.nummer, x.plan, x.dose, x.laengeM])).toEqual([
      ["PP1.01", "EG", "D1", 23.46],
      ["PP1.02", "EG", "D1", 23.46],
      ["PP2.01", "EG", "D2", undefined],
    ]);
    const csv = beschriftungsCsv(s).replace("﻿", "").split("\r\n");
    expect(csv[0]).toBe("Nummer;Panel;Port;Plan;Raum;Dose;Länge (m)");
    expect(csv[1]).toBe("PP1.01;PP1;1;EG;;D1;23,5");
    expect(csv[3]).toBe("PP2.01;PP2;1;EG;;D2;");
  });
});
