/**
 * Loading the architect's drawing that a floorplan page is built on.
 *
 * Both PDFs and images end up as one rasterized data URL: the sheet only ever needs
 * pixels, jsPDF can embed them directly, and the schematic file stays self-contained
 * instead of pointing at a file the user will eventually move. PDF rendering pulls in
 * pdfjs lazily so the main bundle is untouched for everyone who never opens a plan.
 */

import { fillCanvasInsideOutline } from "./symbolFill";
import { PT_TO_MM, rotatedSquareFactor } from "./floorplan";
import type { DxfUnit, PdfLayerChoice } from "./types";
import type { DxfRasterized } from "./dxfImport";
import { t } from "./i18n";
import { detectScalesInText } from "./pdfWalls";

/** What the file picker accepts. DWG is deliberately absent — see importUnderlayFile. */
export const UNDERLAY_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/svg+xml,.pdf,.png,.jpg,.jpeg,.webp,.svg,.dxf";

/** Long-edge cap for a rasterized *image* underlay. Images carry no physical size, so a
 *  pixel cap is all there is to go on. PDFs are measured in dpi instead — see below. */
export const DEFAULT_MAX_LONG_EDGE_PX = 2400;

/** Rasterizing resolution for a PDF underlay, in dots per inch of the real sheet.
 *
 *  A pixel cap is the wrong measure for a plan: 2400 px is 203 dpi on A4 but only 72 dpi on
 *  A1, so exactly the large drawings that carry the most detail came out the coarsest. A dpi
 *  target treats every sheet size alike. 150 dpi is the usual plotting resolution and keeps
 *  room labels and dimension text readable when zoomed; line art compresses so well as PNG
 *  that an A1 sheet still lands well under a megabyte. */
export const DEFAULT_UNDERLAY_DPI = 150;
export const UNDERLAY_DPI_CHOICES = [100, 150, 200, 300, 400, 500] as const;

/** Hard ceiling on the rasterized long edge: what a browser will still allocate. Measured in
 *  Chromium, 16384 x 16384 is fine and a little over 268 megapixels is not, so the area is
 *  capped as well. What this means in dpi depends on the sheet: about 495 dpi on A1, 350 on
 *  A0, far more on A3 — which is why the toolbar reports the resolution actually achieved. */
export const MAX_RASTER_LONG_EDGE_PX = 16384;
export const MAX_RASTER_PIXELS = 260_000_000;

/** Warn above this — localStorage autosave is a ~5 MB budget for the whole project. */
export const UNDERLAY_SIZE_WARN_BYTES = 3_000_000;

export interface ImportedUnderlay {
  src: string;
  kind: "pdf" | "image" | "dxf";
  naturalWidthPx: number;
  naturalHeightPx: number;
  sourceName: string;
  /** 1-based, for PDFs. */
  pageNumber?: number;
  pageCount?: number;
  /** Physical size of the source, when it has one (PDF page boxes do). */
  naturalSizeMm?: { w: number; h: number };
  /** Approximate byte size of the data URL, so callers can warn about autosave. */
  approxBytes: number;
  /** The source PDF's layers and whether each was drawn. Undefined for images and for
   *  PDFs that carry no layers. */
  layers?: PdfLayerChoice[];
  /** Resolution the PDF was rasterized at, in dpi of the real sheet. */
  dpi?: number;
  /** The scales the PDF page states in its text ("M 1:100"), each once. Empty when it
   *  states none, or carries no text at all (a scan, lettering turned into curves). */
  statedScales?: number[];
  /** Real-world mm per pixel, when the source says so itself — a DXF does. Set means the
   *  underlay can go on the sheet already calibrated. */
  mmPerPx?: number;
  /** What a DXF import decided, for the toolbar to show and to redraw from. */
  dxf?: {
    unit: DxfUnit;
    unitAssumed: boolean;
    /** Too large to embed as vectors, so it was turned into pixels. */
    rasterized: boolean;
    skipped: Record<string, number>;
  };
}

/** Rough decoded byte count of a data URL (base64 is 4/3 of the payload). */
export function dataUrlBytes(src: string): number {
  const comma = src.indexOf(",");
  if (comma < 0) return src.length;
  return Math.round((src.length - comma - 1) * 0.75);
}

