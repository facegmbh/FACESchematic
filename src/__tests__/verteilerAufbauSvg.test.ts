/**
 * Task 70 (SPEC-verteiler-aufbau.md): the Aufbauplan drawing. Terminals sit on the rail where
 * their template says, devices are centred on it (DIN 43880), a drop lands before the device
 * under the pointer, and text from the project never becomes markup.
 */
import { describe, expect, it } from "vitest";
import { aufbauBerechnen, STANDARD_AUFBAU } from "../verteiler/aufbau";
import { aufbauBild, aufbauZiel } from "../verteiler/aufbauSvg";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, type NeuesElement } from "../verteiler/model";
import type { DeviceTemplate, VerteilerAufbau, VerteilerPage } from "../types";
import { weidmuellerVorlagen } from "../../tools/weidmuellerTeile";

const ls = (bezeichnung: string, x: Partial<NeuesElement> = {}): NeuesElement => ({ art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 }, ...x });

function board(n: number, extra: Partial<NeuesElement> = {}): { page: VerteilerPage; ids: string[] } {
  let page = createVerteilerPage("v", "Test");
  const f = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "fi", pole: "4P", bezeichnung: "RCD", kennwerte: { nennstromA: 40 } }]);
  page = f.page;
  const kreise = Array.from({ length: n }, (_, i) => ls(`K${i + 1}`, { abgaenge: [{ ziel: `Raum ${i + 1}`, klemmleiste: "-X1", klemmen: [{ nr: String(i + 1), leiter: "L1" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }], leitung: { querschnittMm2: 1.5 } }], ...extra }));
  const r = elementeHinzufuegen(page, f.ids[0], kreise);
  return { page: r.page, ids: [...f.ids, ...r.ids] };
}

/** A terminal template with a 10 × 100 mm view whose rail lies 60 mm below its top. */
const MIT_ANSICHT: DeviceTemplate[] = weidmuellerVorlagen().map((t) =>
  t.id === "weidmueller-2668950000"
    ? { ...t, klemme: { ...t.klemme!, ansicht: { w: 5.1, h: 100, linien: [[0, 0, 5.1, 0, 5.1, 100, 0, 100, 0, 0]], flaechen: [], texte: [] }, schieneMm: 60 } }
    : t,
);
const lookup = (bib: DeviceTemplate[]) => {
  const m = new Map(bib.map((t) => [t.id!, t]));
  return (id: string) => m.get(id);
};

describe("the Aufbauplan drawing", () => {
  const { page, ids } = board(6);
  const ergebnis = aufbauBerechnen(page, MIT_ANSICHT);
  const bild = aufbauBild(page, ergebnis, lookup(MIT_ANSICHT));

  it("draws every rail, every device and every terminal number", () => {
    expect(bild.reihen.map((r) => r.art)).toEqual(["geraete", "geraete", "geraete", "klemmen"]);
    for (const id of ids) expect(bild.svg).toContain(`data-element="${id}"`);
    for (const nr of ["1", "2", "3", "4", "5", "6"]) expect(bild.svg).toMatch(new RegExp(`>${nr}</text>`));
    expect(bild.svg).toContain(">-X1</text>");
    expect(bild.svg).toContain(">Raum 1</text>");
    expect(bild.svg).toContain(">N v. Q1</text>");
    expect(bild.breite).toBeGreaterThan(216);
  });

  it("puts a terminal's view where its template says the rail is", () => {
    const r = bild.reihen[3];
    const m = /<g transform="translate\(([\d.]+) ([\d.]+)\)" data-teil="AITB 2\.5 BB NDT-L-PE">/.exec(bild.svg);
    expect(m).not.toBeNull();
    expect(Number(m![2])).toBeCloseTo(r.y - 60, 1);
  });

  it("says what is free on each rail, in TE and mm", () => {
    // FI 4 + 6 LS = 10 TE on the first rail of 12.
    expect(bild.svg).toContain(">frei 2 TE · 36 mm</text>");
    expect(bild.svg).toContain(">frei 12 TE · 216 mm</text>");
    expect(bild.svg).toContain(">216 mm · 12 TE</text>");
  });

  it("a drop lands before the device under the pointer, or at the end of the rail", () => {
    const r1 = bild.reihen[0];
    const dritter = r1.geraete[2];
    expect(aufbauZiel(bild, dritter.x1 + 1, r1.y, ids[6])).toEqual({ reihe: 0, vor: dritter.elementId });
    expect(aufbauZiel(bild, r1.x0 + 300, bild.reihen[1].y, ids[1])).toEqual({ reihe: 1, vor: undefined });
    // On a terminal rail, nothing.
    expect(aufbauZiel(bild, 40, bild.reihen[3].y, ids[1])).toBeNull();
  });

  it("tags a device without width above its rail instead of guessing it", () => {
    const { page: p2, ids: i2 } = board(2);
    const ohne = { ...p2, elemente: p2.elemente.map((e) => (e.id === i2[1] ? { ...e, art: "schuetz" as const, pole: "3P" as const } : e)) };
    const b = aufbauBild(ohne, aufbauBerechnen(ohne, MIT_ANSICHT), lookup(MIT_ANSICHT));
    expect(b.svg).toMatch(/>-K1 \?<\/text>/);
    expect(b.svg).toContain(">1 ohne Breite</text>");
  });

  it("shows a rail too full in red, with the mm too many", () => {
    const voll = { ...page, aufbau: { ...STANDARD_AUFBAU, platz: Object.fromEntries(ids.map((id) => [id, { reihe: 0 }])) } as VerteilerAufbau };
    const b = aufbauBild(voll, aufbauBerechnen(voll, MIT_ANSICHT), lookup(MIT_ANSICHT));
    // 10 TE on 12: not too full. Shorten the rail to 8 TE.
    const kurz = { ...voll, aufbau: { ...voll.aufbau!, reihen: [{ teLaenge: 8, art: "geraete" as const }, ...voll.aufbau!.reihen.slice(1)] } };
    const k = aufbauBild(kurz, aufbauBerechnen(kurz, MIT_ANSICHT), lookup(MIT_ANSICHT));
    expect(b.svg).not.toContain("zu viel");
    expect(k.svg).toContain(">36 mm zu viel</text>");
  });

  it("never lets project text become markup", () => {
    const { page: p3 } = board(1, { bezeichnung: '<script>alert("x")</script>' });
    const b = aufbauBild(p3, aufbauBerechnen(p3, MIT_ANSICHT), lookup(MIT_ANSICHT));
    expect(b.svg).not.toContain("<script>");
    expect(b.svg).toContain("&lt;script&gt;");
  });

  it("names what found no room", () => {
    const { page: p4 } = board(40);
    const b = aufbauBild(p4, aufbauBerechnen(p4, MIT_ANSICHT), lookup(MIT_ANSICHT));
    expect(b.svg).toMatch(/>Ohne Platz: .*-F1\.\d+/);
  });
});
