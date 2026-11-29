/**
 * The Verteilerplan layout on one band (SPEC-verteilerplan.md, Task 58), checked on the
 * Prüfstein — the anonymised Verteilerdokumentation 1002 — and on small cases.
 */
import { describe, expect, it } from "vitest";
import type { VerteilerLeiter, VerteilerPage } from "../types";
import { BOX_W, BUS_Y, einfacheAnsicht, KL_Y, layoutVerteiler, PE_Y, type LLeiter, type Pt, SCALE, type VerteilerBand } from "../verteiler/layout";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen, kennzeichen, type NeuesElement } from "../verteiler/model";
import { schaltzeichen } from "../verteiler/schaltzeichen";
import { ansichtInnen, verteilerBandSvg } from "../verteiler/svg";
import { verteilerBlaetter } from "../verteiler/blaetter";
import { verteilerBeispiel } from "./fixtures/verteilerBeispiel";

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** Every straight piece of every conductor. */
function segmente(band: VerteilerBand): { leiter: VerteilerLeiter; a: Pt; b: Pt }[] {
  const out: { leiter: VerteilerLeiter; a: Pt; b: Pt }[] = [];
  const add = (l: LLeiter) => l.pts.slice(1).forEach((p, i) => out.push({ leiter: l.leiter, a: l.pts[i], b: p }));
  band.leiter.forEach(add);
  for (const s of band.schienen) out.push({ leiter: s.leiter, a: { x: s.x1, y: s.y }, b: { x: s.x2, y: s.y } });
  return out;
}

/** Two different conductors on one line over some length: drawn over each other. */
function ueberlagerungen(band: VerteilerBand): string[] {
  const segs = segmente(band);
  const found: string[] = [];
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i];
      const t = segs[j];
      if (s.leiter === t.leiter) continue;
      const vertical = (u: typeof s) => near(u.a.x, u.b.x);
      if (vertical(s) && vertical(t) && near(s.a.x, t.a.x)) {
        const [s1, s2] = [Math.min(s.a.y, s.b.y), Math.max(s.a.y, s.b.y)];
        const [t1, t2] = [Math.min(t.a.y, t.b.y), Math.max(t.a.y, t.b.y)];
        if (Math.min(s2, t2) - Math.max(s1, t1) > 0.5) found.push(`${s.leiter}/${t.leiter} at x=${s.a.x.toFixed(2)}`);
      } else if (!vertical(s) && !vertical(t) && near(s.a.y, t.a.y)) {
        const [s1, s2] = [Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)];
        const [t1, t2] = [Math.min(t.a.x, t.b.x), Math.max(t.a.x, t.b.x)];
        if (Math.min(s2, t2) - Math.max(s1, t1) > 0.5) found.push(`${s.leiter}/${t.leiter} at y=${s.a.y.toFixed(2)}`);
      }
    }
  }
  return found;
}

/** Absolute terminal points of every placed symbol. */
function anschlusspunkte(band: VerteilerBand) {
  return band.symbole.flatMap((s) =>
    schaltzeichen(s.rolle, s.darstellung).terminals.map((t) => ({ elementId: s.elementId, rolle: s.rolle, kanal: s.kanal, dir: t.dir, pole: t.pole, x: s.x + t.x * SCALE, y: s.y + t.y * SCALE })),
  );
}

const B16 = (bezeichnung: string, x: Partial<NeuesElement> = {}): NeuesElement => ({
  art: "ls", pole: "1P", bezeichnung, kennwerte: { charakteristik: "B", nennstromA: 16 }, ...x,
});
const FI: NeuesElement = { art: "fi", pole: "3P+N", bezeichnung: "RCD", kennwerte: { nennstromA: 40, differenzstromMa: 30 } };
const lampe = (ziel: string, nr: string) => ({
  ziel, klemmleiste: "-X1",
  klemmen: [{ nr, leiter: "L1" as const, farbe: "br" }, { nr: "", leiter: "N" as const }, { nr: "", leiter: "PE" as const }],
  leitung: { typ: "NYM-J", adern: 3, querschnittMm2: 1.5 },
});

