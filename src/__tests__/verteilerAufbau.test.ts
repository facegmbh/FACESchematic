/**
 * Task 69 (SPEC-verteiler-aufbau.md): enclosure, rails and room. Devices fill the rails in plan
 * order, hand placement wins, strips go on the terminal rails, and the checks name rail and mm.
 */
import { describe, expect, it } from "vitest";
import { aufbauBerechnen, reiheEntfernen, STANDARD_AUFBAU, TE_MM, teAusTabelle, type AufbauGeraet, type AufbauLeiste, type AufbauReihe } from "../verteiler/aufbau";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, type NeuesElement } from "../verteiler/model";
import type { DeviceTemplate, VerteilerAbgang, VerteilerAufbau, VerteilerPage } from "../types";
import { weidmuellerVorlagen } from "../../tools/weidmuellerTeile";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const BIB = weidmuellerVorlagen();

const ls = (bezeichnung: string, x: Partial<NeuesElement> = {}): NeuesElement => ({ art: "ls", pole: "1P", bezeichnung, kennwerte: { nennstromA: 16 }, ...x });
const fi = (bezeichnung: string): NeuesElement => ({ art: "fi", pole: "4P", bezeichnung, kennwerte: { nennstromA: 40, differenzstromMa: 30 } });
const kabel = (ziel: string, leiste: string, nr: string): Omit<VerteilerAbgang, "id"> => ({
  ziel, klemmleiste: leiste, klemmen: [{ nr, leiter: "L1" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }], leitung: { querschnittMm2: 1.5 },
});

/** SPD, then per group an FI with its LS. Returns the page and the ids in plan order. */
function board(gruppen: number[], extra: (i: number) => Partial<NeuesElement> = () => ({})): { page: VerteilerPage; ids: string[] } {
  let page = createVerteilerPage("v", "Test");
  const ids: string[] = [];
  const spd = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "spd", pole: "3P+N", bezeichnung: "SPD", kennwerte: {} }]);
  page = spd.page;
  ids.push(...spd.ids);
  let n = 0;
  for (const [g, k] of gruppen.entries()) {
    const f = elementeHinzufuegen(page, EINSPEISUNG, [fi(`RCD ${g + 1}`)]);
    page = f.page;
    ids.push(...f.ids);
    const kreise = Array.from({ length: k }, () => {
      n++;
      return ls(`K${n}`, { abgaenge: [kabel(`K${n}`, "-X1", String(n))], ...extra(n) });
    });
    const r = elementeHinzufuegen(page, f.ids[0], kreise);
    page = r.page;
    ids.push(...r.ids);
  }
  return { page, ids };
}

const geraete = (r: AufbauReihe) => r.plaetze.filter((p): p is AufbauGeraet => p.art === "geraet");
const leisten = (r: AufbauReihe) => r.plaetze.filter((p): p is AufbauLeiste => p.art === "leiste");
const texte = (b: { text: string }[]) => b.map((x) => x.text).join("\n");
const mit = (page: VerteilerPage, aufbau: Partial<VerteilerAufbau>): VerteilerPage => ({ ...page, aufbau: { ...STANDARD_AUFBAU, ...aufbau } });

describe("the TE table of the spec", () => {
  it.each([
    ["ls", "1P", 1], ["ls", "2P", 2], ["ls", "3P", 3], ["ls", "4P", 4], ["ls", "1P+N", undefined],
    ["fi", "1P+N", 2], ["fi", "2P", 2], ["fi", "3P+N", 4], ["fi", "4P", 4],
    ["fils", "1P+N", 2], ["fils", "3P+N", undefined],
    ["hauptschalter", "3P", 3], ["hauptschalter", "4P", 4], ["spd", "3P+N", 4], ["zaehler", "3P", 4],
    ["sicherung", "3P", undefined], ["schuetz", "3P", undefined], ["aktor", "1P", undefined],
  ] as const)("%s %s → %s TE", (art, pole, te) => {
    expect(teAusTabelle({ art, pole })).toBe(te);
  });
});

