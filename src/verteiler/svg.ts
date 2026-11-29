/**
 * The Verteilerplan layout as SVG, in millimetres — for the screen and for checking a layout
 * by eye. The PDF export draws the same layout with jsPDF (verteilerPdf.ts).
 *
 * Conductor styles follow the Vorbild: phases black, N blue dashed, PE green dash-dotted,
 * junctions as filled dots in the conductor's colour.
 */

import type { VerteilerLeiter } from "../types";
import type { VerteilerBand } from "./layout";
import { SCALE } from "./layout";
import { schaltzeichen, schaltzeichenSvg } from "./schaltzeichen";

export const LEITER_STIL: Record<VerteilerLeiter, { color: string; dash?: string }> = {
  L1: { color: "#000000" },
  L2: { color: "#000000" },
  L3: { color: "#000000" },
  N: { color: "#1d3fd1", dash: "1.6 1" },
  PE: { color: "#2e7d32", dash: "2.2 0.8 0.4 0.8" },
};

const STROKE = 0.25;
/** Klärpunkte ([P], [?]) in amber, as in the sidebar. */
export const KLAERUNG = "#b45309";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** For attribute values: ids come from project files, which anyone can write. */
function attr(s: string): string {
  return esc(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const n = (v: number) => String(Math.round(v * 100) / 100);

/** SVG elements of the band (no <svg> wrapper), optionally only those touching [x1, x2]. */
export function verteilerBandSvg(band: VerteilerBand, opts: { selected?: string } = {}): string {
  const out: string[] = [];
  for (const s of band.schienen) {
    const st = LEITER_STIL[s.leiter];
    out.push(`<line x1="${n(s.x1)}" y1="${n(s.y)}" x2="${n(s.x2)}" y2="${n(s.y)}" stroke="${st.color}" stroke-width="${STROKE}"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""}/>`);
    out.push(`<text x="${n(s.x1 + 1)}" y="${n(s.y - 0.6)}" font-size="1.8" fill="${st.color}" font-family="Liberation Sans, Arial, sans-serif">${esc(s.name)}</text>`);
  }
  for (const l of band.leiter) {
    const st = LEITER_STIL[l.leiter];
    out.push(`<polyline points="${l.pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="none" stroke="${st.color}" stroke-width="${STROKE}"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""}/>`);
    if (l.pfeil && l.pts.length >= 2) {
      const e = l.pts[l.pts.length - 1];
      out.push(`<polygon points="${n(e.x)},${n(e.y)} ${n(e.x - 0.6)},${n(e.y - 1.4)} ${n(e.x + 0.6)},${n(e.y - 1.4)}" fill="${st.color}"/>`);
    }
  }
  for (const p of band.punkte) out.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="0.55" fill="${LEITER_STIL[p.leiter].color}"/>`);
  for (const k of band.kaesten) {
    const data = k.notizId ? ` data-notiz="${attr(k.notizId)}"` : k.abgangId ? ` data-abgang="${attr(k.abgangId)}"` : k.elementId ? ` data-element="${attr(k.elementId)}"` : "";
    // Filled white (not "none") so a click inside a box hits it.
    out.push(`<rect x="${n(k.x)}" y="${n(k.y)}" width="${n(k.w)}" height="${n(k.h)}" fill="${k.gestrichelt || k.leer ? "none" : "#ffffff"}" stroke="#000000" stroke-width="${k.gestrichelt ? 0.18 : STROKE}"${k.gestrichelt ? ' stroke-dasharray="1 0.8"' : ""}${data}/>`);
  }
  for (const l of band.striche) {
    const data = l.elementId ? ` data-element="${attr(l.elementId)}"` : "";
    out.push(`<line x1="${n(l.x1)}" y1="${n(l.y1)}" x2="${n(l.x2)}" y2="${n(l.y2)}" stroke="${l.farbe ?? "#000000"}" stroke-width="${n(l.breite ?? STROKE)}"${l.durchgezogen ? "" : ' stroke-dasharray="1 0.8"'}${data}/>`);
  }
  for (const b of band.bilder ?? []) {
    out.push(`<image x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" href="${attr(b.src)}" preserveAspectRatio="xMidYMid meet"/>`);
  }
  for (const s of band.symbole) {
    const z = schaltzeichen(s.rolle, s.darstellung);
    const color = opts.selected && s.elementId === opts.selected ? "#2563eb" : undefined;
    // An invisible hit area over the whole symbol: a symbol is thin lines, and a click into
    // its middle should still take it.
    const hit = `<rect x="0" y="0" width="${z.width}" height="${z.height}" fill="transparent" stroke="none"/>`;
    out.push(`<g transform="translate(${n(s.x)} ${n(s.y)}) scale(${SCALE})" stroke-linecap="square" stroke-linejoin="bevel" data-element="${attr(s.elementId)}">${hit}${schaltzeichenSvg(z, { color })}</g>`);
  }
  for (const t of band.texte) {
    const anchor = t.anchor === "start" ? "" : ` text-anchor="${t.anchor}"`;
    const rot = t.rot ? ` transform="rotate(${t.rot} ${n(t.x)} ${n(t.y)})"` : "";
    const color = t.klaerung ? KLAERUNG : (opts.selected && (t.elementId === opts.selected || t.notizId === opts.selected)) ? "#2563eb" : "#000000";
    const data = t.notizId ? ` data-notiz="${attr(t.notizId)}" data-text="1"` : t.elementId ? ` data-element="${attr(t.elementId)}" data-text="1"` : t.abgangId ? ` data-abgang="${attr(t.abgangId)}"` : "";
    out.push(`<text x="${n(t.x)}" y="${n(t.y)}" font-size="${n(t.size)}"${t.bold ? ' font-weight="bold"' : ""} fill="${color}" font-family="Liberation Sans, Arial, sans-serif"${anchor}${rot}${data}>${esc(t.text)}</text>`);
  }
  return out.join("\n");
}

/** A whole band as a standalone SVG document, for checks and debugging. */
export function verteilerBandDokument(band: VerteilerBand): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(band.breite)} ${n(band.hoehe)}" width="${n(band.breite * 4)}" height="${n(band.hoehe * 4)}"><rect x="0" y="0" width="${n(band.breite)}" height="${n(band.hoehe)}" fill="#ffffff"/>\n${verteilerBandSvg(band)}\n</svg>\n`;
}