/** Encode a canvas as PNG or JPEG, whichever is smaller. Architect drawings are line
 *  art, where PNG usually wins on both size and crispness; photographic scans are the
 *  case where JPEG takes over. */
function encodeCanvas(canvas: HTMLCanvasElement): string {
  const png = canvas.toDataURL("image/png");
  const jpeg = canvas.toDataURL("image/jpeg", 0.85);
  // Prefer PNG unless JPEG is meaningfully smaller — ringing around thin black lines is
  // the one artifact that makes a plan look wrong.
  return jpeg.length * 1.15 < png.length ? jpeg : png;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t("Could not decode this image file.")));
    img.src = src;
  });
}

/**
 * A canvas of about the asked size that really holds pixels. A browser can accept an
 * oversized canvas and then quietly draw nothing into it — a blank plan with no error — so
 * each attempt is probed, and a refused one is retried smaller.
 */
function usableCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  let scale = 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (ctx && canvasIsUsable(ctx)) {
      // Paper is white; JPEG has no transparency, and encodeCanvas may pick JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return { canvas, ctx };
    }
    scale /= 1.5;
  }
  throw new Error(t("This plan is too large to rasterize in the browser. Pick a lower resolution."));
}

/**
 * Pixels for a DXF too large to embed as vectors. The long edge goes as high as the browser
 * will still allocate — this is a plan people zoom into, so it gets every pixel it can.
 */
async function rasterizeSvgUnderlay(src: string, width: number, height: number): Promise<DxfRasterized> {
  const img = await loadImageElement(src);
  const byEdge = MAX_RASTER_LONG_EDGE_PX / Math.max(width, height);
  const byArea = Math.sqrt(MAX_RASTER_PIXELS / Math.max(1, width * height));
  const scale = Math.min(byEdge, byArea);
  const { canvas, ctx } = usableCanvas(width * scale, height * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { src: encodeCanvas(canvas), widthPx: canvas.width, heightPx: canvas.height };
}

/** Print resolution for a vector underlay, in dots per inch of the sheet. Line art at 300
 *  dpi is what a plotter is fed; more only makes the file larger. */
export const VECTOR_PRINT_DPI = 300;

/** Pixel budget for one printed underlay. Below the browser's own ceiling on purpose: an
 *  export walks every sheet of the project, and each holds its canvas while it encodes. */
export const MAX_PRINT_PIXELS = 120_000_000;

/** Canvas size for printing a vector underlay that covers `sizeMm` of the sheet. A sheet
 *  too large for the budget prints at fewer dpi, never at a size the browser refuses. */
export function printRasterSize(sizeMm: { w: number; h: number }, dpi = VECTOR_PRINT_DPI): { width: number; height: number; dpi: number } {
  const w = (Math.max(0, sizeMm.w) / 25.4) * dpi;
  const h = (Math.max(0, sizeMm.h) / 25.4) * dpi;
  const scale = Math.min(
    1,
    MAX_RASTER_LONG_EDGE_PX / Math.max(w, h, 1),
    Math.sqrt(MAX_PRINT_PIXELS / Math.max(1, w * h)),
  );
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    dpi: Math.round(dpi * scale),
  };
}

/** A vector underlay (a DXF drawn as SVG) as pixels for the PDF export — jsPDF embeds
 *  rasters only. The screen keeps drawing the vectors. */
export async function rasterizeVectorForPrint(src: string, sizeMm: { w: number; h: number }): Promise<string> {
  const { width, height } = printRasterSize(sizeMm);
  const img = await loadImageElement(src);
  const { canvas, ctx } = usableCanvas(width, height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return encodeCanvas(canvas);
}

/** Whether an underlay is drawn as vectors rather than pixels. */
export function isVectorUnderlay(src: string): boolean {
  return src.startsWith("data:image/svg+xml");
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t("Could not read the file.")));
    reader.readAsDataURL(file);
  });
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** Load pdfjs on demand and point it at its worker bundle. */
async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }
  return pdfjs;
}

/**
 * Open one page of a PDF for reading its geometry (see src/pdfWalls.ts). The caller owns
 * the handle and must `close()` it — the loading task holds the worker.
 */
