/**
 * Floorplan PDF export.
 *
 * Draws each floorplan page at true paper size, so a plan printed at 100 % is a scaled
 * drawing a fitter can measure off: the sheet is the paper, positions are the same paper
 * mm the editor stores, and the underlay lands at exactly the size calibration solved for.
 */

import { normiert, zeichenSchluessel, zeichenVon, type ZeichenStil } from "./planZeichen";
import { STEIGEPUNKT_RADIUS_MM,
  beschriftungsPlatz, kabelBeschriftung, kabelKontextAus, kabelLegendeZeilen, kabelPunkte, kabelSichtbar, kabelZeilen, trasseBeschriftung,
  KABEL_STRICH, KABEL_STRICH_MM, LEGEND_KABEL_ROW_MM, TRASSE_FARBE, type KabelKontext, type KabelLegendeZeile,
} from "./floorplanCables";
import type { KabelEinstellungen, KabelVerlegung } from "./types";
import { coverageLabelOnSheet, coverageOnSheet, coverageWallStops } from "./coverageLock";
import { exportFileName, savePdf } from "./exportFile";
import { jsPDF } from "jspdf";
import type { CompanyProfile, ConnectionEdge, DeviceData, DeviceTemplate, FloorplanNote, FloorplanPage, FloorplanSymbolGroup, SchematicNode, SchematicPage, TitleBlock, WallMaterial, WallMaterialSpec } from "./types";
import { DEFAULT_HEATMAP, WALL_MATERIAL_COLORS } from "./types";
import { collectAccessPoints, computeHeatmap, rssiColor } from "./wifiCoverage";
import { planSplKey, type PlanSplKey, type SpeakerResolver } from "./speakerPlacement";
import { coverageOutlineMm, speakerCoverage } from "./speakerCoverage";
import { computeSplGrid, computeSplSection, floorRiseM, splColor, splUnit, totalSplDb } from "./speakerSpl";
import { planSection, sectionSpeakers, sectionWallCrossings, SECTION_IN_PLANE_M } from "./splSection";
import { loadSpeakerAcoustics, type AcousticsBrand } from "./speakerAcousticsData";
import { buildSimulationReport, type SimulationReport } from "./simulationReport";
import { getTemplateById } from "./templateApi";
import { buildLegendLineRows, computeLineLoads, legendShowsLines, type LegendLineRow, type LoadSpecLookup } from "./speakerLines";
import { t } from "./i18n";
import { buildLegendStructureRows, isStructureVisible, legendStructureDetail, legendStructureSwatch, structureCaption, structureGeometry, structureStyle, LEGEND_STRUCTURE_DASH_MM, LEGEND_STRUCTURE_ROW_MM, STRUCTURE_DASH_MM, type LegendStructureRow } from "./floorplanStructures";
import { getPaperSize } from "./printConfig";
import { loadInterFont } from "./rackPdf";
import { drawTitleBlockMm } from "./printSheetPdf";
import { fetchImageAsDataUrl, isVectorUnderlay, rasterizeLibrarySymbol, rasterizeVectorForPrint, rotatedImageDataUrl, turnedUnderlayRaster } from "./floorplanUnderlay";
import { symbolLibraryUrl } from "./symbolLibrary";
import { tintSymbol } from "./symbolTint";
import {
  DIMENSION_COLOR,
  DIMENSION_LINE_MM,
  DIMENSION_TEXT_MM,
  dimensionLayout,
  coverageLabelOf,
  buildLegendRows,
  legendRowKey,
  realMmToPaperMm,
  drawingAreaMm,
  coverageColor,
  isCoverageVisible,
  micReachOnSheet,
  DEFAULT_COVERAGE_OPACITY,
  layoutDrawingBlock,
  layoutNote,
  legendHeightMm,
  legendShowsCompany,
  legendRowImage,
  companyProfileLines,
  hasCompanyProfile,
  LEGEND_COMPANY_GAP_MM,
  LEGEND_COMPANY_LINE_MM,
  LEGEND_COMPANY_LOGO_MM,
  symbolLabelAnchor,
  SYMBOL_INK,
  isGroupVisible,
  symbolOutlineColor,
  symbolOutlineWidth,
  rotateVec,
  normalizeTurnDeg,
  turnedUnderlayBoundsMm,
  rotatedSquareFactor,
  symbolGlyphOffset,
  symbolGlyphScale,
  symbolPrimitives,
  glyphColorOn,
  DB_DISCLAIMER_FONT_MM,
  DB_FIELD_LABEL_FONT_MM,
  DB_FIELD_VALUE_FONT_MM,
  DB_PAD_MM,
  DB_REV_COLS,
  DB_REV_FONT_MM,
  DB_REV_ROW_MM,
  DB_SUBTITLE_FONT_MM,
  DB_TITLE_FONT_MM,
  IN_TO_MM,
  LEGEND_NOTES_GAP_MM,
  LEGEND_NOTES_TITLE_MM,
  LEGEND_NOTE_LINE_MM,
  LEGEND_NOTE_WRAP_MM,
  LEGEND_LABEL_FONT_MM,
  LEGEND_SMALL_FONT_MM,
  LEGEND_LABEL_LINE_MM,
  LEGEND_SMALL_LINE_MM,
  LEGEND_IMAGE_COLUMN_MM,
  legendRowLayout,
  legendNoteLines,
  LEGEND_LINES_GAP_MM,
  LEGEND_LINES_TITLE_MM,
  LEGEND_RSSI_GAP_MM,
  LEGEND_RSSI_TITLE_MM,
  LEGEND_RSSI_ROW_MM,
  LEGEND_RSSI_SWATCH_SHARE,
  legendColorKeys,
  coveragesHidden,
  symbolFootprintMm,
  symbolViewLinesMm,
  symbolViewStroke,
  legendViewLinesMm,
  symbolFootprintOutlineMm,
  legendKeyRows,
  LEGEND_LINE_ROW_MM,
  LEGEND_LINE_COLS,
  legendLinesTitleOf,
  legendNotesTitleOf,
  legendTitleOf,
  LEGEND_PAD_MM,
  LEGEND_ROW_WITH_IMAGE_MM,
  LEGEND_TITLE_MM,
  PAGE_MARGIN_MM,
  type LegendRow,
  resolveFloorplanTokens,
} from "./floorplan";
import { VIEWING_HEATMAP_OPACITY, VIEWING_HINT_COLOR, VIEWING_OK_COLOR, viewingHeatmap, viewingOnSheet, viewingRasterPng } from "./projectionViewing";
import { displayBarMm, displayOnSymbol } from "./projection";
import { OHNE_STROMKREIS_FARBE, STROMKREIS_SCHILD_FAKTOR, stromkreisFarben, stromkreisIndex, stromkreisKey } from "./verteiler/verbraucher";
import { dosenSchild, panelReihe } from "./catVerkabelung";
import { alleSteigepunkte } from "./steigepunkte";
import { PROJECTION_IN_PICTURE_COLOR, PROJECTION_OK_COLOR, PROJECTION_WARN_COLOR, inPictureLabel, projectionCaption, projectionCaptionAnchorMm, sectionBoxMm, visibleProjections, type SectionRole } from "./projection";

const MM_TO_PT = 72 / IN_TO_MM;
/** Where the red rule under the legend title sits inside the title row. */
const LEGEND_TITLE_RULE_MM = LEGEND_TITLE_MM - 3;

export interface FloorplanPdfOptions {
  /** Project extras for cable lengths and how the schematic numbers its cables. */
  kabelEinstellungen?: KabelEinstellungen;
  cableNamingScheme?: "sequential" | "type-prefix";
  pages: SchematicPage[];
  nodes: SchematicNode[];
  /** Custom templates, so an access point's radio spec can be resolved for the heatmap. */
  customTemplates?: DeviceTemplate[];
  /** Measured wall attenuation overriding the calibrated defaults (store.wallMaterials). */
  wallMaterials?: Partial<Record<WallMaterial, WallMaterialSpec>>;
  /** Connections — needed for the legend's line table (amplifier channel per line). */
  edges?: ConnectionEdge[];
  /** Where speaker / amplifier load specs come from (store.loadSpecLookup). */
  loadSpecLookup?: LoadSpecLookup;
  /** The loudspeaker behind a symbol, for the level map (store.speakerDeviceLookup).
   *  Without it a plan prints without its level map. */
  speakerLookup?: SpeakerResolver;
  schematicName: string;
  titleBlock?: TitleBlock;
  companyProfile?: CompanyProfile;
  /** Print this plan only — a Simulationsplan with its section and its report, to hand to
   *  a customer without the rest of the project's plans. */
  onlyPageId?: string;
}

const EMPTY_TITLE_BLOCK: TitleBlock = {
  showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [],
};

/** #rrggbb → [r, g, b]; falls back to black for anything unparseable. */
/** Fill/stroke alpha. jsPDF exposes it only through a graphics state, and older builds
 *  have neither setGState nor GState — there a faded shape prints opaque rather than not
 *  at all, which is the safer of the two failures on a plan. */
/** The heatmap grid as a PNG data URL, one pixel per sample. Returns undefined where
 *  there is no canvas (a non-browser export), and the plan then prints without it. */
function heatmapPng(grid: { cols: number; rows: number; dbm: Float32Array }): string | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const img = ctx.createImageData(grid.cols, grid.rows);
  for (let i = 0; i < grid.dbm.length; i++) {
    const dbm = grid.dbm[i];
    const o = i * 4;
    if (!Number.isFinite(dbm)) continue; // transparent: no access point reaches here
    const [r, g, b] = hexToRgb(rssiColor(dbm));
    img.data[o] = r;
    img.data[o + 1] = g;
    img.data[o + 2] = b;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return undefined;
  }
}

/** The level map as an image, coloured on the plan's own scale — the same picture the
 *  sheet shows, one pixel per sample. */
function splPng(grid: { cols: number; rows: number; db: Float32Array }, topDb: number): string | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const img = ctx.createImageData(grid.cols, grid.rows);
  for (let i = 0; i < grid.db.length; i++) {
    const db = grid.db[i];
    if (!Number.isFinite(db)) continue; // transparent: behind a wall from every loudspeaker
    const color = splColor(db, topDb);
    if (!color) continue; // transparent: below the end of the scale
    const [r, g, b] = hexToRgb(color);
    const o = i * 4;
    img.data[o] = r;
    img.data[o + 1] = g;
    img.data[o + 2] = b;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return undefined;
  }
}

