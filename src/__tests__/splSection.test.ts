import { describe, it, expect } from "vitest";
import { computeSplSection, datasheetAcoustics, totalSplDb, type SpeakerPlacement } from "../speakerSpl";
import { defaultSectionHeightM, defaultSectionLine, planSection, sectionSpeakers, sectionWallCrossings, tiltFromSectionDrag } from "../splSection";
import type { FloorplanWall } from "../types";

/** 1:100 — 10 paper mm are one metre. */
const scale = 100;
const m = (x: number, y: number) => ({ x: x * 10, y: y * 10 });
const acoustics = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });
const speaker = (over: Partial<SpeakerPlacement>): SpeakerPlacement => ({
  positionMm: m(5, 5), mountHeightM: 3, aim: "down", rotationDeg: 0, tiltDeg: 0, voltageV: 2.83, acoustics, ...over,
});
const wall = (points: [number, number][], over: Partial<FloorplanWall> = {}): FloorplanWall => ({
  id: "w", material: "drywall", thicknessMm: 100, pointsMm: points.map(([x, y]) => m(x, y)), ...over,
});
/** A section along y = 5 m, from x = 0 to x = 10 m. */
const line: [ReturnType<typeof m>, ReturnType<typeof m>] = [m(0, 5), m(10, 5)];

describe("computeSplSection", () => {
  const ceiling = speaker({});
  const sect = computeSplSection([ceiling], line, 1000, { scaleDenominator: scale, heightM: 3, pitchM: 0.1 });
  const at = (alongM: number, heightM: number) => sect.db[Math.round((sect.heightM - heightM) / sect.pitchM) * sect.cols + Math.round(alongM / sect.pitchM)];

  it("lays the plane out as a section is drawn: along the line, ceiling at the top", () => {
    expect(sect.lengthM).toBeCloseTo(10, 6);
    expect(sect.heightM).toBe(3);
    expect(sect.cols).toBe(101);
    expect(sect.rows).toBe(31);
  });

  it("has the same level on the listening plane as the top view", () => {
    // Straight below the loudspeaker, and 2 m along the line from it — criterion 16.
    for (const along of [5, 7, 2.5]) {
      const top = totalSplDb([ceiling], m(along, 5), 1000, { scaleDenominator: scale, earHeightM: 1.2 });
      expect(Math.abs(at(along, 1.2) - top)).toBeLessThan(0.1);
    }
  });

  it("gets louder towards the loudspeaker and falls off to the side", () => {
    expect(at(5, 2.5)).toBeGreaterThan(at(5, 1.2));
    expect(at(5, 1.2)).toBeGreaterThan(at(5, 0));
    expect(at(5, 1.2)).toBeGreaterThan(at(8, 1.2));
  });

  it("counts loudspeakers beside the plane with their real distance", () => {
    const beside = speaker({ positionMm: m(5, 8) }); // 3 m beside the section
    const s = computeSplSection([beside], line, 1000, { scaleDenominator: scale, heightM: 3, pitchM: 0.1 });
    const below = s.db[Math.round((3 - 1.2) / 0.1) * s.cols + 50];
    const top = totalSplDb([beside], m(5, 5), 1000, { scaleDenominator: scale, earHeightM: 1.2 });
    expect(Math.abs(below - top)).toBeLessThan(0.1);
    expect(below).toBeLessThan(at(5, 1.2));
  });

  it("is silent behind a wall, over its whole height", () => {
    const walls = [wall([[7, 0], [7, 10]])];
    const s = computeSplSection([ceiling], line, 1000, { scaleDenominator: scale, heightM: 3, pitchM: 0.1, walls });
    const cell = (alongM: number, heightM: number) => s.db[Math.round((3 - heightM) / 0.1) * s.cols + Math.round(alongM / 0.1)];
    expect(cell(6, 1.2)).toBeGreaterThan(60);
    expect(cell(8, 0.2)).toBe(-Infinity);
    expect(cell(8, 2.8)).toBe(-Infinity);
  });

  it("is silent without loudspeakers", () => {
    const s = computeSplSection([], line, "A", { scaleDenominator: scale, heightM: 3, pitchM: 0.25 });
    expect(Array.from(s.db).every((v) => v === -Infinity)).toBe(true);
  });

  it("recomputes a 30 m section of ten loudspeakers in well under a second", () => {
    const many = Array.from({ length: 10 }, (_, i) => speaker({ positionMm: m(2 + i * 2.5, 5 + (i % 2)), mountHeightM: 4 }));
    let best = Infinity;
    for (let run = 0; run < 3; run++) {
      const started = performance.now();
      computeSplSection(many, [m(0, 5), m(30, 5)], "A", { scaleDenominator: scale, heightM: 6, pitchM: 0.05 });
      best = Math.min(best, performance.now() - started);
    }
    expect(best).toBeLessThan(1000);
  });
});

