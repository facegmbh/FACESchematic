/**
 * Rooms out of the architect's plan (SPEC-raeume.md).
 *
 * Two things a vector plan carries, and this module reads both:
 *
 *  - The room stamp: a small block of text the architect sets into every room —
 *    number, name, area ("F: 30,49 m²"), room height ("RH: 2,79 m").
 *  - The walls, on their own layer (pdfWalls.ts). A room is the free space around its
 *    stamp that the walls close in.
 *
 * Doors are gaps in the walls. Filling from the stamp would run through them, so the room
 * is found with a brush wider than a door: where a square of that size can stand without
 * touching a wall is the room's core, and the core grown back by half the brush is the room
 * up to its walls. What is narrower than the brush is found with smaller ones afterwards.
 * The stamped area then checks the result, and takes in the neighbour without a stamp when
 * the architect counted two spaces as one room.
 *
 * Everything works in the page's own frame (points, y down) and in real metres, so it is
 * independent of where the plan lies on the sheet. Pure functions, no pdf.js in here.
 */

import type { Vec2 } from "./floorplan";

/** A piece of text with the start of its baseline; any unit, y down. */
export interface StempelText {
  str: string;
  x: number;
  y: number;
  h: number;
  w?: number;
  rotationDeg?: number;
  /** Exact middle of the piece, where the source anchors it there (DXF): lets centred
   *  lines of different length stand as one stamp. */
  cx?: number;
}

export interface RaumStempel {
  /** Middle of the stamp, same unit as the texts. */
  ort: Vec2;
  nummer?: string;
  name: string;
  flaecheM2?: number;
  hoeheM?: number;
}

interface Zeile { x: number; y: number; h: number; text: string; rechts: number; cx?: number }

const FLAECHE = /^(?:F|A|NGF|NF|BF|GF|Fl(?:äche|\.)?)\s*[:=]\s*(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:m\s*[²2]?|qm)\b/i;
const FLAECHE_FREI = /^(\d{1,5}[.,]\d{1,2})\s*(?:m\s*[²2]|qm)(?:\s*(NGF|NF|GF|BGF|NRF|BF))?$/i;
const HOEHE = /^(?:(?:RH|LH|LRH|lichte\s+(?:Raum)?h(?:öhe|\.)?|Raumh(?:öhe|\.)?)\s*[:=]\s*(?:(\d{1,2}[.,]\d{1,2})\s*m\b)?|H\s*[:=]\s*(\d{1,2}[.,]\d{1,2})\s*m\b)/i;
const NUMMER = /^(?:R(?:aum)?\.?\s*)?[A-Z]{0,2}[.\-]?\d{1,3}(?:[.\-]\d{1,3}){0,2}[a-z]?$/;
/** A level mark or a dimension is no room name. */
const KEIN_NAME = /^[\d\s.,±+\-=:/×x]*$|^(?:OKFB|OKRB|OKFF|UKDE|UKRD|UK|OK|BRH|STG)\b/i;

const zahl = (s: string) => Number(s.replace(",", "."));

/** Texts on one baseline, of one size and close together, read as one line. */
function zeilenAus(texte: readonly StempelText[]): Zeile[] {
  const flach = texte.filter((t) => t.str.trim() && Math.abs(t.rotationDeg ?? 0) < 2).slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const zeilen: { teile: StempelText[]; y: number; h: number }[] = [];
  for (const t of flach) {
    const z = zeilen.find((l) => Math.abs(l.y - t.y) < 0.3 * t.h && Math.abs(l.h - t.h) < 0.15 * t.h
      && l.teile.some((o) => t.x - (o.x + (o.w ?? 0)) < 6 * t.h && o.x - (t.x + (t.w ?? 0)) < 6 * t.h));
    if (z) z.teile.push(t);
    else zeilen.push({ teile: [t], y: t.y, h: t.h });
  }
  return zeilen.map((l) => {
    const teile = l.teile.slice().sort((a, b) => a.x - b.x);
    return { x: teile[0].x, y: l.y, h: l.h, text: teile.map((t) => t.str.trim()).join(" "), rechts: Math.max(...teile.map((t) => t.x + (t.w ?? 0))), ...(teile.length === 1 && teile[0].cx !== undefined ? { cx: teile[0].cx } : {}) };
  });
}