function setPdfAlpha(doc: jsPDF, alpha: number): void {
  const gs = (doc as unknown as { setGState?: (s: unknown) => void; GState?: (o: unknown) => unknown });
  if (gs.setGState && gs.GState) gs.setGState(gs.GState({ opacity: alpha }));
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function imageFormat(dataUrl: string): "PNG" | "JPEG" {
  return dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg") ? "JPEG" : "PNG";
}

/** Draw one symbol at (cx, cy) in mm, with the group's glyph inside when it has one.
 *  Walks the same primitives as the screen renderer (symbolPrimitives), so a pictogram on
 *  paper is the pictogram on screen. */
function drawSymbol(
  doc: jsPDF,
  group: Pick<FloorplanSymbolGroup, "shape" | "color" | "glyph" | "symbolImageSrc" | "symbolLibraryId" | "outlineColor" | "outlineWidthMm">,
  cx: number,
  cy: number,
  sizeMm: number,
  rotationDeg = 0,
  /** The picture to draw instead of the shape — the group's upload, or a BHE symbol
   *  rasterized for print. `turned` says it already carries rotationDeg: jsPDF cannot
   *  rotate a raster the way an SVG transform does, so the caller does it beforehand. */
  picture?: { src: string; turned: boolean },
) {
  const [r, g, b] = hexToRgb(group.color);
  const [cr, cg, cb] = hexToRgb(glyphColorOn(group.color));
  const [ir, ig, ib] = hexToRgb(SYMBOL_INK);
  const [or_, og, ob] = hexToRgb(symbolOutlineColor(group));
  const outlineMm = symbolOutlineWidth(group, sizeMm, sizeMm);
  const turn = (v: { x: number; y: number }) => rotateVec(v, rotationDeg);

  // A picture is the symbol: it replaces shape, color and glyph. A turned raster grew by
  // rotatedSquareFactor, so it is placed that much larger to keep its scale.
  const src = picture?.src ?? group.symbolImageSrc;
  if (src) {
    const side = sizeMm * (picture?.turned ? rotatedSquareFactor(rotationDeg) : 1);
    try {
      doc.addImage(src, imageFormat(src), cx - side / 2, cy - side / 2, side, side, undefined, "MEDIUM");
    } catch {
      doc.setDrawColor(cr, cg, cb);
      doc.setLineWidth(0.2);
      doc.rect(cx - sizeMm / 2, cy - sizeMm / 2, sizeMm, sizeMm, "S");
    }
    return;
  }

  for (const prim of symbolPrimitives(group.shape, sizeMm)) {
    if (prim.kind === "line") {
      const from = turn(prim.from), to = turn(prim.to);
      doc.setDrawColor(ir, ig, ib);
      doc.setLineWidth(Math.max(0.15, sizeMm * 0.07));
      doc.line(cx + from.x, cy + from.y, cx + to.x, cy + to.y);
      continue;
    }
    // Filled body: group color under a dark outline. Contrast detail: glyph color, no
    // outline. Outline-only: the contrast color as a stroke.
    let style: "F" | "S" | "FD";
    if (prim.fill === "color") {
      doc.setFillColor(r, g, b);
      if (outlineMm > 0) {
        doc.setDrawColor(or_, og, ob);
        doc.setLineWidth(outlineMm);
      }
      style = outlineMm > 0 ? "FD" : "F";
    } else if (prim.fill === "contrast") {
      doc.setFillColor(cr, cg, cb);
      doc.setDrawColor(ir, ig, ib);
      doc.setLineWidth(Math.max(0.1, sizeMm * 0.05));
      style = "FD";
    } else {
      doc.setDrawColor(ir, ig, ib);
      doc.setLineWidth(Math.max(0.1, sizeMm * 0.05));
      style = "S";
    }
    if (prim.kind === "circle") {
      const c = turn(prim.center);
      doc.circle(cx + c.x, cy + c.y, prim.r, style);
    } else if (prim.points.length > 0) {
      // jsPDF wants relative segments from the starting point.
      const pts = prim.points.map(turn);
      const deltas: [number, number][] = [];
      for (let i = 1; i < pts.length; i++) {
        deltas.push([pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y]);
      }
      doc.lines(deltas, cx + pts[0].x, cy + pts[0].y, [1, 1], style, true);
    }
  }
  const glyph = group.glyph?.trim().slice(0, 2);
  if (glyph) {
    const at = turn(symbolGlyphOffset(group.shape, sizeMm));
    doc.setFont("Inter", "bold");
    doc.setFontSize(sizeMm * symbolGlyphScale(group.shape, glyph) * MM_TO_PT);
    doc.setTextColor(cr, cg, cb);
    doc.text(glyph, cx + at.x, cy + at.y, { align: "center", baseline: "middle" });
  }
}

/** Which picture a symbol prints with, and whether it is already turned: the turned raster
 *  when there is one, else the flat picture drawn square to the sheet. */
function pictureForSymbol(
  key: string | undefined,
  rotationDeg: number,
  base: string | undefined,
  turned: Map<string, string>,
): { src: string; turned: boolean } | undefined {
  if (!base) return undefined;
  const rot = (((rotationDeg % 360) + 360) % 360);
  const spun = rot ? turned.get(`${key}|${rot}`) : undefined;
  return spun ? { src: spun, turned: true } : { src: base, turned: false };
}

/** Legend box: one row per symbol group, then the free-text installation notes. */
function drawLegend(doc: jsPDF, page: FloorplanPage, rows: LegendRow[], notes: string[], images: Map<string, string>, company: CompanyProfile | undefined, lineRows: LegendLineRow[] = [], librarySymbols: Map<string, string> = new Map(), structureRows: LegendStructureRow[] = [], splKey: PlanSplKey | null = null, kabelRows: KabelLegendeZeile[] = []) {
  const colorKeys = legendColorKeys(page, undefined, splKey);
  const { positionMm: pos, widthMm } = page.legend;
  const heightMm = legendHeightMm(rows, page.legend, company, lineRows.length, colorKeys.map(legendKeyRows), page.symbolSizeMm, structureRows.length + kabelRows.length);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(68, 68, 68);
  doc.setLineWidth(0.25);
  doc.rect(pos.x, pos.y, widthMm, heightMm, "FD");

  const innerX = pos.x + LEGEND_PAD_MM;
  const innerW = widthMm - 2 * LEGEND_PAD_MM;
  let y = pos.y + LEGEND_PAD_MM;

  // Title with the red rule the reference plans use.
  doc.setFont("Inter", "bold");
  doc.setFontSize(4.5 * MM_TO_PT);
  doc.setTextColor(17, 17, 17);
  doc.text(legendTitleOf(page), innerX, y + 3.4, { baseline: "alphabetic", maxWidth: innerW });
  doc.setDrawColor(200, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(innerX, y + LEGEND_TITLE_RULE_MM, innerX + innerW, y + LEGEND_TITLE_RULE_MM);
  y += LEGEND_TITLE_MM;

  for (const row of rows) {
    // Wrapped by the same layout the screen uses, so a long mounting note breaks at the
    // same words on paper as on the sheet.
    const layout = legendRowLayout(row, page.legend, page.symbolSizeMm);
    const rowH = layout.heightMm;
    const centerY = y + rowH / 2;
    const rowSymbol = librarySymbols.get(legendRowKey(row));
    if (row.symbolView) {
      // The maker's drawing, as on the plan, fitted into the symbol square.
      const [vr, vg, vb] = hexToRgb(symbolViewStroke(row.color));
      doc.setDrawColor(vr, vg, vb);
      doc.setLineWidth(0.12);
      for (const flat of legendViewLinesMm(row.symbolView, { x: innerX + page.symbolSizeMm / 2, y: centerY }, page.symbolSizeMm)) {
        if (flat.length < 4) continue;
        const steps: [number, number][] = [];
        for (let k = 2; k + 1 < flat.length; k += 2) steps.push([flat[k] - flat[k - 2], flat[k + 1] - flat[k - 1]]);
        doc.lines(steps, flat[0], flat[1], [1, 1], "S", false);
      }
    } else {
      drawSymbol(doc, row, innerX + page.symbolSizeMm / 2, centerY, page.symbolSizeMm, 0,
        rowSymbol ? { src: rowSymbol, turned: false } : undefined);
    }

    const textX = innerX + page.symbolSizeMm + 2;
    const rowImage = images.get(row.groupId);
    let lineY = y + layout.textTopMm;

    doc.setFont("Inter", "bold");
    doc.setFontSize(LEGEND_LABEL_FONT_MM * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(row.label, textX, lineY + LEGEND_LABEL_LINE_MM / 2, { baseline: "middle" });
    lineY += LEGEND_LABEL_LINE_MM;

    doc.setFont("Inter", "normal");
    doc.setFontSize(LEGEND_SMALL_FONT_MM * MM_TO_PT);
    doc.setTextColor(51, 51, 51);
    for (const line of layout.descriptionLines) {
      doc.text(line, textX, lineY + LEGEND_SMALL_LINE_MM / 2, { baseline: "middle" });
      lineY += LEGEND_SMALL_LINE_MM;
    }
    // The mounting note a shade lighter, so it reads as a remark on the model.
    doc.setTextColor(85, 85, 85);
    for (const line of layout.noteLines) {
      doc.text(line, textX, lineY + LEGEND_SMALL_LINE_MM / 2, { baseline: "middle" });
      lineY += LEGEND_SMALL_LINE_MM;
    }

    if (page.legend.showImages && rowImage) {
      const imageW = LEGEND_IMAGE_COLUMN_MM;
      // The picture keeps its size when a long note makes the row taller, centred on it.
      const imgH = LEGEND_ROW_WITH_IMAGE_MM - 3;
      const imgX = innerX + innerW - imageW;
      try {
        doc.addImage(rowImage, imageFormat(rowImage), imgX, centerY - imgH / 2, imageW - 6, imgH, undefined, "FAST");
      } catch {
        // A legend image that jsPDF can't decode must not take the whole export down.
      }
      if (row.imageCaption) {
        doc.setFont("Inter", "bold");
        doc.setFontSize(2.4 * MM_TO_PT);
        doc.setTextColor(17, 17, 17);
        doc.text(row.imageCaption, innerX + innerW, centerY, { baseline: "middle", align: "right" });
      }
    }
    y += rowH;
  }

  // Beams and trusses: a short piece of each in front of its type and total length.
  for (const row of structureRows) {
    const g = legendStructureSwatch(row.kind, innerX, y + LEGEND_STRUCTURE_ROW_MM / 2, page.symbolSizeMm, row.style);
    if (row.style.fill) {
      const [fr, fg, fb] = hexToRgb(row.style.fill.color);
      doc.setFillColor(fr, fg, fb);
      setPdfAlpha(doc, row.style.fill.opacity);
      const o = g.outline;
      doc.rect(Math.min(...o.map((p) => p.x)), Math.min(...o.map((p) => p.y)), page.symbolSizeMm, 2.4, "F");
      setPdfAlpha(doc, 1);
    }
    const [sr, sg, sb] = hexToRgb(row.style.color);
    doc.setDrawColor(sr, sg, sb);
    doc.setLineDashPattern(g.dashed ? [...LEGEND_STRUCTURE_DASH_MM] : [], 0);
    doc.setLineWidth(row.style.edgeMm);
    for (const e of g.edges) doc.line(e[0].x, e[0].y, e[e.length - 1].x, e[e.length - 1].y);
    for (const [a, c] of g.caps) doc.line(a.x, a.y, c.x, c.y);
    doc.setLineWidth(row.style.lacingMm);
    for (const [a, c] of g.lacing) doc.line(a.x, a.y, c.x, c.y);
    doc.setLineDashPattern([], 0);
    const textX = innerX + page.symbolSizeMm + 2;
    const top = y + (LEGEND_STRUCTURE_ROW_MM - LEGEND_LABEL_LINE_MM - LEGEND_SMALL_LINE_MM) / 2;
    doc.setFont("Inter", "bold");
    doc.setFontSize(LEGEND_LABEL_FONT_MM * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(row.trussType ? `${t("Truss")} ${row.trussType}` : t("Beam"), textX, top + LEGEND_LABEL_LINE_MM / 2, { baseline: "middle" });
    doc.setFont("Inter", "normal");
    doc.setFontSize(LEGEND_SMALL_FONT_MM * MM_TO_PT);
    doc.setTextColor(51, 51, 51);
    doc.text(legendStructureDetail(row, t("total")), textX, top + LEGEND_LABEL_LINE_MM + LEGEND_SMALL_LINE_MM / 2, { baseline: "middle" });
    y += LEGEND_STRUCTURE_ROW_MM;
  }

  // Cables: a piece of each way of laying, each cable type with its metres, ducts and trays.
  for (const row of kabelRows) {
    const mid = y + LEGEND_KABEL_ROW_MM / 2;
    const pts = [{ x: innerX, y: mid }, { x: innerX + page.symbolSizeMm, y: mid }];
    doc.setLineCap("butt");
    if (row.trasse) strokeTrasse(doc, pts, row.trasse);
    else strokeCable(doc, pts, row.verlegung ?? "decke", row.farbe);
    const textX = innerX + page.symbolSizeMm + 2;
    const top = y + (LEGEND_KABEL_ROW_MM - LEGEND_LABEL_LINE_MM - LEGEND_SMALL_LINE_MM) / 2;
    doc.setFont("Inter", "bold");
    doc.setFontSize(LEGEND_LABEL_FONT_MM * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(row.titel, textX, top + LEGEND_LABEL_LINE_MM / 2, { baseline: "middle" });
    doc.setFont("Inter", "normal");
    doc.setFontSize(LEGEND_SMALL_FONT_MM * MM_TO_PT);
    doc.setTextColor(51, 51, 51);
    doc.text(row.detail, textX, top + LEGEND_LABEL_LINE_MM + LEGEND_SMALL_LINE_MM / 2, { baseline: "middle" });
    y += LEGEND_KABEL_ROW_MM;
  }

  // Line table: line → amplifier channel, speaker count, load.
  if (lineRows.length > 0) {
    y += LEGEND_LINES_GAP_MM;
    doc.setDrawColor(153, 153, 153);
    doc.setLineWidth(0.15);
    doc.line(innerX, y, innerX + innerW, y);
    doc.setFont("Inter", "bold");
    doc.setFontSize(3 * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(legendLinesTitleOf(page), innerX, y + 3.6, { maxWidth: innerW });
    y += LEGEND_LINES_TITLE_MM;
    const colX = [0, 1, 2, 3].map((i) => innerX + LEGEND_LINE_COLS.slice(0, i).reduce((a, c) => a + c, 0) * innerW);
    const colW = LEGEND_LINE_COLS.map((c) => c * innerW);
    const cell = (text: string, col: number, rowY: number, bold: boolean, align: "left" | "right" = "left") => {
      doc.setFont("Inter", bold ? "bold" : "normal");
      doc.setFontSize(2.4 * MM_TO_PT);
      doc.setTextColor(34, 34, 34);
      const x = align === "right" ? colX[col] + colW[col] - 1 : colX[col];
      doc.text(text, x, rowY + LEGEND_LINE_ROW_MM * 0.72, { maxWidth: colW[col] - 1, align });
    };
    cell(t("Line"), 0, y, true); cell(t("Amplifier · channel"), 1, y, true); cell(t("Qty"), 2, y, true, "right"); cell(t("Load"), 3, y, true);
    y += LEGEND_LINE_ROW_MM;
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.1);
    doc.line(innerX, y - 0.6, innerX + innerW, y - 0.6);
    for (const r of lineRows) {
      cell(r.lineNo, 0, y, true);
      cell(r.name ? `${r.feed} — ${r.name}` : r.feed, 1, y, false);
      cell(String(r.count), 2, y, false, "right");
      cell(r.load, 3, y, false);
      y += LEGEND_LINE_ROW_MM;
    }
  }

  // Colour keys — the same swatches the heatmaps are painted with, so the print
  // explains itself.
  for (const colorKey of colorKeys) {
    y += LEGEND_RSSI_GAP_MM;
    doc.setDrawColor(153, 153, 153);
    doc.setLineWidth(0.15);
    doc.line(innerX, y, innerX + innerW, y);
    doc.setFont("Inter", "bold");
    doc.setFontSize(3 * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(colorKey.title, innerX, y + 3.6, { maxWidth: innerW });
    y += LEGEND_RSSI_TITLE_MM;
    if (colorKey.gradient) {
      // A continuous scale: one bar of colours, its captions on the row below.
      const { colors, labels } = colorKey.gradient;
      const cell = innerW / colors.length;
      colors.forEach((c, i) => {
        const [r, g, b] = hexToRgb(c);
        doc.setFillColor(r, g, b);
        // A hair of overlap, so no white shows between neighbouring cells.
        doc.rect(innerX + i * cell, y + 0.6, cell + (i < colors.length - 1 ? 0.05 : 0), LEGEND_RSSI_ROW_MM - 1.2, "F");
      });
      y += LEGEND_RSSI_ROW_MM;
      doc.setFont("Inter", "normal");
      doc.setFontSize(2.4 * MM_TO_PT);
      doc.setTextColor(34, 34, 34);
      for (const l of labels) {
        doc.text(l.text, innerX + l.at * innerW, y + LEGEND_RSSI_ROW_MM * 0.72, { align: l.at <= 0 ? "left" : l.at >= 1 ? "right" : "center" });
      }
      y += LEGEND_RSSI_ROW_MM;
    }
    if (colorKey.scales) {
      // One rating scale per picture: caption, then the bands with a mark on them.
      const { bars, ends } = colorKey.scales;
      doc.setFontSize(2.4 * MM_TO_PT);
      for (const bar of bars) {
        doc.setFont("Inter", "normal");
        doc.setTextColor(34, 34, 34);
        doc.text(bar.caption, innerX, y + LEGEND_RSSI_ROW_MM * 0.72, { maxWidth: innerW });
        y += LEGEND_RSSI_ROW_MM;
        const cell = innerW / bar.colors.length;
        bar.colors.forEach((c, i) => {
          const [r, g, b] = hexToRgb(c);
          doc.setFillColor(r, g, b);
          doc.rect(innerX + i * cell, y + 0.9, cell + (i < bar.colors.length - 1 ? 0.05 : 0), LEGEND_RSSI_ROW_MM - 1.8, "F");
        });
        // The mark: a black bar with a white edge, readable on every band.
        const mx = innerX + Math.min(1, Math.max(0, bar.markerAt)) * innerW;
        doc.setFillColor(255, 255, 255);
        doc.rect(mx - 0.55, y + 0.2, 1.1, LEGEND_RSSI_ROW_MM - 0.4, "F");
        doc.setFillColor(17, 17, 17);
        doc.rect(mx - 0.3, y + 0.2, 0.6, LEGEND_RSSI_ROW_MM - 0.4, "F");
        y += LEGEND_RSSI_ROW_MM;
      }
      doc.setFont("Inter", "normal");
      doc.setTextColor(34, 34, 34);
      doc.text(ends[0], innerX, y + LEGEND_RSSI_ROW_MM * 0.72);
      doc.text(ends[1], innerX + innerW, y + LEGEND_RSSI_ROW_MM * 0.72, { align: "right" });
      y += LEGEND_RSSI_ROW_MM;
    }
    const swatchW = innerW * LEGEND_RSSI_SWATCH_SHARE;
    for (const step of colorKey.steps) {
      const [r, g, b] = hexToRgb(step.color);
      doc.setFillColor(r, g, b);
      doc.rect(innerX, y + 0.6, swatchW, LEGEND_RSSI_ROW_MM - 1.2, "F");
      doc.setFont("Inter", "normal");
      doc.setFontSize(2.4 * MM_TO_PT);
      doc.setTextColor(34, 34, 34);
      doc.text(step.label, innerX + swatchW + 2, y + LEGEND_RSSI_ROW_MM * 0.72, { maxWidth: innerW - swatchW - 2 });
      y += LEGEND_RSSI_ROW_MM;
    }
  }

  if (notes.length > 0) {
    y += LEGEND_NOTES_GAP_MM;
    doc.setDrawColor(153, 153, 153);
    doc.setLineWidth(0.15);
    doc.line(innerX, y, innerX + innerW, y);
    doc.setFont("Inter", "bold");
    doc.setFontSize(3 * MM_TO_PT);
    doc.setTextColor(17, 17, 17);
    doc.text(legendNotesTitleOf(page), innerX, y + 3.6, { maxWidth: innerW });
    y += LEGEND_NOTES_TITLE_MM;

    doc.setFont("Inter", "normal");
    doc.setFontSize(LEGEND_SMALL_FONT_MM * MM_TO_PT);
    doc.setTextColor(34, 34, 34);
    for (const lines of legendNoteLines(page.legend)) {
      lines.forEach((line, i) => {
        doc.text(line, innerX, y + LEGEND_NOTE_LINE_MM * 0.75 + i * LEGEND_NOTE_WRAP_MM);
      });
      y += LEGEND_NOTE_LINE_MM + Math.max(0, lines.length - 1) * LEGEND_NOTE_WRAP_MM;
    }
  }

  // Company block: logo left, name/address/contact right.
  if (legendShowsCompany(page.legend) && hasCompanyProfile(company)) {
    y += LEGEND_COMPANY_GAP_MM;
    doc.setDrawColor(153, 153, 153);
    doc.setLineWidth(0.15);
    doc.line(innerX, y, innerX + innerW, y);
    y += 1;
    let textX = innerX;
    if (company.logo) {
      try {
        const img = new Image();
        img.src = company.logo;
        const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 2.5;
        const logoW = Math.min(LEGEND_COMPANY_LOGO_MM * aspect, 40);
        doc.addImage(company.logo, imageFormat(company.logo), innerX, y, logoW, LEGEND_COMPANY_LOGO_MM, undefined, "FAST");
        textX = innerX + logoW + 3;
      } catch {
        // No logo is better than no plan.
      }
    }
    companyProfileLines(company).forEach((line, i) => {
      doc.setFont("Inter", i === 0 ? "bold" : "normal");
      doc.setFontSize((i === 0 ? 2.8 : 2.4) * MM_TO_PT);
      doc.setTextColor(34, 34, 34);
      doc.text(line, textX, y + i * LEGEND_COMPANY_LINE_MM + LEGEND_COMPANY_LINE_MM / 2, { baseline: "middle", maxWidth: innerX + innerW - textX });
    });
  }
}

/** Draw the north arrow: filled left half, outlined right half, "N" below — matches NorthArrow in the view. */
function drawNorthArrow(doc: jsPDF, cx: number, cy: number, sizeMm: number, rotationDeg: number) {
  const r = sizeMm / 2;
  const rad = (rotationDeg * Math.PI) / 180;
  const rot = (x: number, y: number): [number, number] => [
    cx + x * Math.cos(rad) - y * Math.sin(rad),
    cy + x * Math.sin(rad) + y * Math.cos(rad),
  ];
  doc.setDrawColor(17, 17, 17);
  doc.setLineWidth(0.2);
  doc.circle(cx, cy, r - 0.5, "S");
  const tip = rot(0, -r * 0.88);
  const base = rot(0, r * 0.72);
  const left = rot(-r * 0.26, r * 0.72);
  const right = rot(r * 0.26, r * 0.72);
  doc.setFillColor(17, 17, 17);
  doc.lines([[base[0] - tip[0], base[1] - tip[1]], [left[0] - base[0], left[1] - base[1]]], tip[0], tip[1], [1, 1], "F", true);
  doc.lines([[base[0] - tip[0], base[1] - tip[1]], [right[0] - base[0], right[1] - base[1]]], tip[0], tip[1], [1, 1], "S", true);
  doc.setFont("Inter", "bold");
  doc.setFontSize(sizeMm * 0.16 * MM_TO_PT);
  doc.setTextColor(17, 17, 17);
  const n = rot(0, r * 0.98);
  doc.text("N", n[0], n[1], { align: "center", baseline: "bottom" });
}

/** The drawing block (Plankopf), walking the same layout the on-screen view renders. */
function drawDrawingBlock(doc: jsPDF, page: FloorplanPage, titleBlock: TitleBlock, projectName: string, company: CompanyProfile | undefined) {
  const block = page.drawingBlock;
  const logo = titleBlock.logo || company?.logo || "";
  const layout = layoutDrawingBlock(block, { titleBlock, page, projectName, company }, { hasLogo: Boolean(logo) });
  const { positionMm: pos } = block;
  const innerX = pos.x + layout.innerXMm;
  const innerW = layout.innerWMm;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(34, 34, 34);
  doc.setLineWidth(0.25);
  doc.rect(pos.x, pos.y, layout.widthMm, layout.heightMm, "FD");

  for (const section of layout.sections) {
    const top = pos.y + section.yMm;
    if (section.yMm > 0 && section.kind !== "disclaimer") {
      doc.setDrawColor(34, 34, 34);
      doc.setLineWidth(0.25);
      doc.line(pos.x, top, pos.x + layout.widthMm, top);
    }

    if (section.kind === "revisions") {
      const rowsY = top + DB_PAD_MM / 2;
      const colX: number[] = [innerX];
      for (const frac of DB_REV_COLS) colX.push(colX[colX.length - 1] + frac * innerW);
      const rows = [block.revisionHeaders.map((h) => h.toUpperCase()), ...layout.revisionRows.map((r) => [r.index, r.date, r.description, r.author ?? "", r.checkedBy ?? ""])];
      doc.setDrawColor(85, 85, 85);
      doc.setLineWidth(0.15);
      rows.forEach((cells, ri) => {
        const y = rowsY + ri * DB_REV_ROW_MM;
        doc.setFont("Inter", ri === 0 ? "bold" : "normal");
        doc.setFontSize((ri === 0 ? DB_REV_FONT_MM * 0.9 : DB_REV_FONT_MM) * MM_TO_PT);
        doc.setTextColor(17, 17, 17);
        cells.forEach((text, ci) => {
          const w = colX[ci + 1] - colX[ci];
          doc.rect(colX[ci], y, w, DB_REV_ROW_MM, "S");
          // Clip long text to the cell by trimming characters — jsPDF has no overflow:hidden.
          const maxChars = Math.max(1, Math.floor((w - 1.6) / (DB_REV_FONT_MM * 0.55)));
          const clipped = text.length > maxChars ? `${text.slice(0, Math.max(0, maxChars - 1))}…` : text;
          doc.text(clipped, colX[ci] + 0.8, y + DB_REV_ROW_MM / 2, { baseline: "middle" });
        });
      });
    } else if (section.kind === "disclaimer") {
      doc.setFont("Inter", "normal");
      doc.setFontSize(DB_DISCLAIMER_FONT_MM * MM_TO_PT);
      doc.setTextColor(34, 34, 34);
      const lineH = DB_DISCLAIMER_FONT_MM * 1.45;
      layout.disclaimerLines.forEach((l, i) => {
        doc.text(l, innerX, top + DB_PAD_MM + i * lineH + lineH / 2, { baseline: "middle" });
      });
    } else if (section.kind === "title") {
      const cx = pos.x + layout.widthMm / 2;
      const titleH = DB_TITLE_FONT_MM * 1.3;
      const subH = layout.subtitle ? DB_SUBTITLE_FONT_MM * 1.6 : 0;
      const contentTop = top + (section.heightMm - titleH - subH) / 2;
      doc.setFont("Inter", "bold");
      doc.setFontSize(DB_TITLE_FONT_MM * MM_TO_PT);
      doc.setTextColor(17, 17, 17);
      doc.text(layout.title, cx, contentTop + titleH / 2, { align: "center", baseline: "middle", maxWidth: innerW });
      if (layout.subtitle) {
        doc.setFont("Inter", "normal");
        doc.setFontSize(DB_SUBTITLE_FONT_MM * MM_TO_PT);
        doc.setTextColor(51, 51, 51);
        doc.text(layout.subtitle, cx, contentTop + titleH + subH / 2, { align: "center", baseline: "middle", maxWidth: innerW });
      }
    } else if (section.kind === "fields") {
      for (const cell of layout.fieldCells) {
        const x = pos.x + cell.xMm;
        const y = pos.y + cell.yMm;
        doc.setDrawColor(119, 119, 119);
        doc.setLineWidth(0.15);
        doc.rect(x, y, cell.wMm, cell.hMm, "S");
        doc.setFont("Inter", "bold");
        doc.setFontSize(DB_FIELD_LABEL_FONT_MM * MM_TO_PT);
        doc.setTextColor(68, 68, 68);
        const labelH = DB_FIELD_LABEL_FONT_MM * 1.5;
        doc.text(cell.label.toUpperCase(), x + 1, y + 0.6 + labelH / 2, { baseline: "middle", maxWidth: cell.wMm - 2 });
        doc.setFont("Inter", "normal");
        doc.setFontSize(DB_FIELD_VALUE_FONT_MM * MM_TO_PT);
        doc.setTextColor(17, 17, 17);
        const lineH = DB_FIELD_VALUE_FONT_MM * 1.4;
        cell.lines.forEach((l, i) => {
          doc.text(l, x + 1, y + 0.6 + labelH + i * lineH + lineH / 2, { baseline: "middle" });
        });
      }
    } else if (section.kind === "footer") {
      const h = section.heightMm;
      if (block.showLogo && logo) {
        try {
          const img = new Image();
          img.src = logo;
          const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 3;
          const logoH = h - 6;
          const logoW = Math.min(logoH * aspect, innerW * 0.55);
          doc.addImage(logo, imageFormat(logo), innerX, top + 3, logoW, logoH, undefined, "FAST");
        } catch {
          // A logo jsPDF can't decode is not worth failing the whole plan for.
        }
      }
      if (block.showNorthArrow) {
        const size = h - 5;
        drawNorthArrow(doc, innerX + innerW - size / 2, top + h / 2, size, block.northRotationDeg);
      }
    }
  }
}

/** Dimension lines, laid out exactly as on screen (dimensionLayout). */
function drawDimensions(doc: jsPDF, page: FloorplanPage) {
  const [r, g, b] = hexToRgb(DIMENSION_COLOR);
  doc.setFont("Inter", "normal");
  doc.setFontSize(DIMENSION_TEXT_MM * MM_TO_PT);
  for (const dim of page.dimensions ?? []) {
    const l = dimensionLayout(dim, page.scaleDenominator);
    if (!l) continue;
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(DIMENSION_LINE_MM);
    doc.line(dim.fromMm.x, dim.fromMm.y, dim.toMm.x, dim.toMm.y);
    for (const [p, q] of l.ticksMm) doc.line(p.x, p.y, q.x, q.y);
    // Centred by hand along the rotated baseline; jsPDF's angle is counter-clockwise.
    const rad = (l.labelAngleDeg * Math.PI) / 180;
    const w = doc.getTextWidth(l.text);
    doc.setTextColor(r, g, b);
    doc.text(l.text, l.labelAtMm.x - (w / 2) * Math.cos(rad), l.labelAtMm.y - (w / 2) * Math.sin(rad), { angle: -l.labelAngleDeg });
  }
}

/** Free text notes, wrapped exactly as on screen. */
function drawNotes(doc: jsPDF, notes: FloorplanNote[]) {
  for (const note of notes) {
    const nl = layoutNote(note);
    const pad = note.boxed ? 1.5 : 0;
    if (note.boxed) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(51, 51, 51);
      doc.setLineWidth(0.15);
      doc.rect(note.positionMm.x, note.positionMm.y, note.widthMm, nl.heightMm, "FD");
    }
    const [r, g, b] = hexToRgb(note.color ?? "#111111");
    doc.setFont("Inter", "normal");
    doc.setFontSize(note.fontSizeMm * MM_TO_PT);
    doc.setTextColor(r, g, b);
    nl.lines.forEach((l, i) => {
      doc.text(l, note.positionMm.x + pad, note.positionMm.y + pad + i * nl.lineHeightMm + nl.lineHeightMm / 2, { baseline: "middle" });
    });
  }
}

export async function exportFloorplanPdf(opts: FloorplanPdfOptions): Promise<void> {
  const planPages = opts.pages.filter((p): p is FloorplanPage => p.type === "floorplan" && (!opts.onlyPageId || p.id === opts.onlyPageId));
  const kabelCtx = kabelKontextAus({ pages: opts.pages, nodes: opts.nodes, edges: opts.edges ?? [], cableNamingScheme: opts.cableNamingScheme, kabelEinstellungen: opts.kabelEinstellungen });
  if (planPages.length === 0) return;

  const sizeOf = (page: FloorplanPage) => {
    const paper = getPaperSize(page.paperId, page.customWidthIn, page.customHeightIn);
    return page.orientation === "landscape"
      ? { w: paper.heightIn * IN_TO_MM, h: paper.widthIn * IN_TO_MM }
      : { w: paper.widthIn * IN_TO_MM, h: paper.heightIn * IN_TO_MM };
  };

  const first = sizeOf(planPages[0]);
  const doc = new jsPDF({ orientation: planPages[0].orientation, unit: "mm", format: [first.w, first.h] });
  await loadInterFont(doc);

  // The makers' acoustic data files are fetched on demand. A plan that was never on screen
  // in this session has not asked for them yet, and would print without its level map.
  const brands = new Set<AcousticsBrand>();
  for (const page of planPages) {
    if (!page.splMap?.visible || page.hidePlanning) continue;
    for (const symbol of page.symbols) {
      const brand = opts.speakerLookup?.(symbol.deviceNodeId ?? "", symbol)?.brand as AcousticsBrand | undefined;
      if (brand) brands.add(brand);
    }
  }
  // A file that does not load leaves its loudspeakers out of the map; the plan still prints.
  if (brands.size > 0) await loadSpeakerAcoustics(brands).catch(() => undefined);

  for (let i = 0; i < planPages.length; i++) {
    const page = planPages[i];
    const { w: pageW, h: pageH } = sizeOf(page);
    if (i > 0) doc.addPage([pageW, pageH], page.orientation);

    // Underlay first — everything else is drawn over the architect's drawing.
    if (page.underlay) {
      const underlay = page.underlay;
      const turn = normalizeTurnDeg(underlay.rotationDeg ?? 0);
      // A turned plan goes in as the box it covers, its pixels turned beforehand: jsPDF
      // turns an image about a corner, not about its middle the way the screen does.
      const { positionMm: pos, sizeMm: size } = turn ? turnedUnderlayBoundsMm(underlay) : underlay;
      try {
        // A DXF is drawn as vectors on screen; jsPDF embeds rasters only, so it is turned into
        // pixels here, once, at print resolution for the size it covers on the sheet.
        const flat = isVectorUnderlay(underlay.src)
          ? await rasterizeVectorForPrint(underlay.src, underlay.sizeMm)
          : underlay.src;
        const src = turn ? await turnedUnderlayRaster(flat, turn) : flat;
        doc.addImage(src, imageFormat(src), pos.x, pos.y, size.w, size.h, undefined, "MEDIUM");
      } catch {
        doc.setTextColor(200, 0, 0);
        doc.setFontSize(10);
        doc.text("Underlay could not be embedded", pos.x + 5, pos.y + 10);
      }
    }

    // Covers: white over whatever part of the architect's plan was taken out.
    doc.setFillColor(255, 255, 255);
    for (const mask of page.masks) {
      const opacity = Math.min(1, Math.max(0, mask.opacity ?? 1));
      if (opacity <= 0) continue;
      // A turned cover is drawn as a polygon: jsPDF has no transform stack for rect().
      const turn = mask.rotationDeg ?? 0;
      const half = { x: mask.sizeMm.w / 2, y: mask.sizeMm.h / 2 };
      const cx = mask.positionMm.x + half.x;
      const cy = mask.positionMm.y + half.y;
      if (opacity < 1) setPdfAlpha(doc, opacity);
      if (!turn) {
        doc.rect(mask.positionMm.x, mask.positionMm.y, mask.sizeMm.w, mask.sizeMm.h, "F");
      } else {
        const corners = [
          { x: -half.x, y: -half.y },
          { x: half.x, y: -half.y },
          { x: half.x, y: half.y },
          { x: -half.x, y: half.y },
        ].map((c) => rotateVec(c, turn));
        const deltas: [number, number][] = [];
        for (let i = 1; i < corners.length; i++) {
          deltas.push([corners[i].x - corners[i - 1].x, corners[i].y - corners[i - 1].y]);
        }
        doc.lines(deltas, cx + corners[0].x, cy + corners[0].y, [1, 1], "F", true);
      }
      if (opacity < 1) setPdfAlpha(doc, 1);
    }

    // Wi-Fi heatmap: rasterised to a canvas and placed as one image. Drawing a rectangle
    // per sample would put tens of thousands of paths in the file for a picture that is a
    // raster by nature.
    const heat = { ...DEFAULT_HEATMAP, ...(page.heatmap ?? {}) };
    // An execution plan drops what only serves planning, as the screen does.
    const planning = !page.hidePlanning;
    if (heat.visible && planning) {
      const aps = collectAccessPoints(page, heat.band, (nodeId) => {
        const node = opts.nodes.find((n) => n.id === nodeId);
        const templateId = (node?.data as DeviceData | undefined)?.templateId;
        return templateId ? getTemplateById(templateId, opts.customTemplates ?? [])?.wifi : undefined;
      });
      if (aps.length > 0) {
        const area = drawingAreaMm(page);
        const grid = computeHeatmap(aps, area, {
          band: heat.band,
          scaleDenominator: page.scaleDenominator,
          pathLossExponent: heat.pathLossExponent,
          walls: page.walls ?? [],
          materialOverrides: opts.wallMaterials,
          pitchMm: heat.gridMm,
        });
        const png = heatmapPng(grid);
        if (png) {
          const alpha = Math.min(1, Math.max(0, heat.opacity));
          if (alpha < 1) setPdfAlpha(doc, alpha);
          try {
            doc.addImage(png, "PNG", area.x, area.y, (grid.cols - 1) * grid.pitchMm, (grid.rows - 1) * grid.pitchMm, undefined, "FAST");
          } catch {
            // A heatmap that will not embed is left out rather than taking the plan down.
          }
          if (alpha < 1) setPdfAlpha(doc, 1);
        }
      }
    }

    // Loudspeaker level map: the same raster on the same colour scale as on screen. Null on
    // an execution plan and while the map is off.
    const splKey = opts.speakerLookup ? planSplKey(page, opts.speakerLookup) : null;
    if (splKey) {
      const area = drawingAreaMm(page);
      const grid = computeSplGrid(splKey.speakers, area, splKey.cfg.quantity, {
        scaleDenominator: page.scaleDenominator,
        earHeightM: splKey.cfg.earHeightM,
        walls: page.walls ?? [],
        pitchMm: splKey.cfg.gridMm,
        ...splKey.model,
      });
      const png = splPng(grid, splKey.topDb);
      if (png) {
        const alpha = Math.min(1, Math.max(0, splKey.cfg.opacity));
        if (alpha < 1) setPdfAlpha(doc, alpha);
        try {
          doc.addImage(png, "PNG", area.x, area.y, (grid.cols - 1) * grid.pitchMm, (grid.rows - 1) * grid.pitchMm, undefined, "FAST");
        } catch {
          // A map that will not embed is left out rather than taking the plan down.
        }
        if (alpha < 1) setPdfAlpha(doc, 1);
      }
    }

    // Every loudspeaker's cone (−6 dB at 2 kHz), as on screen.
    if (splKey && splKey.cfg.coverage !== false) {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.18);
      doc.setLineDashPattern([1.2, 0.8], 0);
      for (const sp of splKey.speakers) {
        const shape = speakerCoverage(sp, splKey.cfg.earHeightM, page.scaleDenominator / 1000, page.walls);
        if (!shape) continue;
        const pts = coverageOutlineMm(shape);
        const deltas: [number, number][] = [];
        for (let k = 1; k < pts.length; k++) deltas.push([pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y]);
        doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], "S", true);
      }
      doc.setLineDashPattern([], 0);
    }

    // Listening areas: the outline the figures were taken in, dashed, with its name. They
    // go with the map — no map, no outlines.
    if (splKey) {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([1.6, 1.1], 0);
      for (const area of page.listeningAreas ?? []) {
        const pts = area.pointsMm;
        if (pts.length < 3) continue;
        const deltas: [number, number][] = [];
        for (let k = 1; k < pts.length; k++) deltas.push([pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y]);
        doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], "S", true);
        if (area.name) {
          const top = pts.reduce((a2, b2) => (b2.y < a2.y || (b2.y === a2.y && b2.x < a2.x) ? b2 : a2));
          doc.setFont(doc.getFont().fontName, "normal");
          doc.setFontSize(6);
          doc.setTextColor(15, 23, 42);
          doc.text(area.name, top.x + 0.8, top.y - 0.8);
        }
      }
      doc.setLineDashPattern([], 0);

      // Measuring points: a small target with its name and the level the map shows there.
      (page.splProbes ?? []).forEach((probe, i) => {
        const { x, y } = probe.positionMm;
        const level = totalSplDb(splKey.speakers, probe.positionMm, splKey.cfg.quantity, {
          scaleDenominator: page.scaleDenominator,
          earHeightM: splKey.cfg.earHeightM,
          walls: page.walls ?? [],
          ...splKey.model,
        });
        doc.setLineWidth(0.25);
        doc.setFillColor(255, 255, 255);
        doc.circle(x, y, 1.1, "FD");
        doc.line(x - 1.8, y, x + 1.8, y);
        doc.line(x, y - 1.8, x, y + 1.8);
        doc.setFont(doc.getFont().fontName, "normal");
        doc.setFontSize(6);
        doc.setTextColor(15, 23, 42);
        const reading = Number.isFinite(level) ? ` · ${level.toFixed(1)} ${splUnit(splKey.cfg.quantity)}` : "";
        doc.text(`${probe.name || `M${i + 1}`}${reading}`, x + 2.2, y - 1.2);
      });
    }

    // The section line of a Simulationsplan, A to B, so the print of the top view says
    // where the side section on the next sheet is cut.
    if (splKey && page.simulationOf) {
      const [a, b] = planSection(page, splKey.speakers).lineMm;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = (b.y - a.y) / len;
      const ny = -(b.x - a.x) / len;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.3);
      doc.setLineDashPattern([4, 1.2, 0.6, 1.2], 0);
      doc.line(a.x, a.y, b.x, b.y);
      doc.setLineDashPattern([], 0);
      doc.setLineWidth(0.6);
      doc.setFont("Inter", "bold");
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      for (const [p, letter] of [[a, "A"], [b, "B"]] as const) {
        doc.line(p.x, p.y, p.x + nx * 4, p.y + ny * 4);
        doc.text(letter, p.x + nx * 7, p.y + ny * 7, { align: "center", baseline: "middle" });
      }
    }

    // Walls at their real thickness — the same conversion the screen uses, so the printed
    // plan measures the way the editor showed it.
    for (const wall of page.walls ?? []) {
      if (wall.hidden || wall.pointsMm.length < 2) continue;
      const [wr, wg, wb] = hexToRgb(WALL_MATERIAL_COLORS[wall.material]);
      doc.setDrawColor(wr, wg, wb);
      doc.setLineWidth(Math.max(0.2, realMmToPaperMm(wall.thicknessMm, page.scaleDenominator)));
      doc.setLineJoin("miter");
      doc.setLineCap("butt");
      const deltas: [number, number][] = [];
      for (let k = 1; k < wall.pointsMm.length; k++) {
        deltas.push([wall.pointsMm[k].x - wall.pointsMm[k - 1].x, wall.pointsMm[k].y - wall.pointsMm[k - 1].y]);
      }
      doc.lines(deltas, wall.pointsMm[0].x, wall.pointsMm[0].y, [1, 1], "S", false);
    }
    drawStructures(doc, page);
    drawCables(doc, page, kabelCtx);
    drawSteigepunkte(doc, page, opts.pages);
    drawRaeume(doc, page);
    doc.setLineJoin("round");
    doc.setLineCap("round");

    // Detection and surveillance areas, over the plan but under the symbols — the same
    // order the screen draws them in, so the print is what was judged on screen.
    const wallStops = coverageWallStops(page, opts.nodes, opts.customTemplates);
    for (const coverage of coveragesHidden(page) ? [] : page.coverages ?? []) {
      if (!isCoverageVisible(coverage, page.groups, page.symbols)) continue;
      const stopWalls = coverage.symbolId ? wallStops.get(coverage.symbolId) : undefined;
      const points = coverageOnSheet(coverage, page, stopWalls);
      if (points.length < 3) continue;
      const [cr2, cg2, cb2] = hexToRgb(coverageColor(coverage, page.groups));
      const alpha = Math.min(1, Math.max(0, coverage.opacity ?? DEFAULT_COVERAGE_OPACITY));
      const outline = coverage.showOutline !== false;
      // jsPDF has no transform stack for filled paths, so the polygon arrives already
      // turned and placed; only the per-segment deltas it wants are computed here.
      const deltas: [number, number][] = [];
      for (let k = 1; k < points.length; k++) {
        deltas.push([points[k].x - points[k - 1].x, points[k].y - points[k - 1].y]);
      }
      doc.setFillColor(cr2, cg2, cb2);
      doc.setDrawColor(cr2, cg2, cb2);
      doc.setLineWidth(0.25);
      // A microphone's area against its reach, as on screen: the part a talker is heard
      // in full, the rest pale, the reach itself a dashed ring.
      const reach = micReachOnSheet(coverage, page);
      const deltasOf = (pts: { x: number; y: number }[]) => pts.slice(1).map((pt, k): [number, number] => [pt.x - pts[k].x, pt.y - pts[k].y]);
      setPdfAlpha(doc, reach ? alpha * 0.35 : alpha);
      doc.lines(deltas, points[0].x, points[0].y, [1, 1], "F", true);
      if (reach && reach.within.length >= 3) {
        setPdfAlpha(doc, alpha);
        doc.lines(deltasOf(reach.within), reach.within[0].x, reach.within[0].y, [1, 1], "F", true);
      }
      setPdfAlpha(doc, 1);
      if (reach && reach.ring.length >= 3) {
        doc.setLineDashPattern([1.2, 0.9], 0);
        doc.lines(deltasOf(reach.ring), reach.ring[0].x, reach.ring[0].y, [1, 1], "S", true);
        doc.setLineDashPattern([], 0);
      }
      // The boundary is the line being documented — where the detector stops — so it is
      // drawn at full strength rather than through the fill's alpha.
      if (outline) doc.lines(deltas, points[0].x, points[0].y, [1, 1], "S", true);

      const onSpeaker = !coverage.ownLabel && coverage.symbolId
        ? opts.speakerLookup?.(page.symbols.find((s) => s.id === coverage.symbolId)?.deviceNodeId ?? "", page.symbols.find((s) => s.id === coverage.symbolId))?.isSpeaker
        : false;
      // A loudspeaker's wedge starts at the symbol that carries the number; no second one.
      const coverageLabel = onSpeaker ? "" : coverageLabelOf(coverage, page.symbols);
      if (coverageLabel) {
        const at = coverageLabelOnSheet(coverage, page, stopWalls);
        doc.setFont("Inter", "bold");
        doc.setFontSize(page.labelSizeMm * 0.85 * MM_TO_PT);
        doc.setTextColor(17, 17, 17);
        doc.text(coverageLabel, at.x, at.y, { baseline: "middle", align: "center" });
      }
    }

    // Projectors and their pictures — the same geometry the screen draws, so the print
    // shows the position that was judged on screen.
    for (const { projection, geometry: g } of visibleProjections(page)) {
      const ok = g.result.issues.length === 0;
      const [pr, pg, pb] = hexToRgb(ok ? PROJECTION_OK_COLOR : PROJECTION_WARN_COLOR);
      const [a, b] = g.pictureMm;
      const [sa, sb] = g.surfaceMm;
      if (planning && g.distanceM > 0) {
        const cone: [number, number][] = [[a.x - g.lensMm.x, a.y - g.lensMm.y], [b.x - a.x, b.y - a.y]];
        doc.setFillColor(pr, pg, pb);
        doc.setDrawColor(pr, pg, pb);
        doc.setLineWidth(0.2);
        setPdfAlpha(doc, 0.1);
        doc.lines(cone, g.lensMm.x, g.lensMm.y, [1, 1], "F", true);
        setPdfAlpha(doc, 1);
        doc.lines(cone, g.lensMm.x, g.lensMm.y, [1, 1], "S", true);
      }
      if (planning && g.inPictureMm) {
        // Where someone stands in the picture. The screen hatches it; a flat tint prints
        // the same message without a pattern jsPDF does not have.
        const [ir, ig, ib] = hexToRgb(PROJECTION_IN_PICTURE_COLOR);
        const z = g.inPictureMm;
        const zone: [number, number][] = [];
        for (let k = 1; k < z.length; k++) zone.push([z[k].x - z[k - 1].x, z[k].y - z[k - 1].y]);
        doc.setFillColor(ir, ig, ib);
        doc.setDrawColor(ir, ig, ib);
        doc.setLineWidth(0.2);
        setPdfAlpha(doc, 0.35);
        doc.lines(zone, z[0].x, z[0].y, [1, 1], "F", true);
        setPdfAlpha(doc, 1);
        doc.lines(zone, z[0].x, z[0].y, [1, 1], "S", true);
      }
      if (planning && g.bandMm) {
        const [okR, okG, okB] = hexToRgb(PROJECTION_OK_COLOR);
        const len = Math.hypot(sb.x - sa.x, sb.y - sa.y) || 1;
        const tx = ((sb.x - sa.x) / len) * 1.5, ty = ((sb.y - sa.y) / len) * 1.5;
        doc.setDrawColor(okR, okG, okB);
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([0.8, 0.8], 0);
        doc.line(g.bandMm[0].x, g.bandMm[0].y, g.bandMm[1].x, g.bandMm[1].y);
        doc.setLineDashPattern([], 0);
        for (const end of g.bandMm) doc.line(end.x - tx, end.y - ty, end.x + tx, end.y + ty);
      }
      if (planning && projection.audience) {
        // The audience area and the area the viewing recommendation covers.
        const v = viewingOnSheet(projection, g.result.picture, page.scaleDenominator);
        const closed = (pts: { x: number; y: number }[]): [number, number][] =>
          pts.slice(1).map((p, k) => [p.x - pts[k].x, p.y - pts[k].y]);
        if (v.recommendedMm) {
          const [rr, rg, rb] = hexToRgb(VIEWING_OK_COLOR);
          doc.setDrawColor(rr, rg, rb);
          doc.setLineWidth(0.15);
          doc.setLineDashPattern([1.6, 0.8, 0.3, 0.8], 0);
          doc.lines(closed(v.recommendedMm), v.recommendedMm[0].x, v.recommendedMm[0].y, [1, 1], "S", true);
          doc.setLineDashPattern([], 0);
        }
        const heat = viewingHeatmap(projection, g.result.picture, page.scaleDenominator);
        const heatPng = heat ? viewingRasterPng(heat) : undefined;
        if (heat && heatPng) {
          // One upright picture over the area's box, transparent outside the area.
          setPdfAlpha(doc, VIEWING_HEATMAP_OPACITY);
          try {
            doc.addImage(heatPng, "PNG", heat.xMm, heat.yMm, heat.wMm, heat.hMm, undefined, "FAST");
          } catch {
            // A heatmap that will not embed is left out rather than taking the plan down.
          }
          setPdfAlpha(doc, 1);
        }
        if (v.audienceMm) {
          const [ar, ag, ab] = hexToRgb(v.result.issues.length === 0 ? VIEWING_OK_COLOR : VIEWING_HINT_COLOR);
          doc.setFillColor(ar, ag, ab);
          doc.setDrawColor(ar, ag, ab);
          doc.setLineWidth(0.25);
          if (!heatPng) {
            setPdfAlpha(doc, 0.06);
            doc.lines(closed(v.audienceMm), v.audienceMm[0].x, v.audienceMm[0].y, [1, 1], "F", true);
          }
          setPdfAlpha(doc, 1);
          doc.lines(closed(v.audienceMm), v.audienceMm[0].x, v.audienceMm[0].y, [1, 1], "S", true);
        }
      }
      // A display is drawn with the symbols, as a bar; only a projector has a surface line.
      if (projection.kind !== "display") {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.5);
        doc.line(sa.x, sa.y, sb.x, sb.y);
        doc.setDrawColor(17, 17, 17);
        doc.setLineWidth(0.8);
        doc.line(a.x, a.y, b.x, b.y);
      }
      const at = projectionCaptionAnchorMm(projection, page.labelSizeMm * 1.6);
      doc.setFont("Inter", "bold");
      doc.setFontSize(page.labelSizeMm * 0.85 * MM_TO_PT);
      if (ok) doc.setTextColor(17, 17, 17); else doc.setTextColor(pr, pg, pb);
      // The embedded font has no double prime; the plain inch mark reads the same.
      doc.text(projectionCaption(projection, g).replace("\u2033", '"'), at.x, at.y, { baseline: "middle", align: at.align === "start" ? "left" : at.align === "end" ? "right" : "center" });

      // The section box, drawn from the same geometry and styles as on screen.
      const box = planning ? sectionBoxMm(projection, g) : null;
      if (box) {
        const style: Record<SectionRole, { stroke: string; w: number; fill?: string; alpha?: number }> = {
          floor: { stroke: "#111111", w: 0.35 },
          ceiling: { stroke: "#64748b", w: 0.25 },
          beam: { stroke: "#0e7490", w: 0.2, fill: "#0e7490", alpha: 0.12 },
          picture: { stroke: "#111111", w: 0.8 },
          projector: { stroke: "#111111", w: 0.2, fill: "#334155", alpha: 1 },
          person: { stroke: "#b45309", w: 0.2, fill: "#f59e0b", alpha: 0.55 },
          "in-picture": { stroke: "#d97706", w: 1 },
        };
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(17, 17, 17);
        doc.setLineWidth(0.2);
        doc.rect(box.x, box.y, box.drawing.widthMm, box.drawing.heightMm, "FD");
        if (box.drawing.image) {
          doc.addImage(box.drawing.image.src, imageFormat(box.drawing.image.src), box.x, box.y, box.drawing.widthMm, box.drawing.heightMm, undefined, "MEDIUM");
          doc.rect(box.x, box.y, box.drawing.widthMm, box.drawing.heightMm, "S");
        }
        doc.setLineCap("butt");
        for (const item of box.drawing.items) {
          const st = style[item.role];
          const pts = item.points.map((pt) => ({ x: box.x + pt.x, y: box.y + pt.y }));
          doc.setDrawColor(...hexToRgb(st.stroke));
          doc.setLineWidth(st.w);
          if (pts.length === 2) {
            doc.line(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
            continue;
          }
          const deltas: [number, number][] = [];
          for (let k = 1; k < pts.length; k++) deltas.push([pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y]);
          if (st.fill) {
            doc.setFillColor(...hexToRgb(st.fill));
            setPdfAlpha(doc, st.alpha ?? 1);
            doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], "F", true);
            setPdfAlpha(doc, 1);
          }
          doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], "S", true);
        }
        doc.setLineCap("round");
        const text = g.section ? inPictureLabel(g.section) : undefined;
        if (text && box.drawing.inPictureLabelMm) {
          doc.setFont("Inter", "bold");
          doc.setFontSize(box.drawing.labelSizeMm * MM_TO_PT);
          doc.setTextColor(180, 83, 9);
          doc.text(text, box.x + box.drawing.inPictureLabelMm.x, box.y + box.drawing.inPictureLabelMm.y, { baseline: "middle", align: "center" });
        }
      }
    }

    // Content border
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.12);
    doc.rect(PAGE_MARGIN_MM, PAGE_MARGIN_MM, pageW - 2 * PAGE_MARGIN_MM, pageH - 2 * PAGE_MARGIN_MM);

    // Symbols. Turned pictures are rasterized once per picture + angle, not per symbol —
    // a plan with fifty rotated speakers would otherwise redraw the same canvas fifty times.
    const groupById = new Map(page.groups.map((g) => [g.id, g]));
    // A library symbol is an SVG on screen and has to become pixels for jsPDF — once per
    // picture (zeichenSchluessel), whatever it costs, because the same symbol repeats all
    // over the sheet. A symbol may carry its own picture, so the layer's is one of several.
    const zeichenBilder = new Map<string, string>();
    const rastern = async (roh: ZeichenStil, groupId: string) => {
      const stil = normiert(roh);
      const key = zeichenSchluessel(stil, groupId);
      if (!key || stil.symbolImageSrc || !stil.symbolLibraryId || zeichenBilder.has(key)) return;
      try {
        const plain = symbolLibraryUrl(stil.symbolLibraryId);
        // Recoloured first, then rasterized — the print gets what the screen shows.
        const src = stil.tintSymbol ? await tintSymbol(plain, stil.color) : plain;
        zeichenBilder.set(key, await rasterizeLibrarySymbol(src, 512, stil.symbolFill));
      } catch {
        // Library not installed on this build: the symbol falls back to its drawn shape.
      }
    };
    for (const group of page.groups) if (isGroupVisible(group)) await rastern(group, group.id);
    for (const symbol of page.symbols) {
      const group = groupById.get(symbol.groupId);
      if (group && isGroupVisible(group)) await rastern(zeichenVon(symbol, group), group.id);
    }
    const symbolPicture = (stil: ZeichenStil, groupId: string): string | undefined => {
      if (stil.symbolImageSrc) return stil.symbolImageSrc;
      const key = zeichenSchluessel(stil, groupId);
      return key ? zeichenBilder.get(key) : undefined;
    };
    // The legend draws each row's picture — a layer's own, or one of the symbols in it —
    // by row key. Every picture a symbol carries was rasterized above.
    const librarySymbols = new Map<string, string>();
    for (const row of buildLegendRows(page)) {
      const pic = row.symbolImageSrc ? undefined : symbolPicture(row, row.groupId);
      if (pic) librarySymbols.set(legendRowKey(row), pic);
    }
    const turnedSymbolImages = new Map<string, string>();
    for (const symbol of page.symbols) {
      const group = groupById.get(symbol.groupId);
      if (!group || !isGroupVisible(group)) continue;
      const rot = ((((symbol.rotationDeg ?? 0) % 360) + 360) % 360);
      const stil = zeichenVon(symbol, group);
      const base = symbolPicture(stil, group.id);
      if (!base || !rot) continue;
      const key = `${zeichenSchluessel(stil, group.id)}|${rot}`;
      if (turnedSymbolImages.has(key)) continue;
      try {
        turnedSymbolImages.set(key, await rotatedImageDataUrl(base, rot));
      } catch {
        // A picture that will not rotate is drawn unturned rather than dropped.
      }
    }
    const panelVon = new Map<string, { label: string; ports: string[] }>();
    for (const n of opts.nodes) if (n.type === "device") panelVon.set(n.id, { label: (n.data as DeviceData).label, ports: panelReihe(n.data as DeviceData) });
    const circuits = opts.pages.some((p) => p.type === "verteiler")
      ? { index: stromkreisIndex(opts.pages), farben: stromkreisFarben(opts.pages) }
      : null;
    for (const symbol of page.symbols) {
      const group = groupById.get(symbol.groupId);
      // A switched-off layer prints nothing — that is the point of switching it off.
      if (!group || !isGroupVisible(group)) continue;
      const rot = symbol.rotationDeg ?? 0;
      const display = displayOnSymbol(page, symbol);
      const deviceData = symbol.deviceNodeId ? (opts.nodes.find((n) => n.id === symbol.deviceNodeId)?.data as DeviceData | undefined) : undefined;
      const footprint = display ? null : symbolFootprintMm(group, deviceData, page.scaleDenominator);
      if (display) {
        // A display with a size: a bar of its true width instead of the pictogram.
        const bar = displayBarMm(display, page.scaleDenominator);
        const [dr, dg, db] = hexToRgb(group.color);
        doc.setFillColor(dr, dg, db);
        doc.setDrawColor(17, 17, 17);
        doc.setLineWidth(0.15);
        doc.lines(bar.slice(1).map((p, k) => [p.x - bar[k].x, p.y - bar[k].y] as [number, number]), bar[0].x, bar[0].y, [1, 1], "FD", true);
      } else if (footprint) {
        // True size: the device's own outline in plan, turned with the symbol.
        const ring = symbolFootprintOutlineMm(footprint, symbol.positionMm, rot);
        const [fr, fg, fb] = hexToRgb(group.color);
        const [or, og, ob] = hexToRgb(group.outlineColor || "#111111");
        const view = group.symbolView;
        if (view) {
          // The maker's drawing in the layer colour, as on screen — no filled box around it.
          const [vr, vg, vb] = hexToRgb(symbolViewStroke(group.color));
          doc.setDrawColor(vr, vg, vb);
          doc.setLineWidth(0.12);
          for (const flat of symbolViewLinesMm(view, footprint, symbol.positionMm, rot)) {
            if (flat.length < 4) continue;
            const steps: [number, number][] = [];
            for (let k = 2; k + 1 < flat.length; k += 2) steps.push([flat[k] - flat[k - 2], flat[k + 1] - flat[k - 1]]);
            doc.lines(steps, flat[0], flat[1], [1, 1], "S", false);
          }
        } else {
          doc.setFillColor(fr, fg, fb);
          doc.setDrawColor(or, og, ob);
          doc.setLineWidth(0.15);
          doc.lines(ring.slice(1).map((p, k) => [p.x - ring[k].x, p.y - ring[k].y] as [number, number]), ring[0].x, ring[0].y, [1, 1], "FD", true);
        }
      } else {
        const stil = zeichenVon(symbol, group);
        drawSymbol(
          doc,
          stil,
          symbol.positionMm.x,
          symbol.positionMm.y,
          page.symbolSizeMm,
          rot,
          pictureForSymbol(zeichenSchluessel(stil, group.id), rot, symbolPicture(stil, group.id), turnedSymbolImages),
        );
      }

      const anchor = symbolLabelAnchor(symbol, page.symbolSizeMm);
      doc.setFont("Inter", "bold");
      doc.setFontSize(page.labelSizeMm * MM_TO_PT);
      doc.setTextColor(17, 17, 17);
      // Alignment is applied by hand along the (possibly rotated) baseline so start /
      // middle / end land on the anchor exactly as on screen; jsPDF's angle is
      // counter-clockwise, ours clockwise.
      const rotDeg = symbol.labelRotationDeg ?? 0;
      const rad = (rotDeg * Math.PI) / 180;
      const w = doc.getTextWidth(symbol.label);
      const shift = symbol.labelAlign === "end" ? -w : symbol.labelAlign === "middle" ? -w / 2 : 0;
      doc.text(symbol.label, anchor.x + shift * Math.cos(rad), anchor.y + shift * Math.sin(rad), { baseline: "middle", angle: -rotDeg });

      // Its circuit, as on screen: a ring when the plan is coloured by circuit, and the
      // breaker's Kennzeichen under the symbol.
      if (symbol.daten?.ports.length) {
        // The outlet's numbers on its patch panel; the length warning is for the screen only.
        const size = page.labelSizeMm * STROMKREIS_SCHILD_FAKTOR;
        const tiefer = symbol.stromkreis && circuits && !page.hideStromkreise ? size * 1.15 : 0;
        doc.setFont("Inter", "normal");
        doc.setFontSize(size * MM_TO_PT);
        doc.setTextColor(17, 17, 17);
        doc.text(dosenSchild(symbol.daten.ports, (id) => panelVon.get(id)), symbol.positionMm.x, symbol.positionMm.y + page.symbolSizeMm / 2 + 0.4 + tiefer, { baseline: "top", align: "center" });
      }
      if (circuits) {
        const key = symbol.stromkreis ? stromkreisKey(symbol.stromkreis) : "";
        const kreis = key ? circuits.index.get(key) : undefined;
        if (page.stromkreisFarben) {
          const [r, g, b] = hexToRgb(kreis ? (circuits.farben.get(key) ?? OHNE_STROMKREIS_FARBE) : OHNE_STROMKREIS_FARBE);
          doc.setDrawColor(r, g, b);
          doc.setLineWidth(0.4);
          if (!kreis) doc.setLineDashPattern([0.8, 0.6], 0);
          doc.circle(symbol.positionMm.x, symbol.positionMm.y, page.symbolSizeMm / 2 + 1, "S");
          doc.setLineDashPattern([], 0);
        }
        if (!page.hideStromkreise && symbol.stromkreis) {
          doc.setFont("Inter", "normal");
          doc.setFontSize(page.labelSizeMm * STROMKREIS_SCHILD_FAKTOR * MM_TO_PT);
          if (kreis) doc.setTextColor(17, 17, 17);
          else doc.setTextColor(185, 28, 28);
          doc.text(kreis ? kreis.kennzeichen : "?", symbol.positionMm.x, symbol.positionMm.y + page.symbolSizeMm / 2 + (page.stromkreisFarben ? 1.6 : 0.4), { baseline: "top", align: "center" });
        }
      }
    }

    // Notes sit above symbols, below the legend and drawing block.
    drawNotes(doc, page.notes);
    drawDimensions(doc, page);

    // Legend
    const rows = buildLegendRows(page);
    const notes = (page.legend.notes ?? []).filter((n) => n.trim().length > 0);
    const lineRows = legendShowsLines(page) && opts.edges && opts.loadSpecLookup
      ? buildLegendLineRows(computeLineLoads(page, opts.nodes, opts.edges, opts.loadSpecLookup))
      : [];
    const structureRows = buildLegendStructureRows(page);
    const kabelRows = kabelLegendeZeilen(page, kabelCtx, t);
    if (page.legend.visible && (rows.length > 0 || structureRows.length > 0 || kabelRows.length > 0 || notes.length > 0 || lineRows.length > 0 || legendColorKeys(page, undefined, splKey).length > 0)) {
      // Uploaded images are data URLs already; remote references are fetched now so the
      // legend prints the same picture the screen shows — when the host allows it.
      const images = new Map<string, string>();
      if (page.legend.showImages) {
        await Promise.all(rows.map(async (row) => {
          const src = legendRowImage(row);
          if (!src) return;
          const data = await fetchImageAsDataUrl(src);
          if (data) images.set(row.groupId, data);
        }));
      }
      drawLegend(doc, page, rows, notes, images, opts.companyProfile, lineRows, librarySymbols, structureRows, splKey, kabelRows);
    }

    if (page.drawingBlock.visible) {
      drawDrawingBlock(doc, page, opts.titleBlock ?? EMPTY_TITLE_BLOCK, opts.schematicName, opts.companyProfile);
    }

    if (page.showTitleBlock && opts.titleBlock) {
      await drawTitleBlockMm(doc, pageW, pageH, opts.titleBlock, i + 1, planPages.length);
    }

    // A Simulationsplan prints both its views: the top view above, the side section on a
    // sheet of its own behind it.
    if (splKey && page.simulationOf) {
      doc.addPage([pageW, pageH], page.orientation);
      drawSectionSheet(doc, page, splKey);
      if (page.drawingBlock.visible) {
        drawDrawingBlock(doc, page, opts.titleBlock ?? EMPTY_TITLE_BLOCK, opts.schematicName, opts.companyProfile);
      }
      // …and what the pictures are made of: assumptions, figures, loudspeakers.
      const lookup = opts.speakerLookup!;
      const nameOf = (symbol: FloorplanPage["symbols"][number]): string => {
        const node = symbol.deviceNodeId ? opts.nodes.find((n) => n.id === symbol.deviceNodeId) : undefined;
        const data = node && node.type === "device" ? (node.data as DeviceData) : undefined;
        const group = page.groups.find((g) => g.id === symbol.groupId);
        const template =
          (data?.templateId ? getTemplateById(data.templateId, opts.customTemplates ?? []) : undefined) ??
          (group?.templateId ? getTemplateById(group.templateId, opts.customTemplates ?? []) : undefined);
        const maker = data?.manufacturer ?? template?.manufacturer;
        const model = data?.modelNumber ?? data?.model ?? template?.modelNumber;
        return [maker, model].filter((v) => v && v.trim()).join(" ").trim() || data?.label || template?.label || group?.label || "";
      };
      doc.addPage([pageW, pageH], page.orientation);
      drawReportSheet(doc, page, buildSimulationReport(page, splKey, lookup, nameOf), [pageW, pageH]);
    }
  }

  // One plan is named by what its drawing block calls it; several share a file.
  const only = planPages.length === 1 ? planPages[0] : undefined;
  const planTitle = only
    ? resolveFloorplanTokens(only.drawingBlock.title, {
        titleBlock: opts.titleBlock ?? EMPTY_TITLE_BLOCK, page: only, projectName: opts.schematicName, company: opts.companyProfile,
      }).trim() || only.label
    : "";
  const what = planTitle || t("Floorplans");
  savePdf(doc, exportFileName(what, "pdf", opts.schematicName));
}

