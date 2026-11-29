/**
 * One QElectroTech element (.elmt) → one plan symbol (SVG).
 *
 * An .elmt file is a flat list of drawing primitives in QElectroTech's own coordinates (Qt
 * scene pixels, y down): line, rect, ellipse, circle, arc, polygon, text. This module turns
 * exactly those into SVG and nothing else. Every value is read as a number or looked up in a
 * fixed table — no attribute of the source reaches the output as text, apart from the
 * escaped content of a <text>. A file with anything this does not know is refused as a
 * whole, so a symbol is either drawn completely or not offered at all.
 *
 * What is dropped on purpose:
 *  - dynamic_text — the label field QElectroTech fills in per diagram; our plan labels the
 *    symbol itself.
 *  - terminal — connection points; a plan symbol has none.
 *  - uuid, names, informations, kindInformations — metadata, read separately.
 *
 * Drawing rules follow QElectroTech's own painting code (sources/editor/graphicspart/):
 *  - arc: Qt drawArc — rect x/y/width/height, start and span in degrees, 0° at three
 *    o'clock, positive span COUNTER-clockwise on screen. Never filled.
 *  - line ends (partline.cpp, fourEndPoints): circle, diamond, simple, triangle, each sized
 *    by length1/length2, and the line itself shortened to meet them.
 *  - line-weight: thin = hairline (drawn 0.5), normal 1, hight 2, eleve 5.
 *  - text: x/y is the left end of the baseline, font size in points, rotation clockwise
 *    about that point.
 *
 * Black is always written "#000000": src/symbolTint.ts recolours exactly that.
 */

export class QetSkip extends Error {}

// ── A small XML reader ────────────────────────────────────────────────────────────────
// .elmt files are plain, flat XML. No DOCTYPE, no entities beyond the five predefined and
// numeric references — anything else is refused rather than interpreted.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, ref) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) throw new QetSkip(`bad character reference ${whole}`);
      return String.fromCodePoint(code);
    }
    if (!(ref in ENTITIES)) throw new QetSkip(`unknown entity ${whole}`);
    return ENTITIES[ref];
  });
}

