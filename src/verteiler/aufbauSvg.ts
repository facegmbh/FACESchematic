/**
 * Task 70/71 (SPEC-verteiler-aufbau.md, „Was gezeichnet wird“): the Aufbauplan in real
 * millimetres. Per rail the TS 35, the devices (CAD front view from the template, else a plain
 * housing TE wide), the terminal strips in true width with number, destination and busbar
 * section, the dimensions and the free room.
 *
 * The drawing is a list of plain shapes (rectangle, line, text, front view, group) per rail, so
 * that the screen (as SVG, all rails one under the other) and the PDF (rails spread over sheets
 * at a scale, verteilerPdf.ts) draw exactly the same thing.
 *
 * Heights: a DIN-rail device is symmetric about the rail (DIN 43880), so its view is centred
 * on it. A terminal's view sits where its template's `schieneMm` says — read off the maker's
 * side view; without it the part is centred too.
 */
import type { DeviceTemplate, GeraeteAnsicht, VerteilerElement, VerteilerPage } from "../types";
import type { AufbauErgebnis, AufbauGeraet, AufbauLeiste, AufbauReihe } from "./aufbau";
import { reiheName, TE_MM } from "./aufbau";
import type { KlemmenPlatz, Klemmleiste } from "./klemmenAusAbgaengen";
import { findElement, kennzeichen } from "./model";
import { ansichtInnen, KLAERUNG } from "./svg";

type VorlageFn = (id: string) => DeviceTemplate | undefined;

/** Margin around the drawing. */
const RAND = 20;
/** Height of the plain housing of a device without front view (DIN 43880: 90 mm). */
const GEHAEUSE_H = 90;
const SCHIENE_H = 35;
const TITEL_H = 10;
/** Height of a terminal without view (the AITB 2.5 is 104.6 mm). */
const KLEMME_H = 100;
const FONT = "Liberation Sans, Arial, sans-serif";
const BLAU = "#2563eb";
const N_BLAU = "#1d3fd1";
export const ROT = "#b91c1c";
const GRUEN = "#059669";

const mm = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

// ── Shapes ────────────────────────────────────────────────────────────────────────────

/** data-* attributes for pointer hits on screen: element, abgang, teil, frei. */
type Daten = Record<string, string>;

export type AufbauForm =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; sw?: number; dash?: number[]; data?: Daten }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; dash?: number[] }
  | { t: "text"; x: number; y: number; text: string; size: number; anchor?: "start" | "middle" | "end"; rot?: number; bold?: boolean; color?: string; data?: Daten }
  | { t: "ansicht"; x: number; y: number; a: GeraeteAnsicht; color: string; data?: Daten; /** Scale, 1 = real size. */ m?: number }
  | { t: "g"; data?: Daten; kinder: AufbauForm[] };

const text = (x: number, y: number, s: string, size: number, o: Omit<Extract<AufbauForm, { t: "text" }>, "t" | "x" | "y" | "text" | "size"> = {}): AufbauForm => ({ t: "text", x, y, text: s, size, ...o });
const linie = (x1: number, y1: number, x2: number, y2: number, stroke = "#000000", sw = 0.2, dash?: number[]): AufbauForm => ({ t: "line", x1, y1, x2, y2, stroke, sw, ...(dash ? { dash } : {}) });

/** Where a device is on the drawing, for pointer hits and drops. */
export interface AufbauReiheGeo {
  index: number;
  art: AufbauReihe["art"];
  /** The rail's middle and the band of the rail row, drawing mm. */
  y: number;
  y1: number;
  y2: number;
  /** Left end of the rail. */
  x0: number;
  geraete: { elementId: string; x1: number; x2: number }[];
}

/** One rail with everything on it, in its own coordinates (y from 0 at its top). */
export interface AufbauZeile {
  hoehe: number;
  formen: AufbauForm[];
  geo: AufbauReiheGeo;
}