/**
 * The report sheet of a Simulationsplan: the assumptions as two columns of "what: value",
 * then one table after the other. A table that does not fit goes on with its heading on a
 * further sheet of the same size.
 */
function drawReportSheet(doc: jsPDF, page: FloorplanPage, report: SimulationReport, size: [number, number]): void {
  const area = drawingAreaMm(page);
  const ink: [number, number, number] = [15, 23, 42];
  const muted: [number, number, number] = [100, 116, 139];
  // Set for A4 and grown with the sheet: on A1 the report is read from as far away as the
  // plan beside it.
  const k = Math.min(3, Math.max(1, area.w / 277));
  const pt = (size: number) => doc.setFontSize(size * k);
  const left = area.x + 6 * k;
  const width = area.w - 12 * k;
  const bottom = area.y + area.h - 8 * k;
  const ROW = 4.4 * k;
  let y = area.y + 12 * k;

  const heading = (again = false) => {
    doc.setFont("Inter", "bold");
    pt(13);
    doc.setTextColor(...ink);
    doc.text(`${page.label} — ${t("Report")}${again ? ` (${t("continued")})` : ""}`, left, y);
    y += 9 * k;
  };
  const nextSheet = () => {
    doc.addPage(size, page.orientation);
    y = area.y + 12 * k;
    heading(true);
  };
  heading();

  // Assumptions.
  pt(8);
  const labelW = Math.max(...report.settings.map(([what]) => { doc.setFont("Inter", "bold"); return doc.getTextWidth(what); })) + 4 * k;
  for (const [what, value] of report.settings) {
    if (y > bottom) nextSheet();
    doc.setFont("Inter", "bold");
    pt(8);
    doc.setTextColor(...muted);
    doc.text(what, left, y);
    doc.setFont("Inter", "normal");
    doc.setTextColor(...ink);
    doc.text(doc.splitTextToSize(value, width - labelW)[0] ?? "", left + labelW, y);
    y += ROW;
  }

  for (const table of report.tables) {
    // Column widths from what stands in them, squeezed evenly if that is too wide.
    doc.setFont("Inter", "bold");
    pt(8);
    const natural = table.head.map((h, c) => {
      let w = doc.getTextWidth(h);
      doc.setFont("Inter", "normal");
      for (const row of table.rows) w = Math.max(w, doc.getTextWidth(row[c] ?? ""));
      doc.setFont("Inter", "bold");
      return w + 5 * k;
    });
    const total = natural.reduce((a, b) => a + b, 0);
    const widths = total > width ? natural.map((w) => (w * width) / total) : natural;
    const x = widths.map((_, c) => left + widths.slice(0, c).reduce((a, b) => a + b, 0));
    const cell = (text: string, c: number, bold: boolean) => {
      doc.setFont("Inter", bold ? "bold" : "normal");
      const fitted = doc.splitTextToSize(text, widths[c] - 2 * k)[0] ?? "";
      if (table.numeric.includes(c)) doc.text(fitted, x[c] + widths[c] - 2.5 * k, y, { align: "right" });
      else doc.text(fitted, x[c], y);
    };
    const head = () => {
      doc.setFont("Inter", "bold");
      pt(9.5);
      doc.setTextColor(...ink);
      doc.text(table.title, left, y);
      y += ROW + 0.8 * k;
      pt(8);
      doc.setTextColor(...muted);
      table.head.forEach((h, c) => cell(h, c, true));
      doc.setDrawColor(...muted);
      doc.setLineWidth(0.2 * k);
      doc.line(left, y + 1.3 * k, left + Math.min(width, total), y + 1.3 * k);
      y += ROW + 0.6 * k;
      doc.setTextColor(...ink);
    };
    y += 5 * k;
    if (y + 3 * ROW > bottom) nextSheet();
    head();
    for (const row of table.rows) {
      if (y > bottom) { nextSheet(); head(); }
      pt(8);
      row.forEach((text, c) => cell(text, c, false));
      y += ROW;
    }
  }

  doc.setFont("Inter", "normal");
  pt(6.5);
  doc.setTextColor(...muted);
  if (y + 6 * k > bottom) nextSheet();
  doc.text(t("Computed from the manufacturers' loudspeaker data; a planning aid, not a measurement."), left, y + 6 * k);
}

