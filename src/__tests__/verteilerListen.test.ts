/**
 * The Verteiler's lists (SPEC-verteiler-listen.md, Task 81), on the Prüfstein — the anonymised
 * Verteilerdokumentation 1002 — and on small cases.
 */
import { describe, expect, it } from "vitest";
import type { VerteilerPage } from "../types";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { aktorBelegung, alleListen, kabelnummern, kabelplan, klemmenplan, listeCsv, stromkreisliste, tuerliste, verweise, type Liste } from "../verteiler/listen";
import { alleAbgaenge, createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, kennzeichen } from "../verteiler/model";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const zeilen = (l: Liste) => l.zeilen.filter((z) => z.gruppe === undefined);
const gruppen = (l: Liste) => l.zeilen.filter((z) => z.gruppe !== undefined).map((z) => z.gruppe!);

function klein(): VerteilerPage {
  let page = createVerteilerPage("v", "UV");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "fi", pole: "3P+N", bezeichnung: "FI Wohnen", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" } }]);
  page = r.page;
  const fi = r.ids[0];
  r = elementeHinzufuegen(page, fi, [
    {
      art: "ls", pole: "1P", bezeichnung: "Steckdosen Küche", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Küche Steckdosen", klemmleiste: "X1", klemmen: [{ nr: "1", leiter: "L1", farbe: "br" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }], leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 2.5, laengeM: 12.5 } }],
    },
    {
      art: "ls", pole: "3P", bezeichnung: "Herd", kennwerte: { charakteristik: "B", nennstromA: 16 },
      abgaenge: [{ ziel: "Herd", klemmleiste: "-X1", klemmen: [{ nr: "2", leiter: "L1" }, { nr: "3", leiter: "L2" }, { nr: "4", leiter: "L3" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }], leitung: { typ: "NYM-J", adern: 5, querschnittMm2: 2.5, nummer: "W7" } }],
    },
    { art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 10 } },
  ]);
  page = r.page;
  r = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "ls", pole: "1P", bezeichnung: "Heizung", kennwerte: { charakteristik: "C", nennstromA: 13 }, abgaenge: [{ ziel: "Heizung", klemmen: [] }] }]);
  return r.page;
}

describe("Stromkreisliste", () => {
  it("lists every outgoing cable of the Prüfstein exactly once", () => {
    const page = verteilerBeispiel();
    const liste = stromkreisliste(page);
    const ids = zeilen(liste).map((z) => z.abgangId).filter(Boolean);
    expect(ids.slice().sort()).toEqual(alleAbgaenge(page).map((a) => a.abgang.id).sort());
    expect(new Set(ids).size).toBe(ids.length);
    for (const z of liste.zeilen) if (z.gruppe === undefined) expect(z.zellen).toHaveLength(liste.spalten.length);
  });

  it("groups by RCD, names the protection and keeps a spare LS as Reserve", () => {
    const page = klein();
    const liste = stromkreisliste(page);
    expect(gruppen(liste)).toEqual(["-Q1 · FI · 40 A / 30 mA / Typ A · FI Wohnen", "ohne FI"]);
    const rows = zeilen(liste).map((z) => z.zellen);
    expect(rows.map((r) => r[0])).toEqual(["-F1.1", "-F1.2", "-F1.3", "-F1"]);
    expect(rows[0].slice(1, 9)).toEqual(["Küche Steckdosen", "B16 A · 1P", "L1", "", "-W1", "NYM-J 3×2,5", "12,5 m", "-X1: 1, N, PE"]);
    expect(rows[1][3]).toBe("L1 L2 L3");
    expect(rows[1][5]).toBe("-W7");
    expect(rows[2][1]).toBe("Reserve");
    expect(rows[3][2]).toBe("C13 A · 1P");
  });

  it("points at the sheet and column the cable stands on", () => {
    const page = verteilerBeispiel();
    const blaetter = verteilerBlaetter(page, { datum: "" });
    const ref = verweise(page);
    for (const { abgang } of alleAbgaenge(page)) {
      const r = ref.abgang.get(abgang.id);
      expect(r, abgang.ziel).toMatch(/^\/\d+\.[1-8]$/);
      const nr = Number(/^\/(\d+)\./.exec(r!)![1]);
      const blatt = blaetter.find((b) => b.nr === nr)!;
      expect(blatt.inhalt.kaesten.some((k) => k.abgangId === abgang.id)).toBe(true);
    }
    const kz = kennzeichen(page);
    for (const z of zeilen(stromkreisliste(page))) expect(z.zellen[z.zellen.length - 1]).toMatch(/^\/\d+\.[1-8]$/);
    expect(kz.size).toBeGreaterThan(0);
  });
});