export interface AufbauZeilen {
  breite: number;
  /** Enclosure name above the rails (may be empty). */
  kopf: { hoehe: number; formen: AufbauForm[] };
  zeilen: AufbauZeile[];
  /** What found no room, under the rails (may be empty). */
  fuss: { hoehe: number; formen: AufbauForm[] };
}

export interface AufbauBild {
  breite: number;
  hoehe: number;
  svg: string;
  reihen: AufbauReiheGeo[];
}

// ── Devices and strips ────────────────────────────────────────────────────────────────

/** A short line for a device without front view: what it is and its rating. */
function geraeteText(e: VerteilerElement): string {
  const k = e.kennwerte;
  const kurz: Partial<Record<VerteilerElement["art"], string>> = {
    ls: "LS", fi: "FI", fils: "FI/LS", sicherung: "F", sls: "SLS", hauptschalter: "Q", spd: "SPD", zaehler: "kWh",
    schuetz: "K", aktor: "Aktor", schalter: "S", stromstoss: "Stromst.", zeitschalter: "Uhr", netzteil: "NT",
  };
  const wert = [k.charakteristik && k.nennstromA ? `${k.charakteristik}${k.nennstromA}` : k.nennstromA ? `${k.nennstromA} A` : "", k.differenzstromMa ? `${k.differenzstromMa} mA` : ""].filter(Boolean).join(" ");
  return [kurz[e.art] ?? "", e.pole, wert].filter(Boolean).join(" ");
}

/** Device row: one device on the rail, labels under it. */
function geraetFormen(out: AufbauForm[], g: AufbauGeraet, x0: number, y: number, page: VerteilerPage, vorlage: VorlageFn, kz: Map<string, string>, selected: string | undefined, stapel: Map<number, number>): { x1: number; x2: number; unten: number } {
  const e = findElement(page, g.elementId);
  if (!e) return { x1: x0, x2: x0, unten: y };
  const x = x0 + g.xMm;
  const color = selected === e.id ? BLAU : "#000000";
  const data = { element: e.id };
  const name = kz.get(e.id) ?? "";
  if (g.breiteMm === undefined) {
    // No width: a tag above the row where it would stand, taking no room; tags at one place stack.
    const k = stapel.get(g.xMm) ?? 0;
    stapel.set(g.xMm, k + 1);
    const yt = y - GEHAEUSE_H / 2 - 4 - k * 4.5;
    out.push({ t: "g", data, kinder: [linie(x, yt + 1, x, y - GEHAEUSE_H / 2, ROT, 0.3), text(x + 1, yt, `${name} ?`, 3, { color: ROT, bold: true })] });
    return { x1: x - 1, x2: x + 1, unten: y };
  }
  const a = e.templateId ? vorlage(e.templateId)?.verteiler?.ansicht : undefined;
  let unten: number;
  if (a) {
    out.push({ t: "g", data, kinder: [{ t: "ansicht", x: x + (g.breiteMm - a.w) / 2, y: y - a.h / 2, a, color }] });
    unten = y + a.h / 2;
  } else {
    const w = g.breiteMm;
    const h = GEHAEUSE_H;
    out.push({
      t: "g",
      data,
      kinder: [
        { t: "rect", x, y: y - h / 2, w, h, fill: "#ffffff", stroke: color, sw: 0.35 },
        { t: "rect", x: x + 1, y: y - 22.5, w: w - 2, h: 45, stroke: color, sw: 0.18 },
        text(x + w / 2, y - 8, geraeteText(e), Math.min(3, w / 4), { anchor: "middle", color, rot: w < 20 ? -90 : 0 }),
      ],
    });
    unten = y + h / 2;
  }
  out.push(text(x + g.breiteMm / 2, unten + 5, name, 3.2, { anchor: "middle", bold: true, color, data }));
  if (e.bezeichnung) {
    const b = e.bezeichnung.length > 40 ? `${e.bezeichnung.slice(0, 39)}…` : e.bezeichnung;
    out.push(text(x + g.breiteMm / 2 + 1, unten + 8, b, 2.4, { anchor: "end", rot: -90, color: "#374151", data }));
  }
  if (g.hand) out.push(text(x + 1, y - (a ? a.h / 2 : GEHAEUSE_H / 2) - 1.5, "von Hand", 2.2, { color: "#b45309" }));
  return { x1: x, x2: x + g.breiteMm, unten: unten + 8 + Math.min(40, (e.bezeichnung?.length ?? 0) * 1.25) };
}