function klein(): { page: VerteilerPage; q1: string; ls: string[] } {
  let page = createVerteilerPage("verteiler-1", "Klein");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [FI]);
  page = r.page;
  const q1 = r.ids[0];
  r = elementeHinzufuegen(page, q1, [B16("Licht", { abgaenge: [lampe("Licht", "1")] }), B16("ZBV"), B16("Steckdose", { abgaenge: [lampe("Steckdose", "2")] })]);
  return { page: r.page, q1, ls: r.ids };
}

describe("the Prüfstein (Verteilerdokumentation 1002, anonymised)", () => {
  const page = verteilerBeispiel();
  const band = layoutVerteiler(page);

  it("draws every element and every cable", () => {
    const drawn = new Set(band.symbole.map((s) => s.elementId));
    for (const e of page.elemente) expect(drawn.has(e.id), e.bezeichnung).toBe(true);
    const cables = new Set(band.kaesten.filter((k) => k.h > 20).map((k) => k.abgangId));
    const all = page.elemente.flatMap((e) => [...e.abgaenge, ...(e.kanaele ?? []).flatMap((k) => k.abgaenge)]);
    expect(all.length).toBe(33);
    for (const a of all) expect(cables.has(a.id), a.ziel).toBe(true);
  });

  it("never runs two different conductors over each other", () => {
    expect(ueberlagerungen(band)).toEqual([]);
  });

  it("brings a conductor to every input, and to every output that feeds something", () => {
    const ends = band.leiter.flatMap((l) => [l.pts[0], l.pts[l.pts.length - 1]].map((p) => ({ ...p, leiter: l.leiter })));
    // A spare LS ("ZBV", "nicht belegt") or a Shelly without a cable has a free output.
    const feeds = (elementId: string, kanal?: string) => {
      const e = page.elemente.find((x) => x.id === elementId)!;
      if (kanal !== undefined) return (e.kanaele?.find((k) => k.nr === kanal)?.abgaenge.length ?? 0) > 0;
      return e.abgaenge.length > 0 || page.elemente.some((x) => x.parentId === elementId);
    };
    const missing = anschlusspunkte(band)
      .filter((t) => t.rolle !== "einspeisung-pfeil")
      .filter((t) => t.dir === "n" || feeds(t.elementId, t.kanal))
      .filter((t) => !ends.some((e) => near(e.x, t.x) && near(e.y, t.y)));
    expect(missing).toEqual([]);
  });

  it("names the busbars as the Vorbild does, and resumes a busbar after a group", () => {
    const names = band.schienen.filter((s) => s.leiter === "L1").map((s) => s.name);
    expect(names).toEqual(["L1", "L1 v. F1", "L1 v. Q1", "L1 v. F1", "L1 v. Q2", "L1", "L1 v. F2", "L1 v. Q3", "L1", "L1 v. Q4"]);
    const resumed = band.schienen.filter((s) => s.fortsetzungVon);
    // The main busbar resumes for -F2 and for -Q4, -F1's for -Q2.
    expect(resumed.filter((s) => s.leiter === "L1").map((s) => s.name)).toEqual(["L1 v. F1", "L1", "L1"]);
    for (const s of resumed) {
      const before = band.schienen.find((b) => b.id === s.fortsetzungVon)!;
      expect(before.name).toBe(s.name);
      expect(before.x2).toBeLessThan(s.x1);
    }
  });

  it("puts the busbars at the top, PE above the terminal strips, all strips on one row", () => {
    for (const s of band.schienen) expect(s.y).toBe(s.leiter === "PE" ? PE_Y : BUS_Y[s.leiter as keyof typeof BUS_Y]);
    const boxes = band.kaesten.filter((k) => k.abgangId);
    for (const k of boxes) expect(k.y).toBe(KL_Y);
  });

  it("writes the Kennzeichen of the Vorbild beside the symbols", () => {
    const kz = kennzeichen(page);
    const texts = new Set(band.texte.filter((t) => t.bold).map((t) => t.text));
    for (const want of ["-F1", "-Q1", "-F1.1", "-F1.20", "-K3.2", "-K3.1", "-K1.1.1", "-K2", "-Q2", "-F2.7", "-S1", "-F2", "-Q3", "-F3.5", "-S8", "-Q4", "-F3"]) {
      expect(texts.has(want), want).toBe(true);
    }
    expect(texts.size).toBe(new Set(kz.values()).size);
  });

  it("starts the cables of a 3-pole contactor right of its conductors, as the Vorbild does", () => {
    const k111 = page.elemente.find((e) => e.kennzeichen === "-K1.1.1")!;
    const sym = band.symbole.find((s) => s.elementId === k111.id)!;
    const right = sym.x + schaltzeichen(sym.rolle, "allpolig").width * SCALE;
    const firstBox = Math.min(...band.kaesten.filter((k) => k3Abgang(k.abgangId)).map((k) => k.x));
    function k3Abgang(id?: string) {
      return !!id && k111.abgaenge.some((a) => a.id === id);
    }
    expect(firstBox).toBeGreaterThan(right);
  });

  it("is deterministic", () => {
    expect(layoutVerteiler(verteilerBeispiel())).toEqual(band);
  });

  it("renders to SVG without gaps", () => {
    const svg = verteilerBandSvg(band);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
  });
});

