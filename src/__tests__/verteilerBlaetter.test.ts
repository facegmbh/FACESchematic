/**
 * The Verteilerplan on sheets (SPEC-verteilerplan.md, Task 60), on the Prüfstein — the
 * anonymised Verteilerdokumentation 1002 — and on small cases.
 */
import { describe, expect, it } from "vitest";
import type { VerteilerPage } from "../types";
import { blattInfoAus, blattMasse, RAND, spalteBei, verteilerBlaetter, type BlattInfo, type VerteilerBlatt } from "../verteiler/blaetter";
import { layoutVerteiler } from "../verteiler/layout";
import { kennzeichen, planOrdnung } from "../verteiler/model";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const INFO: BlattInfo = { firma: "FACE Communication Equipment GmbH", projekt: "Beispiel UV", adresse: "Musterstraße 1\n12345 Musterstadt", datum: "2026-11-29" };
const plan = (b: VerteilerBlatt[]) => b.filter((x) => x.art === "plan");
const refs = (b: VerteilerBlatt) => b.inhalt.texte.filter((t) => /^\/\d+\.\d$/.test(t.text));

function blattVon(blaetter: VerteilerBlatt[], page: VerteilerPage, kz: string): number {
  const id = [...kennzeichen(page)].find(([, v]) => v === kz)![0];
  return blaetter.find((b) => b.inhalt.symbole.some((s) => s.elementId === id))!.nr;
}

describe("the Prüfstein on sheets", () => {
  const page = verteilerBeispiel();
  const blaetter = verteilerBlaetter(page, INFO);

  it("starts with the cover sheet and numbers every sheet x / n", () => {
    expect(blaetter[0].art).toBe("deckblatt");
    expect(blaetter.map((b) => b.nr)).toEqual(blaetter.map((_, i) => i + 1));
    for (const b of blaetter) expect(b.gesamt).toBe(blaetter.length);
    for (const b of plan(blaetter)) expect(b.inhalt.texte.some((t) => t.text === `${b.nr} / ${b.gesamt}`)).toBe(true);
  });

  it("needs about as many sheets as the Vorbild (9 plan sheets, A4 landscape)", () => {
    expect(blattMasse(page)).toEqual({ w: 297, h: 210 });
    expect(plan(blaetter).length).toBeGreaterThanOrEqual(8);
    expect(plan(blaetter).length).toBeLessThanOrEqual(10);
  });

  it("puts every symbol on exactly one sheet, inside the frame", () => {
    const band = layoutVerteiler(page);
    const placed = plan(blaetter).flatMap((b) => b.inhalt.symbole);
    expect(placed.length).toBe(band.symbole.length);
    for (const b of plan(blaetter)) {
      for (const s of b.inhalt.symbole) {
        expect(s.x).toBeGreaterThan(RAND.links);
        expect(s.x).toBeLessThan(b.breite - RAND.rechts);
      }
      for (const l of b.inhalt.leiter) for (const p of l.pts) {
        expect(p.x).toBeGreaterThanOrEqual(RAND.links);
        expect(p.x).toBeLessThanOrEqual(b.breite - RAND.rechts);
      }
    }
  });

  it("never cuts through a circuit: each element's symbols stay on one sheet", () => {
    for (const e of page.elemente) {
      const sheets = new Set(plan(blaetter).filter((b) => b.inhalt.symbole.some((s) => s.elementId === e.id)).map((b) => b.nr));
      expect(sheets.size, e.bezeichnung).toBe(1);
    }
  });

  it("references every busbar leaving a sheet, and the reference points back", () => {
    for (const b of plan(blaetter)) {
      for (const r of refs(b)) {
        const [ziel] = r.text.slice(1).split(".").map(Number);
        const other = blaetter.find((x) => x.nr === ziel);
        expect(other, `${r.text} on sheet ${b.nr}`).toBeTruthy();
        expect(refs(other!).some((x) => x.text.startsWith(`/${b.nr}.`)), `${r.text} on sheet ${b.nr}`).toBe(true);
      }
    }
  });

  it("sends the main busbar from -F1 to the sheet of -F2, as the Vorbild does (/8.2)", () => {
    const f1 = blattVon(blaetter, page, "-F1");
    const f2 = blattVon(blaetter, page, "-F2");
    expect(f2).toBeGreaterThan(f1);
    const sheet = blaetter.find((b) => b.nr === f1)!;
    expect(refs(sheet).some((r) => r.text.startsWith(`/${f2}.`))).toBe(true);
  });

  it("writes the title block: company, project, title, drawing number, date", () => {
    const texts = plan(blaetter)[0].inhalt.texte.map((t) => t.text);
    for (const want of ["FACE Communication Equipment GmbH", "Beispiel UV", "Musterstraße 1", page.titel, "1002", "29.11.2026"]) expect(texts).toContain(want);
  });

  it("is deterministic", () => {
    expect(verteilerBlaetter(verteilerBeispiel(), INFO)).toEqual(blaetter);
  });
});

