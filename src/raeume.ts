/**
 * Rooms on a floor plan (SPEC-raeume.md): from what the detection yields in the page's own
 * frame to rooms on the sheet, and what a point on the sheet stands in.
 */
import { underlayPointToSheet, type Vec2 } from "./floorplan";
import type { PdfPageGeometry } from "./pdfWalls";
import { flaecheVon, raeumeErkennen, raumStempel } from "./raumErkennung";
import type { FloorplanPage, FloorplanRoom, FloorplanUnderlay } from "./types";

export function naechsteRaumId(rooms: readonly { id: string }[]): string {
  const vergeben = new Set(rooms.map((r) => r.id));
  let n = rooms.length + 1;
  while (vergeben.has(`raum-${n}`)) n++;
  return `raum-${n}`;
}

/** Area of a room's outline in m², at the plan's scale. */
export function raumFlaecheM2(room: Pick<FloorplanRoom, "umrissMm">, scaleDenominator: number): number | undefined {
  if (!room.umrissMm || room.umrissMm.length < 3) return undefined;
  const k = scaleDenominator / 1000;
  return Math.round(Math.abs(flaecheVon(room.umrissMm)) * k * k * 100) / 100;
}

/** "0.03 Küche" */
export function raumTitel(room: Pick<FloorplanRoom, "nummer" | "name">): string {
  return [room.nummer, room.name].filter(Boolean).join(" ");
}

function liegtIn(p: Vec2, ring: readonly Vec2[]): boolean {
  let drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) drin = !drin;
  }
  return drin;
}

/** The room a point on the sheet stands in: the smallest outline around it. Offered areas
 *  without a name do not count. */
export function raumAn(page: Pick<FloorplanPage, "rooms">, p: Vec2): FloorplanRoom | undefined {
  let bester: FloorplanRoom | undefined;
  let flaeche = Infinity;
  for (const r of page.rooms ?? []) {
    if (r.vorschlag || !r.umrissMm || r.umrissMm.length < 3 || !liegtIn(p, r.umrissMm)) continue;
    const f = Math.abs(flaecheVon(r.umrissMm));
    if (f < flaeche) { flaeche = f; bester = r; }
  }
  return bester;
}

/** Room height at a point: the room's own, else the plan's. */
export function raumHoeheAn(page: Pick<FloorplanPage, "rooms" | "deckenhoeheM">, p: Vec2): number | undefined {
  return raumAn(page, p)?.hoeheM ?? page.deckenhoeheM;
}

/**
 * The room around a point, from the walls drawn on the plan: what the room tool fills on a
 * double click. Undefined where the walls do not close the point in.
 */
export function raumAusWaenden(page: Pick<FloorplanPage, "walls" | "scaleDenominator">, p: Vec2): Vec2[] | undefined {
  const walls = (page.walls ?? []).filter((w) => !w.hidden && w.pointsMm.length >= 2);
  if (walls.length === 0) return undefined;
  // Both faces of every wall, its ends and its axis: the room ends at the face, and the axis
  // closes the notch the faces leave at an outer corner.
  const strecken: { a: Vec2; b: Vec2 }[] = [];
  for (const w of walls) {
    const halb = w.thicknessMm / page.scaleDenominator / 2;
    for (let i = 1; i < w.pointsMm.length; i++) {
      const a = w.pointsMm[i - 1], b = w.pointsMm[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 1e-6) continue;
      const nx = (-(b.y - a.y) / l) * halb, ny = ((b.x - a.x) / l) * halb;
      const a1 = { x: a.x + nx, y: a.y + ny }, a2 = { x: a.x - nx, y: a.y - ny };
      const b1 = { x: b.x + nx, y: b.y + ny }, b2 = { x: b.x - nx, y: b.y - ny };
      strecken.push({ a, b }, { a: a1, b: b1 }, { a: a2, b: b2 }, { a: a1, b: a2 }, { a: b1, b: b2 });
    }
  }
  // Only as much of the sheet as the walls take, with air around them to tell inside from outside.
  const rand = 3000 / page.scaleDenominator;
  const xs = strecken.flatMap((s) => [s.a.x, s.b.x]), ys = strecken.flatMap((s) => [s.a.y, s.b.y]);
  const x0 = Math.min(...xs) - rand, y0 = Math.min(...ys) - rand;
  const breite = Math.max(...xs) + rand - x0, hoehe = Math.max(...ys) + rand - y0;
  const q = { x: p.x - x0, y: p.y - y0 };
  if (q.x < 0 || q.y < 0 || q.x > breite || q.y > hoehe) return undefined;
  const rein = (v: Vec2): Vec2 => ({ x: v.x - x0, y: v.y - y0 });
  const [raum] = raeumeErkennen([{ ort: q, name: "" }], strecken.map((s) => ({ a: rein(s.a), b: rein(s.b) })), {
    mJeEinheit: page.scaleDenominator / 1000, breite, hoehe, ohneStempelAbM2: Infinity,
  });
  return raum?.umriss?.map((v) => ({ x: Math.round((v.x + x0) * 100) / 100, y: Math.round((v.y + y0) * 100) / 100 }));
}

