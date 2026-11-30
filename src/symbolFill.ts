/**
 * Filling a library symbol inside its outline (asked for 30.11.2026).
 *
 * The BHE and EN 60617 symbols are line art converted from PDF: a camera body is not one
 * closed shape but a few open strokes that happen to meet. So the fill is not read from
 * the SVG but found in pixels: the symbol is drawn on a canvas, the paper around it is
 * flooded from the edges, and whatever the flood cannot reach lies inside the outline.
 * That area is painted in the fill colour and the drawing goes back on top, black (or
 * tinted) as it was.
 *
 * Small gaps where two strokes almost meet are bridged by thickening the lines for the
 * flood only. A symbol with no closed area at all simply stays unfilled.
 *
 * The result is a PNG data URL, the same pixels on the sheet, in the legend and in the PDF.
 */

/** Pixels whose alpha is above this count as ink. */
const INK_ALPHA = 32;
/** Edge of the square the symbol is filled on, in pixels — the PDF's raster size. */
export const SYMBOL_FILL_EDGE_PX = 512;

/** Grow a 0/1 mask by `r` pixels (square neighbourhood), in two separable passes. */
function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask.slice();
  // Plain separable max filter — 512² pixels with a small r is cheap.
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let hit = 0;
      for (let dx = -r; dx <= r && !hit; dx++) {
        const xx = x + dx;
        if (xx >= 0 && xx < w && mask[y * w + xx]) hit = 1;
      }
      tmp[y * w + x] = hit;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let hit = 0;
      for (let dy = -r; dy <= r && !hit; dy++) {
        const yy = y + dy;
        if (yy >= 0 && yy < h && tmp[yy * w + x]) hit = 1;
      }
      out[y * w + x] = hit;
    }
  }
  return out;
}

/**
 * Which pixels lie inside the drawing's outline.
 *
 * `ink` is 1 where the symbol is drawn. Returns 1 for every pixel the paper around the
 * symbol cannot reach — the inner area plus the strokes that bound it, so the fill tucks
 * under the line instead of leaving a white seam. Lines that stand free (a cable stub, a
 * letter outside the body) are not filled.
 */
export function enclosedFillMask(ink: Uint8Array, w: number, h: number, gapPx = 2): Uint8Array {
  const barrier = dilate(ink, w, h, gapPx);
  // Flood the paper from the edges, around the thickened lines.
  const outside = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (i: number) => {
    if (!outside[i] && !barrier[i]) { outside[i] = 1; queue[tail++] = i; }
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  // The thickening pushed the flood back by gapPx; give that margin back to the outside
  // wherever there is no ink, so the fill stops at the line and not short of it.
  const grown = dilate(outside, w, h, gapPx);
  const inner = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inner[i] = !grown[i] && !ink[i] ? 1 : 0;
  // Tuck the fill one pixel under the strokes that bound it — only those, so a free line
  // gets no coloured fringe.
  const tucked = dilate(inner, w, h, 1);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = inner[i] || (tucked[i] && ink[i]) ? 1 : 0;
  return out;
}

/** Ink mask from canvas pixels (RGBA). */
export function inkMaskFromRgba(data: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ink[i] = data[i * 4 + 3] > INK_ALPHA ? 1 : 0;
  return ink;
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x999999;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Paint the fill under what is already on the canvas: the drawing is read, the enclosed
 * area is laid down in `color`, and the drawing is put back on top.
 */
export function fillCanvasInsideOutline(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  const drawn = ctx.getImageData(0, 0, w, h);
  const mask = enclosedFillMask(inkMaskFromRgba(drawn.data, w, h), w, h);
  const [r, g, b] = hexToRgb(color);
  const fill = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    fill.data[i * 4] = r;
    fill.data[i * 4 + 1] = g;
    fill.data[i * 4 + 2] = b;
    fill.data[i * 4 + 3] = 255;
  }
  // Fill first, then the drawing over it through a second canvas.
  const top = document.createElement("canvas");
  top.width = w;
  top.height = h;
  top.getContext("2d")!.putImageData(drawn, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.putImageData(fill, 0, 0);
  ctx.drawImage(top, 0, 0);
}

// ── Cache for the sheet ─────────────────────────────────────────────

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
const keyOf = (src: string, color: string) => `${src}|${color.toLowerCase()}`;

/** The filled symbol if it has been made already — lets a render use it straight away. */
export function filledSymbolCached(src: string, color: string): string | undefined {
  return cache.get(keyOf(src, color));
}

/** Rasterize and fill once per symbol and colour. Falls back to the unfilled source when
 *  the file will not load: an empty symbol beats none. */
export function fillSymbol(src: string, color: string, rasterize: (src: string, edgePx: number, fill: string) => Promise<string>): Promise<string> {
  const key = keyOf(src, color);
  const done = cache.get(key);
  if (done) return Promise.resolve(done);
  const running = pending.get(key);
  if (running) return running;
  const run = rasterize(src, SYMBOL_FILL_EDGE_PX, color)
    .then((png) => { cache.set(key, png); return png; })
    .catch(() => { cache.set(key, src); return src; })
    .finally(() => { pending.delete(key); });
  pending.set(key, run);
  return run;
}
