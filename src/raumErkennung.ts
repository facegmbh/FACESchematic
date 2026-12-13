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
 * is first found with a brush wider than a door: where a square of that size can stand
 * without touching a wall is the room's core, and the core grown back by half the brush is
 * the room up to its walls. A room narrower than the brush is tried with smaller ones; the
 * stamped area then says which result is the room.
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
}

export interface RaumStempel {
  /** Middle of the stamp, same unit as the texts. */
  ort: Vec2;
  nummer?: string;
  name: string;
  flaecheM2?: number;
  hoeheM?: number;
}

interface Zeile { x: number; y: number; h: number; text: string; rechts: number }

const FLAECHE = /^(?:F|A|NGF|NF|BF|GF|Fl(?:äche|\.)?)\s*[:=]\s*(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:m\s*[²2]?|qm)\b/i;
const FLAECHE_FREI = /^(\d{1,5}[.,]\d{1,2})\s*(?:m\s*[²2]|qm)$/i;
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
    return { x: teile[0].x, y: l.y, h: l.h, text: teile.map((t) => t.str.trim()).join(" "), rechts: Math.max(...teile.map((t) => t.x + (t.w ?? 0))) };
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
    for (;;) {
      const letzte = block[block.length - 1];
      const naechste = [...frei].filter((z) => Math.abs(z.x - start.x) < 0.5 * start.h && Math.abs(z.h - start.h) < 0.15 * start.h && z.y > letzte.y && z.y - letzte.y < 2.6 * start.h)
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
      if (f) { flaecheM2 = zahl(f[1]); kennzeile = true; }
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
}

export type RaumPruefen = "flaeche" | "doppelt" | "ohne-umriss";

export interface ErkannterRaum extends RaumStempel {
  /** Outline in the coordinates' unit; missing when the walls do not close the room in. */
  umriss?: Vec2[];
  /** Area of the outline, m². */
  flaecheUmrissM2?: number;
  pruefen?: RaumPruefen;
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

interface Flaeche { maske: Uint8Array; zellen: number; amRand: boolean }

/**
 * The room around a cell, found with a square brush of half side `k` cells: the core is
 * where the brush stands clear of every wall, and the room is the core grown back by `k`
 * through free cells.
 */
export function fuelle(r: WandRaster, sx: number, sy: number, k: number): Flaeche | undefined {
  const { w, h, wand, abstand } = r;
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return undefined;
  const N8 = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const amKante = (i: number) => { const x = i % w; return x === 0 || x === w - 1 || i < w || i >= w * (h - 1); };
  const schritte = (von: number[], gesehen: Uint8Array, n: number, stopp?: (i: number) => boolean): number | undefined => {
    let front = von;
    for (let s = 0; s < n && front.length; s++) {
      const next: number[] = [];
      for (const i of front) {
        const x = i % w;
        for (const d of N8) {
          const j = i + d;
          if (j < 0 || j >= wand.length) continue;
          const jx = j % w;
          if (Math.abs(jx - x) > 1 || wand[j] || gesehen[j]) continue;
          gesehen[j] = 1;
          if (stopp?.(j)) return j;
          next.push(j);
        }
      }
      front = next;
    }
    return undefined;
  };

  // The nearest place around the stamp where the brush fits.
  const start = sy * w + sx;
  const passt = (i: number) => abstand[i] > k;
  let kern0: number | undefined = !wand[start] && passt(start) ? start : undefined;
  if (kern0 === undefined) {
    const gesehen = new Uint8Array(wand.length);
    gesehen[start] = 1;
    kern0 = schritte([start], gesehen, k + 1, passt);
  }
  if (kern0 === undefined) return undefined;

  // The core: every place the brush reaches from there without crossing a wall.
  const maske = new Uint8Array(wand.length);
  const kern: number[] = [kern0];
  maske[kern0] = 1;
  let amRand = false;
  for (let q = 0; q < kern.length; q++) {
    const i = kern[q];
    if (amKante(i)) amRand = true;
    for (const d of [-1, 1, -w, w]) {
      const j = i + d;
      if (j < 0 || j >= wand.length || maske[j] || !passt(j) || Math.abs((j % w) - (i % w)) > 1) continue;
      maske[j] = 1;
      kern.push(j);
    }
  }
  // Grown back to the walls.
  schritte(kern, maske, k);
  let zellen = 0;
  for (let i = 0; i < maske.length; i++) if (maske[i]) { zellen++; if (amKante(i)) amRand = true; }
  return { maske, zellen, amRand };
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
  const ganz = r.w * r.h;
  const zelleVon = (p: Vec2) => ({ x: Math.floor(p.x / r.einheitJeZelle), y: Math.floor(p.y / r.einheitJeZelle) });
  const gefunden = stempel.map((s, i) => {
    const c = zelleVon(orte[i]);
    let beste: { f: Flaeche; m2: number; ring: Vec2[] } | undefined;
    for (const k of pinsel) {
      const f = fuelle(r, c.x, c.y, k);
      if (!f || f.amRand || f.zellen > ganz * 0.6) continue;
      if (s.flaecheM2 !== undefined && f.zellen * zelle2 > s.flaecheM2 * 3) continue;
      const ring = randVon(f.maske, r.w, r.h);
      // The wall's own cells are not filled: half a cell along the edge belongs to the room.
      const m2 = f.zellen * zelle2 + ring.length * zelle2 * 0.5;
      if (s.flaecheM2 === undefined) { beste = { f, m2, ring }; break; }
      if (!beste || Math.abs(m2 - s.flaecheM2) < Math.abs(beste.m2 - s.flaecheM2)) beste = { f, m2, ring };
      if (Math.abs(m2 - s.flaecheM2) <= tol * s.flaecheM2) break;
    }
    return beste;
  });
  return stempel.map((s, i) => {
    const g = gefunden[i];
    if (!g) return { ...s, pruefen: "ohne-umriss" as const };
    const ring = vereinfache(g.ring, 2.5).map((p) => zurueck({ x: p.x * r.einheitJeZelle, y: p.y * r.einheitJeZelle }));
    const m2 = Math.round(g.m2 * 100) / 100;
    // Two stamps in one outline: a wall is missing between them, or the passage is open.
    const doppelt = stempel.some((_, j) => {
      if (j === i || !gefunden[j]) return false;
      const andere = zelleVon(orte[j]), eigene = zelleVon(orte[i]);
      return g.f.maske[andere.y * r.w + andere.x] === 1 && gefunden[j]!.f.maske[eigene.y * r.w + eigene.x] === 1;
    });
    const pruefen: RaumPruefen | undefined = doppelt ? "doppelt" : s.flaecheM2 !== undefined && Math.abs(m2 - s.flaecheM2) > tol * s.flaecheM2 ? "flaeche" : undefined;
    return { ...s, umriss: ring, flaecheUmrissM2: m2, ...(pruefen ? { pruefen } : {}) };
  });
}