describe("hand-set breaks, paper and cover", () => {
  it("starts a new sheet before an element when asked", () => {
    const page = verteilerBeispiel();
    const q2 = [...kennzeichen(page)].find(([, v]) => v === "-Q2")![0];
    const before = verteilerBlaetter(page, INFO);
    const after = verteilerBlaetter({ ...page, layout: { umbruchVor: [q2] } }, INFO);
    const sheet = after.find((b) => b.inhalt.symbole.some((s) => s.elementId === q2))!;
    const first = [...sheet.inhalt.spalten].sort((a, b) => a.x1 - b.x1)[0];
    expect(first.elementId).toBe(q2);
    expect(after.length).toBeGreaterThanOrEqual(before.length);
  });

  it("needs fewer sheets on A3", () => {
    const page = verteilerBeispiel();
    expect(plan(verteilerBlaetter({ ...page, paperId: "iso-a3" }, INFO)).length).toBeLessThan(plan(verteilerBlaetter(page, INFO)).length);
  });

  it("numbers from 1 without a cover sheet", () => {
    const b = verteilerBlaetter({ ...verteilerBeispiel(), deckblatt: false }, INFO);
    expect(b[0].art).toBe("plan");
    expect(b[0].nr).toBe(1);
    expect(b[0].gesamt).toBe(b.length);
  });

  it("counts the column grid 1–8 across the frame", () => {
    expect(spalteBei(RAND.links + 0.1, 297)).toBe(1);
    expect(spalteBei(297 - RAND.rechts - 0.1, 297)).toBe(8);
  });

  it("draws a KNX line with its devices after the groups", () => {
    const page = {
      ...verteilerBeispiel(),
      knxLinien: [{ id: "knx-1", adresse: "1.1", geraete: [{ id: "knx-1-g-1", art: "netzteil" as const, kennzeichen: "-T1", pa: "1.1.0" }, { id: "knx-1-g-2", art: "ip-router" as const, pa: "1.1.1" }] }],
    };
    const blaetter = verteilerBlaetter(page, INFO);
    const last = blaetter[blaetter.length - 1];
    const texts = last.inhalt.texte.map((t) => t.text);
    expect(texts).toContain("KNX-Linie 1.1");
    expect(texts).toContain("-T1");
    expect(texts).toContain("PA 1.1.1");
  });
});

describe("notes and open points on the sheets", () => {
  it("puts a note on its sheet at its place, framed when asked", () => {
    const page = { ...verteilerBeispiel(), notizen: [{ id: "no-1", blatt: 4, xMm: 150, yMm: 90, text: "Auf A1 von K1/K1.1.1", rahmen: true }] };
    const blaetter = verteilerBlaetter(page, INFO);
    const sheet = blaetter.find((b) => b.inhalt.texte.some((t) => t.notizId === "no-1"))!;
    expect(sheet.nr).toBe(5); // plan sheet 4 behind the cover
    const text = sheet.inhalt.texte.find((t) => t.notizId === "no-1")!;
    expect([text.x, text.y, text.text]).toEqual([150, 90, "Auf A1 von K1/K1.1.1"]);
    const frame = sheet.inhalt.kaesten.find((k) => k.notizId === "no-1")!;
    expect(frame.x).toBeLessThan(150);
    expect(frame.x + frame.w).toBeGreaterThan(150 + 20);
  });

  it("keeps a note on the last sheet when the plan got shorter", () => {
    const page = { ...verteilerBeispiel(), notizen: [{ id: "no-1", blatt: 99, xMm: 50, yMm: 50, text: "x" }] };
    const blaetter = verteilerBlaetter(page, INFO);
    expect(blaetter[blaetter.length - 1].inhalt.texte.some((t) => t.notizId === "no-1")).toBe(true);
  });

  it("marks elements and cables that are only derived or still open", () => {
    const base = verteilerBeispiel();
    const f11 = [...kennzeichen(base)].find(([, v]) => v === "-F1.9")![0];
    const page = {
      ...base,
      elemente: base.elemente.map((e) =>
        e.id === f11 ? { ...e, stufe: "?" as const, abgaenge: e.abgaenge.map((a) => ({ ...a, stufe: "P" as const })) } : e,
      ),
    };
    const marks = plan(verteilerBlaetter(page, INFO)).flatMap((b) => b.inhalt.texte.filter((t) => t.klaerung));
    expect(marks.map((m) => m.text).sort()).toEqual(["[?]", "[P]"]);
  });
});