/**
 * The room stamps among a page's texts. A stamp is a left-aligned block of lines of one
 * size that names a room and states at least one of number, area, room height.
 */
export function raumStempel(texte: readonly StempelText[]): RaumStempel[] {
  const zeilen = zeilenAus(texte);
  const frei = new Set(zeilen);
  const bloecke: Zeile[][] = [];
  // Lines under each other: same left edge, same size, no more than a blank line apart.
  for (const start of zeilen.slice().sort((a, b) => a.y - b.y)) {
    if (!frei.has(start)) continue;
    const block = [start];
    frei.delete(start);
    // A room number on top is often set a size smaller than the name below it.
    const groesse = (NUMMER.test(start.text) ? 0.3 : 0.15) * start.h;
    for (;;) {
      const letzte = block[block.length - 1];
      const naechste = [...frei].filter((z) => (Math.abs(z.x - start.x) < 0.75 * start.h || (z.cx !== undefined && start.cx !== undefined && Math.abs(z.cx - start.cx) < 0.5 * start.h)) && Math.abs(z.h - start.h) < groesse && z.y > letzte.y && z.y - letzte.y < 2.6 * start.h)
        .sort((a, b) => a.y - b.y)[0];
      if (!naechste) break;
      block.push(naechste);
      frei.delete(naechste);
    }
    bloecke.push(block);
  }

  const out: RaumStempel[] = [];
  for (const block of bloecke) {
    let nummer: string | undefined;
    let flaecheM2: number | undefined;
    let hoeheM: number | undefined;
    let kennzeile = false;
    const namen: string[] = [];
    for (const z of block) {
      const f = FLAECHE.exec(z.text) ?? FLAECHE_FREI.exec(z.text);
      const h = HOEHE.exec(z.text);
      // Several areas in one stamp: the net one is what the walls enclose, else the first.
      if (f) { if (flaecheM2 === undefined || /^(?:NGF|NF|NRF)$/i.test(f[2] ?? "")) flaecheM2 = zahl(f[1]); kennzeile = true; }
      else if (h) { if (h[1] ?? h[2]) hoeheM = zahl(h[1] ?? h[2]); kennzeile = true; }
      else if (nummer === undefined && namen.length === 0 && NUMMER.test(z.text)) nummer = z.text;
      else if (!KEIN_NAME.test(z.text) && !kennzeile) namen.push(z.text);
    }
    if (namen.length === 0 || namen.length > 3) continue;
    // A number alone makes a stamp only in the usual form "0.03"; anything looser is a dimension.
    if (!kennzeile && !(nummer && /\d[.\-]\d/.test(nummer))) continue;
    const x0 = Math.min(...block.map((z) => z.x));
    const x1 = Math.max(...block.map((z) => z.rechts));
    const y0 = block[0].y - block[0].h;
    const y1 = block[block.length - 1].y;
    out.push({ ort: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, nummer, name: namen.join(" "), flaecheM2, hoeheM });
  }
  return out;
}

// ── Outline ─────────────────────────────────────────────────────────

export interface WandStrecke { a: Vec2; b: Vec2 }

export interface UmrissOptionen {
  /** Real metres per unit of the coordinates. */
  mJeEinheit: number;
  /** Size of the page in the coordinates' unit. */
  breite: number;
  hoehe: number;
  /** Raster cell in metres. */
  zelleM?: number;
  /** Widest opening that still counts as a door, metres. */
  tuerM?: number;
  /** Stamped and found area may differ by this share and still agree. */
  toleranz?: number;
  /** Closed areas without a stamp are offered from this size on, m². */
  ohneStempelAbM2?: number;
}

