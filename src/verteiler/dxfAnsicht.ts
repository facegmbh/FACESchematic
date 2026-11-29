/**
 * The front view of a DIN-rail device from the manufacturer's CAD file, as plain geometry
 * for the Verteilerplan: the device is drawn as it looks, with its terminals where they are
 * (SPEC-verteilerplan.md, „REG-Geräte“). Read here from a DXF (MDT publishes one per device):
 *  - LINE, LWPOLYLINE/POLYLINE (bulges as arcs), CIRCLE, ARC, ELLIPSE, SPLINE as lines;
 *  - HATCH (solid) and SOLID as filled areas;
 *  - TEXT, MTEXT and ATTRIB as texts — ATTDEF, the empty attribute templates, are skipped;
 *  - INSERT expanded with its block's base point, scale and rotation, nested blocks too.
 * Everything comes out in millimetres, y down, origin at the top-left of the drawing, the
 * points rounded to 0.05 mm. Nothing in the file is interpreted beyond numbers and strings.
 */

import type { GeraeteAnsicht, GeraeteAnsichtText as AnsichtText } from "../types";

export type { GeraeteAnsicht };

/** Where the terminals are, in the coordinates of the view (not stored). */
export interface KlemmenOrte {
  /** Every text on the terminal layer, empty ones too (an unlabelled terminal), at the
   *  centre of the terminal it sits in. */
  texte: { t: string; x: number; y: number }[];
  /** The bus terminal's two screws (a drawn terminal block without text), "+" with the
   *  vertical stroke of its plus sign under it. */
  bus: { pol: "+" | "-"; x: number; y: number }[];
}

type G = [string, string];
interface Ent {
  typ: string;
  g: G[];
  layer: string;
}
interface Block {
  bx: number;
  by: number;
  ents: Ent[];
}

/** Code/value pairs, sections, blocks. */
function lesen(dxf: string): { blocks: Map<string, Block>; ents: Ent[] } {
  const lines = dxf.split(/\r?\n/);
  const blocks = new Map<string, Block>();
  const ents: Ent[] = [];
  let section = "";
  let block: (Block & { name: string }) | null = null;
  let cur: Ent | null = null;
  let blockHead = false;
  const push = () => {
    if (!cur) return;
    if (section === "ENTITIES") ents.push(cur);
    else if (section === "BLOCKS" && block) block.ents.push(cur);
    cur = null;
  };
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const value = lines[i + 1].trim();
    if (code === "0") {
      push();
      blockHead = false;
      if (value === "SECTION") section = lines[i + 3]?.trim() ?? "";
      else if (value === "ENDSEC") section = "";
      else if (section === "BLOCKS" && value === "BLOCK") {
        block = { name: "", bx: 0, by: 0, ents: [] };
        blockHead = true;
      } else if (section === "BLOCKS" && value === "ENDBLK") {
        if (block) blocks.set(block.name, block);
        block = null;
      } else if (section === "ENTITIES" || (section === "BLOCKS" && block)) cur = { typ: value, g: [], layer: "" };
      continue;
    }
    if (blockHead && block) {
      if (code === "2") block.name = value;
      else if (code === "10") block.bx = Number(value);
      else if (code === "20") block.by = Number(value);
      continue;
    }
    if (cur) {
      cur.g.push([code, value]);
      if (code === "8") cur.layer = value;
    }
  }
  push();
  return { blocks, ents };
}

const num = (g: G[], code: string, d = 0) => {
  const v = g.find((x) => x[0] === code);
  return v ? Number(v[1]) : d;
};
const str = (g: G[], code: string) => g.filter((x) => x[0] === code).map((x) => x[1]).join("");

/** A 2D affine transform [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f. */
type M = [number, number, number, number, number, number];
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const ap = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Points of an arc, counter-clockwise from a0 to a1 (radians). */
function bogen(cx: number, cy: number, r: number, a0: number, a1: number): number[] {
  while (a1 <= a0) a1 += 2 * Math.PI;
  const n = Math.max(4, Math.ceil(((a1 - a0) / (2 * Math.PI)) * 48));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return out;
}