describe("small cases", () => {
  it("drops an LS straight from its busbar row to its terminal, N dashed from the N row", () => {
    const { page, ls } = klein();
    const band = layoutVerteiler(page);
    const lsSym = band.symbole.find((s) => s.elementId === ls[0])!;
    const z = schaltzeichen(lsSym.rolle, "allpolig");
    const inX = lsSym.x + z.terminals.find((t) => t.dir === "n")!.x * SCALE;
    // The first LS of -Q1 is on L1: a dot on the "L1 v. Q1" row above its input.
    const row = band.schienen.find((s) => s.name === "L1 v. Q1")!;
    expect(band.punkte.some((p) => near(p.x, inX) && near(p.y, row.y))).toBe(true);
    // Its cable: phase box under the conductor, N and PE boxes beside it.
    const boxes = band.kaesten.filter((k) => k.abgangId === page.elemente.find((e) => e.id === ls[0])!.abgaenge[0].id && k.h < 20);
    expect(boxes.map((b) => b.x + BOX_W / 2)).toEqual([inX, inX + BOX_W, inX + 2 * BOX_W].map((v) => expect.closeTo(v, 2)));
    const n = band.leiter.find((l) => l.leiter === "N" && near(l.pts.at(-1)!.x, inX + BOX_W))!;
    expect(n.pts[0].y).toBe(BUS_Y.N);
    expect(band.punkte.some((p) => p.leiter === "PE" && near(p.x, inX + 2 * BOX_W) && p.y === PE_Y)).toBe(true);
  });

  it("spreads single-phase circuits over L1, L2, L3", () => {
    const { page, ls } = klein();
    const band = layoutVerteiler(page);
    const rows = ls.map((id) => {
      const sym = band.symbole.find((s) => s.elementId === id)!;
      const inX = sym.x + schaltzeichen(sym.rolle, "allpolig").terminals.find((t) => t.dir === "n")!.x * SCALE;
      return band.punkte.find((p) => near(p.x, inX) && p.y < BUS_Y.N)!.y;
    });
    expect(rows).toEqual([BUS_Y.L1, BUS_Y.L2, BUS_Y.L3]);
  });

  it("widens the gap before an element by hand, and moves its text by hand", () => {
    const { page, ls } = klein();
    const base = layoutVerteiler(page);
    const moved = layoutVerteiler({ ...page, layout: { abstandVorMm: { [ls[1]]: 12 }, textVersatzMm: { [ls[2]]: { x: 0, y: 5 } } } });
    const col = (b: VerteilerBand, id: string) => b.spalten.find((s) => s.elementId === id)!;
    expect(col(moved, ls[0]).x1).toBe(col(base, ls[0]).x1);
    expect(col(moved, ls[1]).x1 - col(base, ls[1]).x1).toBeCloseTo(12);
    const kzText = (b: VerteilerBand) => b.texte.find((t) => t.elementId === ls[2] && t.bold)!;
    expect(kzText(moved).y - kzText(base).y).toBeCloseTo(5);
  });

  it("runs a single-phase supply on L1 and N only", () => {
    let page = createVerteilerPage("verteiler-1", "Garage");
    page = { ...page, einspeisung: { netzform: "TN-S", leiter: "L1NPE" } };
    page = elementeHinzufuegen(page, EINSPEISUNG, [B16("Licht", { abgaenge: [lampe("Licht", "1")] })]).page;
    const band = layoutVerteiler(page);
    expect([...new Set(band.schienen.map((s) => s.leiter))].sort()).toEqual(["L1", "N", "PE"]);
    expect(ueberlagerungen(band)).toEqual([]);
  });
});