export type RaumPruefen = "flaeche" | "doppelt" | "ohne-umriss";

export interface ErkannterRaum extends RaumStempel {
  /** Outline in the coordinates' unit; missing when the walls do not close the room in. */
  umriss?: Vec2[];
  /** Area of the outline, m². */
  flaecheUmrissM2?: number;
  pruefen?: RaumPruefen;
  /** Closed in by walls but not stamped: offered without a name. */
  ohneStempel?: boolean;
}

/** Walls as a raster: 1 where a wall line runs. */
export interface WandRaster {
  w: number;
  h: number;
  zelleM: number;
  /** Units of the coordinates per cell. */
  einheitJeZelle: number;
  wand: Uint8Array;
  /** Chebyshev distance to the nearest wall cell, in cells (capped). */
  abstand: Uint16Array;
}

export function wandRaster(strecken: readonly WandStrecke[], o: UmrissOptionen): WandRaster {
  const zelleM = o.zelleM ?? 0.025;
  const e = zelleM / o.mJeEinheit;
  const w = Math.ceil(o.breite / e) + 2;
  const h = Math.ceil(o.hoehe / e) + 2;
  const wand = new Uint8Array(w * h);
  const setze = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < w && y < h) wand[y * w + x] = 1; };
  for (const s of strecken) {
    const x0 = s.a.x / e, y0 = s.a.y / e, x1 = s.b.x / e, y1 = s.b.y / e;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
    for (let i = 0; i <= n; i++) setze(Math.floor(x0 + ((x1 - x0) * i) / n), Math.floor(y0 + ((y1 - y0) * i) / n));
  }
  // Chebyshev distance: two passes over the 8-neighbourhood are exact for it.
  const MAX = 65535;
  const abstand = new Uint16Array(w * h).fill(MAX);
  for (let i = 0; i < wand.length; i++) if (wand[i]) abstand[i] = 0;
  const nimm = (i: number, j: number) => { if (abstand[j] + 1 < abstand[i]) abstand[i] = abstand[j] + 1; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (x > 0) nimm(i, i - 1);
    if (y > 0) { nimm(i, i - w); if (x > 0) nimm(i, i - w - 1); if (x < w - 1) nimm(i, i - w + 1); }
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (x < w - 1) nimm(i, i + 1);
    if (y < h - 1) { nimm(i, i + w); if (x < w - 1) nimm(i, i + w + 1); if (x > 0) nimm(i, i + w - 1); }
  }
  return { w, h, zelleM, einheitJeZelle: e, wand, abstand };
}

/** The free space of a plan cut into areas: `id` per cell (0 = none), and each area's size. */
export interface Zerlegung {
  id: Int32Array;
  /** Index = id; entry 0 is unused. */
  flaechen: { zellen: number; amRand: boolean }[];
}

const N8 = (w: number) => [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];

/**
 * Cuts the free space into areas, widest first. For each brush (half side in cells, wide to
 * narrow) the core is where the brush stands clear of every wall and of the areas already
 * found; the core grown back by the brush is the area. So a hall is found whole with the
 * brush that no door lets through, and the corridor beside it with the next smaller one.
 */