/** A polyline with bulges: each bulge turns the segment after its vertex into an arc. */
function bulgeLinie(pts: { x: number; y: number; b: number }[], closed: boolean): number[] {
  const out: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    out.push(p.x, p.y);
    if (!closed && i === n - 1) break;
    const q = pts[(i + 1) % n];
    if (!p.b) continue;
    const theta = 4 * Math.atan(p.b);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const chord = Math.hypot(dx, dy);
    if (chord < 1e-9) continue;
    const r = chord / (2 * Math.sin(theta / 2));
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    const h = r * Math.cos(theta / 2);
    const cx = mx - (dy / chord) * h;
    const cy = my + (dx / chord) * h;
    const a0 = Math.atan2(p.y - cy, p.x - cx);
    const steps = Math.max(2, Math.ceil((Math.abs(theta) / (2 * Math.PI)) * 48));
    for (let s = 1; s < steps; s++) {
      const a = a0 + (theta * s) / steps;
      out.push(cx + Math.abs(r) * Math.cos(a), cy + Math.abs(r) * Math.sin(a));
    }
  }
  if (closed && n) out.push(pts[0].x, pts[0].y);
  return out;
}

/** A (rational) B-spline, sampled. */
function bspline(grad: number, knoten: number[], ctrl: number[][], gewichte?: number[]): number[] {
  const n = ctrl.length;
  if (n < 2) return ctrl.flat();
  const k = grad;
  if (knoten.length !== n + k + 1) return ctrl.flat();
  const w = gewichte && gewichte.length === n ? gewichte : ctrl.map(() => 1);
  const t0 = knoten[k];
  const t1 = knoten[n];
  const out: number[] = [];
  const steps = Math.max(8, (n - k) * 8);
  for (let s = 0; s <= steps; s++) {
    const t = Math.min(t1 - 1e-12, t0 + ((t1 - t0) * s) / steps);
    let span = k;
    while (span < n - 1 && knoten[span + 1] <= t) span++;
    const d = Array.from({ length: k + 1 }, (_, j) => {
      const i = span - k + j;
      return [ctrl[i][0] * w[i], ctrl[i][1] * w[i], w[i]];
    });
    for (let r = 1; r <= k; r++) {
      for (let j = k; j >= r; j--) {
        const i = span - k + j;
        const den = knoten[i + k + 1 - r] - knoten[i];
        const a = den === 0 ? 0 : (t - knoten[i]) / den;
        d[j] = [0, 1, 2].map((c) => (1 - a) * d[j - 1][c] + a * d[j][c]);
      }
    }
    const [x, y, ww] = d[k];
    out.push(x / ww, y / ww);
  }
  return out;
}

/** The OCS of 2D entities with extrusion (0, 0, -1) mirrors x. */
const ocs = (g: G[]): M => (num(g, "230", 1) < 0 ? [-1, 0, 0, 1, 0, 0] : ID);