export async function openPdfPage(file: File, pageNumber: number): Promise<{
  page: import("pdfjs-dist").PDFPageProxy;
  OPS: Record<string, number>;
  /** Layer id → name, for tagging what was drawn on which layer. */
  layerNames: Record<string, string>;
  close: () => Promise<void>;
}> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  const page = await doc.getPage(Math.min(Math.max(pageNumber, 1), doc.numPages));
  const config = await doc.getOptionalContentConfig().catch(() => null);
  const groups = (config?.getGroups?.() ?? null) as Record<string, { name?: unknown }> | null;
  const layerNames: Record<string, string> = {};
  if (groups) for (const [id, group] of Object.entries(groups)) layerNames[id] = layerChoice(id, group, Object.keys(layerNames).length).name;
  return { page, OPS: pdfjs.OPS as unknown as Record<string, number>, layerNames, close: () => task.destroy() };
}

/** Number of pages in a PDF, so the toolbar can offer a page switcher. */
export async function getPdfPageCount(file: File): Promise<number> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  try {
    const doc = await task.promise;
    return doc.numPages;
  } finally {
    // The loading task owns the worker — destroying it releases both.
    await task.destroy();
  }
}

async function renderPdfPage(file: File, pageNumber: number, dpi: number, layers?: Record<string, boolean>): Promise<ImportedUnderlay> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  try {
    const clampedPage = Math.min(Math.max(pageNumber, 1), doc.numPages);
    const page = await doc.getPage(clampedPage);
    // Scale 1 gives PDF user units (points), which carry the sheet's true physical size.
    // A point is 1/72 inch, so the dpi target is a scale factor directly — capped so a
    // poster-sized sheet cannot ask for a canvas the browser will refuse.
    const base = page.getViewport({ scale: 1 });
    let scale = rasterScaleFor(base.width, base.height, dpi);

    // A canvas the browser accepts on paper but cannot really back would hand us a blank
    // plan, which is worse than a coarser one. Probe it, and step down until it draws.
    let canvas: HTMLCanvasElement | undefined;
    let ctx: CanvasRenderingContext2D | null = null;
    let viewport = page.getViewport({ scale });
    for (let attempt = 0; attempt < 4; attempt++) {
      viewport = page.getViewport({ scale });
      canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      ctx = canvas.getContext("2d");
      if (ctx && canvasIsUsable(ctx)) break;
      ctx = null;
      canvas = undefined;
      scale = scale / 1.5;
    }
    if (!canvas || !ctx) throw new Error(t("This plan is too large to rasterize in the browser. Pick a lower resolution."));
    // Plans are drawn on transparent backgrounds; paint paper white so the raster
    // doesn't turn into black-on-black in dark mode.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // The PDF's own layers. Without a choice the document's own visibility stands, so a
    // plain import still looks the way its author drew it.
    const config = await doc.getOptionalContentConfig().catch(() => null);
    const groups = (config?.getGroups?.() ?? null) as Record<string, { name?: unknown; visible?: unknown }> | null;
    let chosen: PdfLayerChoice[] | undefined;
    if (config && groups) {
      for (const [id, visible] of Object.entries(layers ?? {})) {
        if (id in groups) config.setVisibility(id, visible);
      }
      chosen = Object.entries(groups).map(([id, group], i) => layerChoice(id, group, i));
    }

    await page.render({
      canvasContext: ctx,
      viewport,
      ...(config ? { optionalContentConfigPromise: Promise.resolve(config) } : {}),
    }).promise;

    let statedScales: number[] = [];
    try {
      const text = await page.getTextContent();
      statedScales = detectScalesInText(text.items.map((it) => (it as { str?: string }).str ?? "").join(" "));
    } catch {
      // No text layer, no stated scale.
    }

    const src = encodeCanvas(canvas);
    return {
      src,
      kind: "pdf",
      statedScales,
      naturalWidthPx: canvas.width,
      naturalHeightPx: canvas.height,
      sourceName: file.name,
      pageNumber: clampedPage,
      pageCount: doc.numPages,
      naturalSizeMm: { w: base.width * PT_TO_MM, h: base.height * PT_TO_MM },
      approxBytes: dataUrlBytes(src),
      layers: chosen,
      dpi: Math.round(scale * 72),
    };
  } finally {
    await task.destroy();
  }
}