export function zerlege(r: WandRaster, pinsel: readonly number[]): Zerlegung {
  const { w, h, wand, abstand } = r;
  const id = new Int32Array(w * h);
  const flaechen: Zerlegung["flaechen"] = [{ zellen: 0, amRand: false }];
  const n8 = N8(w);
  for (const k of pinsel) {
    const kerne: number[] = [];
    for (let i = 0; i < id.length; i++) {
      if (id[i] || wand[i] || abstand[i] <= k) continue;
      const nr = flaechen.length;
      flaechen.push({ zellen: 0, amRand: false });
      id[i] = nr;
      const q = [i];
      for (let p = 0; p < q.length; p++) {
        const c = q[p];
        kerne.push(c);
        const x = c % w;
        if (x > 0) { const j = c - 1; if (!id[j] && !wand[j] && abstand[j] > k) { id[j] = nr; q.push(j); } }
        if (x < w - 1) { const j = c + 1; if (!id[j] && !wand[j] && abstand[j] > k) { id[j] = nr; q.push(j); } }
        if (c >= w) { const j = c - w; if (!id[j] && !wand[j] && abstand[j] > k) { id[j] = nr; q.push(j); } }
        if (c < id.length - w) { const j = c + w; if (!id[j] && !wand[j] && abstand[j] > k) { id[j] = nr; q.push(j); } }
      }
    }
    // All cores of this brush grow back together, so none takes what is another's.
    let front = kerne;
    for (let s = 0; s < k && front.length; s++) {
      const next: number[] = [];
      for (const c of front) {
        const x = c % w;
        for (const d of n8) {
          const j = c + d;
          if (j < 0 || j >= id.length || id[j] || wand[j] || Math.abs((j % w) - x) > 1) continue;
          id[j] = id[c];
          next.push(j);
        }
      }
      front = next;
    }
  }
  for (let i = 0; i < id.length; i++) {
    const f = flaechen[id[i]];
    if (!id[i]) continue;
    f.zellen++;
    const x = i % w;
    if (x === 0 || x === w - 1 || i < w || i >= id.length - w) f.amRand = true;
  }
  return { id, flaechen };
}

/** Clearance in cells a way between two areas must have: a passage of half a metre. The
 *  hollow between a wall's two faces is narrower, so nothing is joined through a wall. */
const durchgang = (r: WandRaster) => Math.floor(0.25 / r.zelleM) - 1;

/** Which areas lie next to each other: touching, or a door reveal (up to `spalt` cells) apart. */
export function nachbarn(r: WandRaster, z: Zerlegung, spalt: number): Map<number, Set<number>> {
  const { w, wand } = r;
  const frei = durchgang(r);
  const lab = Int32Array.from(z.id);
  const n8 = N8(w);
  let front: number[] = [];
  for (let i = 0; i < lab.length; i++) if (lab[i]) front.push(i);
  for (let s = 0; s < spalt && front.length; s++) {
    const next: number[] = [];
    for (const c of front) {
      const x = c % w;
      for (const d of n8) {
        const j = c + d;
        if (j < 0 || j >= lab.length || lab[j] || wand[j] || r.abstand[j] <= frei || Math.abs((j % w) - x) > 1) continue;
        lab[j] = lab[c];
        next.push(j);
      }
    }
    front = next;
  }
  const out = new Map<number, Set<number>>();
  const paar = (a: number, b: number) => {
    if (!a || !b || a === b) return;
    (out.get(a) ?? out.set(a, new Set()).get(a)!).add(b);
    (out.get(b) ?? out.set(b, new Set()).get(b)!).add(a);
  };
  for (let i = 0; i < lab.length; i++) {
    if (!lab[i]) continue;
    if ((i % w) < w - 1) paar(lab[i], lab[i + 1]);
    if (i < lab.length - w) paar(lab[i], lab[i + w]);
  }
  return out;
}

/** The free cells between two neighbouring areas: the door reveal that joins them. */
function bruecke(r: WandRaster, z: Zerlegung, a: number, b: number, spalt: number): number[] {
  const { w, wand } = r;
  const frei = durchgang(r);
  const n8 = N8(w);
  const weit = (nr: number) => {
    const dist = new Map<number, number>();
    let front: number[] = [];
    for (let i = 0; i < z.id.length; i++) if (z.id[i] === nr) front.push(i);
    for (let s = 1; s <= spalt + 2 && front.length; s++) {
      const next: number[] = [];
      for (const c of front) {
        const x = c % w;
        for (const d of n8) {
          const j = c + d;
          if (j < 0 || j >= z.id.length || z.id[j] || wand[j] || r.abstand[j] <= frei || dist.has(j) || Math.abs((j % w) - x) > 1) continue;
          dist.set(j, s);
          next.push(j);
        }
      }
      front = next;
    }
    return dist;
  };
  const da = weit(a), db = weit(b);
  let min = Infinity;
  for (const [c, d] of da) { const e = db.get(c); if (e !== undefined && d + e < min) min = d + e; }
  const out: number[] = [];
  for (const [c, d] of da) { const e = db.get(c); if (e !== undefined && d + e <= min + 2) out.push(c); }
  return out;
}