describe("sectionSpeakers", () => {
  it("places a loudspeaker by its distance along the line, beside it, and its height", () => {
    const [s] = sectionSpeakers([speaker({ positionMm: m(4, 7), mountHeightM: 2.8, id: "a" })], line, scale);
    expect(s).toMatchObject({ id: "a", heightM: 2.8 });
    expect(s.alongM).toBeCloseTo(4, 6);
    // y runs down the sheet: 2 m "below" a line drawn left to right is to its right.
    expect(s.besideM).toBeCloseTo(2, 6);
  });

  it("shows a ceiling speaker's axis straight down", () => {
    const [s] = sectionSpeakers([speaker({})], line, scale);
    expect(s.axis.along).toBeCloseTo(0, 6);
    expect(s.axis.up).toBeCloseTo(-1, 6);
  });

  it("shows a box's axis along the line when it points that way, tilted down with its tilt", () => {
    const [flat] = sectionSpeakers([speaker({ aim: "horizontal", rotationDeg: 0 })], line, scale);
    expect(flat.axis.along).toBeCloseTo(1, 6);
    expect(flat.axis.up).toBeCloseTo(0, 6);
    const [tilted] = sectionSpeakers([speaker({ aim: "horizontal", rotationDeg: 180, tiltDeg: 30 })], line, scale);
    expect(tilted.axis.along).toBeCloseTo(-Math.cos(Math.PI / 6), 6);
    expect(tilted.axis.up).toBeCloseTo(-0.5, 6);
  });

  it("shortens the axis of a box that points across the section", () => {
    const [across] = sectionSpeakers([speaker({ aim: "horizontal", rotationDeg: 90 })], line, scale);
    expect(across.axis.along).toBeCloseTo(0, 6);
    expect(across.axis.up).toBeCloseTo(0, 6);
  });
});

describe("sectionWallCrossings", () => {
  it("finds where the section line crosses walls, in order", () => {
    const walls = [wall([[7, 0], [7, 10]]), wall([[2, 4], [2, 6], [3, 6]])];
    expect(sectionWallCrossings(line, walls, scale).map((v) => +v.toFixed(3))).toEqual([2, 7]);
  });

  it("leaves out walls it does not reach, walls along it, and hidden ones", () => {
    const walls = [wall([[7, 6], [7, 10]]), wall([[1, 5], [4, 5]]), wall([[8, 0], [8, 10]], { hidden: true })];
    expect(sectionWallCrossings(line, walls, scale)).toEqual([]);
    expect(sectionWallCrossings(line, undefined, scale)).toEqual([]);
  });
});