/** Device node → the plan room its symbol stands in, over all floorplans. The first plan
 *  that places a device in a room names it. */
export function planRaumJeGeraet(pages: readonly { type?: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of pages) {
    if (p.type !== "floorplan") continue;
    const page = p as FloorplanPage;
    if (!page.rooms?.length) continue;
    for (const s of page.symbols ?? []) {
      if (!s.deviceNodeId || out.has(s.deviceNodeId)) continue;
      const r = raumAn(page, s.positionMm);
      if (r) out.set(s.deviceNodeId, raumTitel(r));
    }
  }
  return out;
}

/** The room a sound system plays in: the one most of the given points (the loudspeakers)
 *  stand in, with what the reverberant field needs of it. No volume without a height. */
export function raumFuerBeschallung(
  page: Pick<FloorplanPage, "rooms" | "deckenhoeheM" | "scaleDenominator">,
  punkte: readonly Vec2[],
): { room: FloorplanRoom; flaecheM2: number; hoeheM?: number; volumenM3?: number } | undefined {
  const stimmen = new Map<string, { room: FloorplanRoom; n: number }>();
  for (const p of punkte) {
    const r = raumAn(page, p);
    if (!r) continue;
    const s = stimmen.get(r.id) ?? { room: r, n: 0 };
    s.n += 1;
    stimmen.set(r.id, s);
  }
  let bester: { room: FloorplanRoom; n: number } | undefined;
  for (const s of stimmen.values()) if (!bester || s.n > bester.n) bester = s;
  if (!bester) return undefined;
  const flaecheM2 = raumFlaecheM2(bester.room, page.scaleDenominator);
  if (flaecheM2 === undefined) return undefined;
  const hoeheM = bester.room.hoeheM ?? page.deckenhoeheM;
  return {
    room: bester.room,
    flaecheM2,
    ...(hoeheM !== undefined && hoeheM > 0 ? { hoeheM, volumenM3: Math.round(flaecheM2 * hoeheM) } : {}),
  };
}

export interface RaeumeAusPlanOptionen {
  underlay: Pick<FloorplanUnderlay, "positionMm" | "sizeMm" | "rotationDeg">;
  scaleDenominator: number;
  /** Layers the walls are on. Undefined or empty = no wall layer: stamps only. */
  layerIds?: ReadonlySet<string>;
}

/** The rooms a PDF page yields, on the sheet. */
export function raeumeAusPlan(geometry: Pick<PdfPageGeometry, "segments" | "texts" | "widthPt" | "heightPt">, o: RaeumeAusPlanOptionen): Omit<FloorplanRoom, "id">[] {
  // Point frame → paper mm, as for the walls: the underlay keeps the page's aspect.
  const k = o.underlay.sizeMm.w / geometry.widthPt;
  const aufBlatt = (p: Vec2): Vec2 => {
    const q = underlayPointToSheet(o.underlay, { x: p.x * k, y: p.y * k });
    return { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 };
  };
  const strecken = o.layerIds?.size ? geometry.segments.filter((s) => s.layerId && o.layerIds!.has(s.layerId)) : [];
  const erkannt = raeumeErkennen(raumStempel(geometry.texts), strecken, {
    mJeEinheit: (k * o.scaleDenominator) / 1000, breite: geometry.widthPt, hoehe: geometry.heightPt,
  });
  return erkannt.map((r) => ({
    ...(r.nummer ? { nummer: r.nummer } : {}),
    name: r.name,
    ...(r.umriss ? { umrissMm: r.umriss.map(aufBlatt) } : {}),
    ortMm: aufBlatt(r.ort),
    ...(r.hoeheM !== undefined ? { hoeheM: r.hoeheM } : {}),
    ...(r.flaecheM2 !== undefined ? { flaecheStempelM2: r.flaecheM2 } : {}),
    quelle: "erkannt" as const,
    ...(r.pruefen ? { pruefen: r.pruefen } : {}),
    ...(r.ohneStempel ? { vorschlag: true } : {}),
  }));
}

/**
 * Detected rooms taken into a plan that may have rooms already: what was drawn or changed by
 * hand stays, what was only detected is replaced, and nothing new lands inside a room that stays.
 */
export function raeumeUebernehmen(alt: readonly FloorplanRoom[], neu: readonly Omit<FloorplanRoom, "id">[]): FloorplanRoom[] {
  const bleibt = alt.filter((r) => r.quelle !== "erkannt" || r.geaendert);
  const out: FloorplanRoom[] = [...bleibt];
  for (const r of neu) {
    if (bleibt.some((b) => b.umrissMm && b.umrissMm.length >= 3 && liegtIn(r.ortMm, b.umrissMm))) continue;
    out.push({ ...r, id: naechsteRaumId(out) });
  }
  return out;
}

/** Rooms that count (named) and what there is to look at. */
export function raeumeZaehler(rooms: readonly FloorplanRoom[]): { raeume: number; pruefen: number; vorschlaege: number } {
  return {
    raeume: rooms.filter((r) => !r.vorschlag).length,
    pruefen: rooms.filter((r) => !r.vorschlag && r.pruefen).length,
    vorschlaege: rooms.filter((r) => r.vorschlag).length,
  };
}
