/**
 * The top view of each Audac loudspeaker, cut out of Audac's technical drawing (DWG, converted
 * with LibreDWG's dwg2dxf), for the floorplan symbol in true size (src/devices/audac-speakers.ts).
 *
 * Which view: the one whose size matches what the plan shows of the model — a ceiling
 * loudspeaker from below (Ø × Ø), a box from above (width × depth). Audac draws at 1:1 in mm,
 * so the outline of that view is found by its size: first as one closed line (a ceiling
 * loudspeaker's rim), else as a group of touching lines (a box drawn from many pieces). Only
 * what lies inside the outline is kept; grille holes and other details smaller than 3 % of the
 * view are dropped, the rest simplified to 0.4 mm — on a 1:50 plan that is 0.008 mm.
 *
 * A model without a 2D drawing, or whose drawing has no view of the right size, gets nothing
 * and keeps its circle or box. The review list says which and why.
 *
 * Run bundled; downloads and DXF stay in the cache folder, outside the repo:
 *   npx esbuild tools/audacDraufsicht.ts --bundle --platform=node --format=esm --outfile=/tmp/audac.mjs
 *   node /tmp/audac.mjs <audac.eu product pages folder> <cache folder> src/devices/audac-draufsichten.json <review.html>
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ansichtLesen, ansichtSvg } from "../src/verteiler/dxfAnsicht";
import { templates } from "../src/devices/audac-speakers";

const [pagesDir, cacheDir, outJson, outReview] = process.argv.slice(2);
mkdirSync(cacheDir, { recursive: true });

export interface Draufsicht {
  w: number;
  h: number;
  linien: number[][];
  /** The drawing it was cut from. */
  quelle: string;
}

type Box = { x1: number; y1: number; x2: number; y2: number };
const bbox = (l: number[]): Box => {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (let i = 0; i + 1 < l.length; i += 2) {
    x1 = Math.min(x1, l[i]); x2 = Math.max(x2, l[i]);
    y1 = Math.min(y1, l[i + 1]); y2 = Math.max(y2, l[i + 1]);
  }
  return { x1, y1, x2, y2 };
};
const bw = (b: Box) => b.x2 - b.x1;
const bh = (b: Box) => b.y2 - b.y1;
const near = (v: number, e: number) => Math.abs(v - e) <= Math.max(3, e * 0.04);
/** Matches the expected size, upright (false) or turned a quarter (true); null when not. */
const fits = (b: Box, ew: number, eh: number): boolean | null =>
  near(bw(b), ew) && near(bh(b), eh) ? false : near(bw(b), eh) && near(bh(b), ew) ? true : null;

/** Point in polygon (even-odd), or within `tol` of its edge. */
function inside(px: number, py: number, poly: number[], tol: number): boolean {
  let hit = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[2 * i], yi = poly[2 * i + 1], xj = poly[2 * j], yj = poly[2 * j + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    const dx = xj - xi, dy = yj - yi, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - xi) * dx + (py - yi) * dy) / len2)) : 0;
    if (Math.hypot(px - (xi + t * dx), py - (yi + t * dy)) <= tol) return true;
  }
  return hit;
}

/** Douglas–Peucker on a flat polyline. */
function simplify(flat: number[], tol: number): number[] {
  const n = flat.length / 2;
  if (n <= 2) return flat;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = flat[2 * a], ay = flat[2 * a + 1], bx = flat[2 * b], by = flat[2 * b + 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const px = flat[2 * i], py = flat[2 * i + 1];
      const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay);
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(flat[2 * i], flat[2 * i + 1]);
  return out;
}

/** Groups of lines whose boxes touch (2 mm), the sheet frame left out. */
function clusters(lines: { l: number[]; b: Box }[], extent: Box): { members: number[]; b: Box }[] {
  const frame = (b: Box) => bw(b) > bw(extent) * 0.6 || bh(b) > bh(extent) * 0.6;
  let cl = lines.map((x, i) => ({ members: [i], b: { ...x.b } })).filter((c) => !frame(c.b));
  const g = 2;
  let merged = true;
  while (merged) {
    merged = false;
    const out: typeof cl = [];
    for (const c of cl) {
      const o = out.find((d) => c.b.x1 <= d.b.x2 + g && c.b.x2 >= d.b.x1 - g && c.b.y1 <= d.b.y2 + g && c.b.y2 >= d.b.y1 - g);
      if (o) {
        o.members.push(...c.members);
        o.b = { x1: Math.min(o.b.x1, c.b.x1), y1: Math.min(o.b.y1, c.b.y1), x2: Math.max(o.b.x2, c.b.x2), y2: Math.max(o.b.y2, c.b.y2) };
        merged = true;
      } else out.push(c);
    }
    cl = out;
  }
  return cl;
}

/**
 * The model space only: Audac's sheet frame and title block are an INSERT in paper space
 * (group 67 = 1), which the reader would draw across the views at another scale. Dropped too:
 * the title block's own layer, and the ATTRIB/SEQEND that follow a dropped INSERT.
 */