describe("REG devices from the library", () => {
  // Like MDT's AKS-0416.03: channels A … D, "A" in, "A'" out; plus a bus.
  const spec = {
    teBreite: 4,
    klemmen: [
      ...["A", "B", "C", "D"].flatMap((k, i) => [
        { name: k, seite: "oben" as const, pos: 2 * i + 1, funktion: "kanal-ein" as const, kanal: k },
        { name: `${k}'`, seite: "oben" as const, pos: 2 * i + 2, funktion: "kanal-aus" as const, kanal: k },
      ]),
      { name: "Bus+", seite: "unten" as const, pos: 1, funktion: "bus+" as const },
      { name: "Bus-", seite: "unten" as const, pos: 2, funktion: "bus-" as const },
    ],
    kanaele: ["A", "B", "C", "D"].map((nr) => ({ nr, art: "schliesser" as const })),
  };
  const vorlage = (id: string) => (id === "mdt-aks-0416" ? { id, label: "Schaltaktor 4-fach", deviceType: "knx-actuator", ports: [], modelNumber: "AKS-0416.03", verteiler: spec } : undefined);

  function seite() {
    const { page, q1 } = klein();
    const r = elementeHinzufuegen(page, q1, [B16("Licht Halle")]);
    const kanaele = ["A", "B", "C", "D"].map((nr, i) => ({ nr, abgaenge: i < 2 ? [{ ...lampe(`Halle ${nr}`, String(20 + i)), id: `ab-k${i}` }] : [] }));
    const r2 = elementeHinzufuegen(r.page, r.ids[0], [{ art: "aktor", system: "knx", pole: "1P", kennwerte: {}, templateId: "mdt-aks-0416", kanaele }]);
    return { page: r2.page, aktor: r2.ids[0] };
  }

  it("draws the device as its front view — no Schaltzeichen, terminals named as on the device", () => {
    const { page, aktor } = seite();
    const band = layoutVerteiler(page, { vorlage });
    const a = band.ansichten.find((x) => x.elementId === aktor)!;
    expect(a).toBeTruthy();
    // No front view in the template: a plain housing, TE wide.
    expect(a.ansicht.w).toBe(4 * 18);
    const klemmen = a.ansicht.texte.filter((t) => t.klemme).map((t) => t.t);
    for (const n of ["A", "A'", "D", "D'", "Bus+", "Bus-"]) expect(klemmen, n).toContain(n);
    const texte = band.texte.filter((t) => t.elementId === aktor).map((t) => t.text);
    for (const n of ["KNX", "AKS-0416.03"]) expect(texte, n).toContain(n);
    expect(band.symbole.some((s) => s.elementId === aktor)).toBe(false);
    expect(band.kaesten.some((k) => k.elementId === aktor)).toBe(false);
  });

  it("brings the phase to every channel input and takes each cable from its output terminal, where they are", () => {
    const { page, aktor } = seite();
    const band = layoutVerteiler(page, { vorlage });
    const a = band.ansichten.find((x) => x.elementId === aktor)!;
    const xs = einfacheAnsicht(spec).x;
    const at = (name: string) => a.x + xs.get(spec.klemmen.find((k) => k.name === name)!)! * a.m;
    for (const n of ["A", "B", "C", "D"]) {
      expect(band.leiter.some((l) => near(l.pts.at(-1)!.x, at(n)) && near(l.pts.at(-1)!.y, a.y) && l.pfeil), n).toBe(true);
    }
    for (const n of ["A'", "B'"]) {
      const von = band.leiter.filter((l) => near(l.pts[0].x, at(n)) && near(l.pts[0].y, a.y));
      expect(von.length, n).toBe(1);
      // Up first, then across to the cable, down into its terminal strip.
      expect(von[0].pts[1].y).toBeLessThan(a.y);
      expect(von[0].pts.at(-1)!.y).toBe(KL_Y);
    }
    // C' and D' carry no cable.
    expect(band.leiter.some((l) => near(l.pts[0].x, at("C'")) && near(l.pts[0].y, a.y))).toBe(false);
    expect(ueberlagerungen(band)).toEqual([]);
  });

  it("starts the cables right of the device", () => {
    const { page, aktor } = seite();
    const band = layoutVerteiler(page, { vorlage });
    const a = band.ansichten.find((x) => x.elementId === aktor)!;
    const cables = band.kaesten.filter((k) => k.abgangId?.startsWith("ab-k"));
    expect(Math.min(...cables.map((c) => c.x))).toBeGreaterThan(a.x + a.ansicht.w * a.m);
  });

  it("uses the template's front view and each terminal's place on it", () => {
    const ansicht = { w: 72, h: 90, linien: [[0, 0, 72, 0, 72, 90, 0, 90, 0, 0]], flaechen: [], texte: [] };
    const mitAnsicht = { ...spec, ansicht, klemmen: spec.klemmen.map((k, i) => ({ ...k, x: 5 + i * 6 })) };
    const v = (id: string) => (id === "mdt-aks-0416" ? { id, label: "", deviceType: "knx-actuator", ports: [], verteiler: mitAnsicht } : undefined);
    const { page, aktor } = seite();
    const band = layoutVerteiler(page, { vorlage: v });
    const a = band.ansichten.find((x) => x.elementId === aktor)!;
    expect(a.ansicht).toBe(ansicht);
    // "A'" is the second terminal: x 11 on the device.
    expect(band.leiter.some((l) => near(l.pts[0].x, a.x + 11 * a.m) && near(l.pts[0].y, a.y))).toBe(true);
  });

  it("takes a blind's ▲ and ▼ into the cable's two phase terminals", () => {
    const jal = {
      teBreite: 2,
      klemmen: [
        { name: "A ▲", seite: "oben" as const, pos: 1, funktion: "kanal-aus" as const, kanal: "A" },
        { name: "A ▼", seite: "oben" as const, pos: 2, funktion: "kanal-aus" as const, kanal: "A" },
        { name: "L", seite: "oben" as const, pos: 3, funktion: "L" as const },
      ],
      kanaele: [{ nr: "A", art: "jalousie" as const }],
    };
    const { page, q1 } = klein();
    const r = elementeHinzufuegen(page, q1, [B16("Rollladen")]);
    const kabel = { id: "ab-j", ziel: "Rollladen", klemmleiste: "-X1", klemmen: [{ nr: "1", leiter: "L1" as const, farbe: "br" }, { nr: "2", leiter: "L1" as const, farbe: "sw" }, { nr: "", leiter: "N" as const }, { nr: "", leiter: "PE" as const }] };
    const r2 = elementeHinzufuegen(r.page, r.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "j", kanaele: [{ nr: "A", abgaenge: [kabel] }] }]);
    const band = layoutVerteiler(r2.page, { vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: jal }) });
    const a = band.ansichten[0];
    const xs = einfacheAnsicht(jal).x;
    const auf = a.x + xs.get(jal.klemmen[0])! * a.m;
    const ab = a.x + xs.get(jal.klemmen[1])! * a.m;
    const [b1, b2] = band.kaesten.filter((k) => k.abgangId === "ab-j" && k.w === BOX_W);
    const ende = (x0: number) => band.leiter.find((l) => near(l.pts[0].x, x0) && near(l.pts[0].y, a.y))?.pts.at(-1)?.x;
    expect(ende(auf)).toBeCloseTo(b1.x + BOX_W / 2);
    expect(ende(ab)).toBeCloseTo(b2.x + BOX_W / 2);
  });

  it("feeds L and N underneath from below, around the device, never through it", () => {
    const unten = {
      teBreite: 4,
      klemmen: [
        { name: "A", seite: "oben" as const, pos: 1, funktion: "kanal-aus" as const, kanal: "A" },
        { name: "←", seite: "oben" as const, pos: 2, funktion: "L" as const },
        { name: "KNX −", seite: "unten" as const, pos: 1, funktion: "bus-" as const },
        { name: "KNX +", seite: "unten" as const, pos: 2, funktion: "bus+" as const },
        { name: "L", seite: "unten" as const, pos: 5, funktion: "L" as const },
        { name: "N", seite: "unten" as const, pos: 6, funktion: "N" as const },
      ],
      kanaele: [{ nr: "A", art: "schliesser" as const }],
    };
    for (const direkt of [false, true]) {
      // Behind an LS, and straight from the busbars.
      const { page, q1 } = klein();
      const r = direkt ? { page, ids: [q1] } : elementeHinzufuegen(page, q1, [B16("Licht")]);
      const r2 = elementeHinzufuegen(r.page, r.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "u", kanaele: [{ nr: "A", abgaenge: [] }] }]);
      const band = layoutVerteiler(r2.page, { vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: unten }) });
      const a = band.ansichten[0];
      const x1 = a.x, x2 = a.x + a.ansicht.w * a.m, y1 = a.y, y2 = a.y + a.ansicht.h * a.m;
      const xs = einfacheAnsicht(unten).x;
      for (const k of unten.klemmen.slice(4)) {
        const x = a.x + xs.get(k)! * a.m;
        expect(band.leiter.some((l) => near(l.pts.at(-1)!.x, x) && near(l.pts.at(-1)!.y, y2) && l.pts.at(-2)!.y > y2), `${k.name} direkt=${direkt}`).toBe(true);
      }
      const durch = band.leiter.some((l) =>
        l.pts.slice(1).some((p, i) => {
          const q = l.pts[i];
          const vertikal = near(p.x, q.x) && p.x > x1 + 0.01 && p.x < x2 - 0.01 && Math.min(p.y, q.y) < y2 - 0.01 && Math.max(p.y, q.y) > y1 + 0.01;
          const waagerecht = near(p.y, q.y) && p.y > y1 + 0.01 && p.y < y2 - 0.01 && Math.min(p.x, q.x) < x2 && Math.max(p.x, q.x) > x1;
          return vertikal || waagerecht;
        }),
      );
      expect(durch, `direkt=${direkt}`).toBe(false);
    }
  });

  it("falls back to the Schaltzeichen without the template", () => {
    const { page, aktor } = seite();
    const band = layoutVerteiler(page);
    expect(band.kaesten.some((k) => k.elementId === aktor && !k.abgangId)).toBe(false);
    expect(band.symbole.some((s) => s.elementId === aktor)).toBe(true);
  });
});