async function rasterizeImage(file: File, maxLongEdgePx: number): Promise<ImportedUnderlay> {
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) throw new Error(t("This image has no readable dimensions."));

  const scale = Math.min(maxLongEdgePx / Math.max(naturalW, naturalH), 1);
  // Small enough already and not an SVG → keep the original bytes, no re-encode.
  if (scale >= 1 && file.type !== "image/svg+xml") {
    return {
      src: dataUrl,
      kind: "image",
      naturalWidthPx: naturalW,
      naturalHeightPx: naturalH,
      sourceName: file.name,
      approxBytes: dataUrlBytes(dataUrl),
    };
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalW * scale));
  canvas.height = Math.max(1, Math.round(naturalH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to resize the image."));
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const src = encodeCanvas(canvas);
  return {
    src,
    kind: "image",
    naturalWidthPx: canvas.width,
    naturalHeightPx: canvas.height,
    sourceName: file.name,
    approxBytes: dataUrlBytes(src),
  };
}

/** Load a small product shot for a legend row. Keeps transparency (PNG) so a product
 *  cut-out doesn't gain a white box on a colored legend, and caps the long edge so a
 *  handful of them can't bloat the saved project. */
export async function importLegendImage(file: File, maxLongEdgePx = 320): Promise<string> {
  if (!file.type.startsWith("image/") && !["png", "jpg", "jpeg", "webp", "svg"].includes(extensionOf(file.name))) {
    throw new Error(t("Pick an image file for the legend."));
  }
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const scale = Math.min(maxLongEdgePx / Math.max(naturalW, naturalH), 1);
  if (scale >= 1 && file.type !== "image/svg+xml") return dataUrl;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalW * scale));
  canvas.height = Math.max(1, Math.round(naturalH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to resize the image."));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** Import an uploaded picture as a plan symbol. Always rasterized to a square-fitting PNG
 *  (transparent background preserved), so an SVG, a photo and a logo all end up as the
 *  same kind of data URL — the one jsPDF can embed and the sheet can rotate. */
export async function importSymbolImage(file: File, maxEdgePx = 256): Promise<string> {
  if (!file.type.startsWith("image/") && !["png", "jpg", "jpeg", "webp", "svg"].includes(extensionOf(file.name))) {
    throw new Error(t("Pick an image file for the symbol."));
  }
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  // An SVG that carries only a viewBox reports no intrinsic size in Chromium; such a
  // picture fills the square rather than being rejected.
  const naturalW = img.naturalWidth || img.width || maxEdgePx;
  const naturalH = img.naturalHeight || img.height || maxEdgePx;
  // Square canvas with the picture contained and centered: a symbol slot is square, so a
  // square source maps onto it 1:1 and rotation about the center needs no re-fitting.
  const scale = Math.min(maxEdgePx / Math.max(naturalW, naturalH), 1);
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = maxEdgePx;
  canvas.height = maxEdgePx;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to resize the image."));
  ctx.drawImage(img, (maxEdgePx - w) / 2, (maxEdgePx - h) / 2, w, h);
  return canvas.toDataURL("image/png");
}


/**
 * A library symbol as pixels: the SVG at `url` drawn onto a square transparent canvas.
 *
 * The screen draws the SVG directly, but jsPDF only takes rasters, so the export turns each
 * symbol used on the sheet into one PNG. 512 px over a symbol printed at 8 mm is about
 * 1600 dpi — far past what a plotter resolves, and still only a few KB of line art.
 */
export async function rasterizeLibrarySymbol(url: string, edgePx = 512, fillColor?: string): Promise<string> {
  const img = await loadImageElement(url);
  // An SVG with only a viewBox reports no intrinsic size in Chromium; it fills the square.
  const naturalW = img.naturalWidth || img.width || edgePx;
  const naturalH = img.naturalHeight || img.height || edgePx;
  const scale = Math.min(edgePx / naturalW, edgePx / naturalH);
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = edgePx;
  canvas.height = edgePx;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to resize the image."));
  ctx.drawImage(img, (edgePx - w) / 2, (edgePx - h) / 2, w, h);
  // Filled inside its outline when the group asks for it (symbolFill.ts).
  if (fillColor) fillCanvasInsideOutline(ctx, edgePx, edgePx, fillColor);
  return canvas.toDataURL("image/png");
}

/** The same picture turned by `deg` clockwise, on a square canvas that fits the turned
 *  image. The PDF export needs real rotated pixels — jsPDF cannot rotate an image the way
 *  an SVG transform does on screen. */
export async function rotatedImageDataUrl(src: string, deg: number): Promise<string> {
  const norm = ((deg % 360) + 360) % 360;
  if (norm === 0) return src;
  const img = await loadImageElement(src);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const rad = (norm * Math.PI) / 180;
  const side = Math.max(1, Math.round(Math.max(w, h) * rotatedSquareFactor(norm)));
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to rotate the image."));
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -w / 2, -h / 2);
  return canvas.toDataURL("image/png");
}

/** A turned underlay as real pixels for the PDF: the drawing turned by `deg` clockwise on a
 *  canvas the size of the box it covers (see turnedUnderlayBoundsMm), the corners left
 *  white — the underlay is the bottom layer, so they only ever lie over blank paper. JPEG,
 *  because a scanned plan as PNG would swell the PDF several times over. */
export async function turnedUnderlayRaster(src: string, deg: number): Promise<string> {
  if (!deg) return src;
  const img = await loadImageElement(src);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * cos + h * sin));
  canvas.height = Math.max(1, Math.round(w * sin + h * cos));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Could not create a canvas to rotate the image."));
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -w / 2, -h / 2);
  return canvas.toDataURL("image/jpeg", 0.92);
}

