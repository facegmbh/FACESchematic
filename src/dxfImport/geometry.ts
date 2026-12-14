/**
 * A DXF as the geometry the room detection reads (raumErkennung.ts, pdfWalls.ts): straight
 * strokes with their layer, and the texts line by line. Same frame as the drawn SVG
 * (render.ts): drawing units, y down, origin at the top left of the padded extents — so it
 * maps onto the underlay exactly like a PDF page's point frame does.
 *
 * Arcs are left out on purpose: in a floorplan they are door swings, not walls.
 */
import type { PdfPageGeometry, PdfSegment, PdfText } from "../pdfWalls";
import { type DxfDrawing } from "./parse";
import { flattenDxf, isArcSeg, type DxfFlattenOptions } from "./render";

/** Width of a line of text in a CAD font, as a share of its height per character. */
const ZEICHEN_BREITE = 0.62;
/** Baseline to baseline in MTEXT, as a multiple of the text height. */
const ZEILEN_ABSTAND = 5 / 3;

export interface DxfText extends PdfText {
  /** Exact middle of the line, when the drawing anchors it there. */
  cx?: number;
}

export type DxfGeometry = Omit<PdfPageGeometry, "texts"> & { texts: DxfText[] };

export function dxfGeometry(drawing: DxfDrawing, options: DxfFlattenOptions = {}): DxfGeometry {
  const { shapes } = flattenDxf(drawing, options);
  const { minX, minY, maxX, maxY } = drawing.extents;
  const w = Math.max(maxX - minX, 1e-9);
  const h = Math.max(maxY - minY, 1e-9);
  const pad = Math.max(w, h) * 0.005;
  const P = (p: { x: number; y: number }) => ({ x: p.x - minX + pad, y: maxY - p.y + pad });

  const segments: PdfSegment[] = [];
  const texts: DxfText[] = [];
  const anzahl = new Map<string, number>();
  const strecke = (a: { x: number; y: number }, b: { x: number; y: number }, layer: string) => {
    if (a.x === b.x && a.y === b.y) return;
    segments.push({ a: P(a), b: P(b), lineWidthMm: 0, filled: false, layerId: layer, layerName: layer });
    anzahl.set(layer, (anzahl.get(layer) ?? 0) + 1);
  };
  for (const s of shapes) {
    const layer = s.layer ?? "0";
    if (s.kind === "path") {
      let von = s.start;
      for (const seg of s.segs) {
        if (!isArcSeg(seg)) strecke(von, seg.to, layer);
        von = seg.to;
      }
      if (s.closed && !isArcSeg(s.segs[s.segs.length - 1])) strecke(von, s.start, layer);
    } else if (s.kind === "fill") {
      s.points.forEach((p, i) => strecke(p, s.points[(i + 1) % s.points.length], layer));
    } else {
      const at = P(s.at);
      const n = s.lines.length;
      const schritt = s.height * ZEILEN_ABSTAND;
      // First baseline, from where the block is anchored.
      const erste = s.baseline === "hanging" ? at.y + s.height
        : s.baseline === "middle" ? at.y + s.height / 2 - ((n - 1) * schritt) / 2
        : at.y - (n - 1) * schritt;
      s.lines.forEach((line, i) => {
        const str = line.trim();
        if (!str) return;
        const breite = str.length * s.height * ZEICHEN_BREITE;
        const x = s.anchor === "start" ? at.x : s.anchor === "middle" ? at.x - breite / 2 : at.x - breite;
        texts.push({
          str, x, y: erste + i * schritt, h: s.height, w: breite, rotationDeg: -s.rotation,
          ...(s.anchor === "middle" ? { cx: at.x } : {}),
        });
      });
    }
  }
  return {
    widthPt: w + 2 * pad,
    heightPt: h + 2 * pad,
    segments,
    layers: drawing.layers.map((l) => ({ id: l.name, name: l.name, count: anzahl.get(l.name) ?? 0 })),
    texts,
  };
}
