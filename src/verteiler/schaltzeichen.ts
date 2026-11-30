/**
 * The Schaltzeichen of the Verteilerplan (SPEC-stromlaufplan-symbole.md).
 *
 * A plan asks for a role and a representation — `schaltzeichen("ls-1p", "allpolig")` — and
 * gets the drawing as plain shapes, its size and its terminals. Coordinates are QElectroTech
 * units with the origin top left; one grid step is 10 units, and every terminal lies on the
 * grid, so a conductor drawn on the grid meets it exactly.
 *
 * The drawings come from tools/schaltzeichen.mjs (schaltzeichen.generated.ts). They are plain
 * data on purpose: the screen draws them as SVG (schaltzeichenSvg), the PDF export draws the
 * same shapes with jsPDF — neither needs to load or parse anything.
 */

import { SCHALTZEICHEN } from "./schaltzeichen.generated";

export type Darstellung = "allpolig" | "einpolig";

/** The conductor a terminal belongs to. Single-line symbols carry "L"; coils carry A1/A2;
 *  contacts 11/12/14; a power supply +/−. */
export type SchaltzeichenPol = "L1" | "L2" | "L3" | "N" | "PE" | "L" | "A1" | "A2" | "11" | "12" | "14" | "+" | "-";

export interface SchaltzeichenTerminal {
  /** As printed in the source drawing ("IN.1", "T3", "A1"). */
  name: string;
  x: number;
  y: number;
  /** The direction a conductor leaves the symbol in: n = up (the feeding side), s = down. */
  dir: "n" | "s" | "e" | "w";
  pole: SchaltzeichenPol;
}

interface ShapeStyle {
  stroke: string;
  width: number;
  dash: string | null;
  fill: string;
}

export type SchaltzeichenShape =
  | ({ k: "line"; x1: number; y1: number; x2: number; y2: number } & ShapeStyle)
  | ({ k: "poly"; pts: { x: number; y: number }[]; closed: boolean } & ShapeStyle)
  | ({ k: "ellipse"; cx: number; cy: number; rx: number; ry: number } & ShapeStyle)
  | ({ k: "path"; d: (string | number)[][] } & ShapeStyle)
  | { k: "text"; x: number; y: number; size: number; lines: string[]; rot: number; color: string };

export interface Schaltzeichen {
  /** What the plan calls it ("Leitungsschutzschalter 1P"). */
  name: string;
  /** "qet:<path>" in the QElectroTech collection, or "eigen:<file>" for FACE's own. */
  source: string;
  /** The name the source gives it. */
  sourceName: string;
  width: number;
  height: number;
  terminals: SchaltzeichenTerminal[];
  shapes: SchaltzeichenShape[];
}

/** Every role, in the order of the role table. */
export const SCHALTZEICHEN_ROLLEN: readonly string[] = [
  ...new Set(Object.keys(SCHALTZEICHEN).map((key) => key.slice(0, key.indexOf("/")))),
];

/** Is this role drawn in this representation? Coils and contacts exist only allpolig. */
export function hatSchaltzeichen(rolle: string, darstellung: Darstellung): boolean {
  return `${rolle}/${darstellung}` in SCHALTZEICHEN;
}

/** The symbol for a role. An unknown role is a programming error, not a user's, and throws. */
export function schaltzeichen(rolle: string, darstellung: Darstellung): Schaltzeichen {
  const z = SCHALTZEICHEN[`${rolle}/${darstellung}`];
  if (!z) throw new Error(`No Schaltzeichen "${rolle}" (${darstellung}).`);
  return z;
}

/** The terminals of one side, left to right: "n" the feeding side, "s" the outgoing. */
export function anschluesse(z: Schaltzeichen, dir: SchaltzeichenTerminal["dir"]): SchaltzeichenTerminal[] {
  return z.terminals.filter((t) => t.dir === dir).sort((a, b) => a.x - b.x || a.y - b.y);
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The symbol's shapes as SVG elements, in its own coordinates. `color` replaces black, for
 *  a selected or highlighted symbol on screen. */
export function schaltzeichenSvg(z: Schaltzeichen, { color }: { color?: string } = {}): string {
  const c = (v: string) => (color && v === "#000000" ? color : v);
  const stroke = (s: ShapeStyle) =>
    s.stroke === "none"
      ? ' stroke="none"'
      : ` stroke="${c(s.stroke)}" stroke-width="${s.width}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}`;
  return z.shapes
    .map((s) => {
      switch (s.k) {
        case "line":
          return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" fill="none"${stroke(s)}/>`;
        case "poly": {
          const pts = s.pts.map((p) => `${p.x},${p.y}`).join(" ");
          return `<${s.closed ? "polygon" : "polyline"} points="${pts}" fill="${c(s.fill)}"${stroke(s)}/>`;
        }
        case "ellipse":
          return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="${c(s.fill)}"${stroke(s)}/>`;
        case "path":
          return `<path d="${s.d.map(([op, ...v]) => op + v.join(" ")).join("")}" fill="${c(s.fill)}"${stroke(s)}/>`;
        case "text": {
          const rot = s.rot ? ` transform="rotate(${s.rot} ${s.x} ${s.y})"` : "";
          const body =
            s.lines.length === 1
              ? esc(s.lines[0])
              : s.lines.map((l, i) => `<tspan x="${s.x}" dy="${i === 0 ? 0 : Math.round(s.size * 115) / 100}">${esc(l)}</tspan>`).join("");
          return `<text x="${s.x}" y="${s.y}" font-family="Liberation Sans, Arial, Helvetica, sans-serif" font-size="${s.size}" fill="${c(s.color)}"${rot}>${body}</text>`;
        }
      }
    })
    .join("");
}