describe("devices on the rails", () => {
  it("4 × 12 TE: every device in plan order, no overlap, free TE and mm per rail", () => {
    // SPD 4 + FI 4 + 8 LS + FI 4 + 4 LS = 24 TE on 3 × 12.
    const { page, ids } = board([8, 4]);
    const r = aufbauBerechnen(page, BIB);
    const [r1, r2, r3, r4] = r.reihen;
    expect(r.reihen.map((x) => x.art)).toEqual(["geraete", "geraete", "geraete", "klemmen"]);
    expect(geraete(r1).map((p) => p.elementId)).toEqual(ids.slice(0, 6)); // SPD, FI 1, 4 LS = 12 TE
    expect(geraete(r2).map((p) => p.elementId)).toEqual(ids.slice(6)); // 4 LS, FI 2, 4 LS = 12 TE
    expect(geraete(r3)).toEqual([]);
    for (const reihe of r.reihen) {
      const p = reihe.plaetze;
      for (let i = 1; i < p.length; i++) expect(p[i].xMm).toBeGreaterThanOrEqual(p[i - 1].xMm + (p[i - 1].breiteMm ?? 0) - 1e-9);
    }
    expect([r1, r2, r3].map((x) => [x.belegtMm / TE_MM, x.freiMm / TE_MM])).toEqual([[12, 0], [12, 0], [0, 12]]);
    expect(r3.freiMm).toBe(12 * 18);
    expect(leisten(r4).map((l) => l.leiste)).toEqual(["Einspeisung", "-X1"]);
    expect(r4.freiMm).toBeGreaterThan(0);
    expect(r.ohnePlatz).toEqual([]);
    expect(texte(r.befunde)).not.toMatch(/zu voll|Kein Platz|Reserve/);
  });

  it("takes the width from the element, else the template, else the table, and never guesses", () => {
    const { page, ids } = board([3]);
    const vorlage: DeviceTemplate = { id: "mdt-x", label: "X", deviceType: "knx-actuator", ports: [], verteiler: { teBreite: 2.5, klemmen: [{ name: "L", seite: "oben", pos: 1, funktion: "L" }] } } as unknown as DeviceTemplate;
    const p: VerteilerPage = {
      ...page,
      elemente: page.elemente.map((e) =>
        e.id === ids[2] ? { ...e, teBreite: 1.5 } : e.id === ids[3] ? { ...e, templateId: "mdt-x" } : e.id === ids[4] ? { ...e, art: "schuetz" as const, pole: "3P" as const } : e,
      ),
    };
    const r = aufbauBerechnen(p, [...BIB, vorlage]);
    const g = new Map(r.reihen.flatMap(geraete).map((x) => [x.elementId, x]));
    expect([g.get(ids[2])!.te, g.get(ids[2])!.quelle]).toEqual([1.5, "element"]);
    expect([g.get(ids[3])!.te, g.get(ids[3])!.quelle]).toEqual([2.5, "vorlage"]);
    expect([g.get(ids[1])!.te, g.get(ids[1])!.quelle]).toEqual([4, "tabelle"]);
    expect([g.get(ids[4])!.te, g.get(ids[4])!.breiteMm, g.get(ids[4])!.quelle]).toEqual([undefined, undefined, "offen"]);
    expect(r.reihen[0].unbekannt).toBe(1);
    expect(texte(r.befunde)).toMatch(/Ohne Breite, mit 0 TE gerechnet .*: -K1\./);
  });

  it("a device with teBreite 0 is not on the rail", () => {
    const { page, ids } = board([2]);
    const p = { ...page, elemente: page.elemente.map((e) => (e.id === ids[3] ? { ...e, teBreite: 0 } : e)) };
    const r = aufbauBerechnen(p, BIB);
    expect(r.nichtAufSchiene).toEqual([ids[3]]);
    expect(r.reihen.flatMap(geraete).map((x) => x.elementId)).not.toContain(ids[3]);
  });

  it("runs out of rails: names what has no room and the TE it needs", () => {
    const { page } = board([12, 12, 12]);
    const r = aufbauBerechnen(page, BIB);
    expect(r.ohnePlatz.filter((o) => o.elementId).length).toBeGreaterThan(0);
    expect(texte(r.befunde)).toMatch(/Kein Platz in den Gerätereihen für .* \(\d+ TE, \d+ mm\)/);
    expect(texte(r.befunde)).toMatch(/In den Gerätereihen sind 0 TE \(0 mm\) frei, die Reserve von 20 % verlangt 7\.2 TE \(129\.6 mm\)/);
  });

  it("asks for the reserve on the device rails", () => {
    const { page } = board([8, 8]); // 4 + 4 + 8 + 4 + 8 = 28 of 36 TE: 8 free < 20 % = 7.2? no — 8 ≥ 7.2
    expect(texte(aufbauBerechnen(page, BIB).befunde)).not.toMatch(/Reserve/);
    expect(texte(aufbauBerechnen(mit(page, { reserveProzent: 30 }), BIB).befunde)).toMatch(/In den Gerätereihen sind 8 TE \(144 mm\) frei, die Reserve von 30 % verlangt 10\.8 TE \(194\.4 mm\)/);
  });

  it("a device placed by hand stands before the one it names, or at the end; the others fill around it", () => {
    const { page, ids } = board([8, 4]);
    const lsAusReihe3 = ids[11];
    const vorDem = ids[3];
    const r = aufbauBerechnen(mit(page, { platz: { [lsAusReihe3]: { reihe: 0, vor: vorDem } } }), BIB);
    const r1 = geraete(r.reihen[0]).map((p) => p.elementId);
    expect(r1.indexOf(lsAusReihe3)).toBe(r1.indexOf(vorDem) - 1);
    expect(geraete(r.reihen[0]).find((p) => p.elementId === lsAusReihe3)?.hand).toBe(true);
    // Its TE is taken from rail 1 first: the last LS that fitted there moves on.
    expect(r.reihen[0].belegtMm).toBeLessThanOrEqual(12 * 18);
    const ende = aufbauBerechnen(mit(page, { platz: { [ids[2]]: { reihe: 2 } } }), BIB);
    expect(geraete(ende.reihen[2]).at(-1)?.elementId).toBe(ids[2]);
  });

  it("names a hand placement on a rail that is not a device rail, and a rail made too full by hand", () => {
    const { page, ids } = board([8, 4]);
    const falsch = aufbauBerechnen(mit(page, { platz: { [ids[2]]: { reihe: 3 } } }), BIB);
    expect(texte(falsch.befunde)).toMatch(/Reihe 4 gibt es nicht als Gerätereihe, das Gerät steht wieder automatisch/);
    const platz = Object.fromEntries(ids.slice(1).map((id) => [id, { reihe: 0 }]));
    const voll = aufbauBerechnen(mit(page, { platz }), BIB);
    // 20 TE by hand on rail 1; the SPD, still automatic, moves on to rail 2.
    expect(texte(voll.befunde)).toMatch(/Reihe 1 ist 8 TE \(144 mm\) zu voll/);
    expect(geraete(voll.reihen[1]).map((p) => p.elementId)).toEqual([ids[0]]);
  });
});