export function nurModellbereich(dxf: string): string {
  const lines = dxf.split(/\r?\n/);
  const out: string[] = [];
  let section = "";
  let ent: string[] | null = null;
  let dropFollowers = false;
  const flush = () => {
    if (!ent) return;
    const type = ent[1].trim();
    let paper = false, titel = false;
    for (let k = 2; k + 1 < ent.length; k += 2) {
      const c = ent[k].trim(), v = ent[k + 1].trim();
      if (c === "67" && v === "1") paper = true;
      if (c === "8" && /titelhoek/i.test(v)) titel = true;
    }
    const follower = type === "ATTRIB" || type === "SEQEND";
    const drop = paper || titel || (follower && dropFollowers);
    if (!follower) dropFollowers = drop && type === "INSERT";
    if (!drop) out.push(...ent);
    ent = null;
  };
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i], value = lines[i + 1];
    if (code.trim() === "0") {
      flush();
      if (value.trim() === "SECTION") section = lines[i + 3]?.trim() ?? "";
      if (section === "ENTITIES" && value.trim() !== "SECTION" && value.trim() !== "ENDSEC") {
        ent = [code, value];
        continue;
      }
    } else if (ent) {
      ent.push(code, value);
      continue;
    }
    out.push(code, value);
  }
  flush();
  return out.join("\n");
}

/** The top view of one drawing, or why there is none. */
/** `fh`: the front view's height (a box's height), to find the view under it. */
export function draufsichtAusDxf(dxf: string, ew: number, eh: number, quelle: string, fh?: number): Draufsicht | string {
  const a = ansichtLesen(nurModellbereich(dxf)).ansicht;
  if (!a) return "Zeichnung leer";
  const lines = [...a.linien, ...a.flaechen].map((l) => ({ l, b: bbox(l) }));
  let region: Box | null = null;
  let turned = false;
  let members: number[] = [];

  // 1. One closed line of the right size: the rim. Keep what lies within it.
  const rims = lines
    .map((x, i) => ({ ...x, i, t: fits(x.b, ew, eh) }))
    .filter((x) => x.t !== null && x.l.length >= 16 && Math.hypot(x.l[0] - x.l[x.l.length - 2], x.l[1] - x.l[x.l.length - 1]) < 1)
    .sort((p, q) => bw(q.b) * bh(q.b) - bw(p.b) * bh(p.b));
  if (rims.length) {
    const rim = rims[0];
    region = rim.b;
    turned = rim.t!;
    members = lines
      .map((x, i) => ({ ...x, i }))
      .filter((x) => x.b.x1 >= rim.b.x1 - 1 && x.b.x2 <= rim.b.x2 + 1 && x.b.y1 >= rim.b.y1 - 1 && x.b.y2 <= rim.b.y2 + 1)
      .filter((x) => {
        for (let k = 0; k + 1 < x.l.length; k += 2) if (!inside(x.l[k], x.l[k + 1], rim.l, 1)) return false;
        return true;
      })
      .map((x) => x.i);
  } else {
    const extent = bbox(lines.flatMap((x) => [x.b.x1, x.b.y1, x.b.x2, x.b.y2]));
    const groups = clusters(lines, extent);
    // 2. A group of touching lines of the right size.
    // A box's front and back are width × height. A view that size is never taken for the
    // top view — where height and depth are close (WX802), sizes cannot tell them apart and
    // the model keeps its box rather than show its front.
    const frontSized = (b: Box) => fh !== undefined && fits(b, ew, fh) !== null;
    let hit: { members: number[]; b: Box; t: boolean | null } | undefined = groups
      .map((c) => ({ ...c, t: fits(c.b, ew, eh) }))
      .filter((c) => c.t !== null && !frontSized(c.b))
      .sort((p, q) => q.members.length - p.members.length)[0];
    // 3. The view under the front view (first-angle projection, as Audac draws): as wide as
    //    the front, its depth read off the drawing — that is where a bracket shows up, which
    //    the product page leaves out of the depth.
    if (!hit && fh) {
      // Front and back are the same size; only the front has the top view under it.
      for (const front of groups.filter((c) => fits(c.b, ew, fh) === false)) {
        const overlap = (c: Box) => Math.max(0, Math.min(c.x2, front.b.x2) - Math.max(c.x1, front.b.x1));
        hit = groups
          .filter((c) => c !== front && !frontSized(c.b) && c.b.y1 > front.b.y2 && near(bw(c.b), ew) && overlap(c.b) >= ew * 0.8 && bh(c.b) >= eh * 0.5 && bh(c.b) <= eh * 1.6)
          .sort((p, q) => p.b.y1 - q.b.y1)
          .map((c) => ({ ...c, t: false as boolean | null }))[0];
        if (hit) break;
      }
    }
    if (!hit) return `keine Ansicht ${Math.round(ew)} × ${Math.round(eh)} mm gefunden`;
    region = hit.b;
    turned = hit.t!;
    members = hit.members;
  }

  const diag = Math.hypot(bw(region), bh(region));
  const r = (v: number) => Math.round(v * 2) / 2;
  const linien = members
    .map((i) => lines[i])
    .filter((x) => Math.hypot(bw(x.b), bh(x.b)) >= diag * 0.03)
    .map(({ l }) => {
      const out: number[] = [];
      for (let k = 0; k + 1 < l.length; k += 2) {
        const x = l[k] - region!.x1, y = l[k + 1] - region!.y1;
        // A view drawn turned a quarter is turned back so its width runs across.
        if (turned) out.push(y, bw(region!) - x);
        else out.push(x, y);
      }
      return simplify(out, 0.4).map(r);
    })
    .filter((l) => l.length >= 4);
  const w = turned ? bh(region) : bw(region);
  const h = turned ? bw(region) : bh(region);
  return { w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, linien, quelle };
}