describe("single-line (einpolig, DIN 18015-1 Bild C.2)", () => {
  const page = { ...verteilerBeispiel(), darstellung: "einpolig" as const };
  const band = layoutVerteiler(page);

  it("draws one line per busbar and circuit: no N, no PE", () => {
    expect([...new Set(band.leiter.map((l) => l.leiter))]).toEqual(["L1"]);
    expect([...new Set(band.schienen.map((s) => s.leiter))]).toEqual(["L1"]);
    expect(ueberlagerungen(band)).toEqual([]);
  });

  it("names a busbar by what it carries and marks the conductors with strokes", () => {
    const names = band.schienen.map((s) => s.name);
    expect(names[0]).toBe("L1–L3/N");
    expect(names).toContain("L1–L3/N v. Q1");
    expect(names).toContain("L1–L3/N v. F1");
    // A stroke per conductor on every busbar start, five at the supply (with PE).
    const strokes = band.striche.filter((s) => !s.elementId);
    expect(strokes.length).toBeGreaterThanOrEqual(band.schienen.length * 4 + 5);
  });

  it("uses the single-line Schaltzeichen and keeps each circuit's phase in its text", () => {
    for (const s of band.symbole) {
      if (["kontakt-no", "kontakt-relais", "zeitschalter", "netzteil", "schuetz-spule", "stromstoss"].includes(s.rolle)) continue;
      expect(s.darstellung, s.rolle).toBe("einpolig");
    }
    const f11 = [...kennzeichen(page)].find(([, v]) => v === "-F1.1")![0];
    expect(band.texte.some((t) => t.elementId === f11 && t.text === "B16 · L1")).toBe(true);
  });

  it("brings one conductor to each cable's first phase terminal", () => {
    const cables = page.elemente.flatMap((e) => [...e.abgaenge, ...(e.kanaele ?? []).flatMap((k) => k.abgaenge)]);
    const arrows = band.leiter.filter((l) => l.pfeil);
    expect(arrows.length).toBe(cables.length);
  });

  it("goes on sheets like allpolig, needing no more of them", () => {
    const info = { datum: "2026-11-29" };
    const ein = verteilerBlaetter(page, info);
    const all = verteilerBlaetter({ ...page, darstellung: "allpolig" }, info);
    expect(ein.length).toBeLessThanOrEqual(all.length);
  });
});