describe("terminal strips on the terminal rails", () => {
  it("a strip that does not fit the rest of a rail starts the next one", () => {
    const { page } = board([3]);
    const r = aufbauBerechnen(mit(page, { reihen: [{ teLaenge: 12, art: "geraete" }, { teLaenge: 5, art: "klemmen" }, { teLaenge: 5, art: "klemmen" }] }), BIB);
    // Supply strip 76.1 mm on 90 mm, -X1 (≈ 49 mm) no longer: next rail, whole.
    expect(leisten(r.reihen[1]).map((l) => [l.leiste, l.teil, l.teile])).toEqual([["Einspeisung", 1, 1]]);
    expect(leisten(r.reihen[2]).map((l) => [l.leiste, l.teil, l.teile, l.xMm])).toEqual([["-X1", 1, 1, 0]]);
  });

  it("a strip longer than a rail runs on in the next, with an end bracket either side of the break", () => {
    const { page } = board([30]);
    const r = aufbauBerechnen(mit(page, { reihen: [{ teLaenge: 48, art: "geraete" }, { teLaenge: 5, art: "klemmen", name: "Klemmen oben" }, { teLaenge: 6, art: "klemmen" }, { teLaenge: 12, art: "klemmen" }] }), BIB);
    const stuecke = r.reihen.flatMap(leisten).filter((l) => l.leiste === "-X1");
    expect(stuecke.length).toBeGreaterThan(1);
    expect(stuecke.map((s) => s.teil)).toEqual(stuecke.map((_, i) => i + 1));
    expect(stuecke[0].zusatzEndwinkel).toBe(1);
    expect(stuecke.at(-1)!.zusatzEndwinkel).toBe(1);
    // The pieces cover the strip once, in order.
    expect(stuecke[0].von).toBe(0);
    for (let i = 1; i < stuecke.length; i++) expect(stuecke[i].von).toBe(stuecke[i - 1].bis);
    for (const rr of r.reihen.filter((x) => x.art === "klemmen")) expect(rr.freiMm).toBeGreaterThanOrEqual(0);
    // A break inside the busbar section asks for a second feed.
    expect(texte(r.befunde)).toMatch(/Leiste -X1 bricht nach Reihe \d.* mitten im Sammelschienen-Abschnitt N v\. Q1/);
    // End brackets for the breaks are ordered too.
    const ew = r.stueckliste.find((z) => z.typ === "AEB 35 SCL/1 V0")!;
    const ohne = r.klemmen.stueckliste.find((z) => z.typ === "AEB 35 SCL/1 V0")!;
    expect(ew.menge - ohne.menge).toBe(2 * (stuecke.length - 1));
  });

  it("names strips without room, and a plan without terminal rail", () => {
    const { page } = board([12]);
    const eng = aufbauBerechnen(mit(page, { reihen: [{ teLaenge: 24, art: "geraete" }, { teLaenge: 4, art: "klemmen" }] }), BIB);
    expect(texte(eng.befunde)).toMatch(/Kein Platz in den Klemmenreihen für .*-X1.* mm\)/);
    const ohne = aufbauBerechnen(mit(page, { reihen: [{ teLaenge: 24, art: "geraete" }] }), BIB);
    expect(texte(ohne.befunde)).toMatch(/Keine Klemmenreihe im Aufbau: Einspeisung, -X1 haben keinen Platz/);
  });

  it("the reserve percent of the enclosure is the strips' reserve", () => {
    const { page } = board([10]);
    expect(aufbauBerechnen(mit(page, { reserveProzent: 50 }), BIB).klemmen.leisten[1].reserve).toBe(5);
    expect(aufbauBerechnen(mit(page, { reserveProzent: 0 }), BIB).klemmen.leisten[1].reserve).toBe(0);
  });
});