export interface ImportUnderlayOptions {
  /** 1-based page to rasterize from a PDF. Defaults to 1. */
  pageNumber?: number;
  maxLongEdgePx?: number;
  /** Rasterizing resolution for a PDF, in dpi of the real sheet. Defaults to
   *  {@link DEFAULT_UNDERLAY_DPI}. Ignored for images, which have no physical size. */
  dpi?: number;
  /** Which of the PDF's own layers to draw, as id → visible. Ids come from
   *  {@link readPdfLayers} or from a previous import's `layers`. Omitted layers keep the
   *  visibility the PDF itself specifies, so leaving this out renders the plan as its
   *  author intended. */
  layers?: Record<string, boolean>;
  /** DXF only: the unit to read it in, overriding (or supplying) the drawing's own. */
  dxfUnit?: DxfUnit;
  /** DXF only: embed limit before rasterizing. Lowered by tests. */
  maxInlineSvgBytes?: number;
  /** DXF only: how to turn an oversized drawing into pixels. Defaults to the canvas. */
  rasterizeSvg?: (src: string, width: number, height: number) => Promise<DxfRasterized>;
}

/** One layer as the UI sees it. The group object carries its own visibility — the config's
 *  isVisible() wants a content-stream reference, not a plain id, so it is the wrong tool. */
function layerChoice(id: string, group: { name?: unknown; visible?: unknown } | undefined, i: number): PdfLayerChoice {
  return {
    id,
    name: typeof group?.name === "string" && group.name.trim() ? group.name.trim() : `Layer ${i + 1}`,
    visible: group?.visible !== false,
  };
}

/**
 * Scale factor for rasterizing a PDF page of `widthPt` x `heightPt` at `dpi` of the real
 * sheet. A PDF point is 1/72 inch, so the dpi target is the scale factor directly, capped by
 * what a browser will allocate: the long edge and the total area. Which cap bites depends on
 * the sheet, so the caller reports the resolution actually achieved rather than the one asked
 * for.
 */
export function rasterScaleFor(widthPt: number, heightPt: number, dpi: number): number {
  const wanted = Math.max(1, dpi) / 72;
  const byEdge = MAX_RASTER_LONG_EDGE_PX / Math.max(widthPt, heightPt);
  const byArea = Math.sqrt(MAX_RASTER_PIXELS / (widthPt * heightPt));
  return Math.min(wanted, byEdge, byArea);
}

/** Whether a freshly created canvas actually backs its pixels. An oversized one can be
 *  accepted and then quietly refuse to draw, which would produce a blank plan. */
