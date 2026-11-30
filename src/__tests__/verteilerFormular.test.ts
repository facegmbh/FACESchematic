import { describe, expect, it } from "vitest";
import { klemmenAusText, klemmenText, neuerAbgang, VORLAGEN, zielFuer } from "../verteiler/formular";
import { createVerteilerPage, EINSPEISUNG, elementAendern, elementeHinzufuegen } from "../verteiler/model";

function aufbau() {
  let page = createVerteilerPage("verteiler-1", "UV");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [VORLAGEN.vorsicherung]);
  page = r.page;
  const f1 = r.ids[0];
  r = elementeHinzufuegen(page, f1, [VORLAGEN.fi]);
  page = r.page;
  const q1 = r.ids[0];
  r = elementeHinzufuegen(page, q1, [VORLAGEN.ls, VORLAGEN.ls]);
  return { page: r.page, f1, q1, ls: r.ids };
}

describe("where a new element goes", () => {
  it("behind the Einspeisung with nothing selected", () => {
    const { page } = aufbau();
    expect(zielFuer(page, null, "fi")).toEqual({ parentId: EINSPEISUNG });
  });

  it("a circuit behind a selected FI, or right after a selected circuit", () => {
    const { page, q1, ls } = aufbau();
    expect(zielFuer(page, q1, "ls")).toEqual({ parentId: q1 });
    expect(zielFuer(page, ls[0], "ls")).toEqual({ parentId: q1, index: 1 });
  });

  it("an FI behind a selected Vorsicherung, next to a selected FI", () => {
    const { page, f1, q1 } = aufbau();
    expect(zielFuer(page, f1, "fi")).toEqual({ parentId: f1 });
    expect(zielFuer(page, q1, "fi")).toEqual({ parentId: f1, index: 1 });
    expect(zielFuer(page, f1, "sicherung")).toEqual({ parentId: EINSPEISUNG, index: 1 });
  });

  it("a contactor, Shelly or switch in series behind whatever is selected", () => {
    const { page, ls } = aufbau();
    for (const art of ["schuetz", "aktor", "schalter"] as const) expect(zielFuer(page, ls[1], art)).toEqual({ parentId: ls[1] });
  });
});

describe("terminals as one line", () => {
  it("reads numbers into phase terminals with core colours, then N and PE", () => {
    expect(klemmenAusText("6, 8, 11", false)).toEqual([
      { nr: "6", leiter: "L1", farbe: "br" }, { nr: "8", leiter: "L1", farbe: "sw" }, { nr: "11", leiter: "L1", farbe: "gr" },
      { nr: "", leiter: "N" }, { nr: "", leiter: "PE" },
    ]);
    expect(klemmenAusText("1 2 3", true).slice(0, 3).map((k) => k.leiter)).toEqual(["L1", "L2", "L3"]);
    expect(klemmenAusText("24", false, { n: false })).toHaveLength(2);
  });

  it("writes them back the same way", () => {
    expect(klemmenText({ klemmen: klemmenAusText("6;8 ;11", false) })).toBe("6, 8, 11");
  });
});

describe("a new cable", () => {
  it("takes the strip used last and its next free terminal", () => {
    const { page, ls } = aufbau();
    const first = neuerAbgang(page, page.elemente.find((e) => e.id === ls[0])!);
    expect(first.klemmleiste).toBe("-X1");
    expect(klemmenText(first)).toBe("1");
    const withCable = elementAendern(page, ls[0], { abgaenge: [{ ...first, klemmleiste: "-X3", klemmen: klemmenAusText("12", false) }] });
    const second = neuerAbgang(withCable, withCable.elemente.find((e) => e.id === ls[1])!, "Licht Büro");
    expect(second).toMatchObject({ klemmleiste: "-X3", ziel: "Licht Büro" });
    expect(klemmenText(second)).toBe("13");
    expect(second.leitung).toEqual({ typ: "NYM-J", adern: 3, querschnittMm2: 1.5 });
  });

  it("gets three phase terminals and a five-core cable behind a three-phase element", () => {
    const { page, q1 } = aufbau();
    const r = elementeHinzufuegen(page, q1, [{ ...VORLAGEN.ls, pole: "3P" }]);
    const a = neuerAbgang(r.page, r.page.elemente.find((e) => e.id === r.ids[0])!);
    expect(klemmenText(a)).toBe("1, 2, 3");
    expect(a.leitung?.adern).toBe(5);
  });
});

describe("every kind of element from the sidebar", () => {
  it("has a template for every kind, and each one draws", async () => {
    const { layoutVerteiler } = await import("../verteiler/layout");
    const arten = new Set(Object.values(VORLAGEN).map((v) => v.art));
    for (const art of ["sicherung", "ls", "fi", "fils", "sls", "hauptschalter", "spd", "zaehler", "schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges"] as const) {
      expect(arten.has(art), art).toBe(true);
    }
    const { page, ls } = aufbau();
    for (const [name, v] of Object.entries(VORLAGEN)) {
      const ziel = zielFuer(page, ["schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges"].includes(v.art) ? ls[0] : null, v.art);
      const r = elementeHinzufuegen(page, ziel.parentId, [v], ziel.index);
      expect(layoutVerteiler(r.page).symbole.some((s) => s.elementId === r.ids[0]), name).toBe(true);
    }
  });

  it("an MCB 3P is three-pole, and a power supply goes behind the selected MCB", () => {
    expect(VORLAGEN.ls3).toMatchObject({ art: "ls", pole: "3P" });
    const { page, ls } = aufbau();
    expect(zielFuer(page, ls[0], "netzteil")).toEqual({ parentId: ls[0] });
  });
});