/**
 * The side section of a Simulationsplan on a sheet of its own: the level in the vertical
 * plane through A–B, drawn to scale — a metre along the line as long as a metre of height
 * — with floor, ceiling, listening plane, the walls the line crosses, the loudspeakers at
 * their height with their axis, and the colour key the top view carries in its legend.
 */
function drawSectionSheet(doc: jsPDF, page: FloorplanPage, splKey: PlanSplKey): void {
  const area = drawingAreaMm(page);
  const { lineMm, heightM } = planSection(page, splKey.speakers);
  const lengthM = Math.hypot(lineMm[1].x - lineMm[0].x, lineMm[1].y - lineMm[0].y) * page.scaleDenominator / 1000;
  if (!(lengthM > 0) || !(heightM > 0)) return;
  // Room for the heading above, the scale below, the key and the drawing block at the foot.
  const left = area.x + 22;
  const top = area.y + 26;
  const availW = area.w - 44;
  const availH = area.h * 0.5;
  const mmPerM = Math.min(availW / lengthM, availH / heightM);
  const w = lengthM * mmPerM;
  const h = heightM * mmPerM;
  const X = (alongM: number) => left + alongM * mmPerM;
  const Y = (upM: number) => top + (heightM - upM) * mmPerM;
  const ink: [number, number, number] = [15, 23, 42];

  doc.setFont("Inter", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...ink);
  doc.text(`${page.label} — ${t("Side section")} A–B`, area.x + 6, area.y + 12);
  doc.setFont("Inter", "normal");
  doc.setFontSize(8);
  doc.text(
    `${legendColorKeys(page, undefined, splKey).find((k) => k.id === "spl")?.title ?? ""} · 1:${Math.round(1000 / mmPerM)}`,
    area.x + 6, area.y + 18,
  );

  const section = computeSplSection(splKey.speakers, lineMm, splKey.cfg.quantity, {
    scaleDenominator: page.scaleDenominator,
    heightM,
    walls: page.walls ?? [],
    pitchM: Math.max(0.02, lengthM / 800),
    ...splKey.model,
  });
  const png = splPng(section, splKey.topDb);
  if (png) {
    setPdfAlpha(doc, 0.85);
    try {
      doc.addImage(png, "PNG", left, top, w, h, undefined, "FAST");
    } catch {
      // A section that will not embed still prints its room and its loudspeakers.
    }
    setPdfAlpha(doc, 1);
  }

  // The room.
  doc.setDrawColor(...ink);
  doc.setLineWidth(0.25);
  doc.rect(left, top, w, h, "S");
  doc.setLineWidth(0.8);
  doc.line(left, Y(0), left + w, Y(0));
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(1);
  for (const d of sectionWallCrossings(lineMm, page.walls, page.scaleDenominator)) doc.line(X(d), Y(0), X(d), Y(heightM));
  // The listening plane.
  doc.setDrawColor(...ink);
  doc.setLineWidth(0.25);
  doc.setLineDashPattern([2, 1.4], 0);
  const slopes = splKey.model.slopes;
  if (slopes?.length) {
    // Across a listening area with a rising floor the plane rises with it.
    const earAt = (i: number): [number, number] => {
      const f = i / 200;
      const rise = floorRiseM(slopes, lineMm[0].x + (lineMm[1].x - lineMm[0].x) * f, lineMm[0].y + (lineMm[1].y - lineMm[0].y) * f);
      return [X(lengthM * f), Y(Math.min(heightM, splKey.cfg.earHeightM + rise))];
    };
    const deltas: [number, number][] = [];
    for (let i = 1; i <= 200; i++) {
      const a = earAt(i - 1);
      const b = earAt(i);
      deltas.push([b[0] - a[0], b[1] - a[1]]);
    }
    const start = earAt(0);
    doc.lines(deltas, start[0], start[1], [1, 1], "S", false);
  } else {
    doc.line(left, Y(splKey.cfg.earHeightM), left + w, Y(splKey.cfg.earHeightM));
  }
  doc.setLineDashPattern([], 0);
  doc.setFontSize(7);
  doc.text(`${t("Listening height")} ${splKey.cfg.earHeightM.toFixed(2)} m`, left + w - 1, Y(splKey.cfg.earHeightM) - 1.2, { align: "right" });

  // Scales in metres.
  const tick = lengthM > 40 ? 5 : lengthM > 16 ? 2 : 1;
  doc.setLineWidth(0.2);
  for (let d = 0; d <= lengthM + 1e-6; d += tick) {
    doc.line(X(d), Y(0), X(d), Y(0) + 1.5);
    doc.text(String(d), X(d), Y(0) + 4.5, { align: "center" });
  }
  for (let z = 0; z <= heightM + 1e-6; z += 1) {
    doc.line(left - 1.5, Y(z), left, Y(z));
    doc.text(String(z), left - 2.5, Y(z) + 1, { align: "right" });
  }
  doc.text(t("along the section line, m"), left + w / 2, Y(0) + 9, { align: "center" });
  doc.setFont("Inter", "bold");
  doc.setFontSize(9);
  doc.text("A", left, top - 2);
  doc.text("B", left + w, top - 2, { align: "right" });

  // The loudspeakers, pale when they hang beside the plane of the cut.
  const placed = sectionSpeakers(splKey.speakers, lineMm, page.scaleDenominator);
  doc.setFont("Inter", "normal");
  doc.setFontSize(7);
  placed.forEach((sp) => {
    const beside = Math.abs(sp.besideM) > SECTION_IN_PLANE_M;
    if (beside) setPdfAlpha(doc, 0.4);
    const cx = X(sp.alongM);
    const cy = Y(sp.heightM);
    doc.setDrawColor(...ink);
    doc.setLineWidth(0.45);
    doc.line(cx, cy, cx + sp.axis.along * 1.2 * mmPerM, cy - sp.axis.up * 1.2 * mmPerM);
    doc.setFillColor(220, 38, 38);
    doc.rect(cx - 1.4, cy - 1.4, 2.8, 2.8, "F");
    const label = page.symbols.find((s) => s.id === sp.id)?.label ?? "";
    doc.setTextColor(...ink);
    doc.text(`${label} · ${sp.heightM.toFixed(2)} m`, cx + 2.2, cy - 2);
    if (beside) setPdfAlpha(doc, 1);
  });

  // The colour key, under the section.
  let ky = Y(0) + 18;
  doc.setFont("Inter", "bold");
  doc.setFontSize(7);
  doc.text(legendColorKeys(page, undefined, splKey).find((k) => k.id === "spl")?.title ?? "", left, ky);
  doc.setFont("Inter", "normal");
  ky += 3;
  for (const step of splKey.steps) {
    const [r, g, b] = hexToRgb(step.color);
    doc.setFillColor(r, g, b);
    doc.rect(left, ky, 9, 2.6, "F");
    doc.text(step.label, left + 11, ky + 2.1);
    ky += 3.8;
  }
}