/** HATCH boundary loops, each a flat closed polyline. */
function hatchLoops(g: G[]): number[][] {
  const loops: number[][] = [];
  let i = g.findIndex((x) => x[0] === "91");
  if (i < 0) return loops;
  const count = Number(g[i][1]);
  i++;
  const next = (code: string) => {
    while (i < g.length && g[i][0] !== code) i++;
    return i < g.length ? Number(g[i++][1]) : 0;
  };
  const read = () => Number(g[i++]?.[1] ?? 0);
  for (let l = 0; l < count && i < g.length; l++) {
    const flags = next("92");
    const pts: number[] = [];
    if (flags & 2) {
      const bulge = next("72");
      next("73");
      const nv = next("93");
      const vs: { x: number; y: number; b: number }[] = [];
      for (let v = 0; v < nv; v++) {
        const x = next("10");
        const y = next("20");
        let b = 0;
        if (bulge && g[i]?.[0] === "42") b = read();
        vs.push({ x, y, b });
      }
      pts.push(...bulgeLinie(vs, true));
    } else {
      const ne = next("93");
      for (let e = 0; e < ne; e++) {
        const typ = next("72");
        if (typ === 1) {
          const x1 = next("10"), y1 = next("20"), x2 = next("11"), y2 = next("21");
          pts.push(x1, y1, x2, y2);
        } else if (typ === 2) {
          const cx = next("10"), cy = next("20"), r = next("40"), a0 = next("50"), a1 = next("51"), ccw = next("73");
          const p = bogen(cx, cy, r, (a0 * Math.PI) / 180, (a1 * Math.PI) / 180);
          if (!ccw) {
            // Clockwise edges store their angles mirrored.
            const q = bogen(cx, cy, r, (-a1 * Math.PI) / 180, (-a0 * Math.PI) / 180);
            const pairs: number[][] = [];
            for (let k = 0; k < q.length; k += 2) pairs.push([q[k], cy - (q[k + 1] - cy)]);
            pts.push(...pairs.reverse().flat());
          } else pts.push(...p);
        } else if (typ === 3) {
          const cx = next("10"), cy = next("20"), mx = next("11"), my = next("21"), ratio = next("40"), a0 = next("50"), a1 = next("51");
          next("73");
          pts.push(...ellipse(cx, cy, mx, my, ratio, (a0 * Math.PI) / 180, (a1 * Math.PI) / 180));
        } else if (typ === 4) {
          const grad = next("94");
          const rational = next("73");
          next("74");
          const nk = next("95");
          const nc = next("96");
          const knoten: number[] = [];
          for (let k = 0; k < nk; k++) knoten.push(next("40"));
          const ctrl: number[][] = [];
          const w: number[] = [];
          for (let c = 0; c < nc; c++) {
            ctrl.push([next("10"), next("20")]);
            if (rational && g[i]?.[0] === "42") w.push(read());
          }
          if (g[i]?.[0] === "97") {
            const nf = read();
            for (let f = 0; f < nf; f++) {
              next("11");
              next("21");
            }
            if (g[i]?.[0] === "12") i += 2;
            if (g[i]?.[0] === "13") i += 2;
          }
          pts.push(...bspline(grad, knoten, ctrl, rational ? w : undefined));
        }
      }
    }
    // Source boundary objects.
    if (g[i]?.[0] === "97") {
      const ns = read();
      for (let s = 0; s < ns && g[i]?.[0] === "330"; s++) i++;
    }
    if (pts.length >= 6) loops.push(pts);
  }
  return loops;
}

function ellipse(cx: number, cy: number, mx: number, my: number, ratio: number, t0: number, t1: number): number[] {
  while (t1 <= t0) t1 += 2 * Math.PI;
  const a = Math.hypot(mx, my);
  const rot = Math.atan2(my, mx);
  const n = Math.max(8, Math.ceil(((t1 - t0) / (2 * Math.PI)) * 64));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const x = a * Math.cos(t);
    const y = a * ratio * Math.sin(t);
    out.push(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot));
  }
  return out;
}

/** MTEXT formatting out: \P line breaks, {\f…;} fonts, \~ spaces. */
function mtextKlar(s: string): string {
  return s
    .replace(/\\P/g, "\n")
    .replace(/\\~/g, " ")
    .replace(/\{\\[^;{}]*;([^{}]*)\}/g, "$1")
    .replace(/\\[A-Za-z][^;\\]*;/g, "")
    .replace(/[{}]/g, "")
    .trim();
}

const SKIP_LAYER = /^defpoints$/i;
const KLEMM = /klemm|terminal/i;

interface Roh {
  linien: number[][];
  flaechen: number[][];
  texte: AnsichtText[];
  /** On the terminal layer: cells (closed 4-corner polylines), screws (small circles),
   *  short vertical strokes, text anchors. */
  zellen: { x1: number; y1: number; x2: number; y2: number }[];
  kreise: { x: number; y: number; r: number }[];
  senkrecht: { x: number; y1: number; y2: number }[];
  anker: { t: string; x: number; y: number }[];
}

