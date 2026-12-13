/**
 * The Verteilerplan as PDF (SPEC-verteilerplan.md, Task 63): the same sheets the screen
 * shows (verteiler/blaetter.ts), drawn with jsPDF as vectors — busbars and conductors as
 * lines in their colours and dash patterns, the Schaltzeichen from their plain shapes
 * (Bézier curves included), every text as text. Nothing is rasterised but a project logo.
 *
 * Klärpunkte ([P], [?]) go into the PDF only when asked for: a plan handed over shows what
 * is, the open points are for the team.
 */

import { jsPDF } from "jspdf";
import { savePdf } from "./exportFile";
import type { DeviceTemplate, VerteilerPage } from "./types";
import { verteilerBlaetter, type BlattInfo } from "./verteiler/blaetter";
import { folgeBlaetter, folgeBlattZahl } from "./verteiler/aufbauBlaetter";
import { listeAufBlaettern, listenBlaetter, listenBlattZahl } from "./verteiler/listenBlaetter";
import { stromkreisliste, tuerliste } from "./verteiler/listen";
import type { AufbauForm } from "./verteiler/aufbauSvg";
import { ANSICHT_KLEMME_MIN, layoutVerteiler, SCALE, type LAnsicht, type VerteilerBand } from "./verteiler/layout";
import { schaltzeichen, type SchaltzeichenShape } from "./verteiler/schaltzeichen";
import { LEITER_STIL } from "./verteiler/svg";
import { loadInterFont } from "./rackPdf";

export interface VerteilerPdfOptionen {
  info: BlattInfo;
  vorlage?: (id: string) => DeviceTemplate | undefined;
  /** Draw the Klärpunkte ([P], [?]) too. Default off. */
  klaerpunkte?: boolean;
  /** Embed Inter (needs the font files over the network). Default on; Helvetica otherwise. */
  schrift?: boolean;
  /** All templates (central library and own): with an enclosure set up, the Aufbauplan and
   *  the Stückliste follow the plan's sheets. */
  vorlagen?: readonly DeviceTemplate[];
  /** The Odoo product a template is linked to, for the Stückliste. */
  odooArtikel?: (vorlageId: string) => string | undefined;
}

const PT_PER_MM = 1 / 0.3528;
const STROKE = 0.25;
const KLAERUNG = "#b45309";

interface Stift {
  farbe: string;
  breite: number;
  strich?: number[];
}

function stift(doc: jsPDF, s: Stift) {
  doc.setDrawColor(s.farbe);
  doc.setLineWidth(s.breite);
  doc.setLineDashPattern(s.strich ?? [], 0);
}

function dash(svgDash: string | null | undefined, scale = 1): number[] | undefined {
  if (!svgDash) return undefined;
  return svgDash.split(/[\s,]+/).map(Number).filter((v) => Number.isFinite(v)).map((v) => v * scale);
}

/** A text at its anchor, rotated as on screen (SVG rotation: clockwise, y down). jsPDF's own
 *  alignment ignores rotation, so the start point is worked out here. */
function text(doc: jsPDF, t: { x: number; y: number; text: string; size: number; anchor: "start" | "middle" | "end"; rot?: number; bold?: boolean; color?: string }, family: string) {
  if (!t.text) return;
  doc.setFont(family, t.bold ? "bold" : "normal");
  doc.setFontSize(t.size * PT_PER_MM);
  doc.setTextColor(t.color ?? "#000000");
  const w = t.anchor === "start" ? 0 : doc.getTextWidth(t.text) * (t.anchor === "middle" ? 0.5 : 1);
  const r = ((t.rot ?? 0) * Math.PI) / 180;
  const x = t.x - Math.cos(r) * w;
  const y = t.y - Math.sin(r) * w;
  doc.text(t.text, x, y, { angle: -(t.rot ?? 0), baseline: "alphabetic" });
}

