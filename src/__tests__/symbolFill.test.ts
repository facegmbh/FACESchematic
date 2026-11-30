/**
 * Filling a library symbol inside its outline (asked for 30.11.2026).
 *
 * The symbols are open strokes that meet; the inside is what the paper around them cannot
 * reach. These masks are tiny pictures drawn as text: '#' is ink, '.' paper.
 */
import { describe, it, expect } from "vitest";
import { enclosedFillMask } from "../symbolFill";

function parse(rows: string[]) {
  const h = rows.length, w = rows[0].length;
  const ink = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r].forEach((c, x) => { ink[y * w + x] = c === "#" ? 1 : 0; }));
  return { ink, w, h };
}
const filledAt = (m: Uint8Array, w: number, x: number, y: number) => m[y * w + x] === 1;

describe("enclosedFillMask", () => {
  // A box drawn as two open strokes that meet at the corners, with a stub sticking out.
  const box = parse([
    "................",
    "..##########....",
    "..#........#....",
    "..#........#####",
    "..#........#....",
    "..##########....",
    "................",
  ]);

  it("fills the inside of a box made of strokes that meet", () => {
    const m = enclosedFillMask(box.ink, box.w, box.h, 0);
    expect(filledAt(m, box.w, 5, 3)).toBe(true);
    expect(filledAt(m, box.w, 3, 2)).toBe(true);
  });

  it("leaves the paper outside and the free stub unfilled", () => {
    const m = enclosedFillMask(box.ink, box.w, box.h, 0);
    expect(filledAt(m, box.w, 0, 0)).toBe(false);
    expect(filledAt(m, box.w, 14, 3)).toBe(false); // the stub's ink
    expect(filledAt(m, box.w, 14, 1)).toBe(false);
  });

  it("bridges a one-pixel gap in the outline", () => {
    const gap = parse([
      "..............",
      "..#####.####..",
      "..#........#..",
      "..#........#..",
      "..#........#..",
      "..##########..",
      "..............",
    ]);
    expect(filledAt(enclosedFillMask(gap.ink, gap.w, gap.h, 0), gap.w, 6, 3)).toBe(false);
    expect(filledAt(enclosedFillMask(gap.ink, gap.w, gap.h, 1), gap.w, 6, 3)).toBe(true);
  });

  it("fills nothing when nothing is closed", () => {
    const open = parse([
      "..........",
      "..#######.",
      "..#.......",
      "..#.......",
      "..........",
    ]);
    const m = enclosedFillMask(open.ink, open.w, open.h, 0);
    expect([...m].some((v) => v === 1)).toBe(false);
  });
});