function zeichne(ents: Ent[], m: M, blocks: Map<string, Block>, out: Roh, tiefe: number) {
  if (tiefe > 12) return;
  const T = (flat: number[], mm: M = m) => {
    const r: number[] = [];
    for (let k = 0; k + 1 < flat.length; k += 2) r.push(...ap(mm, flat[k], flat[k + 1]));
    return r;
  };
  for (const e of ents) {
    if (SKIP_LAYER.test(e.layer)) continue;
    const g = e.g;
    switch (e.typ) {
      case "LINE": {
        const l = T([num(g, "10"), num(g, "20"), num(g, "11"), num(g, "21")]);
        out.linien.push(l);
        if (KLEMM.test(e.layer) && Math.abs(l[0] - l[2]) < 0.05 && Math.abs(l[1] - l[3]) < 3) out.senkrecht.push({ x: l[0], y1: Math.min(l[1], l[3]), y2: Math.max(l[1], l[3]) });
        break;
      }
      case "LWPOLYLINE": {
        const closed = (num(g, "70") & 1) === 1;
        const vs: { x: number; y: number; b: number }[] = [];
        for (const [c, v] of g) {
          if (c === "10") vs.push({ x: Number(v), y: 0, b: 0 });
          else if (c === "20" && vs.length) vs[vs.length - 1].y = Number(v);
          else if (c === "42" && vs.length) vs[vs.length - 1].b = Number(v);
        }
        if (vs.length < 2) break;
        const l = T(bulgeLinie(vs, closed), mul(m, ocs(g)));
        out.linien.push(l);
        if (KLEMM.test(e.layer) && closed && vs.length === 4 && vs.every((v) => !v.b)) {
          const xs = l.filter((_, k) => k % 2 === 0);
          const ys = l.filter((_, k) => k % 2 === 1);
          out.zellen.push({ x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) });
        }
        break;
      }
      case "CIRCLE": {
        const r = num(g, "40");
        const mm = mul(m, ocs(g));
        out.linien.push(T(bogen(num(g, "10"), num(g, "20"), r, 0, 2 * Math.PI), mm));
        if (KLEMM.test(e.layer)) {
          const [x, y] = ap(mm, num(g, "10"), num(g, "20"));
          out.kreise.push({ x, y, r: r * Math.hypot(mm[0], mm[1]) });
        }
        break;
      }
      case "ARC":
        out.linien.push(T(bogen(num(g, "10"), num(g, "20"), num(g, "40"), (num(g, "50") * Math.PI) / 180, (num(g, "51") * Math.PI) / 180), mul(m, ocs(g))));
        break;
      case "ELLIPSE":
        out.linien.push(T(ellipse(num(g, "10"), num(g, "20"), num(g, "11"), num(g, "21"), num(g, "40", 1), num(g, "41"), num(g, "42", 2 * Math.PI))));
        break;
      case "SPLINE": {
        const knoten = g.filter((x) => x[0] === "40").map((x) => Number(x[1]));
        const xs = g.filter((x) => x[0] === "10").map((x) => Number(x[1]));
        const ys = g.filter((x) => x[0] === "20").map((x) => Number(x[1]));
        const ws = g.filter((x) => x[0] === "41").map((x) => Number(x[1]));
        const ctrl = xs.map((x, k) => [x, ys[k] ?? 0]);
        let pts: number[];
        if (ctrl.length >= 2) pts = bspline(num(g, "71", 3), knoten, ctrl, ws.length ? ws : undefined);
        else {
          const fx = g.filter((x) => x[0] === "11").map((x) => Number(x[1]));
          const fy = g.filter((x) => x[0] === "21").map((x) => Number(x[1]));
          pts = fx.flatMap((x, k) => [x, fy[k] ?? 0]);
        }
        if ((num(g, "70") & 1) === 1 && pts.length) pts.push(pts[0], pts[1]);
        if (pts.length >= 4) out.linien.push(T(pts));
        break;
      }
      case "HATCH":
        if (num(g, "70") === 1 || str(g, "2").toUpperCase() === "SOLID") for (const l of hatchLoops(g)) out.flaechen.push(T(l, mul(m, ocs(g))));
        break;
      case "SOLID":
      case "TRACE": {
        const p = [num(g, "10"), num(g, "20"), num(g, "11"), num(g, "21"), num(g, "13"), num(g, "23"), num(g, "12"), num(g, "22")];
        out.flaechen.push(T(p, mul(m, ocs(g))));
        break;
      }
      case "TEXT":
      case "ATTRIB": {
        const t = str(g, "1").trim();
        const h = num(g, "72");
        const v = num(g, e.typ === "TEXT" ? "73" : "74");
        const aligned = h !== 0 || v !== 0;
        const x = aligned ? num(g, "11") : num(g, "10");
        const y = aligned ? num(g, "21") : num(g, "20");
        const s = num(g, "40", 2.5);
        const [px, py] = ap(m, x, y);
        if (KLEMM.test(e.layer)) out.anker.push({ t: mtextKlar(t), x: px, y: py });
        if (!t) break;
        const scale = Math.hypot(m[0], m[1]);
        const rot = num(g, "50") + (Math.atan2(m[1], m[0]) * 180) / Math.PI;
        // Vertical: baseline is the default; middle and top move the baseline down.
        const dv = v === 2 ? s * 0.5 : v === 3 ? s : 0;
        out.texte.push({
          x: px,
          y: py,
          s: s * scale,
          t: mtextKlar(t),
          a: h === 1 || h === 4 ? "middle" : h === 2 ? "end" : "start",
          r: -rot,
          klemme: KLEMM.test(e.layer),
          ...(dv ? { dy: dv * scale } : {}),
        } as AnsichtText);
        break;
      }
      case "MTEXT": {
        const t = mtextKlar(str(g, "3") + str(g, "1"));
        if (!t) break;
        const s = num(g, "40", 2.5);
        const att = num(g, "71", 1);
        const [px, py] = ap(m, num(g, "10"), num(g, "20"));
        const scale = Math.hypot(m[0], m[1]);
        const zeilen = t.split("\n");
        const col = (att - 1) % 3;
        const row = Math.floor((att - 1) / 3);
        const lh = s * 1.6;
        const total = (zeilen.length - 1) * lh + s;
        const top = row === 0 ? 0 : row === 1 ? total / 2 : total;
        zeilen.forEach((z, k) => {
          if (!z.trim()) return;
          out.texte.push({
            x: px,
            y: py,
            s: s * scale,
            t: z,
            a: col === 0 ? "start" : col === 1 ? "middle" : "end",
            klemme: KLEMM.test(e.layer),
            dy: (s + k * lh - top) * scale,
          } as AnsichtText);
        });
        break;
      }
      case "INSERT": {
        const b = blocks.get(str(g, "2"));
        if (!b) break;
        const sx = num(g, "41", 1);
        const sy = num(g, "42", 1);
        const r = (num(g, "50") * Math.PI) / 180;
        const c = Math.cos(r);
        const sn = Math.sin(r);
        const ins: M = [c * sx, sn * sx, -sn * sy, c * sy, num(g, "10"), num(g, "20")];
        const base: M = [1, 0, 0, 1, -b.bx, -b.by];
        zeichne(b.ents, mul(m, mul(mul(ocs(g), ins), base)), blocks, out, tiefe + 1);
        break;
      }
    }
  }
}