/** One Schaltzeichen at its place: its shapes, scaled from QElectroTech units to mm. */
function symbol(doc: jsPDF, shapes: SchaltzeichenShape[], ox: number, oy: number, family: string) {
  const X = (v: number) => ox + v * SCALE;
  const Y = (v: number) => oy + v * SCALE;
  for (const s of shapes) {
    if (s.k === "text") {
      s.lines.forEach((l, i) =>
        text(doc, { x: X(s.x), y: Y(s.y) + i * s.size * 1.15 * SCALE, text: l, size: s.size * SCALE, anchor: "start", rot: s.rot, color: s.color }, family),
      );
      continue;
    }
    const filled = s.fill !== "none";
    if (s.stroke === "none" && !filled) continue;
    stift(doc, { farbe: s.stroke === "none" ? "#000000" : s.stroke, breite: s.width * SCALE, strich: dash(s.dash, SCALE) });
    if (filled) doc.setFillColor(s.fill);
    const style = s.stroke === "none" ? "F" : filled ? "FD" : "S";
    switch (s.k) {
      case "line":
        doc.line(X(s.x1), Y(s.y1), X(s.x2), Y(s.y2));
        break;
      case "poly": {
        const [p0, ...rest] = s.pts;
        let prev = p0;
        const deltas = rest.map((p) => {
          const d = [(p.x - prev.x) * SCALE, (p.y - prev.y) * SCALE];
          prev = p;
          return d;
        });
        doc.lines(deltas, X(p0.x), Y(p0.y), [1, 1], style, s.closed);
        break;
      }
      case "ellipse":
        doc.ellipse(X(s.cx), Y(s.cy), s.rx * SCALE, s.ry * SCALE, style);
        break;
      case "path": {
        const [m, ...cs] = s.d;
        let px = m[1] as number;
        let py = m[2] as number;
        const segs = cs.map((c) => {
          const [, x1, y1, x2, y2, x, y] = c as [string, number, number, number, number, number, number];
          const seg = [x1 - px, y1 - py, x2 - px, y2 - py, x - px, y - py].map((v) => v * SCALE);
          px = x;
          py = y;
          return seg;
        });
        doc.lines(segs, X(m[1] as number), Y(m[2] as number), [1, 1], filled ? style : "S", false);
        break;
      }
    }
  }
}

/** A REG device's front view (svg.ts ansichtInnen): white ground, thin lines, filled areas,
 *  texts — terminal names at least ANSICHT_KLEMME_MIN high. */
function ansicht(doc: jsPDF, a: LAnsicht, family: string) {
  const X = (v: number) => a.x + v * a.m;
  const Y = (v: number) => a.y + v * a.m;
  const v = a.ansicht;
  doc.setFillColor("#ffffff");
  doc.rect(a.x, a.y, v.w * a.m, v.h * a.m, "F");
  const zug = (l: number[], style: "S" | "F", closed: boolean) => {
    const deltas: number[][] = [];
    for (let i = 2; i + 1 < l.length; i += 2) deltas.push([(l[i] - l[i - 2]) * a.m, (l[i + 1] - l[i - 1]) * a.m]);
    if (deltas.length) doc.lines(deltas, X(l[0]), Y(l[1]), [1, 1], style, closed);
  };
  doc.setFillColor("#000000");
  for (const f of v.flaechen) zug(f, "F", true);
  stift(doc, { farbe: "#000000", breite: 0.13 });
  for (const l of v.linien) zug(l, "S", false);
  for (const t of v.texte) {
    const size = (t.klemme ? Math.max(t.s, ANSICHT_KLEMME_MIN / a.m) : t.s) * a.m;
    text(doc, { x: X(t.x), y: Y(t.y), text: t.t, size, anchor: t.a ?? "start", rot: t.r }, family);
  }
}