describe("defaultSectionLine", () => {
  const sheet = { x: 0, y: 0, w: 400, h: 280 };

  it("cuts lengthwise through the middle of the loudspeakers, a few metres past them", () => {
    const speakers = [speaker({ positionMm: m(10, 10) }), speaker({ positionMm: m(20, 12) })];
    expect(defaultSectionLine(speakers, sheet, scale)).toEqual([m(7, 11), m(23, 11)]);
  });

  it("cuts along the other way when the loudspeakers are spread that way", () => {
    const speakers = [speaker({ positionMm: m(10, 5) }), speaker({ positionMm: m(11, 20) })];
    const [p, q] = defaultSectionLine(speakers, sheet, scale);
    expect(p.x).toBeCloseTo(q.x, 6);
    expect(q.y).toBeGreaterThan(p.y);
  });

  it("follows the chosen loudspeaker's direction, drawn left to right", () => {
    const box = speaker({ positionMm: m(15, 10), aim: "horizontal", rotationDeg: 180 });
    const [p, q] = defaultSectionLine([box, speaker({ positionMm: m(25, 10) })], sheet, scale, box);
    expect(p.y).toBeCloseTo(100, 6);
    expect(q.y).toBeCloseTo(100, 6);
    expect(p.x).toBeLessThan(q.x);
    const slanted = speaker({ positionMm: m(15, 10), aim: "horizontal", rotationDeg: 45 });
    const [a, b] = defaultSectionLine([slanted], sheet, scale, slanted);
    expect((b.y - a.y) / (b.x - a.x)).toBeCloseTo(1, 6);
  });

  it("stays on the sheet and has something for a plan without loudspeakers", () => {
    const [p, q] = defaultSectionLine([speaker({ positionMm: m(1, 1) }), speaker({ positionMm: m(39, 1) })], sheet, scale);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(q.x).toBeLessThanOrEqual(400);
    expect(defaultSectionLine([], sheet, scale)).toEqual([{ x: 100, y: 140 }, { x: 300, y: 140 }]);
  });
});

describe("defaultSectionHeightM", () => {
  it("is an ordinary room, or half a metre over the highest loudspeaker", () => {
    expect(defaultSectionHeightM([])).toBe(3);
    expect(defaultSectionHeightM([speaker({ mountHeightM: 2.5 })])).toBe(3);
    expect(defaultSectionHeightM([speaker({ mountHeightM: 3 }), speaker({ mountHeightM: 5.8 })])).toBe(6.5);
  });
});

describe("planSection", () => {
  const page = (simulation?: object) => ({ paperId: "iso-a3", orientation: "landscape", scaleDenominator: scale, simulation }) as never as Parameters<typeof planSection>[0];
  const speakers = [speaker({ positionMm: m(10, 10) }), speaker({ positionMm: m(20, 12), mountHeightM: 4.2 })];

  it("cuts where the plan says, at the height the plan says", () => {
    const given = { view: "section", sectionLineMm: [m(1, 2), m(9, 2)], roomHeightM: 3.4 };
    expect(planSection(page(given), speakers)).toEqual({ lineMm: [m(1, 2), m(9, 2)], heightM: 3.4 });
  });

  it("falls back to the default line and height", () => {
    const s = planSection(page({ view: "section" }), speakers);
    expect(s.lineMm[0].y).toBeCloseTo(110, 6);
    expect(s.heightM).toBe(5);
    // A line that has collapsed to a point is no line.
    expect(planSection(page({ view: "plan", sectionLineMm: [m(3, 3), m(3, 3)] }), speakers).lineMm).toEqual(s.lineMm);
  });
});

describe("tiltFromSectionDrag", () => {
  it("tilts a box down by the angle the pointer lies below it, either way along the line", () => {
    expect(tiltFromSectionDrag("horizontal", 1, 2, 0)).toBe(0);
    expect(tiltFromSectionDrag("horizontal", 1, 2, -2)).toBe(45);
    expect(tiltFromSectionDrag("horizontal", -1, -2, -2)).toBe(45);
    expect(tiltFromSectionDrag("horizontal", 1, 2, 1)).toBe(-27);
    expect(tiltFromSectionDrag("horizontal", 1, 0, -3)).toBe(90);
  });

  it("tilts a ceiling speaker off the vertical, towards or against its heading", () => {
    expect(tiltFromSectionDrag("down", 1, 0, -2)).toBe(0);
    expect(tiltFromSectionDrag("down", 1, 1, -1)).toBe(45);
    expect(tiltFromSectionDrag("down", 1, -1, -1)).toBe(-45);
    expect(tiltFromSectionDrag("down", -1, -1, -1)).toBe(45);
  });
});