interface TeilBild {
  p: KlemmenPlatz;
  x: number;
  w?: number;
}

/** Terminal row: one strip piece with its parts, numbers above, destinations under. */
function leisteFormen(out: AufbauForm[], piece: AufbauLeiste, l: Klemmleiste, x0: number, y: number, vorlage: VorlageFn): number {
  const teile: TeilBild[] = [];
  let x = x0 + piece.xMm;
  const ew = l.plaetze[0];
  if (piece.teil > 1 && ew) {
    teile.push({ p: ew, x, w: ew.breiteMm });
    x += ew.breiteMm ?? 0;
  }
  for (const p of l.plaetze.slice(piece.von, piece.bis)) {
    teile.push({ p, x, w: p.breiteMm });
    x += p.breiteMm ?? 0;
  }
  if (piece.teil < piece.teile && ew) {
    teile.push({ p: ew, x, w: ew.breiteMm });
    x += ew.breiteMm ?? 0;
  }
  let oben = y - KLEMME_H / 2;
  let unten = y + KLEMME_H / 2;
  for (const t of teile) {
    const k = t.p.vorlageId ? vorlage(t.p.vorlageId)?.klemme : undefined;
    if (t.w === undefined) {
      out.push({ t: "rect", x: t.x - 1, y: y - 30, w: 2, h: 60, stroke: ROT, sw: 0.3, dash: [1, 0.8] });
      out.push(text(t.x, y - 32, `${t.p.typ}: Breite offen`, 2.2, { rot: -90, color: ROT }));
      continue;
    }
    if (k?.ansicht) {
      const top = y - (k.schieneMm ?? k.ansicht.h / 2);
      out.push({ t: "ansicht", x: t.x, y: top, a: k.ansicht, color: "#000000", data: { teil: t.p.typ } });
      oben = Math.min(oben, top);
      unten = Math.max(unten, top + k.ansicht.h);
    } else {
      out.push({ t: "rect", x: t.x, y: y - KLEMME_H / 2, w: t.w, h: KLEMME_H, fill: "#ffffff", stroke: "#000000", sw: 0.2 });
      if (t.w >= 2) out.push(text(t.x + t.w / 2 + 0.8, y + 30, t.p.typ, Math.min(2.2, t.w * 0.55), { rot: -90 }));
    }
  }
  // Numbers above, destination of each cable once, under its first terminal.
  const gesehen = new Set<string>();
  for (const t of teile) {
    if (!t.w || (t.p.art !== "klemme" && t.p.art !== "einspeisung")) continue;
    const nrs = t.p.belegung.filter((b) => b.etage === "L" && b.nr).map((b) => b.nr).join("/");
    const label = nrs || (t.p.art === "einspeisung" ? t.p.belegung[0]?.nr ?? t.p.belegung[0]?.leiter ?? "" : "");
    const reserve = t.p.herkunft === "reserve";
    if (label) out.push(text(t.x + t.w / 2 + 0.8, oben - 2, label, Math.min(2.6, t.w * 0.55), { rot: -90, color: reserve ? "#6b7280" : "#000000" }));
    const b = t.p.belegung.find((q) => q.abgangId && q.ziel);
    if (b && !gesehen.has(b.abgangId!)) {
      gesehen.add(b.abgangId!);
      const z = b.ziel!.length > 34 ? `${b.ziel!.slice(0, 33)}…` : b.ziel!;
      out.push(text(t.x + t.w / 2 + 0.8, unten + 2, z, Math.min(2.4, t.w * 0.5), { rot: -90, anchor: "end", color: "#374151", data: { abgang: b.abgangId! } }));
    } else if (reserve) {
      out.push(text(t.x + t.w / 2 + 0.8, unten + 2, "Reserve", Math.min(2.4, t.w * 0.5), { rot: -90, anchor: "end", color: "#6b7280" }));
    }
  }
  // Busbar sections: a blue band above the numbers.
  const yS = oben - 12;
  let i = 0;
  while (i < teile.length) {
    const s = teile[i].p.abschnitt;
    if (!s) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < teile.length && teile[j + 1].p.abschnitt === s) j++;
    const xa = teile[i].x;
    const xb = teile[j].x + (teile[j].w ?? 0);
    out.push(linie(xa, yS, xb, yS, N_BLAU, 1));
    out.push(text(xa, yS - 1.2, s, 2.2, { color: N_BLAU }));
    i = j + 1;
  }
  const titel = piece.teile > 1 ? `${l.name} (${piece.teil}/${piece.teile})` : l.name;
  out.push(text(x0 + piece.xMm, yS - 4.5, titel, 3.5, { bold: true }));
  return unten + 38;
}