function canvasIsUsable(ctx: CanvasRenderingContext2D): boolean {
  try {
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(0, 0, 2, 2);
    const px = ctx.getImageData(0, 0, 1, 1).data;
    return px[0] > 200 && px[2] > 200;
  } catch {
    return false;
  }
}

/** Whether this file is a PDF, by extension or declared type. */
function isPdf(file: File): boolean {
  return extensionOf(file.name) === "pdf" || file.type === "application/pdf";
}

/** The layers (optional content groups) a PDF page offers, with the visibility the document
 *  itself specifies. Empty when the PDF has none — most exported plans from AutoCAD and
 *  Revit do, hand-made ones often do not. */
export async function readPdfLayers(file: File): Promise<PdfLayerChoice[]> {
  if (!isPdf(file)) return [];
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  try {
    const doc = await task.promise;
    const config = await doc.getOptionalContentConfig();
    const groups = config?.getGroups?.() as Record<string, { name?: unknown; visible?: unknown }> | null | undefined;
    if (!groups) return [];
    return Object.entries(groups).map(([id, group], i) => layerChoice(id, group, i));
  } catch {
    // A PDF that will not report its layers still imports — it simply has none to offer.
    return [];
  } finally {
    await task.destroy();
  }
}

/**
 * Turn a dropped or picked file into a floorplan underlay.
 *
 * Throws with a message meant for a toast when the format can't be used — notably DWG,
 * which is a proprietary binary format with no viable browser parser, and DXF, which
 * would need a vector renderer rather than this raster path.
 */
export async function importUnderlayFile(file: File, opts: ImportUnderlayOptions = {}): Promise<ImportedUnderlay> {
  const ext = extensionOf(file.name);
  const maxLongEdgePx = opts.maxLongEdgePx ?? DEFAULT_MAX_LONG_EDGE_PX;

  if (ext === "dwg") {
    throw new Error(
      t("DWG can't be read in the browser. Save the drawing as DXF in AutoCAD/BricsCAD (best — it stays to scale, with its layers) or plot it to PDF, and import that."),
    );
  }
  if (ext === "dxf") {
    // Loaded on demand like pdfjs: nobody who never opens a DXF should carry the parser.
    const [{ importDxf }, { dxfText }] = await Promise.all([import("./dxfImport"), import("./dxfImport/decode")]);
    const dxf = await importDxf(await dxfText(file), {
      layers: opts.layers,
      unit: opts.dxfUnit,
      maxInlineSvgBytes: opts.maxInlineSvgBytes,
      rasterizeSvg: opts.rasterizeSvg ?? rasterizeSvgUnderlay,
    });
    return {
      src: dxf.src,
      kind: "dxf",
      naturalWidthPx: dxf.widthPx,
      naturalHeightPx: dxf.heightPx,
      sourceName: file.name,
      approxBytes: dxf.approxBytes,
      layers: dxf.layers,
      mmPerPx: dxf.mmPerPx,
      dxf: { unit: dxf.unit, unitAssumed: dxf.unitAssumed, rasterized: dxf.rasterized, skipped: dxf.skipped },
    };
  }
  if (isPdf(file)) {
    return renderPdfPage(file, opts.pageNumber ?? 1, opts.dpi ?? DEFAULT_UNDERLAY_DPI, opts.layers);
  }
  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "svg"].includes(ext)) {
    return rasterizeImage(file, maxLongEdgePx);
  }
  throw new Error(t('Unsupported file type "{type}". Use a PDF or an image.', { type: ext || file.type || t("unknown") }));
}

/**
 * Fetch a remote image into a data URL so jsPDF can embed it. Draws through a canvas
 * with an anonymous CORS request; hosts that refuse CORS make this resolve to undefined
 * rather than throw, so a legend row simply prints without its picture. Capped to a few
 * seconds — an export must never hang on a slow image host.
 */
export function fetchImageAsDataUrl(url: string, timeoutMs = 4000): Promise<string | undefined> {
  if (url.startsWith("data:")) return Promise.resolve(url);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(undefined); return; }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        // Tainted canvas (no CORS) — nothing embeddable.
        resolve(undefined);
      }
    };
    img.onerror = () => { clearTimeout(timer); resolve(undefined); };
    img.src = url;
  });
}