/** The outer edge of a filled area as a closed polygon along the cell edges, in cells. */
export function randVon(maske: Uint8Array, w: number, h: number): Vec2[] {
  const drin = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && maske[y * w + x] === 1;
  // Directed edges with the area on their right; each corner hands on to the next edge.
  const weiter = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (w + 1) + x;
  const kante = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0);
    const l = weiter.get(k);
    if (l) l.push(key(x1, y1)); else weiter.set(k, [key(x1, y1)]);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!drin(x, y)) continue;
    if (!drin(x, y - 1)) kante(x, y, x + 1, y);
    if (!drin(x + 1, y)) kante(x + 1, y, x + 1, y + 1);
    if (!drin(x, y + 1)) kante(x + 1, y + 1, x, y + 1);
    if (!drin(x - 1, y)) kante(x, y + 1, x, y);
  }
  let beste: Vec2[] = [];
  let besteFlaeche = 0;
  while (weiter.size) {
    const start = weiter.keys().next().value as number;
    const ring: Vec2[] = [];
    let k = start;
    for (;;) {
      const l = weiter.get(k);
      if (!l) break;
      const n = l.pop()!;
      if (l.length === 0) weiter.delete(k);
      ring.push({ x: k % (w + 1), y: Math.floor(k / (w + 1)) });
      k = n;
      if (k === start) break;
    }
    const f = Math.abs(flaecheVon(ring));
    if (f > besteFlaeche) { besteFlaeche = f; beste = ring; }
  }
  return beste;
}

export function flaecheVon(p: readonly Vec2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}

/** A closed polygon with the points dropped that lie within `tol` of the line of their neighbours. */
export function vereinfache(p: readonly Vec2[], tol: number): Vec2[] {
  if (p.length < 4) return p.slice();
  const abstand = (q: Vec2, a: Vec2, b: Vec2) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy);
    return l === 0 ? Math.hypot(q.x - a.x, q.y - a.y) : Math.abs(dy * (q.x - a.x) - dx * (q.y - a.y)) / l;
  };
  const rdp = (pts: Vec2[]): Vec2[] => {
    if (pts.length < 3) return pts;
    let max = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = abstand(pts[i], pts[0], pts[pts.length - 1]); if (d > max) { max = d; at = i; } }
    if (max <= tol) return [pts[0], pts[pts.length - 1]];
    return [...rdp(pts.slice(0, at + 1)).slice(0, -1), ...rdp(pts.slice(at))];
  };
  // Cut the ring at its two farthest-apart points so neither half loses a corner to the cut.
  let a = 0, b = 0, weit = -1;
  for (let i = 0; i < p.length; i++) { const d = Math.hypot(p[i].x - p[0].x, p[i].y - p[0].y); if (d > weit) { weit = d; b = i; } }
  weit = -1;
  for (let i = 0; i < p.length; i++) { const d = Math.hypot(p[i].x - p[b].x, p[i].y - p[b].y); if (d > weit) { weit = d; a = i; } }
  const [i0, i1] = a < b ? [a, b] : [b, a];
  const eins = rdp(p.slice(i0, i1 + 1));
  const zwei = rdp([...p.slice(i1), ...p.slice(0, i0 + 1)]);
  return [...eins.slice(0, -1), ...zwei.slice(0, -1)];
}