/** Beams and trusses, from the same geometry the sheet draws: a beam's edges dashed, a
 *  truss's chords with its lacing, each labelled with type, length and underside height. */
/** A polyline as one stroked path. */
function strokeRun(doc: jsPDF, pts: readonly { x: number; y: number }[]): void {
  const deltas: [number, number][] = [];
  for (let k = 1; k < pts.length; k++) deltas.push([pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y]);
  doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], "S", false);
}

/** A double line: a wide stroke in the colour with a lighter core. */
function strokeDouble(doc: jsPDF, pts: readonly { x: number; y: number }[], color: string, coreMm: number, edgeMm: number, core: [number, number, number] = [255, 255, 255]): void {
  const [r, g, b] = hexToRgb(color);
  doc.setLineDashPattern([], 0);
  doc.setLineCap("butt");
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(coreMm + 2 * edgeMm);
  strokeRun(doc, pts);
  doc.setDrawColor(...core);
  doc.setLineWidth(coreMm);
  strokeRun(doc, pts);
}

function strokeCable(doc: jsPDF, pts: readonly { x: number; y: number }[], verlegung: KabelVerlegung, color: string): void {
  const s = KABEL_STRICH[verlegung];
  if (s.doppeltMm) { strokeDouble(doc, pts, color, s.doppeltMm, KABEL_STRICH_MM * 0.6); return; }
  const [r, g, b] = hexToRgb(color);
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(KABEL_STRICH_MM);
  doc.setLineCap(verlegung === "boden" ? "round" : "butt");
  doc.setLineDashPattern(s.dashMm ? [...s.dashMm] : [], 0);
  strokeRun(doc, pts);
  doc.setLineDashPattern([], 0);
}