describe("space before the first element (review)", () => {
  it("does not push the supply off the first sheet", () => {
    const page = verteilerBeispiel();
    const first = planOrdnung(page)[0];
    const weit: VerteilerPage = { ...page, layout: { ...page.layout, abstandVorMm: { [first.id]: 200 } } };
    const erstes = plan(verteilerBlaetter(weit, INFO))[0];
    expect(erstes.inhalt.symbole.some((s) => s.rolle === "einspeisung-pfeil")).toBe(true);
  });
});

describe("title block that fills itself, and revisions", () => {
  const leer = { company: "", showName: "", venue: "", logo: "", designer: "", engineer: "", date: "" };

  it("takes the company profile, the Odoo project and who is signed in when the project leaves them empty", () => {
    const info = blattInfoAus({
      titleBlock: leer,
      firma: { name: "FACE GmbH", addressLines: ["Straße 1", "12345 Ort"], logo: "data:image/png;base64,AA" },
      odooProjekt: "Café Celona",
      zeichnung: "Untitled Schematic",
      angemeldet: "Jean-Luc Dremovic",
      heute: "2026-11-29",
    });
    expect(info).toMatchObject({ firma: "FACE GmbH\nStraße 1\n12345 Ort", projekt: "Café Celona", erstelltVon: "Jean-Luc Dremovic", logo: "data:image/png;base64,AA", datum: "2026-11-29" });
    const eigen = blattInfoAus({ titleBlock: { ...leer, company: "Andere", designer: "XY" }, angemeldet: "Jean-Luc Dremovic", heute: "2026-11-29" });
    expect(eigen).toMatchObject({ firma: "Andere", erstelltVon: "XY" });
    expect(blattInfoAus({ titleBlock: leer, zeichnung: "Untitled Schematic", heute: "x" }).projekt).toBeUndefined();
  });

  it("lists the newest revisions on the cover sheet and shows the newest index and date in every title block", () => {
    const revs = Array.from({ length: 7 }, (_, i) => ({ index: String.fromCharCode(65 + i), date: `2026-11-${String(20 + i).padStart(2, "0")}`, description: `Änderung ${i + 1}`, author: "JLD" }));
    const page: VerteilerPage = { ...verteilerBeispiel(), revisionen: revs };
    const blaetter = verteilerBlaetter(page, INFO);
    const deck = blaetter[0].inhalt.texte.map((t) => t.text);
    expect(deck).toContain("Geprüft");
    expect(deck).not.toContain("Änderung 2");
    for (const n of [3, 4, 5, 6, 7]) expect(deck).toContain(`Änderung ${n}`);
    for (const b of plan(blaetter)) {
      const texte = b.inhalt.texte.map((t) => t.text);
      expect(texte).toContain("G");
      expect(texte).toContain("26.11.2026");
    }
    // The table stays inside the frame and below the cover's text.
    const tabelle = blaetter[0].inhalt.kaesten.filter((k) => k.h === 5 && k.y > 100);
    const unterkante = Math.max(...tabelle.map((k) => k.y + k.h));
    expect(unterkante).toBeLessThanOrEqual(blaetter[0].hoehe - RAND.unten);
    const firma = blaetter[0].inhalt.texte.filter((t) => t.size === 3.6);
    expect(Math.max(...firma.map((t) => t.y))).toBeLessThan(Math.min(...tabelle.map((k) => k.y)));
  });
});