/** Everything of one sheet, in the order the screen draws it (svg.ts). */
export function zeichneBand(doc: jsPDF, band: VerteilerBand, opts: { klaerpunkte: boolean; family: string }) {
  for (const s of band.schienen) {
    const st = LEITER_STIL[s.leiter];
    stift(doc, { farbe: st.color, breite: STROKE, strich: dash(st.dash) });
    doc.line(s.x1, s.y, s.x2, s.y);
    text(doc, { x: s.x1 + 1, y: s.y - 0.6, text: s.name, size: 1.8, anchor: "start", color: st.color }, opts.family);
  }
  for (const l of band.leiter) {
    const st = LEITER_STIL[l.leiter];
    stift(doc, { farbe: st.color, breite: STROKE, strich: dash(st.dash) });
    for (let i = 1; i < l.pts.length; i++) doc.line(l.pts[i - 1].x, l.pts[i - 1].y, l.pts[i].x, l.pts[i].y);
    if (l.pfeil) {
      const e = l.pts[l.pts.length - 1];
      doc.setFillColor(st.color);
      doc.triangle(e.x, e.y, e.x - 0.6, e.y - 1.4, e.x + 0.6, e.y - 1.4, "F");
    }
  }
  for (const p of band.punkte) {
    doc.setFillColor(LEITER_STIL[p.leiter].color);
    doc.circle(p.x, p.y, 0.55, "F");
  }
  for (const k of band.kaesten) {
    if (k.klaerung && !opts.klaerpunkte) continue;
    stift(doc, { farbe: k.klaerung ? KLAERUNG : "#000000", breite: k.gestrichelt ? 0.18 : STROKE, strich: k.gestrichelt ? [1, 0.8] : undefined });
    if (k.gestrichelt || k.leer) doc.rect(k.x, k.y, k.w, k.h, "S");
    else {
      doc.setFillColor("#ffffff");
      doc.rect(k.x, k.y, k.w, k.h, "FD");
    }
  }
  for (const l of band.striche) {
    stift(doc, { farbe: l.farbe ?? "#000000", breite: l.breite ?? STROKE, strich: l.durchgezogen ? undefined : [1, 0.8] });
    doc.line(l.x1, l.y1, l.x2, l.y2);
  }
  for (const b of band.bilder ?? []) {
    try {
      const props = doc.getImageProperties(b.src);
      const f = Math.min(b.w / props.width, b.h / props.height);
      const w = props.width * f;
      const h = props.height * f;
      doc.addImage(b.src, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
    } catch {
      // A logo jsPDF cannot embed (an SVG) is left out rather than breaking the export.
    }
  }
  for (const a of band.ansichten ?? []) ansicht(doc, a, opts.family);
  for (const s of band.symbole) symbol(doc, schaltzeichen(s.rolle, s.darstellung).shapes, s.x, s.y, opts.family);
  for (const t of band.texte) {
    if (t.klaerung && !opts.klaerpunkte) continue;
    text(doc, { ...t, color: t.klaerung ? KLAERUNG : "#000000" }, opts.family);
  }
  doc.setLineDashPattern([], 0);
}

/** The Aufbauplan's shapes (aufbauSvg.ts), already in sheet millimetres. */
export function zeichneFormen(doc: jsPDF, formen: AufbauForm[], family: string) {
  for (const f of formen) {
    switch (f.t) {
      case "rect": {
        stift(doc, { farbe: f.stroke ?? "#000000", breite: f.sw ?? 0.2, strich: f.dash });
        if (f.fill) doc.setFillColor(f.fill);
        const style = f.fill && f.stroke ? "FD" : f.fill ? "F" : "S";
        if (f.fill || f.stroke) doc.rect(f.x, f.y, f.w, f.h, style);
        break;
      }
      case "line":
        stift(doc, { farbe: f.stroke, breite: f.sw, strich: f.dash });
        doc.line(f.x1, f.y1, f.x2, f.y2);
        break;
      case "text":
        text(doc, { x: f.x, y: f.y, text: f.text, size: f.size, anchor: f.anchor ?? "start", rot: f.rot, bold: f.bold, color: f.color }, family);
        break;
      case "ansicht":
        ansicht(doc, { x: f.x, y: f.y, m: f.m ?? 1, ansicht: f.a } as LAnsicht, family);
        break;
      case "g":
        zeichneFormen(doc, f.kinder, family);
        break;
    }
  }
  doc.setLineDashPattern([], 0);
}

/** The whole Verteilerdokumentation as a jsPDF document, a page per sheet. */
export async function verteilerPdfDoc(page: VerteilerPage, opts: VerteilerPdfOptionen): Promise<jsPDF> {
  const folge = opts.vorlagen ? { vorlagen: opts.vorlagen, odooArtikel: opts.odooArtikel } : undefined;
  const aufbauZahl = folge ? folgeBlattZahl(page, folge) : 0;
  const band = layoutVerteiler(page, { vorlage: opts.vorlage });
  const blaetter = verteilerBlaetter(page, opts.info, band, aufbauZahl + listenBlattZahl(page, band));
  const anhang = folge && aufbauZahl ? folgeBlaetter(page, opts.info, blaetter.length + 1, blaetter[0].gesamt, folge) : [];
  const listen = listenBlaetter(page, opts.info, blaetter.length + anhang.length + 1, blaetter[0].gesamt, band);
  const first = blaetter[0];
  const orient = (w: number, h: number) => (w >= h ? "landscape" : "portrait");
  const doc = new jsPDF({ unit: "mm", format: [first.breite, first.hoehe], orientation: orient(first.breite, first.hoehe) });
  let family = "helvetica";
  if (opts.schrift !== false) {
    try {
      await loadInterFont(doc);
      family = "Inter";
    } catch {
      // Offline or without the font files: Helvetica keeps the PDF a vector PDF.
    }
  }
  doc.setProperties({ title: `${page.titel} – ${page.label}`, subject: "Verteilerdokumentation", creator: "FACESchematic" });
  blaetter.forEach((b, i) => {
    if (i > 0) doc.addPage([b.breite, b.hoehe], orient(b.breite, b.hoehe));
    zeichneBand(doc, b.inhalt, { klaerpunkte: !!opts.klaerpunkte, family });
  });
  for (const b of anhang) {
    doc.addPage([b.breite, b.hoehe], orient(b.breite, b.hoehe));
    zeichneBand(doc, b.rahmen, { klaerpunkte: !!opts.klaerpunkte, family });
    zeichneFormen(doc, b.formen, family);
  }
  for (const b of listen) {
    doc.addPage([b.breite, b.hoehe], orient(b.breite, b.hoehe));
    zeichneBand(doc, b.rahmen, { klaerpunkte: !!opts.klaerpunkte, family });
  }
  return doc;
}

/**
 * The Stromkreisliste alone, A4 portrait, under a plain head: the sheet for
 * the enclosure's door (SPEC-verteiler-listen.md, Task 84).
 */
export async function stromkreislistePdfDoc(page: VerteilerPage, opts: Pick<VerteilerPdfOptionen, "info" | "vorlage" | "schrift">): Promise<jsPDF> {
  const band = layoutVerteiler(page, { vorlage: opts.vorlage });
  const liste = tuerliste(stromkreisliste(page, band));
  const hoch: VerteilerPage = { ...page, paperId: "iso-a4", orientation: "portrait" };
  const seiten = listeAufBlaettern(hoch, opts.info, liste, { frei: true });
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let family = "helvetica";
  if (opts.schrift !== false) {
    try {
      await loadInterFont(doc);
      family = "Inter";
    } catch {
      // Offline or without the font files: Helvetica keeps the PDF a vector PDF.
    }
  }
  doc.setProperties({ title: `Stromkreisliste – ${page.label}`, subject: "Stromkreisliste", creator: "FACESchematic" });
  seiten.forEach((b, i) => {
    if (i > 0) doc.addPage("a4", "portrait");
    zeichneBand(doc, b.rahmen, { klaerpunkte: false, family });
  });
  return doc;
}

export async function exportStromkreislistePdf(page: VerteilerPage, opts: Pick<VerteilerPdfOptionen, "info" | "vorlage" | "schrift">): Promise<void> {
  const doc = await stromkreislistePdfDoc(page, opts);
  savePdf(doc, `${[page.zeichnungsnummer, page.label, "Stromkreisliste"].filter(Boolean).join(" - ")}.pdf`.replace(/[\\/:*?"<>|]/g, "_"));
}

export function verteilerPdfName(page: VerteilerPage): string {
  const base = [page.zeichnungsnummer, page.label, "Verteilerdokumentation"].filter(Boolean).join(" - ");
  return `${base}.pdf`.replace(/[\\/:*?"<>|]/g, "_");
}

export async function exportVerteilerPdf(page: VerteilerPage, opts: VerteilerPdfOptionen): Promise<void> {
  const doc = await verteilerPdfDoc(page, opts);
  savePdf(doc, verteilerPdfName(page));
}