// ── Rails ─────────────────────────────────────────────────────────────────────────────

/** The Aufbauplan rail by rail, each in its own coordinates, for screen and sheets. */
export function aufbauZeilen(page: VerteilerPage, ergebnis: AufbauErgebnis, vorlage: VorlageFn, opts: { selected?: string } = {}): AufbauZeilen {
  const kz = kennzeichen(page);
  const leisten = new Map(ergebnis.klemmen.leisten.map((l) => [l.name, l]));
  const breite = Math.max(200, ...ergebnis.reihen.map((r) => Math.max(r.laengeMm, r.belegtMm))) + 2 * RAND + 20;
  const x0 = RAND;
  const kopf = ergebnis.aufbau.gehaeuse ? { hoehe: 10, formen: [text(x0, 5, ergebnis.aufbau.gehaeuse, 5, { bold: true })] } : { hoehe: 0, formen: [] };

  const zeilen: AufbauZeile[] = ergebnis.reihen.map((r) => {
    const out: AufbauForm[] = [];
    // Tags of devices without width stack where they stand: room for the highest stack.
    const proStelle = new Map<number, number>();
    for (const p of r.plaetze) if (p.art === "geraet" && p.breiteMm === undefined) proStelle.set(p.xMm, (proStelle.get(p.xMm) ?? 0) + 1);
    const stapelHoehe = Math.max(0, ...proStelle.values());
    let ueber = r.art === "geraete" ? GEHAEUSE_H / 2 + (stapelHoehe ? 6 + stapelHoehe * 4.5 : 0) : KLEMME_H / 2 + 22;
    for (const p of r.plaetze) {
      if (p.art === "geraet") {
        const e = findElement(page, p.elementId);
        const a = e?.templateId ? vorlage(e.templateId)?.verteiler?.ansicht : undefined;
        if (a) ueber = Math.max(ueber, a.h / 2 + 4);
      } else {
        for (const t of leisten.get(p.leiste)?.plaetze.slice(p.von, p.bis) ?? []) {
          const k = t.vorlageId ? vorlage(t.vorlageId)?.klemme : undefined;
          if (k?.ansicht) ueber = Math.max(ueber, (k.schieneMm ?? k.ansicht.h / 2) + 22);
        }
      }
    }
    out.push(text(x0, 6, `${reiheName(r)} · ${r.art === "geraete" ? "Geräte" : "Klemmen"} · ${r.te} TE (${mm(r.laengeMm)} mm)`, 4, { bold: true }));
    const y = TITEL_H + ueber;
    // The rail; beyond its end in red what does not fit.
    out.push({ t: "rect", x: x0, y: y - SCHIENE_H / 2, w: r.laengeMm, h: SCHIENE_H, fill: "#e5e7eb", stroke: "#6b7280", sw: 0.3 });
    out.push(linie(x0, y - SCHIENE_H / 2 + 4, x0 + r.laengeMm, y - SCHIENE_H / 2 + 4, "#9ca3af"), linie(x0, y + SCHIENE_H / 2 - 4, x0 + r.laengeMm, y + SCHIENE_H / 2 - 4, "#9ca3af"));
    if (r.belegtMm > r.laengeMm) {
      out.push({ t: "rect", x: x0 + r.laengeMm, y: y - SCHIENE_H / 2, w: r.belegtMm - r.laengeMm, h: SCHIENE_H, fill: "#fecaca", stroke: ROT, sw: 0.3, dash: [1.5, 1] });
    }
    let unten = y + SCHIENE_H / 2;
    const geraete: AufbauReiheGeo["geraete"] = [];
    const stapel = new Map<number, number>();
    for (const p of r.plaetze) {
      if (p.art === "geraet") {
        const d = geraetFormen(out, p, x0, y, page, vorlage, kz, opts.selected, stapel);
        geraete.push({ elementId: p.elementId, x1: d.x1, x2: d.x2 });
        unten = Math.max(unten, d.unten);
      } else {
        const l = leisten.get(p.leiste);
        if (l) unten = Math.max(unten, leisteFormen(out, p, l, x0, y, vorlage));
      }
    }
    // Free room: a dashed field with TE and mm.
    if (r.freiMm > 0.5) {
      const xf = x0 + r.belegtMm;
      out.push({ t: "rect", x: xf + 0.5, y: y - 22.5, w: r.freiMm - 1, h: 45, stroke: GRUEN, sw: 0.3, dash: [2, 1.2], data: { frei: String(r.index) } });
      const t = r.art === "geraete" ? `frei ${mm(r.freiMm / TE_MM)} TE · ${mm(r.freiMm)} mm` : `frei ${mm(r.freiMm)} mm`;
      out.push(text(xf + r.freiMm / 2, y + 1.5, t, Math.min(3.2, r.freiMm / 8), { anchor: "middle", color: GRUEN }));
    }
    // Dimension line under the row: the rail's length; the overflow in red.
    const ym = unten + 6;
    out.push(linie(x0, ym, x0 + r.laengeMm, ym));
    for (const xx of [x0, x0 + r.laengeMm]) out.push(linie(xx, ym - 2, xx, ym + 2));
    out.push(text(x0 + r.laengeMm / 2, ym - 1, `${mm(r.laengeMm)} mm · ${r.te} TE`, 2.8, { anchor: "middle" }));
    if (r.freiMm < -0.05) out.push(text(x0 + r.laengeMm + 2, ym - 1, `${mm(-r.freiMm)} mm zu viel`, 2.8, { color: ROT, bold: true }));
    else if (r.unbekannt) out.push(text(x0 + r.laengeMm + 2, ym - 1, `${r.unbekannt} ohne Breite`, 2.8, { color: KLAERUNG }));
    return { hoehe: ym + 14, formen: out, geo: { index: r.index, art: r.art, y, y1: 0, y2: ym + 6, x0, geraete } };
  });

  const fuss = { hoehe: 0, formen: [] as AufbauForm[] };
  if (ergebnis.ohnePlatz.length) {
    const namen = ergebnis.ohnePlatz.map((o) => (o.elementId ? kz.get(o.elementId) ?? o.elementId : `${o.leiste} (${mm(o.breiteMm)} mm)`));
    fuss.formen.push(text(x0, 4, `Ohne Platz: ${[...new Set(namen)].join(", ")}`, 3.5, { color: ROT, bold: true }));
    fuss.hoehe = 10;
  }
  return { breite, kopf, zeilen, fuss };
}

