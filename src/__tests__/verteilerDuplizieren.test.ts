/**
 * Duplicating a circuit from the right-click menu (08.12.2026): the copy sits right behind
 * the original, takes the next free terminals and none of the original's fixed names.
 */
import { describe, expect, it } from "vitest";
import {
  createVerteilerPage, EINSPEISUNG, elementDuplizieren, elementeHinzufuegen, kinder, type NeuesElement,
} from "../verteiler/model";

const fi: NeuesElement = { art: "fi", pole: "3P+N", bezeichnung: "RCD", kennwerte: { nennstromA: 40, differenzstromMa: 30, fiTyp: "A" } };
const ls = (bezeichnung: string, nr: string, extra: Partial<NeuesElement> = {}): NeuesElement => ({
  art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 },
  abgaenge: [{ ziel: bezeichnung, klemmleiste: "-X1", klemmen: [{ nr, leiter: "L1" }, { nr: "", leiter: "N" }, { nr: "", leiter: "PE" }] }],
  ...extra,
});

function board() {
  let page = createVerteilerPage("v1", "UV");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [fi]);
  page = r.page;
  const rcd = r.ids[0];
  r = elementeHinzufuegen(page, rcd, [ls("Licht", "1", { kennzeichen: "-F7", externalId: "odoo-1" }), ls("Steckdosen", "2")]);
  return { page: r.page, rcd, licht: r.ids[0], steck: r.ids[1] };
}

describe("duplicating an element", () => {
  it("puts the copy right behind the original, on the next free terminal", () => {
    const { page, rcd, licht, steck } = board();
    const r = elementDuplizieren(page, licht);
    const order = kinder(r.page, rcd).map((e) => e.id);
    expect(order).toEqual([licht, r.ids[0], steck]);
    const copy = r.page.elemente.find((e) => e.id === r.ids[0])!;
    expect(copy).toMatchObject({ art: "ls", bezeichnung: "Licht", kennwerte: { nennstromA: 16 } });
    // Terminals 1 and 2 are taken: the copy's cable lands on 3; N and PE stay without a number.
    expect(copy.abgaenge[0].klemmen.map((k) => k.nr)).toEqual(["3", "", ""]);
    expect(copy.abgaenge[0].id).not.toBe(page.elemente.find((e) => e.id === licht)!.abgaenge[0].id);
    // A fixed Kennzeichen or an Odoo id names one device, not its copy.
    expect(copy.kennzeichen).toBeUndefined();
    expect(copy.externalId).toBeUndefined();
  });

  it("copies the whole group with everything behind it", () => {
    const { page, rcd } = board();
    const r = elementDuplizieren(page, rcd, true);
    expect(r.ids).toHaveLength(3);
    const [rcd2, a, b] = r.ids;
    expect(kinder(r.page, EINSPEISUNG).map((e) => e.id)).toEqual([rcd, rcd2]);
    expect(kinder(r.page, rcd2).map((e) => e.id)).toEqual([a, b]);
    expect(r.page.elemente.filter((e) => e.parentId === rcd)).toHaveLength(2);
    const klemmen = r.page.elemente.flatMap((e) => e.abgaenge.flatMap((ab) => ab.klemmen.map((k) => k.nr))).filter(Boolean);
    expect(klemmen.sort()).toEqual(["1", "2", "3", "4"]);
    // Every id is unique.
    const ids = [...r.page.elemente.map((e) => e.id), ...r.page.elemente.flatMap((e) => e.abgaenge.map((ab) => ab.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives an actuator's channel cables new ids too", () => {
    let page = createVerteilerPage("v1", "UV");
    const r0 = elementeHinzufuegen(page, EINSPEISUNG, [{
      art: "aktor", system: "shelly", pole: "1P", bezeichnung: "Shelly", kennwerte: {},
      kanaele: [{ nr: "1", abgaenge: [{ id: "ab-9", ziel: "Licht", klemmen: [] }] }],
    }]);
    page = r0.page;
    const r = elementDuplizieren(page, r0.ids[0]);
    const copy = r.page.elemente.find((e) => e.id === r.ids[0])!;
    expect(copy.kanaele![0].abgaenge[0].id).not.toBe("ab-9");
    expect(copy.kanaele![0].abgaenge[0].ziel).toBe("Licht");
  });
});