/** The direction most wall length runs in, degrees within ±45: what "square" means on this plan. */
export function wandRichtungDeg(strecken: readonly WandStrecke[]): number {
  // Angles repeat every 90°, so they are averaged as vectors of four times the angle.
  let sx = 0, sy = 0;
  for (const s of strecken) {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    const l = Math.hypot(dx, dy);
    if (l === 0) continue;
    const w = 4 * Math.atan2(dy, dx);
    sx += l * Math.cos(w);
    sy += l * Math.sin(w);
  }
  return (Math.atan2(sy, sx) / 4) * (180 / Math.PI);
}

/**
 * The stamped rooms with their outlines. Brushes from wider than a door down to a narrow
 * corridor are tried; the stamped area picks the result, and says when none agrees.
 */
export function raeumeErkennen(stempel: readonly RaumStempel[], strecken: readonly WandStrecke[], o: UmrissOptionen): ErkannterRaum[] {
  // The brush is a square: the plan is turned so that its walls run along the raster.
  const rad = (wandRichtungDeg(strecken) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const hin = (p: Vec2): Vec2 => ({ x: p.x * cos + p.y * sin, y: -p.x * sin + p.y * cos });
  const ecken = [{ x: 0, y: 0 }, { x: o.breite, y: 0 }, { x: 0, y: o.hoehe }, { x: o.breite, y: o.hoehe }].map(hin);
  const ox = Math.min(...ecken.map((p) => p.x)), oy = Math.min(...ecken.map((p) => p.y));
  const vor = (p: Vec2): Vec2 => { const q = hin(p); return { x: q.x - ox, y: q.y - oy }; };
  const zurueck = (p: Vec2): Vec2 => { const x = p.x + ox, y = p.y + oy; return { x: x * cos - y * sin, y: x * sin + y * cos }; };
  const gedreht = strecken.map((s) => ({ a: vor(s.a), b: vor(s.b) }));
  const orte = stempel.map((s) => vor(s.ort));
  const r = wandRaster(gedreht, { ...o, breite: Math.max(...ecken.map((p) => p.x)) - ox, hoehe: Math.max(...ecken.map((p) => p.y)) - oy });
  const tol = o.toleranz ?? 0.05;
  const tuer = o.tuerM ?? 2;
  const zelle2 = r.zelleM * r.zelleM;
  const halb = (m: number) => Math.max(1, Math.ceil(m / r.zelleM / 2));
  const pinsel = [...new Set([tuer + 0.05, 1.3, 1.05, 0.8, 0.55].filter((m) => m <= tuer + 0.05).map(halb))];
  const spalt = Math.ceil(0.5 / r.zelleM);
  const z = zerlege(r, pinsel);
  const neben = nachbarn(r, z, spalt);
  const ganz = r.w * r.h;
  const aussen = (nr: number) => z.flaechen[nr].amRand || z.flaechen[nr].zellen > ganz * 0.6;
  const m2Von = (nr: number) => z.flaechen[nr].zellen * zelle2;

  // The area each stamp stands in; a stamp on a sliver takes the nearest area around it.
  const flaecheAn = (p: Vec2): number => {
    const cx = Math.floor(p.x / r.einheitJeZelle), cy = Math.floor(p.y / r.einheitJeZelle);
    if (cx < 0 || cy < 0 || cx >= r.w || cy >= r.h) return 0;
    for (let d = 0; d <= spalt * 2; d++) {
      for (let y = Math.max(0, cy - d); y <= Math.min(r.h - 1, cy + d); y++) for (let x = Math.max(0, cx - d); x <= Math.min(r.w - 1, cx + d); x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === d && z.id[y * r.w + x]) return z.id[y * r.w + x];
      }
    }
    return 0;
  };
  const eigen = orte.map(flaecheAn);
  const gestempelt = new Map<number, number>();
  for (const nr of eigen) if (nr) gestempelt.set(nr, (gestempelt.get(nr) ?? 0) + 1);

  // A stamp may count several spaces as one room (a kitchen and its scullery behind a door):
  // while the area is short, the neighbour without a stamp that fits best is taken in.
  const vergeben = new Set<number>(gestempelt.keys());
  // Small rooms choose first: what a lobby lacks is a corner, what a kitchen lacks is a room.
  const reihenfolge = eigen.map((_, i) => i).sort((a, b) => (stempel[a].flaecheM2 ?? Infinity) - (stempel[b].flaecheM2 ?? Infinity));
  const teile: ({ glieder: number[]; bruecken: number[] } | undefined)[] = eigen.map(() => undefined);
  for (const i of reihenfolge) teile[i] = (() => {
    const nr = eigen[i];
    if (!nr || aussen(nr)) return undefined;
    const glieder = [nr];
    const bruecken: number[] = [];
    const soll = stempel[i].flaecheM2;
    if (soll === undefined || gestempelt.get(nr)! > 1) return { glieder, bruecken };
    let ist = m2Von(nr);
    while (ist < soll * (1 - tol)) {
      let bester: { nr: number; an: number } | undefined;
      for (const g of glieder) for (const n of neben.get(g) ?? []) {
        if (vergeben.has(n) || aussen(n) || ist + m2Von(n) > soll * (1 + tol)) continue;
        if (!bester || m2Von(n) > m2Von(bester.nr)) bester = { nr: n, an: g };
      }
      if (!bester) break;
      glieder.push(bester.nr);
      vergeben.add(bester.nr);
      bruecken.push(...bruecke(r, z, bester.an, bester.nr, spalt));
      ist += m2Von(bester.nr);
    }
    return { glieder, bruecken };
  })();

  const umrissVon = (glieder: readonly number[], bruecken: readonly number[]) => {
    const drin = new Set(glieder);
    const maske = new Uint8Array(z.id.length);
    let zellen = 0;
    for (let i = 0; i < maske.length; i++) if (drin.has(z.id[i])) { maske[i] = 1; zellen++; }
    for (const c of bruecken) maske[c] = 1;
    const ring = randVon(maske, r.w, r.h);
    // The wall's own cells are not filled: half a cell along the edge belongs to the room.
    const m2 = Math.round((zellen * zelle2 + ring.length * zelle2 * 0.5) * 100) / 100;
    return { m2, umriss: vereinfache(ring, 2.5).map((p) => zurueck({ x: p.x * r.einheitJeZelle, y: p.y * r.einheitJeZelle })) };
  };

  const out: ErkannterRaum[] = stempel.map((s, i) => {
    const t = teile[i];
    if (!t) return { ...s, pruefen: "ohne-umriss" as const };
    const { m2, umriss } = umrissVon(t.glieder, t.bruecken);
    // Two stamps in one outline: a wall is missing between them, or the passage is open.
    const pruefen: RaumPruefen | undefined = gestempelt.get(eigen[i])! > 1 ? "doppelt"
      : s.flaecheM2 !== undefined && Math.abs(m2 - s.flaecheM2) > tol * s.flaecheM2 ? "flaeche" : undefined;
    return { ...s, umriss, flaecheUmrissM2: m2, ...(pruefen ? { pruefen } : {}) };
  });

  // What is closed in and carries no stamp is offered as a room without a name.
  // A recess open to the outside is closed in on three sides only: not a room.
  const mindest = (o.ohneStempelAbM2 ?? 2) / zelle2;
  const beruehrt = nachbarn(r, z, 0);
  for (let nr = 1; nr < z.flaechen.length; nr++) {
    if (vergeben.has(nr) || aussen(nr) || z.flaechen[nr].zellen < mindest) continue;
    if ([...(beruehrt.get(nr) ?? [])].some(aussen)) continue;
    const { m2, umriss } = umrissVon([nr], []);
    if (umriss.length < 3) continue;
    const mitte = umriss.reduce((a, p) => ({ x: a.x + p.x / umriss.length, y: a.y + p.y / umriss.length }), { x: 0, y: 0 });
    out.push({ ort: mitte, name: "", umriss, flaecheUmrissM2: m2, ohneStempel: true });
  }
  return out;
}
