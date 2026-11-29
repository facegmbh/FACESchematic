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