const r05 = (v: number) => Math.round(v * 20) / 20;

/** Douglas–Peucker on a flat polyline: drops points closer than `tol` to the line. */
function vereinfachen(flat: number[], tol: number): number[] {
  const n = flat.length / 2;
  if (n <= 2) return flat;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = flat[2 * a], ay = flat[2 * a + 1], bx = flat[2 * b], by = flat[2 * b + 1];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const px = flat[2 * i], py = flat[2 * i + 1];
      const d = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs(dx * (ay - py) - dy * (ax - px)) / len;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > tol) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(flat[2 * i], flat[2 * i + 1]);
  return out;
}

/** The front view of a DXF and where its terminals are. `ansicht` is missing when the file
 *  has nothing to draw. */
export function ansichtLesen(dxf: string): { ansicht?: GeraeteAnsicht; orte: KlemmenOrte } {
  const { blocks, ents } = lesen(dxf);
  const roh: Roh = { linien: [], flaechen: [], texte: [], zellen: [], kreise: [], senkrecht: [], anker: [] };
  zeichne(ents, ID, blocks, roh, 0);
  const alle = [...roh.linien, ...roh.flaechen].flat();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let k = 0; k + 1 < alle.length; k += 2) {
    minX = Math.min(minX, alle[k]);
    maxX = Math.max(maxX, alle[k]);
    minY = Math.min(minY, alle[k + 1]);
    maxY = Math.max(maxY, alle[k + 1]);
  }
  if (alle.length < 4) {
    minX = 0;
    maxY = 0;
  }
  const X = (x: number) => r05(x - minX);
  const Y = (y: number) => r05(maxY - y);

  // Terminals: a text sits in its cell; the cell's centre is where the wire goes.
  const zelle = (x: number, y: number) =>
    roh.zellen
      .filter((z) => x >= z.x1 - 0.5 && x <= z.x2 + 0.5 && y >= z.y1 - 0.5 && y <= z.y2 + 0.5 && z.x2 - z.x1 < 20)
      .sort((a, b) => (a.x2 - a.x1) * (a.y2 - a.y1) - (b.x2 - b.x1) * (b.y2 - b.y1))[0];
  const texte = roh.anker.map((a) => {
    const z = zelle(a.x, a.y);
    return { t: a.t, x: X(z ? (z.x1 + z.x2) / 2 : a.x), y: Y(z ? (z.y1 + z.y2) / 2 : a.y) };
  });
  // Screws of a terminal block without text: small circles not in a labelled cell.
  const beschriftet = new Set(roh.anker.map((a) => zelle(a.x, a.y)).filter((z) => !!z));
  const schrauben = roh.kreise.filter((k) => {
    const z = zelle(k.x, k.y);
    return k.r < 1.5 && !(z && beschriftet.has(z));
  });
  const bus = schrauben.length === 2
    ? schrauben
        .map((k) => ({ pol: roh.senkrecht.some((l) => Math.abs(l.x - k.x) < 0.3 && l.y2 < k.y) ? ("+" as const) : ("-" as const), x: X(k.x), y: Y(k.y) }))
        .sort((a, b) => a.x - b.x)
    : [];
  if (bus.length === 2 && bus[0].pol === bus[1].pol) {
    // No plus sign found: MDT draws − left of +.
    bus[0].pol = "-";
    bus[1].pol = "+";
  }
  const orte: KlemmenOrte = { texte, bus };
  if (alle.length < 4) return { orte };

  // y down, origin top-left; simplified to 0.05 mm, consecutive equal points dropped.
  const flip = (flat: number[]) => {
    const out: number[] = [];
    for (let k = 0; k + 1 < flat.length; k += 2) {
      const x = X(flat[k]);
      const y = Y(flat[k + 1]);
      const n = out.length;
      if (n && out[n - 2] === x && out[n - 1] === y) continue;
      out.push(x, y);
    }
    return vereinfachen(out, 0.05);
  };
  const linien = roh.linien.map(flip).filter((l) => l.length >= 4);
  const flaechen = roh.flaechen.map(flip).filter((l) => l.length >= 6);
  const texteOut = roh.texte.map((t) => {
    const dy = (t as { dy?: number }).dy ?? 0;
    const out: AnsichtText = { x: X(t.x), y: r05(maxY - t.y + dy), s: r05(t.s), t: t.t };
    if (t.a && t.a !== "start") out.a = t.a;
    if (t.r && Math.abs(t.r) > 0.01) out.r = Math.round(t.r * 10) / 10;
    if (t.klemme) out.klemme = true;
    return out;
  });
  return { ansicht: { w: r05(maxX - minX), h: r05(maxY - minY), linien, flaechen, texte: texteOut }, orte };
}