describe("Prüfstein 1002", () => {
  it("without an enclosure the plan proposes 3 device rails and 1 terminal rail of 12 TE, and says what does not fit", () => {
    const r = aufbauBerechnen(verteilerBeispiel(), BIB);
    expect(r.aufbau).toBe(STANDARD_AUFBAU);
    const t = texte(r.befunde);
    expect(t).toMatch(/Ohne Breite, mit 0 TE gerechnet .*: -F1, .*-F2/);
    expect(t).toMatch(/Kein Platz in den Gerätereihen/);
    expect(t).toMatch(/Kein Platz in den Klemmenreihen/);
  });

  it("in an enclosure big enough everything has its place", () => {
    const page = verteilerBeispiel();
    const aufbau: VerteilerAufbau = {
      gehaeuse: "Großverteiler",
      reihen: [...Array(5).fill({ teLaenge: 24, art: "geraete" }), ...Array(3).fill({ teLaenge: 12, art: "klemmen" })],
      reserveProzent: 20,
      platz: {},
    };
    const r = aufbauBerechnen({ ...page, aufbau }, BIB);
    expect(r.ohnePlatz).toEqual([]);
    expect(r.reihen.filter((x) => x.art === "klemmen").every((x) => x.freiMm >= 0)).toBe(true);
    expect(r.reihen.flatMap(geraete).length + r.nichtAufSchiene.length).toBe(page.elemente.length);
  });
});

describe("editing the rails", () => {
  it("removing a rail sends its hand placements back to automatic and moves later ones up", () => {
    const a: VerteilerAufbau = { ...STANDARD_AUFBAU, platz: { a: { reihe: 0 }, b: { reihe: 1, vor: "x" }, c: { reihe: 2 } } };
    const neu = reiheEntfernen(a, 1);
    expect(neu.reihen).toHaveLength(3);
    expect(neu.platz).toEqual({ a: { reihe: 0 }, c: { reihe: 1 } });
    expect(a.reihen).toHaveLength(4);
  });
});