const TRASSE_PDF_MM: Record<"kanal" | "buehne", number> = { kanal: 1.6, buehne: 3 };

function strokeTrasse(doc: jsPDF, pts: readonly { x: number; y: number }[], art: "kanal" | "buehne"): void {
  strokeDouble(doc, pts, TRASSE_FARBE, TRASSE_PDF_MM[art], 0.25, art === "buehne" ? [226, 232, 240] : [248, 250, 252]);
}

/** Cables with the ducts and trays they run along — the same lines the sheet shows. */
/** Rooms, when the plan asks for them in the PDF: thin outline and the name. Offers are left out. */
function drawRaeume(doc: jsPDF, page: FloorplanPage): void {
  if (!page.roomsInPdf || page.hideRooms) return;
  doc.setFont("Inter", "normal");
  doc.setFontSize(Math.max(1.8, page.labelSizeMm * 0.7) * MM_TO_PT);
  doc.setLineDashPattern([], 0);
  doc.setLineWidth(0.25);
  doc.setDrawColor(3, 105, 161);
  doc.setTextColor(3, 105, 161);
  for (const r of page.rooms ?? []) {
    if (r.vorschlag) continue;
    const ring = r.umrissMm;
    if (ring && ring.length >= 3) {
      const deltas = ring.slice(1).map((p, i) => [p.x - ring[i].x, p.y - ring[i].y]);
      doc.lines(deltas, ring[0].x, ring[0].y, [1, 1], "S", true);
    }
    const titel = [r.nummer, r.name].filter(Boolean).join(" ");
    if (titel) doc.text(titel, r.ortMm.x, r.ortMm.y, { align: "center", baseline: "middle" });
  }
}

