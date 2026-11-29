/** Types for tools/qetElement.mjs, so the tests under src/ can import it. */
export class QetSkip extends Error {}
export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}
export function parseXml(xml: string): XmlNode;
export function germanName(node: XmlNode): string | undefined;
export function parseStyle(style?: string): { stroke: string; width: number; dash: string | null; fill: string };
export function arcPath(
  x: number,
  y: number,
  w: number,
  h: number,
  start: number,
  span: number,
): { d: string | null; cx: number; cy: number; rx: number; ry: number; points: { x: number; y: number }[] };
export function elmtToSvg(xml: string): { name: string; svg: string; width: number; height: number };
export function arcBezier(cx: number, cy: number, rx: number, ry: number, start: number, span: number): (string | number)[][];

/** A Schaltzeichen shape: plain values that SVG and jsPDF can both draw. */
export interface QetShapeStyle { stroke: string; width: number; dash: string | null; fill: string }
export type QetShape =
  | ({ k: "line"; x1: number; y1: number; x2: number; y2: number } & QetShapeStyle)
  | ({ k: "poly"; pts: { x: number; y: number }[]; closed: boolean } & QetShapeStyle)
  | ({ k: "ellipse"; cx: number; cy: number; rx: number; ry: number } & QetShapeStyle)
  | ({ k: "path"; d: (string | number)[][] } & QetShapeStyle)
  | { k: "text"; x: number; y: number; size: number; lines: string[]; rot: number; color: string };
export interface QetTerminal { name: string; x: number; y: number; dir: "n" | "s" | "e" | "w" }
export function elmtToSchaltzeichen(
  xml: string,
  options?: { grid?: number },
): { name: string; shapes: QetShape[]; terminals: QetTerminal[]; width: number; height: number };