// ── Run ──────────────────────────────────────────────────────────────

const decode = (s: string) => s.replace(/&amp;/g, "&");
const pageFiles = readdirSync(pagesDir).filter((f) => f.includes("---") && f.endsWith(".html"));
function drawingsOf(page: string): string[] {
  const f = pageFiles.find((p) => p === `${page}.html`);
  if (!f) return [];
  const html = readFileSync(join(pagesDir, f), "utf8");
  return [...new Set([...html.matchAll(/https:\/\/downloads\.pvs\.global\/downloads\/audac\/products\/technical-drawings\/[^"]*?\.dwg/g)].map((m) => decode(m[0])))];
}

function dxfFor(url: string): string | null {
  const name = url.split("/").pop()!.replace(/[^A-Za-z0-9.-]+/g, "_");
  const dwg = join(cacheDir, name);
  const dxf = dwg.replace(/\.dwg$/i, ".dxf");
  if (!existsSync(dwg)) execFileSync("curl", ["-sS", "-f", "-A", "Mozilla/5.0", "-o", dwg, url.replace(/ /g, "%20")]);
  if (!existsSync(dxf)) {
    try {
      execFileSync("dwg2dxf", ["-y", "-o", dxf, dwg], { stdio: "ignore" });
    } catch {
      /* dwg2dxf warns on many files and still writes them */
    }
  }
  return existsSync(dxf) ? readFileSync(dxf, "utf8") : null;
}

const result: Record<string, Draufsicht> = {};
const review: { model: string; ok: boolean; text: string; svg?: string }[] = [];
for (const t of templates) {
  const model = t.modelNumber!;
  const page = t.referenceUrl!.split("/").pop()!;
  const ew = t.widthMm!;
  const eh = t.planSymbol?.footprint === "height" ? t.heightMm! : t.depthMm!;
  const all = drawingsOf(page).filter((u) => !/bracket/i.test(u));
  const base = model.replace(/\/.*$/, "").replace(/MK2$/, "");
  const own = all.find((u) => u.toUpperCase().includes(`-${model.replace(/\/.*$/, "")}-`)) ?? all.find((u) => u.toUpperCase().includes(`-${base}`)) ?? all[0];
  if (!own) {
    review.push({ model, ok: false, text: "keine 2D-Zeichnung auf audac.eu" });
    continue;
  }
  const dxf = dxfFor(own);
  if (!dxf) {
    review.push({ model, ok: false, text: `nicht lesbar: ${own}` });
    continue;
  }
  const v = draufsichtAusDxf(dxf, ew, eh, own, t.planSymbol?.footprint === "height" ? undefined : t.heightMm);
  if (typeof v === "string") {
    review.push({ model, ok: false, text: `${v} (${own.split("/").pop()})` });
    continue;
  }
  result[model] = v;
  const size = JSON.stringify(v).length;
  review.push({
    model,
    ok: true,
    text: `${v.w} × ${v.h} mm (erwartet ${ew} × ${eh}), ${v.linien.length} Linien, ${size} B`,
    svg: ansichtSvg({ w: v.w, h: v.h, linien: v.linien, flaechen: [], texte: [] }, { strich: Math.max(v.w, v.h) / 150 }),
  });
}

writeFileSync(outJson, JSON.stringify(result) + "\n");
writeFileSync(
  outReview,
  `<!doctype html><meta charset="utf-8"><title>Audac Draufsichten</title><style>body{font:13px system-ui;margin:16px}div{display:inline-block;width:180px;margin:6px;vertical-align:top}svg{width:170px;height:170px;border:1px solid #ddd}.x{color:#b00}</style>` +
    review.map((r) => `<div class="${r.ok ? "" : "x"}"><b>${r.model}</b><br>${r.text}<br>${r.svg ?? ""}</div>`).join("") ,
);
const ok = review.filter((r) => r.ok).length;
console.log(`${ok} von ${review.length} mit Draufsicht, ${JSON.stringify(result).length} Bytes`);
for (const r of review.filter((x) => !x.ok)) console.log(`  ${r.model}: ${r.text}`);