/** Riser points: a circle with an arrow up, down or both, and the name next to it. */
function drawSteigepunkte(doc: jsPDF, page: FloorplanPage, pages: SchematicPage[]): void {
  const punkte = page.steigepunkte ?? [];
  if (punkte.length === 0 || page.hideCables) return;
  const alle = new Map(alleSteigepunkte(pages).map((s) => [s.id, s]));
  const r = STEIGEPUNKT_RADIUS_MM;
  doc.setFont("Inter", "normal");
  doc.setFontSize(Math.max(1.8, page.labelSizeMm * 0.7) * MM_TO_PT);
  doc.setLineDashPattern([], 0);
  for (const s of punkte) {
    const andere = (alle.get(s.id)?.orte ?? []).filter((o) => o.plan.id !== page.id).map((o) => o.plan.geschoss);
    const hoch = andere.some((g) => g !== undefined && page.geschoss !== undefined && g > page.geschoss);
    const runter = andere.some((g) => g !== undefined && page.geschoss !== undefined && g < page.geschoss);
    const { x, y } = s.positionMm;
    doc.setDrawColor(15, 23, 42);
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(0.35);
    doc.circle(x, y, r, "FD");
    doc.setFillColor(15, 23, 42);
    const h = r * 0.6;
    if (hoch || runter) doc.line(x, y - (hoch ? h * 0.4 : h), x, y + (runter ? h * 0.4 : h));
    if (hoch) doc.triangle(x, y - h, x - h * 0.45, y - h * 0.35, x + h * 0.45, y - h * 0.35, "F");
    if (runter) doc.triangle(x, y + h, x - h * 0.45, y + h * 0.35, x + h * 0.45, y + h * 0.35, "F");
    if (!hoch && !runter) doc.circle(x, y, r * 0.25, "F");
    doc.setTextColor(15, 23, 42);
    doc.text(s.name, x + r + 0.6, y, { baseline: "middle" });
  }
}