// ── SVG ───────────────────────────────────────────────────────────────────────────────

const n = (v: number) => String(Math.round(v * 100) / 100);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s: string) => esc(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const daten = (d?: Daten) => (d ? Object.entries(d).map(([k, v]) => ` data-${k}="${attr(v)}"`).join("") : "");

/** The shapes as SVG markup, moved down by `dy`. */
export function formenSvg(formen: AufbauForm[], dy = 0): string {
  const out: string[] = [];
  for (const f of formen) {
    switch (f.t) {
      case "rect":
        out.push(`<rect x="${n(f.x)}" y="${n(f.y + dy)}" width="${n(f.w)}" height="${n(f.h)}" fill="${f.fill ?? "none"}" stroke="${f.stroke ?? "none"}" stroke-width="${n(f.sw ?? 0.2)}"${f.dash ? ` stroke-dasharray="${f.dash.join(" ")}"` : ""}${daten(f.data)}/>`);
        break;
      case "line":
        out.push(`<line x1="${n(f.x1)}" y1="${n(f.y1 + dy)}" x2="${n(f.x2)}" y2="${n(f.y2 + dy)}" stroke="${f.stroke}" stroke-width="${n(f.sw)}"${f.dash ? ` stroke-dasharray="${f.dash.join(" ")}"` : ""}/>`);
        break;
      case "text": {
        const y = f.y + dy;
        const anchor = f.anchor && f.anchor !== "start" ? ` text-anchor="${f.anchor}"` : "";
        const rot = f.rot ? ` transform="rotate(${f.rot} ${n(f.x)} ${n(y)})"` : "";
        out.push(`<text x="${n(f.x)}" y="${n(y)}" font-size="${n(f.size)}"${f.bold ? ' font-weight="bold"' : ""} fill="${f.color ?? "#000000"}" font-family="${FONT}"${anchor}${rot}${daten(f.data)}>${esc(f.text)}</text>`);
        break;
      }
      case "ansicht":
        out.push(`<g transform="translate(${n(f.x)} ${n(f.y + dy)})${f.m && f.m !== 1 ? ` scale(${f.m})` : ""}"${daten(f.data)}>${ansichtInnen(f.a, f.m ?? 1, f.color)}</g>`);
        break;
      case "g":
        out.push(`<g${daten(f.data)}>${formenSvg(f.kinder, dy)}</g>`);
        break;
    }
  }
  return out.join("\n");
}

/** The Aufbauplan of the page as one SVG body (no <svg> wrapper) with its size in mm: all
 *  rails one under the other, as the screen shows them. */
export function aufbauBild(page: VerteilerPage, ergebnis: AufbauErgebnis, vorlage: VorlageFn, opts: { selected?: string } = {}): AufbauBild {
  const z = aufbauZeilen(page, ergebnis, vorlage, opts);
  const teile: string[] = [];
  const reihen: AufbauReiheGeo[] = [];
  let y = RAND;
  teile.push(formenSvg(z.kopf.formen, y));
  y += z.kopf.hoehe;
  for (const zeile of z.zeilen) {
    teile.push(formenSvg(zeile.formen, y));
    reihen.push({ ...zeile.geo, y: zeile.geo.y + y, y1: zeile.geo.y1 + y, y2: zeile.geo.y2 + y });
    y += zeile.hoehe;
  }
  teile.push(formenSvg(z.fuss.formen, y));
  y += z.fuss.hoehe;
  return { breite: z.breite, hoehe: y + RAND, svg: teile.join("\n"), reihen };
}

/** Where a device dropped at (x, y) of the drawing would go: the device rail under the pointer
 *  and the device it would stand before (none = at the end). Null outside every device rail. */
export function aufbauZiel(bild: AufbauBild, x: number, y: number, gezogen: string): { reihe: number; vor?: string } | null {
  const r = bild.reihen.find((g) => g.art === "geraete" && y >= g.y1 && y <= g.y2);
  if (!r) return null;
  const vor = r.geraete.filter((g) => g.elementId !== gezogen).find((g) => (g.x1 + g.x2) / 2 > x);
  return { reihe: r.index, vor: vor?.elementId };
}