/** Parse into { tag, attrs, children, text }. Throws QetSkip on anything unexpected. */
export function parseXml(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new QetSkip("DOCTYPE/ENTITY not allowed");
  const src = xml.replace(/^﻿/, "").replace(/<\?xml[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const root = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const tagRe = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    const textEnd = lt === -1 ? src.length : lt;
    if (textEnd > i) stack[stack.length - 1].text += decodeEntities(src.slice(i, textEnd));
    if (lt === -1) break;
    if (src.startsWith("<![CDATA[", lt)) {
      const end = src.indexOf("]]>", lt);
      if (end === -1) throw new QetSkip("unterminated CDATA");
      stack[stack.length - 1].text += src.slice(lt + 9, end);
      i = end + 3;
      continue;
    }
    tagRe.lastIndex = lt;
    const m = tagRe.exec(src);
    if (!m) throw new QetSkip(`malformed tag at ${lt}`);
    const [whole, closing, tag, rawAttrs, selfClosing] = m;
    i = lt + whole.length;
    if (closing) {
      const open = stack.pop();
      if (!open || open.tag !== tag || stack.length === 0) throw new QetSkip(`unbalanced </${tag}>`);
      continue;
    }
    const attrs = {};
    for (const a of rawAttrs.matchAll(/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[a[1]] = decodeEntities(a[2] ?? a[3]);
    }
    const node = { tag, attrs, children: [], text: "" };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  if (stack.length !== 1) throw new QetSkip("unclosed element");
  return root;
}

// ── Names ─────────────────────────────────────────────────────────────────────────────

/** The German name of an element or a qet_directory, else English, else undefined. */
export function germanName(node) {
  const names = findChild(node, "names");
  if (!names) return undefined;
  const pick = (lang) => names.children.find((n) => n.tag === "name" && n.attrs.lang === lang)?.text.trim();
  return pick("de") || pick("en") || undefined;
}

function findChild(node, tag) {
  for (const c of node.children) {
    if (c.tag === tag) return c;
    const deeper = findChild(c, tag);
    if (deeper) return deeper;
  }
  return undefined;
}

// ── Style ─────────────────────────────────────────────────────────────────────────────

/** QElectroTech's named colours (customelementgraphicpart.cpp), as #rrggbb. */
const NAMED = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#00ff00",
  blue: "#0000ff",
  gray: "#a0a0a4",
  brun: "#612c00",
  yellow: "#ffff00",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  lightgray: "#c0c0c0",
  orange: "#ff8000",
  purple: "#881ca8",
};

/** Qt's hatch brushes, as SVG patterns: black hairlines on a 4-unit repeat. */
const HATCH = {
  hor: '<path d="M0 2H4"/>',
  ver: '<path d="M2 0V4"/>',
  bdiag: '<path d="M0 4L4 0M-1 1L1 -1M3 5L5 3"/>',
  fdiag: '<path d="M0 0L4 4M-1 3L1 5M3 -1L5 1"/>',
};

function hatchDefs(body) {
  const used = [...new Set([...body.matchAll(/url\(#qet-hatch-(\w+)\)/g)].map((m) => m[1]))].sort();
  if (!used.length) return "";
  const patterns = used.map(
    (k) => `<pattern id="qet-hatch-${k}" width="4" height="4" patternUnits="userSpaceOnUse"><g stroke="#000000" stroke-width="0.4" fill="none">${HATCH[k]}</g></pattern>`,
  );
  return `<defs>${patterns.join("")}</defs>\n`;
}

const WEIGHT = { none: 0, thin: 0.5, normal: 1, hight: 2, eleve: 5 };
const DASH = { normal: null, dashed: "4 2", dotted: "1 2", dashdotted: "4 2 1 2" };

export function parseStyle(style = "") {
  const out = { stroke: NAMED.black, width: 1, dash: null, fill: "none" };
  for (const part of style.split(";")) {
    if (!part.trim()) continue;
    const [key, value = ""] = part.split(":").map((s) => s.trim());
    if (key === "line-style") {
      if (!(value in DASH)) throw new QetSkip(`line-style ${value}`);
      out.dash = DASH[value];
    } else if (key === "line-weight") {
      if (!(value in WEIGHT)) throw new QetSkip(`line-weight ${value}`);
      out.width = WEIGHT[value];
    } else if (key === "filling") {
      if (value === "none" || value === "") out.fill = "none";
      else if (value in NAMED) out.fill = NAMED[value];
      else if (value in HATCH) out.fill = `url(#qet-hatch-${value})`;
      else throw new QetSkip(`filling ${value}`);
    } else if (key === "color") {
      if (value === "none") out.stroke = "none";
      else if (value in NAMED) out.stroke = NAMED[value];
      else throw new QetSkip(`color ${value}`);
    } else {
      throw new QetSkip(`style ${key}`);
    }
  }
  if (out.width === 0) out.stroke = "none";
  return out;
}

function strokeAttrs(st, { fill = st.fill } = {}) {
  let s = ` fill="${fill}"`;
  if (st.stroke === "none") return `${s} stroke="none"`;
  s += ` stroke="${st.stroke}" stroke-width="${fmt(st.width)}"`;
  if (st.dash) s += ` stroke-dasharray="${st.dash}"`;
  return s;
}

// ── Numbers and the bounding box ───────────────────────────────────────────────────────

function num(attrs, key, fallback) {
  const raw = attrs[key];
  if (raw === undefined) {
    if (fallback !== undefined) return fallback;
    throw new QetSkip(`missing ${key}`);
  }
  if (!/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(raw)) throw new QetSkip(`${key}="${raw}" is not a number`);
  const v = Number(raw);
  if (!Number.isFinite(v) || Math.abs(v) > 1e5) throw new QetSkip(`${key}="${raw}" out of range`);
  return v;
}

/** Two decimals, no trailing zeros, no "-0". */
function fmt(v) {
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}

class Box {
  minX = Infinity;
  minY = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;
  add(x, y, pad = 0) {
    this.minX = Math.min(this.minX, x - pad);
    this.minY = Math.min(this.minY, y - pad);
    this.maxX = Math.max(this.maxX, x + pad);
    this.maxY = Math.max(this.maxY, y + pad);
  }
  get empty() {
    return !(this.maxX >= this.minX && this.maxY >= this.minY);
  }
}

const halfStroke = (st) => (st.stroke === "none" ? 0 : st.width / 2);

// ── Primitives ────────────────────────────────────────────────────────────────────────

/** partline.cpp fourEndPoints: O on the line `length` in from the end, A twice that, B/C
 *  beside O. */
function fourEndPoints(end, other, length) {
  const vx = end.x - other.x;
  const vy = end.y - other.y;
  const len = Math.hypot(vx, vy);
  const u = { x: (vx / len) * length, y: (vy / len) * length };
  const v = { x: -u.y, y: u.x };
  const o = { x: end.x - u.x, y: end.y - u.y };
  return [o, { x: o.x - u.x, y: o.y - u.y }, { x: o.x + v.x, y: o.y + v.y }, { x: o.x - v.x, y: o.y - v.y }];
}

const END_LENGTHS = { none: 0, circle: 2, diamond: 2, simple: 1, triangle: 1 };

function lineEnd(type, end, other, length, st, lineLength, box) {
  const [o, a, b, c] = fourEndPoints(end, other, length);
  const hs = halfStroke(st);
  const pts = (list) => list.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" ");
  let shape = "";
  let meet = end;
  if (type === "circle") {
    shape = `<circle cx="${fmt(o.x)}" cy="${fmt(o.y)}" r="${fmt(length)}"${strokeAttrs(st)}/>`;
    box.add(o.x, o.y, length + hs);
    meet = a;
  } else if (type === "diamond") {
    shape = `<polygon points="${pts([a, b, end, c])}"${strokeAttrs(st)}/>`;
    for (const p of [a, b, end, c]) box.add(p.x, p.y, hs);
    meet = a;
  } else if (type === "simple") {
    shape = `<polyline points="${pts([c, end, b])}"${strokeAttrs(st, { fill: "none" })}/>`;
    for (const p of [c, end, b]) box.add(p.x, p.y, hs);
    meet = end;
  } else if (type === "triangle") {
    shape = `<polygon points="${pts([o, b, end, c])}"${strokeAttrs(st)}/>`;
    for (const p of [o, b, end, c]) box.add(p.x, p.y, hs);
    meet = o;
  }
  // QElectroTech pulls the line back by half a pen so it does not poke through the end.
  if (st.stroke !== "none" && (type === "simple" || type === "circle")) {
    const t = st.width / 2 / lineLength;
    meet = { x: meet.x + (other.x - meet.x) * t, y: meet.y + (other.y - meet.y) * t };
  }
  return { shape, meet };
}

function drawLine(attrs, st, box) {
  const p1 = { x: num(attrs, "x1"), y: num(attrs, "y1") };
  const p2 = { x: num(attrs, "x2"), y: num(attrs, "y2") };
  const end1 = attrs.end1 ?? "none";
  const end2 = attrs.end2 ?? "none";
  if (!(end1 in END_LENGTHS) || !(end2 in END_LENGTHS)) throw new QetSkip(`line end ${end1}/${end2}`);
  const l1 = num(attrs, "length1", 1.5);
  const l2 = num(attrs, "length2", 1.5);
  const length = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const out = [];
  let from = p1;
  let to = p2;
  if (length > 0) {
    // Same budget rule as partline.cpp: an end is drawn only if the line is long enough.
    let rest = length - l1 * END_LENGTHS[end1];
    const draw1 = end1 !== "none" && rest >= 0;
    rest = draw1 ? rest - l2 * END_LENGTHS[end2] : length - l2 * END_LENGTHS[end2];
    const draw2 = end2 !== "none" && rest >= 0;
    if (draw1) {
      const e = lineEnd(end1, p1, p2, l1, st, length, box);
      out.push(e.shape);
      from = e.meet;
    }
    if (draw2) {
      const e = lineEnd(end2, p2, p1, l2, st, length, box);
      out.push(e.shape);
      to = e.meet;
    }
  }
  if (st.stroke === "none") return out.join("");
  const hs = halfStroke(st);
  box.add(from.x, from.y, hs);
  box.add(to.x, to.y, hs);
  out.unshift(`<line x1="${fmt(from.x)}" y1="${fmt(from.y)}" x2="${fmt(to.x)}" y2="${fmt(to.y)}"${strokeAttrs(st, { fill: "none" })}/>`);
  return out.join("");
}

function drawRect(attrs, st, box) {
  const x = num(attrs, "x");
  const y = num(attrs, "y");
  const w = num(attrs, "width");
  const h = num(attrs, "height");
  const rx = Math.min(Math.abs(num(attrs, "rx", 0)), Math.abs(w) / 2);
  const ry = Math.min(Math.abs(num(attrs, "ry", 0)), Math.abs(h) / 2);
  const left = Math.min(x, x + w);
  const top = Math.min(y, y + h);
  const hs = halfStroke(st);
  box.add(left, top, hs);
  box.add(left + Math.abs(w), top + Math.abs(h), hs);
  const round = rx > 0 || ry > 0 ? ` rx="${fmt(rx)}" ry="${fmt(ry)}"` : "";
  return `<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(Math.abs(w))}" height="${fmt(Math.abs(h))}"${round}${strokeAttrs(st)}/>`;
}

function drawEllipse(attrs, st, box, isCircle) {
  const x = num(attrs, "x");
  const y = num(attrs, "y");
  const w = isCircle ? num(attrs, "diameter") : num(attrs, "width");
  const h = isCircle ? w : num(attrs, "height");
  const rx = Math.abs(w) / 2;
  const ry = Math.abs(h) / 2;
  const cx = Math.min(x, x + w) + rx;
  const cy = Math.min(y, y + h) + ry;
  const hs = halfStroke(st);
  box.add(cx - rx, cy - ry, hs);
  box.add(cx + rx, cy + ry, hs);
  return `<ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(rx)}" ry="${fmt(ry)}"${strokeAttrs(st)}/>`;
}

/** Qt drawArc. A point at angle θ on screen is (cx + rx·cosθ, cy − ry·sinθ): positive
 *  angles turn counter-clockwise because y grows downwards. */
export function arcPath(x, y, w, h, start, span) {
  const rx = Math.abs(w) / 2;
  const ry = Math.abs(h) / 2;
  const cx = Math.min(x, x + w) + rx;
  const cy = Math.min(y, y + h) + ry;
  const at = (deg) => {
    const r = (deg * Math.PI) / 180;
    return { x: cx + rx * Math.cos(r), y: cy - ry * Math.sin(r) };
  };
  const points = [];
  const steps = Math.max(2, Math.ceil(Math.abs(span)));
  for (let i = 0; i <= steps; i++) points.push(at(start + (span * i) / steps));
  if (Math.abs(span) >= 360) {
    return { d: null, cx, cy, rx, ry, points };
  }
  const p0 = at(start);
  const p1 = at(start + span);
  const large = Math.abs(span) > 180 ? 1 : 0;
  // SVG sweep 1 = clockwise on screen; Qt's positive span is counter-clockwise.
  const sweep = span > 0 ? 0 : 1;
  const d = `M${fmt(p0.x)} ${fmt(p0.y)}A${fmt(rx)} ${fmt(ry)} 0 ${large} ${sweep} ${fmt(p1.x)} ${fmt(p1.y)}`;
  return { d, cx, cy, rx, ry, points };
}

function drawArc(attrs, st, box) {
  const span = num(attrs, "angle", -90);
  if (span === 0) return "";
  const arc = arcPath(num(attrs, "x"), num(attrs, "y"), num(attrs, "width"), num(attrs, "height"), num(attrs, "start", 0), span);
  const hs = halfStroke(st);
  for (const p of arc.points) box.add(p.x, p.y, hs);
  if (arc.d === null) {
    return `<ellipse cx="${fmt(arc.cx)}" cy="${fmt(arc.cy)}" rx="${fmt(arc.rx)}" ry="${fmt(arc.ry)}"${strokeAttrs(st, { fill: "none" })}/>`;
  }
  return `<path d="${arc.d}"${strokeAttrs(st, { fill: "none" })}/>`;
}

function drawPolygon(attrs, st, box) {
  const pts = [];
  for (let i = 1; attrs[`x${i}`] !== undefined; i++) pts.push({ x: num(attrs, `x${i}`), y: num(attrs, `y${i}`) });
  if (pts.length < 2) throw new QetSkip("polygon with fewer than two points");
  const hs = halfStroke(st);
  for (const p of pts) box.add(p.x, p.y, hs);
  const list = pts.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" ");
  const closed = attrs.closed !== "false";
  return closed ? `<polygon points="${list}"${strokeAttrs(st)}/>` : `<polyline points="${list}"${strokeAttrs(st)}/>`;
}

const POINT_TO_PX = 96 / 72;

function escapeText(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function drawText(attrs, box) {
  const text = attrs.text ?? "";
  if (!text.trim()) return "";
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw new QetSkip("control character in text");
  const x = num(attrs, "x");
  const y = num(attrs, "y");
  const rotation = num(attrs, "rotation", 0);
  let pt;
  if (attrs.size !== undefined) pt = num(attrs, "size");
  else if (attrs.font !== undefined) pt = Number(attrs.font.split(",")[1]);
  else pt = 9;
  if (!Number.isFinite(pt) || pt <= 0 || pt > 200) throw new QetSkip(`font size in ${attrs.font ?? attrs.size}`);
  const color = attrs.color ?? "#000000";
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new QetSkip(`text color ${color}`);
  const size = pt * POINT_TO_PX;
  const lines = text.split("\n");
  // Liberation Sans: ascent ≈ 0.9 em, descent ≈ 0.21 em, average width ≈ 0.56 em.
  const width = Math.max(...lines.map((l) => l.length)) * size * 0.56;
  const lineHeight = size * 1.15;
  const r = (rotation * Math.PI) / 180;
  const corners = [
    [0, -size * 0.9],
    [width, -size * 0.9],
    [0, size * 0.21 + lineHeight * (lines.length - 1)],
    [width, size * 0.21 + lineHeight * (lines.length - 1)],
  ];
  for (const [dx, dy] of corners) box.add(x + dx * Math.cos(r) - dy * Math.sin(r), y + dx * Math.sin(r) + dy * Math.cos(r));
  const transform = rotation ? ` transform="rotate(${fmt(rotation)} ${fmt(x)} ${fmt(y)})"` : "";
  const body =
    lines.length === 1
      ? escapeText(text)
      : lines.map((l, i) => `<tspan x="${fmt(x)}" dy="${i === 0 ? 0 : fmt(lineHeight)}">${escapeText(l)}</tspan>`).join("");
  return `<text x="${fmt(x)}" y="${fmt(y)}" font-family="Liberation Sans, Arial, Helvetica, sans-serif" font-size="${fmt(size)}" fill="${color.toLowerCase()}"${transform}>${body}</text>`;
}

// ── The element ───────────────────────────────────────────────────────────────────────

const IGNORED = new Set(["dynamic_text", "terminal", "input"]);

/**
 * Convert one .elmt document. Returns { name, svg, width, height }; throws QetSkip with
 * the reason when the element cannot be drawn faithfully.
 */
export function elmtToSvg(xml) {
  const root = parseXml(xml);
  const def = root.children.find((c) => c.tag === "definition");
  if (!def) throw new QetSkip("no <definition>");
  if (def.attrs.type !== "element") throw new QetSkip(`definition type ${def.attrs.type}`);
  // Some names are broken over lines for QElectroTech's tree view.
  const name = germanName(def)?.replace(/\s+/g, " ");
  if (!name) throw new QetSkip("no German or English name");
  const description = def.children.find((c) => c.tag === "description");
  if (!description) throw new QetSkip("no <description>");

  const box = new Box();
  const parts = [];
  for (const node of description.children) {
    if (IGNORED.has(node.tag)) continue;
    switch (node.tag) {
      case "line": parts.push(drawLine(node.attrs, parseStyle(node.attrs.style), box)); break;
      case "rect": parts.push(drawRect(node.attrs, parseStyle(node.attrs.style), box)); break;
      case "ellipse": parts.push(drawEllipse(node.attrs, parseStyle(node.attrs.style), box, false)); break;
      case "circle": parts.push(drawEllipse(node.attrs, parseStyle(node.attrs.style), box, true)); break;
      case "arc": parts.push(drawArc(node.attrs, parseStyle(node.attrs.style), box)); break;
      case "polygon": parts.push(drawPolygon(node.attrs, parseStyle(node.attrs.style), box)); break;
      case "text": parts.push(drawText(node.attrs, box)); break;
      default: throw new QetSkip(`unknown element <${node.tag}>`);
    }
  }
  const body = parts.filter(Boolean).join("\n");
  if (!body || box.empty) throw new QetSkip("nothing visible");

  const margin = 1;
  const minX = box.minX - margin;
  const minY = box.minY - margin;
  const width = box.maxX - box.minX + 2 * margin;
  const height = box.maxY - box.minY + 2 * margin;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(minX)} ${fmt(minY)} ${fmt(width)} ${fmt(height)}" width="${fmt(width)}" height="${fmt(height)}" stroke-linecap="square" stroke-linejoin="bevel">\n` +
    `${hatchDefs(body)}${body}\n</svg>\n`;
  return { name, svg, width, height };
}