function drawCables(doc: jsPDF, page: FloorplanPage, ctx: KabelKontext): void {
  if (!kabelSichtbar(page)) return;
  doc.setLineJoin("round");
  doc.setFont("Inter", "normal");
  const sizeMm = Math.max(1.8, page.labelSizeMm * 0.6);
  const caption = (pts: readonly { x: number; y: number }[], text: string, color: string, offsetMm: number) => {
    const platz = text ? beschriftungsPlatz(pts) : null;
    if (!platz) return;
    const [r, g, b] = hexToRgb(color);
    doc.setTextColor(r, g, b);
    doc.setFontSize(sizeMm * MM_TO_PT);
    const w = doc.getTextWidth(text);
    const rad = (platz.angleDeg * Math.PI) / 180;
    // Along the run, lifted off it to the side the text reads from.
    // A negative offset puts it on the other side, the text's height further out.
    const off = offsetMm >= 0 ? offsetMm : offsetMm - sizeMm * 0.75;
    const bx = platz.at.x + off * Math.sin(rad) - (w / 2) * Math.cos(rad);
    const by = platz.at.y - off * Math.cos(rad) - (w / 2) * Math.sin(rad);
    doc.text(text, bx, by, { angle: -platz.angleDeg });
  };
  doc.setLineCap("butt");
  for (const tr of page.trassen ?? []) {
    if (tr.punkteMm.length < 2) continue;
    strokeTrasse(doc, tr.punkteMm, tr.art);
    caption(tr.punkteMm, trasseBeschriftung(tr, page, t(tr.art === "kanal" ? "Duct" : "Cable tray"), t("cables")), TRASSE_FARBE, -(TRASSE_PDF_MM[tr.art] / 2 + 0.8));
  }
  const zeilen = new Map(kabelZeilen(page, ctx).map((z) => [z.id, z]));
  for (const c of page.cables ?? []) {
    const z = zeilen.get(c.id);
    if (!z) continue;
    const pts = kabelPunkte(c, page);
    const color = z.tot ? "#dc2626" : z.farbe;
    strokeCable(doc, pts, c.verlegung, color);
    caption(pts, kabelBeschriftung(z), color, 0.7 + (KABEL_STRICH[c.verlegung].doppeltMm ?? 0) / 2);
  }
  doc.setLineCap("round");
  doc.setTextColor(0, 0, 0);
}

function drawStructures(doc: jsPDF, page: FloorplanPage): void {
  const list = (page.structures ?? []).filter((s) => s.pointsMm.length >= 2 && isStructureVisible(s, page.groups));
  if (list.length === 0) return;
  doc.setLineJoin("miter");
  doc.setLineCap("butt");
  doc.setFont("Inter", "normal");
  for (const st of list) {
    const geo = structureGeometry(st, page.scaleDenominator);
    const style = structureStyle(st);
    const [r, g, b] = hexToRgb(style.color);
    if (style.fill) {
      const [fr, fg, fb] = hexToRgb(style.fill.color);
      doc.setFillColor(fr, fg, fb);
      setPdfAlpha(doc, style.fill.opacity);
      const o = geo.outline;
      const deltas: [number, number][] = [];
      for (let k = 1; k < o.length; k++) deltas.push([o[k].x - o[k - 1].x, o[k].y - o[k - 1].y]);
      doc.lines(deltas, o[0].x, o[0].y, [1, 1], "F", true);
      setPdfAlpha(doc, 1);
    }
    doc.setDrawColor(r, g, b);
    doc.setLineDashPattern(geo.dashed ? [...STRUCTURE_DASH_MM] : [], 0);
    doc.setLineWidth(style.edgeMm);
    for (const edge of geo.edges) {
      for (let k = 1; k < edge.length; k++) doc.line(edge[k - 1].x, edge[k - 1].y, edge[k].x, edge[k].y);
    }
    for (const [a, c] of geo.caps) doc.line(a.x, a.y, c.x, c.y);
    doc.setLineWidth(style.lacingMm);
    for (const [a, c] of geo.lacing) doc.line(a.x, a.y, c.x, c.y);
    doc.setLineDashPattern([], 0);
    if (!style.caption.show) continue;
    const text = structureCaption(st, page.scaleDenominator, t(st.kind === "truss" ? "Truss" : "Beam"));
    if (!text) continue;
    // Centred by hand along the turned baseline; jsPDF's angle is counter-clockwise.
    doc.setTextColor(r, g, b);
    doc.setFontSize(style.caption.sizeMm * MM_TO_PT);
    const w = doc.getTextWidth(text);
    const rad = (geo.caption.angleDeg * Math.PI) / 180;
    doc.text(text, geo.caption.at.x - (w / 2) * Math.cos(rad), geo.caption.at.y - (w / 2) * Math.sin(rad), { angle: -geo.caption.angleDeg });
  }
  doc.setTextColor(0, 0, 0);
}