/** The front view of a DXF. Throws when the file has nothing to draw. */
export function ansichtAusDxf(dxf: string): GeraeteAnsicht {
  const a = ansichtLesen(dxf).ansicht;
  if (!a) throw new Error("In der Datei gibt es keine Zeichnung.");
  return a;
}

/** As SVG markup, for a preview (mm, viewBox of the drawing). */
export function ansichtSvg(a: GeraeteAnsicht, opts: { farbe?: string; strich?: number } = {}): string {
  const farbe = opts.farbe ?? "#000";
  const pts = (l: number[]) => l.map((v) => v.toFixed(2)).join(" ");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${a.w + 2} ${a.h + 2}" width="${(a.w + 2) * 4}" height="${(a.h + 2) * 4}">`,
    `<rect x="-1" y="-1" width="${a.w + 2}" height="${a.h + 2}" fill="#fff"/>`,
    ...a.flaechen.map((l) => `<polygon points="${pts(l)}" fill="${farbe}"/>`),
    ...a.linien.map((l) => `<polyline points="${pts(l)}" fill="none" stroke="${farbe}" stroke-width="${opts.strich ?? 0.25}"/>`),
    ...a.texte.map(
      (t) =>
        `<text x="${t.x}" y="${t.y}" font-size="${t.s}" font-family="Helvetica, Arial, sans-serif" text-anchor="${t.a ?? "start"}"${t.r ? ` transform="rotate(${t.r} ${t.x} ${t.y})"` : ""} fill="${t.klemme ? "#c00" : farbe}">${esc(t.t)}</text>`,
    ),
    "</svg>",
  ].join("\n");
}