describe("review fixes", () => {
  const dreiphasig = () => createVerteilerPage("verteiler-1", "UV");

  it("draws a 2-pole contactor and switch on two phases, not on L and N", () => {
    const r = elementeHinzufuegen(dreiphasig(), EINSPEISUNG, [
      { art: "schuetz", pole: "2P", kennwerte: {} },
      { art: "schalter", pole: "2P", kennwerte: {} },
      { art: "schuetz", pole: "1P+N", kennwerte: {} },
    ]);
    const rolle = (id: string) => layoutVerteiler(r.page).symbole.find((s) => s.elementId === id)?.rolle;
    expect(r.ids.map(rolle)).toEqual(["schuetz-2pp", "schalter-hand-2pp", "schuetz-2p"]);
  });

  it("keeps a group's Schaltzeichen and busbar when it carries a library template", () => {
    const vorlage = () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: { teBreite: 4, klemmen: [], kanaele: [] } }) as never;
    const fi = elementeHinzufuegen(dreiphasig(), EINSPEISUNG, [{ art: "fi", pole: "3P+N", kennwerte: {}, templateId: "irgendwas" }]);
    const r = elementeHinzufuegen(fi.page, fi.ids[0], [{ art: "ls", pole: "1P", kennwerte: {} }]);
    const band = layoutVerteiler(r.page, { vorlage });
    expect(band.symbole.find((s) => s.elementId === fi.ids[0])?.rolle).toBe("fi-4p");
    expect(band.kaesten.some((k) => k.elementId === fi.ids[0] && !k.gestrichelt)).toBe(false);
  });

  it("writes a front view from an unchecked template only as numbers and escaped text", () => {
    const boese = { w: 10, h: 10, linien: [[0, 0, '1"/><script>x</script>', 2]], flaechen: [], texte: [{ x: '0" onload="x', y: 1, s: 2, t: "<b>A</b>", a: '" x="' }] } as never;
    const svg = ansichtInnen(boese, 0.4);
    expect(svg).not.toContain("<script>");
    expect(svg).not.toContain("onload");
    expect(svg).toContain("&lt;b&gt;A&lt;/b&gt;");
  });

  it("escapes quotes in ids written into attributes", () => {
    const r = elementeHinzufuegen(dreiphasig(), EINSPEISUNG, [{ art: "ls", pole: "1P", kennwerte: {} }]);
    const band = layoutVerteiler(r.page);
    const s = band.symbole.find((x) => x.elementId === r.ids[0])!;
    s.elementId = `x" onmouseover="alert(1)`;
    const svg = verteilerBandSvg(band);
    expect(svg).not.toContain(`" onmouseover="`);
    expect(svg).toContain("x&quot; onmouseover=&quot;alert(1)");
  });
});