describe("Kabelnummern", () => {
  it("counts -W1 … in plan order around the numbers set by hand", () => {
    const page = klein();
    const nr = kabelnummern(page);
    expect(alleAbgaenge(page).map((a) => nr.get(a.abgang.id))).toEqual(["-W1", "-W7", "-W2"]);
  });

  it("is unique on the Prüfstein", () => {
    const nr = [...kabelnummern(verteilerBeispiel()).values()];
    expect(new Set(nr).size).toBe(nr.length);
  });
});

describe("Klemmenplan", () => {
  it("lists every terminal of the Prüfstein exactly once, strip by strip", () => {
    const page = verteilerBeispiel();
    const liste = klemmenplan(page);
    const klemmen = alleAbgaenge(page).reduce((n, a) => n + a.abgang.klemmen.length, 0);
    expect(zeilen(liste)).toHaveLength(klemmen);
    const g = gruppen(liste);
    expect(new Set(g).size).toBe(g.length);
  });

  it("writes strip, core colour and terminal", () => {
    const liste = klemmenplan(klein());
    expect(gruppen(liste)).toEqual(["-X1"]);
    const rows = zeilen(liste).map((z) => z.zellen);
    expect(rows[0].slice(0, 7)).toEqual(["-W1", "NYM-J 3×2,5", "br", "2,5", "Küche Steckdosen", "L1", "1"]);
    expect(rows[1].slice(2, 7)).toEqual(["bl", "2,5", "Küche Steckdosen", "N", "N"]);
    expect(rows[2][2]).toBe("gnge");
  });
});

describe("Kabelplan", () => {
  it("has a block per cable and a row per core", () => {
    const page = verteilerBeispiel();
    const liste = kabelplan(page);
    expect(gruppen(liste)).toHaveLength(alleAbgaenge(page).length);
    expect(zeilen(liste)).toHaveLength(alleAbgaenge(page).reduce((n, a) => n + a.abgang.klemmen.length, 0));
    const k = kabelplan(klein());
    expect(gruppen(k)[0]).toBe("-W1 · NYM-J 3×2,5 · Küche Steckdosen · 12,5 m");
    expect(zeilen(k)[0].zellen.slice(0, 5)).toEqual(["br", "L1", "-X1:1", "-F1.1", "-F1.1"]);
  });
});

describe("Belegungsplan der Aktoren", () => {
  it("has a row per channel of the Prüfstein's actuators", () => {
    const page = verteilerBeispiel();
    const kanaele = page.elemente.reduce((n, e) => n + (e.kanaele?.length ?? 0), 0);
    expect(kanaele).toBeGreaterThan(0);
    const liste = aktorBelegung(page);
    expect(zeilen(liste)).toHaveLength(kanaele);
    expect(liste.titel).toBe("Belegungsplan Aktoren");
  });

  it("is left out when there is no actuator", () => {
    expect(alleListen(klein()).map((l) => l.id)).toEqual(["stromkreise", "klemmen", "kabel"]);
  });
});

describe("CSV", () => {
  it("is semicolon-separated with a BOM and quotes what needs it", () => {
    const csv = listeCsv(stromkreisliste(klein()));
    expect(csv.startsWith("﻿Nr.;Stromkreis;Schutz;")).toBe(true);
    expect(csv).toContain("-F1.1;Küche Steckdosen;B16 A · 1P;L1;;-W1;NYM-J 3×2,5;12,5 m;-X1: 1, N, PE;");
    expect(listeCsv({ id: "kabel", titel: "", spalten: [{ titel: "a", breite: 0 }], zeilen: [{ zellen: ['x;"y"'] }] })).toContain('"x;""y"""');
  });
});

describe("Verbraucher in der Stromkreisliste", () => {
  it("adds the column once something hangs on a circuit, and the door list stays without it", () => {
    const page = klein();
    const ohne = stromkreisliste(page);
    expect(ohne.spalten.map((s) => s.titel)).not.toContain("Verbraucher");
    expect(stromkreisliste(page, undefined, new Map()).spalten).toHaveLength(ohne.spalten.length);

    const kueche = alleAbgaenge(page)[0].abgang.id;
    const mit = stromkreisliste(page, undefined, new Map([[kueche, "3 × Steckdose · EG"]]));
    const i = mit.spalten.findIndex((s) => s.titel === "Verbraucher");
    expect(i).toBe(2);
    for (const z of zeilen(mit)) expect(z.zellen).toHaveLength(mit.spalten.length);
    expect(zeilen(mit).find((z) => z.abgangId === kueche)!.zellen[i]).toBe("3 × Steckdose · EG");
    expect(tuerliste(mit).spalten.map((s) => s.titel)).toEqual(tuerliste(ohne).spalten.map((s) => s.titel));
    expect(zeilen(tuerliste(mit))[0].zellen).toEqual(zeilen(tuerliste(ohne))[0].zellen);
  });
});
