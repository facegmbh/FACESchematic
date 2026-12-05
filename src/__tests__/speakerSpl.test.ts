import { describe, it, expect } from "vitest";
import {
  A_WEIGHTING_DB,
  C_WEIGHTING_DB,
  splUnit,
  weightingDb,
  PINK_NOISE_OCTAVES,
  SPL_STEPS,
  airAbsorptionDbPerM,
  criticalDistanceM,
  directivityIndexDb,
  computeSplSection,
  areaStats,
  splColor,
  splScaleRows,
  splScaleTopDb,
  splTopDb,
  computeSplGrid,
  datasheetAcoustics,
  directivityDb,
  speakerVoltageV,
  splAtDb,
  sumDb,
  totalSplDb,
  floorRiseM,
  speedOfSoundMs,
  splSpectrumDb,
  roomModesInfo,
  type ListeningSlope,
  type SpeakerPlacement,
} from "../speakerSpl";
import { SPEAKER_BANDS_HZ, type FloorplanWall, type SpeakerAcousticSpec } from "../types";

/** 1:50 — a paper mm is 50 real mm, so 20 paper mm is one metre. */
const scale = 50;
const MM_PER_M = 1000 / scale;
const BANDS = SPEAKER_BANDS_HZ.length;
const KHZ1 = SPEAKER_BANDS_HZ.indexOf(1000);

/** Audac VIRO5 at 1 kHz (1/1 octave), as the EASE GLL Viewer exports it from VIRO5-V10.gll:
 *  0°…355° in 5° steps, dB against the axis. */
const VIRO5_H_1K = [0.0, 0.0, -0.1, -0.3, -0.5, -0.8, -1.2, -1.6, -2.0, -2.5, -3.1, -3.7, -4.2, -4.7, -5.2, -5.6, -6.0, -6.4, -6.7, -7.0, -7.3, -7.7, -8.2, -8.7, -9.3, -9.9, -10.4, -10.5, -10.2, -9.8, -9.3, -8.7, -7.8, -6.9, -6.2, -5.7, -5.6, -5.7, -6.2, -6.9, -7.8, -8.7, -9.3, -9.8, -10.2, -10.5, -10.4, -9.9, -9.3, -8.7, -8.2, -7.7, -7.3, -7.0, -6.7, -6.4, -6.0, -5.6, -5.2, -4.7, -4.2, -3.7, -3.1, -2.5, -2.0, -1.6, -1.2, -0.8, -0.5, -0.3, -0.1, 0.0];
const VIRO5_V_1K = [0.0, -0.1, -0.2, -0.3, -0.6, -0.9, -1.3, -1.7, -2.2, -2.7, -3.3, -3.9, -4.4, -4.9, -5.3, -5.7, -6.1, -6.5, -6.8, -7.1, -7.4, -7.8, -8.1, -8.6, -9.2, -9.8, -10.3, -10.4, -10.1, -9.7, -9.2, -8.6, -7.8, -6.9, -6.2, -5.7, -5.6, -5.7, -6.2, -6.9, -7.8, -8.6, -9.2, -9.7, -10.1, -10.4, -10.3, -9.8, -9.2, -8.6, -8.1, -7.8, -7.4, -7.1, -6.8, -6.5, -6.1, -5.7, -5.3, -4.9, -4.4, -3.9, -3.3, -2.7, -2.2, -1.7, -1.3, -0.9, -0.6, -0.3, -0.2, -0.1];

const flat = (db: number) => Array.from({ length: 72 }, () => db);

/** A loudspeaker that radiates the same in every direction, `sens` dB in every band. */
function omni(sens = 90): SpeakerAcousticSpec {
  return {
    sensitivityDb: Array.from({ length: BANDS }, () => sens),
    polarH: Array.from({ length: BANDS }, () => flat(0)),
    polarV: Array.from({ length: BANDS }, () => flat(0)),
    source: "datasheet",
  };
}

/** The VIRO5's 1 kHz pattern in every band, 86.2 dB. */
function viro5(): SpeakerAcousticSpec {
  return {
    sensitivityDb: Array.from({ length: BANDS }, () => 86.2),
    polarH: Array.from({ length: BANDS }, () => VIRO5_H_1K),
    polarV: Array.from({ length: BANDS }, () => VIRO5_V_1K),
    source: "gll",
  };
}

/** A box at ear height aimed along the sheet's +x: distances on the sheet are distances in
 *  the room, which keeps the arithmetic of a test readable. */
function box(over: Partial<SpeakerPlacement> = {}): SpeakerPlacement {
  return {
    positionMm: { x: 0, y: 0 },
    mountHeightM: 1.2,
    aim: "horizontal",
    rotationDeg: 0,
    tiltDeg: 0,
    voltageV: 2.83,
    acoustics: omni(),
    ...over,
  };
}

const opts = { scaleDenominator: scale, earHeightM: 1.2 };
const at = (xM: number, yM = 0) => ({ x: xM * MM_PER_M, y: yM * MM_PER_M });
/** What one octave band of the pink noise lies below the full voltage, and what the air
 *  takes at 1 kHz over `m` metres: both are in every level below. */
const SHARE = 10 * Math.log10(PINK_NOISE_OCTAVES);
const air = (m: number, hz = 1000) => airAbsorptionDbPerM(hz) * m;
/** A sensitivity as the level of one band `m` metres out on the axis. */
const band = (sensitivityDb: number, m: number) => sensitivityDb - SHARE - 20 * Math.log10(m) - air(m);

describe("speakerVoltageV", () => {
  it("is the voltage that puts the power into the nominal impedance", () => {
    expect(speakerVoltageV({ powerW: 1, impedanceOhm: 8 })).toBeCloseTo(2.828, 3);
    expect(speakerVoltageV({ powerW: 60, impedanceOhm: 8 })).toBeCloseTo(21.909, 3);
  });

  it("assumes 8 Ω when the model states no impedance", () => {
    expect(speakerVoltageV({ powerW: 60 })).toBeCloseTo(21.909, 3);
  });
});

describe("sumDb", () => {
  it("adds levels as energy", () => {
    expect(sumDb([80, 80])).toBeCloseTo(83.01, 2);
    expect(sumDb([80, 70])).toBeCloseTo(80.41, 2);
  });

  it("ignores silence and is silent without sources", () => {
    expect(sumDb([80, -Infinity])).toBeCloseTo(80, 6);
    expect(sumDb([])).toBe(-Infinity);
  });
});

describe("directivityDb", () => {
  const spec = viro5();

  it("reads the horizontal cut in the horizontal plane", () => {
    expect(directivityDb(spec, KHZ1, 0, 0)).toBeCloseTo(0, 6);
    expect(directivityDb(spec, KHZ1, 80, 0)).toBeCloseTo(-6.0, 6);
  });

  it("reads the vertical cut in the vertical plane", () => {
    expect(directivityDb(spec, KHZ1, 80, 90)).toBeCloseTo(-6.1, 6);
  });

  it("interpolates between the 5° steps", () => {
    // 80° is -6.0, 85° is -6.4.
    expect(directivityDb(spec, KHZ1, 82.5, 0)).toBeCloseTo(-6.2, 6);
  });

  it("mixes the two cuts in between, half and half on the diagonal", () => {
    expect(directivityDb(spec, KHZ1, 80, 45)).toBeCloseTo(-6.05, 6);
  });

  it("takes each cut on the side the point lies on", () => {
    const h = flat(0);
    h[18] = -3; // 90° to the right
    h[54] = -12; // 270°, i.e. 90° to the left
    const v = flat(0);
    v[18] = -5; // 90° up
    v[54] = -20; // 90° down
    const lopsided: SpeakerAcousticSpec = {
      ...omni(),
      polarH: Array.from({ length: BANDS }, () => h),
      polarV: Array.from({ length: BANDS }, () => v),
    };
    expect(directivityDb(lopsided, 0, 90, 0)).toBeCloseTo(-3, 6);
    expect(directivityDb(lopsided, 0, 90, 180)).toBeCloseTo(-12, 6);
    expect(directivityDb(lopsided, 0, 90, 90)).toBeCloseTo(-5, 6);
    expect(directivityDb(lopsided, 0, 90, -90)).toBeCloseTo(-20, 6);
  });
});

describe("splAtDb", () => {
  it("is the sensitivity on axis at 1 m and 2.83 V, less the band's tenth of the power", () => {
    expect(splAtDb(box(), at(1), KHZ1, opts)).toBeCloseTo(90 - 10 - air(1), 2);
  });

  it("falls 6 dB when the distance doubles", () => {
    const one = splAtDb(box(), at(1), KHZ1, opts);
    expect(splAtDb(box(), at(2), KHZ1, opts) - one).toBeCloseTo(-6.02 - air(1), 2);
    expect(splAtDb(box(), at(4), KHZ1, opts) - one).toBeCloseTo(-12.04 - air(3), 2);
  });

  it("falls 6 dB from the 60 W tap to the 15 W tap", () => {
    const u60 = speakerVoltageV({ powerW: 60, impedanceOhm: 8 });
    const u15 = speakerVoltageV({ powerW: 15, impedanceOhm: 8 });
    const l60 = splAtDb(box({ voltageV: u60 }), at(3), KHZ1, opts);
    const l15 = splAtDb(box({ voltageV: u15 }), at(3), KHZ1, opts);
    expect(l15 - l60).toBeCloseTo(-6.02, 2);
    // 60 W into 8 Ω is 17.8 dB above 2.83 V.
    expect(l60 - splAtDb(box(), at(3), KHZ1, opts)).toBeCloseTo(17.78, 2);
  });

  it("puts the VIRO5 6 dB down 80° off its axis at 1 kHz", () => {
    const speaker = box({ acoustics: viro5() });
    const onAxis = splAtDb(speaker, at(2), KHZ1, opts);
    const a = (80 * Math.PI) / 180;
    const off = splAtDb(speaker, at(2 * Math.cos(a), 2 * Math.sin(a)), KHZ1, opts);
    expect(off - onAxis).toBeCloseTo(-6.0, 2);
  });

  it("turns the pattern with the symbol", () => {
    // Aimed down the sheet (90° clockwise): the point below is on axis, the point to the
    // right is 90° off.
    const speaker = box({ acoustics: viro5(), rotationDeg: 90 });
    const below = splAtDb(speaker, at(0, 2), KHZ1, opts);
    const right = splAtDb(speaker, at(2, 0), KHZ1, opts);
    expect(below).toBeCloseTo(band(86.2, 2), 2);
    expect(right - below).toBeCloseTo(-6.7, 2);
  });

  it("measures the distance in the room, not on the sheet", () => {
    // A ceiling speaker 3 m up, ears at 1.2 m: 1.8 m straight below.
    const ceiling = box({ aim: "down", mountHeightM: 3 });
    expect(splAtDb(ceiling, at(0), KHZ1, opts)).toBeCloseTo(band(90, 1.8), 2);
    // 2.4 m to the side: 3 m away.
    expect(splAtDb(ceiling, at(2.4), KHZ1, opts)).toBeCloseTo(band(90, 3), 2);
  });

  it("takes a ceiling speaker's pattern off the vertical", () => {
    // 1.8 m below the speaker, 1.8 m to the side: 45° off the axis that points down.
    const ceiling = box({ aim: "down", mountHeightM: 3, acoustics: viro5() });
    const r = Math.hypot(1.8, 1.8);
    // 45°: H -2.5, V -2.7. Towards the symbol's heading is the cabinet's top, so the
    // vertical cut applies there and the horizontal cut to the side.
    expect(splAtDb(ceiling, at(1.8, 0), KHZ1, opts)).toBeCloseTo(band(86.2, r) - 2.7, 2);
    expect(splAtDb(ceiling, at(0, 1.8), KHZ1, opts)).toBeCloseTo(band(86.2, r) - 2.5, 2);
  });

  it("tilts a box down towards the listeners", () => {
    // A box 3 m up, tilted 45° down: the seat 1.8 m in front is on axis.
    const tilted = box({ mountHeightM: 3, tiltDeg: 45, acoustics: viro5() });
    const level = box({ mountHeightM: 3, tiltDeg: 0, acoustics: viro5() });
    const r = Math.hypot(1.8, 1.8);
    expect(splAtDb(tilted, at(1.8), KHZ1, opts)).toBeCloseTo(band(86.2, r), 2);
    // Untilted, the same seat is 45° below the axis: the vertical cut's lower side (315°).
    expect(splAtDb(level, at(1.8), KHZ1, opts)).toBeCloseTo(band(86.2, r) - 2.7, 2);
  });

  it("does not run away to infinity at the loudspeaker itself", () => {
    const here = splAtDb(box(), at(0), KHZ1, opts);
    expect(Number.isFinite(here)).toBe(true);
    expect(here).toBeLessThanOrEqual(90 + 20.01);
  });

  it("is silent in a band the data does not carry", () => {
    const spec = omni();
    spec.sensitivityDb[0] = Number.NaN;
    expect(splAtDb(box({ acoustics: spec }), at(1), 0, opts)).toBe(-Infinity);
  });
});

describe("totalSplDb", () => {
  it("adds two equal loudspeakers at equal distance to 3 dB more", () => {
    const a = box({ positionMm: at(-2) });
    const b = box({ positionMm: at(2), rotationDeg: 180 });
    const one = totalSplDb([a], at(0), 1000, opts);
    expect(totalSplDb([a, b], at(0), 1000, opts) - one).toBeCloseTo(3.01, 2);
  });

  it("shows one octave band of pink noise: a tenth of the power, as EASE Focus does", () => {
    expect(totalSplDb([box()], at(1), 1000, opts)).toBeCloseTo(90 - 10 - air(1), 2);
  });

  it("adds the A-weighted bands for the broadband level", () => {
    // Flat 90 dB in nine bands, each a tenth of the power, each weighted and thinned by the air.
    const levels = SPEAKER_BANDS_HZ.map((hz) => 90 - SHARE + A_WEIGHTING_DB[hz] - air(1, hz));
    expect(totalSplDb([box()], at(1), "A", opts)).toBeCloseTo(sumDb(levels), 2);
  });

  it("weights the bands with the C curve when asked for dB(C)", () => {
    const levels = SPEAKER_BANDS_HZ.map((hz) => 90 - SHARE + C_WEIGHTING_DB[hz] - air(1, hz));
    expect(totalSplDb([box()], at(1), "C", opts)).toBeCloseTo(sumDb(levels), 2);
    // The bass counts: a flat loudspeaker reads about 1.4 dB more in dB(C) than in dB(A).
    const gap = totalSplDb([box()], at(1), "C", opts) - totalSplDb([box()], at(1), "A", opts);
    expect(gap).toBeGreaterThan(1);
    expect(gap).toBeLessThan(3);
    // The same with phase, and on the map's grid.
    expect(totalSplDb([box()], at(1), "C", { ...opts, coherent: true })).toBeCloseTo(sumDb(levels), 1);
    expect(splUnit("C")).toBe("dB(C)");
    expect(splUnit("A")).toBe("dB(A)");
    expect(splUnit(250)).toBe("dB");
    expect(weightingDb(63, 63)).toBe(0);
  });

  it("does not make a loudspeaker louder for the bands its data lacks", () => {
    // The voltage is spread over ten octaves whatever the loudspeaker radiates: a
    // subwoofer does not get the tweeter's share on top.
    const spec = omni();
    spec.sensitivityDb[0] = Number.NaN; // no 63 Hz
    spec.sensitivityDb[8] = Number.NaN; // no 16 kHz
    const levels = SPEAKER_BANDS_HZ.slice(1, 8).map((hz) => 90 - SHARE + A_WEIGHTING_DB[hz] - air(1, hz));
    expect(totalSplDb([box({ acoustics: spec })], at(1), "A", opts)).toBeCloseTo(sumDb(levels), 2);
  });

  it("is silent without loudspeakers", () => {
    expect(totalSplDb([], at(1), "A", opts)).toBe(-Infinity);
  });
});

describe("air absorption", () => {
  it("follows ISO 9613-1 at 20 °C", () => {
    // The standard's table for 20 °C and 70 % humidity, dB per kilometre.
    expect(airAbsorptionDbPerM(1000, 20, 70) * 1000).toBeCloseTo(4.98, 1);
    expect(airAbsorptionDbPerM(4000, 20, 70) * 1000).toBeCloseTo(22.9, 0);
    expect(Math.abs(airAbsorptionDbPerM(8000, 20, 70) * 1000 - 76.6)).toBeLessThan(1.5);
  });

  it("takes the highs first: 2 dB at 8 kHz over 20 m, next to nothing at 250 Hz", () => {
    const khz8 = SPEAKER_BANDS_HZ.indexOf(8000);
    const hz250 = SPEAKER_BANDS_HZ.indexOf(250);
    const spread = 20 * Math.log10(21);
    expect(splAtDb(box(), at(1), khz8, opts) - splAtDb(box(), at(21), khz8, opts) - spread).toBeGreaterThan(1.5);
    expect(splAtDb(box(), at(1), hz250, opts) - splAtDb(box(), at(21), hz250, opts) - spread).toBeLessThan(0.05);
  });
});

describe("adding with phase", () => {
  // Two boxes 8 m apart facing each other, ears at their height.
  const a = box({ positionMm: at(-4) });
  const b = box({ positionMm: at(4), rotationDeg: 180 });
  const coherent = { ...opts, coherent: true };
  const wavelength = 343.2 / 250;

  it("adds two equal loudspeakers to 6 dB more where their paths are equal", () => {
    const one = totalSplDb([a], at(0), 250, coherent);
    expect(totalSplDb([a, b], at(0), 250, coherent) - one).toBeCloseTo(6.02, 1);
  });

  it("cancels beside that: a quarter wavelength off the middle the paths differ by half a wave", () => {
    const energy = totalSplDb([a, b], at(wavelength / 4), 250, opts);
    const withPhase = totalSplDb([a, b], at(wavelength / 4), 250, coherent);
    // Not a null: the octave band holds other frequencies that do not cancel there.
    expect(energy - withPhase).toBeGreaterThan(3);
    expect(energy - withPhase).toBeLessThan(10);
  });

  it("is the plain energy sum where the paths differ by many wavelengths", () => {
    const khz8 = totalSplDb([a, b], at(2.5), 8000, coherent);
    expect(khz8).toBeCloseTo(totalSplDb([a, b], at(2.5), 8000, opts), 0);
  });

  it("changes nothing for a single loudspeaker", () => {
    expect(totalSplDb([a], at(1, 2), "A", coherent)).toBeCloseTo(totalSplDb([a], at(1, 2), "A", opts), 6);
  });

  it("draws the same in the map and the section as point by point", () => {
    const area = { x: at(-4).x, y: at(-2).y, w: 8 * MM_PER_M, h: 4 * MM_PER_M };
    for (const quantity of ["A", 250] as const) {
      const grid = computeSplGrid([a, b], area, quantity, { ...coherent, pitchMm: 5 });
      let worst = 0;
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const p = { x: grid.originMm.x + c * grid.pitchMm, y: grid.originMm.y + r * grid.pitchMm };
          worst = Math.max(worst, Math.abs(grid.db[r * grid.cols + c] - totalSplDb([a, b], p, quantity, coherent)));
        }
      }
      expect(worst).toBeLessThan(0.3);
    }
    // The section through both boxes at ear height shows the notch the map shows.
    const section = computeSplSection([a, b], [at(-4), at(4)], 250, { scaleDenominator: scale, heightM: 2.4, pitchM: 0.1, coherent: true });
    const row = Math.round((2.4 - 1.2) / 0.1);
    const middle = section.db[row * section.cols + Math.round(4 / 0.1)];
    const notch = section.db[row * section.cols + Math.round((4 + wavelength / 4) / 0.1)];
    expect(middle - notch).toBeGreaterThan(6);
  });
});

describe("delay and polarity", () => {
  const a = box({ positionMm: at(-4) });
  const coherent = { ...opts, coherent: true };
  const hz250 = 250;

  it("moves the line of reinforcement towards the delayed loudspeaker", () => {
    // 2 ms are 0.69 m of path: the paths are equal again 0.34 m nearer the delayed box.
    const delayed = box({ positionMm: at(4), rotationDeg: 180, delayMs: 2 });
    const shift = (0.002 * 343.2) / 2;
    const one = totalSplDb([a], at(shift), hz250, coherent);
    const other = totalSplDb([delayed], at(shift), hz250, coherent);
    expect(totalSplDb([a, delayed], at(shift), hz250, coherent)).toBeCloseTo(20 * Math.log10(10 ** (one / 20) + 10 ** (other / 20)), 1);
    expect(totalSplDb([a, delayed], at(0), hz250, coherent)).toBeLessThan(totalSplDb([a, delayed], at(shift), hz250, coherent) - 1);
  });

  it("cancels where the paths are equal when one loudspeaker is reversed", () => {
    const reversed = box({ positionMm: at(4), rotationDeg: 180, invert: true });
    const energy = totalSplDb([a, reversed], at(0), hz250, opts);
    expect(energy - totalSplDb([a, reversed], at(0), hz250, coherent)).toBeGreaterThan(20);
  });

  it("leaves the energy sum alone", () => {
    const odd = box({ positionMm: at(4), rotationDeg: 180, invert: true, delayMs: 5 });
    const plain = box({ positionMm: at(4), rotationDeg: 180 });
    expect(totalSplDb([a, odd], at(1), hz250, opts)).toBeCloseTo(totalSplDb([a, plain], at(1), hz250, opts), 6);
  });

  it("keeps the notches deep further out in a third-octave than in an octave", () => {
    const b = box({ positionMm: at(4), rotationDeg: 180 });
    // 2.5 wavelengths of path difference: 1.25 wavelengths off the middle.
    const x = (1.25 * 343.2) / hz250;
    const energy = totalSplDb([a, b], at(x), hz250, opts);
    const octave = energy - totalSplDb([a, b], at(x), hz250, coherent);
    const third = energy - totalSplDb([a, b], at(x), hz250, { ...coherent, narrow: true });
    expect(third).toBeGreaterThan(octave + 2);
  });
});

describe("walls as mirrors", () => {
  // A subwoofer (here: a source that radiates evenly) in front of a long wall.
  const hz63 = 63;
  const wallBehind = (behindM: number) => [wall([[-20, -behindM], [20, -behindM]])];
  const mirrored = { ...opts, coherent: true, reflectWalls: true };

  it("makes a subwoofer close to a wall almost 6 dB louder", () => {
    const walls = wallBehind(0.2);
    const free = totalSplDb([box({ mountHeightM: 1.2 })], at(0, 6), hz63, { ...opts, coherent: true, walls });
    const atWall = totalSplDb([box({ mountHeightM: 1.2 })], at(0, 6), hz63, { ...mirrored, walls });
    // Direct plus an image 0.4 m further away at 0.9 of the pressure: 20·log(1.9) less a bit.
    expect(atWall - free).toBeGreaterThan(4.5);
    expect(atWall - free).toBeLessThan(6);
  });

  it("digs a hole in front of a subwoofer a quarter wavelength off the wall", () => {
    const quarter = 343.2 / hz63 / 4;
    const walls = wallBehind(quarter);
    const free = totalSplDb([box({ mountHeightM: 1.2 })], at(0, 6), hz63, { ...opts, coherent: true, walls });
    const offWall = totalSplDb([box({ mountHeightM: 1.2 })], at(0, 6), hz63, { ...mirrored, narrow: true, walls });
    expect(offWall).toBeLessThan(free - 3);
  });

  it("does not mirror above 250 Hz, behind the wall, or off the end of the wall", () => {
    const walls = wallBehind(0.2);
    const speaker = box({ mountHeightM: 1.2 });
    expect(totalSplDb([speaker], at(0, 6), 1000, { ...mirrored, walls })).toBeCloseTo(totalSplDb([speaker], at(0, 6), 1000, { ...opts, walls }), 1);
    expect(totalSplDb([speaker], at(0, -3), hz63, { ...mirrored, walls })).toBe(-Infinity);
    // A short wall beside the path: the bounce would land past its end.
    const short = [wall([[-1, -0.2], [1, -0.2]])];
    const far = at(12, 1);
    expect(totalSplDb([speaker], far, hz63, { ...mirrored, walls: short })).toBeCloseTo(totalSplDb([speaker], far, hz63, { ...opts, walls: short }), 1);
  });

  it("keeps a bounce inside the room it happens in", () => {
    // A wall behind the loudspeaker and one across the room in front of it: beyond that
    // one nothing arrives, bounce or not.
    const walls = [...wallBehind(1), wall([[-20, 4], [20, 4]])];
    const speaker = box({ mountHeightM: 1.2 });
    expect(totalSplDb([speaker], at(0, 6), hz63, { ...mirrored, walls })).toBe(-Infinity);
    const area = { x: at(-2).x, y: at(0, 5).y, w: 4 * MM_PER_M, h: 2 * MM_PER_M };
    const grid = computeSplGrid([speaker], area, hz63, { ...mirrored, walls, pitchMm: 10 });
    expect([...grid.db].filter((v) => v !== -Infinity)).toEqual([]);
  });

  it("shows in the map what it says for a point", () => {
    const walls = wallBehind(1);
    const speaker = box({ mountHeightM: 1.2 });
    const area = { x: at(-3).x, y: at(0, 0.5).y, w: 6 * MM_PER_M, h: 6 * MM_PER_M };
    const grid = computeSplGrid([speaker], area, hz63, { ...mirrored, walls, pitchMm: 10 });
    let worst = 0;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const p = { x: grid.originMm.x + c * grid.pitchMm, y: grid.originMm.y + r * grid.pitchMm };
        worst = Math.max(worst, Math.abs(grid.db[r * grid.cols + c] - totalSplDb([speaker], p, hz63, { ...mirrored, walls })));
      }
    }
    expect(worst).toBeLessThan(0.2);
  });
});

describe("the room", () => {
  const room = { rt60S: 1.2, volumeM3: 600 };
  const HZ250 = SPEAKER_BANDS_HZ.indexOf(250);

  it("gives a source that radiates evenly a directivity index of 0 dB, a cone more", () => {
    expect(directivityIndexDb(omni(), KHZ1)).toBeCloseTo(0, 6);
    const cone = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 })!;
    expect(directivityIndexDb(cone, KHZ1)).toBeGreaterThan(5);
  });

  it("adds a reverberant level equal to the direct sound at the critical distance", () => {
    const rc = criticalDistanceM(omni(), HZ250, room);
    // Sabine: A = 0.161·600 / 1.2 = 80.5 m², r = 0.141·√A = 1.27 m.
    expect(rc).toBeCloseTo(1.265, 2);
    const direct = totalSplDb([box()], at(rc), 250, opts);
    expect(totalSplDb([box()], at(rc), 250, { ...opts, reverb: room }) - direct).toBeCloseTo(3.01, 1);
  });

  it("holds the level up far from the loudspeaker, and more so in a livelier room", () => {
    const far = totalSplDb([box()], at(12), 250, { ...opts, reverb: room });
    expect(far - totalSplDb([box()], at(12), 250, opts)).toBeGreaterThan(15);
    const livelier = totalSplDb([box()], at(12), 250, { ...opts, reverb: { ...room, rt60S: 2.4 } });
    expect(livelier - far).toBeCloseTo(3.0, 0);
  });

  it("is in the map as at a point, and stays out from behind a wall", () => {
    const walls = [wall([[2, -10], [2, 10]])];
    const area = { x: at(-2).x, y: at(-2).y, w: 6 * MM_PER_M, h: 4 * MM_PER_M };
    const grid = computeSplGrid([box()], area, 250, { ...opts, reverb: room, walls, pitchMm: 20 });
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const p = { x: grid.originMm.x + c * grid.pitchMm, y: grid.originMm.y + r * grid.pitchMm };
        if (Math.abs(p.x - at(2).x) < 1) continue; // on the wall itself either answer is right
        const exact = totalSplDb([box()], p, 250, { ...opts, reverb: room, walls });
        const drawn = grid.db[r * grid.cols + c];
        if (exact === -Infinity) expect(drawn).toBe(-Infinity);
        else expect(Math.abs(drawn - exact)).toBeLessThan(0.1);
      }
    }
  });
});

describe("datasheetAcoustics", () => {
  const spec = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });

  it("carries the sensitivity in every band and says where it comes from", () => {
    expect(spec.sensitivityDb).toHaveLength(BANDS);
    expect(spec.sensitivityDb.every((s) => s === 90)).toBe(true);
    expect(spec.source).toBe("datasheet");
    expect(spec.polarH[KHZ1]).toHaveLength(72);
  });

  it("is 6 dB down at the edge of the stated cone", () => {
    const speaker = box({ acoustics: spec });
    expect(splAtDb(speaker, at(1), KHZ1, opts)).toBeCloseTo(band(90, 1), 2);
    expect(directivityDb(spec, KHZ1, 45, 0)).toBeCloseTo(-6, 6);
    expect(directivityDb(spec, KHZ1, 45, 90)).toBeCloseTo(-6, 6);
    expect(directivityDb(spec, KHZ1, 45, 180)).toBeCloseTo(-6, 6);
  });

  it("keeps falling outside the cone but not without limit", () => {
    expect(directivityDb(spec, KHZ1, 60, 0)).toBeLessThan(-6);
    expect(directivityDb(spec, KHZ1, 180, 0)).toBeGreaterThanOrEqual(-20);
  });
});

function wall(points: [number, number][], over: Partial<FloorplanWall> = {}): FloorplanWall {
  return {
    id: "w",
    material: "drywall",
    thicknessMm: 100,
    pointsMm: points.map(([x, y]) => at(x, y)),
    ...over,
  };
}

describe("walls", () => {
  // A wall across the sheet at x = 2 m, from y = -1 m to y = +1 m.
  const walls = [wall([[2, -1], [2, 1]])];

  it("take a loudspeaker away from a point behind them", () => {
    expect(splAtDb(box(), at(3), KHZ1, { ...opts, walls })).toBe(-Infinity);
    expect(totalSplDb([box()], at(3), "A", { ...opts, walls })).toBe(-Infinity);
  });

  it("leave the point in front of them and the point past their end alone", () => {
    expect(splAtDb(box(), at(1.5), KHZ1, { ...opts, walls })).toBeCloseTo(band(90, 1.5), 2);
    const past = splAtDb(box(), at(3, 3), KHZ1, { ...opts, walls });
    expect(past).toBeCloseTo(band(90, Math.hypot(3, 3)), 2);
  });

  it("only shadow the loudspeaker on the other side", () => {
    const behind = box({ positionMm: at(4), rotationDeg: 180 });
    const level = totalSplDb([box(), behind], at(3), 1000, { ...opts, walls });
    expect(level).toBeCloseTo(band(90, 1), 2); // 1 m from the one behind the wall, the other is gone
  });

  it("do not count while hidden", () => {
    const hidden = [wall([[2, -1], [2, 1]], { hidden: true })];
    expect(splAtDb(box(), at(3), KHZ1, { ...opts, walls: hidden })).toBeCloseTo(band(90, 3), 2);
  });
});

describe("computeSplGrid", () => {
  const speakers = [
    box({ positionMm: at(2, 2), aim: "down", mountHeightM: 3, acoustics: viro5(), voltageV: 10 }),
    box({ positionMm: at(6, 2), aim: "down", mountHeightM: 3, acoustics: viro5(), voltageV: 10 }),
    box({ positionMm: at(1, 5), mountHeightM: 2.5, tiltDeg: 20, rotationDeg: -30, acoustics: viro5(), voltageV: 5 }),
  ];
  const area = { x: 0, y: 0, w: 8 * MM_PER_M, h: 6 * MM_PER_M };

  it("lays a grid over the area like the Wi-Fi heatmap does", () => {
    const grid = computeSplGrid(speakers, area, "A", { ...opts, pitchMm: 10 });
    expect(grid.cols).toBe(17);
    expect(grid.rows).toBe(13);
    expect(grid.pitchMm).toBe(10);
    expect(grid.originMm).toEqual({ x: 0, y: 0 });
    expect(grid.db).toHaveLength(17 * 13);
  });

  it("agrees with the level computed point by point", () => {
    for (const quantity of ["A", 1000, 4000] as const) {
      const grid = computeSplGrid(speakers, area, quantity, { ...opts, pitchMm: 7 });
      let worst = 0;
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const p = { x: grid.originMm.x + c * grid.pitchMm, y: grid.originMm.y + r * grid.pitchMm };
          const exact = totalSplDb(speakers, p, quantity, opts);
          worst = Math.max(worst, Math.abs(grid.db[r * grid.cols + c] - exact));
        }
      }
      expect(worst).toBeLessThan(0.1);
    }
  });

  it("is silent behind a wall and without loudspeakers", () => {
    // A wall right across the sheet at x = 4 m; one loudspeaker on the left.
    const walls = [wall([[4, -1], [4, 7]])];
    const grid = computeSplGrid([speakers[0]], area, 1000, { ...opts, walls, pitchMm: 20 });
    const atCell = (xM: number, yM: number) => grid.db[yM * grid.cols + xM];
    expect(atCell(2, 2)).toBeGreaterThan(60);
    expect(atCell(6, 2)).toBe(-Infinity);
    expect(atCell(7, 5)).toBe(-Infinity);

    const empty = computeSplGrid([], area, "A", { ...opts, pitchMm: 20 });
    expect(Array.from(empty.db).every((v) => v === -Infinity)).toBe(true);
  });

  it("draws the edge of a wall's shadow within a sample of where it is", () => {
    // Loudspeaker at (1, 3), wall from (3, 0) to (3, 3): the shadow's edge runs from the
    // wall's end straight on, along y = 3. Half a metre either side must be unambiguous.
    const walls = [wall([[3, 0], [3, 3]])];
    const one = [box({ positionMm: at(1, 3) })];
    const grid = computeSplGrid(one, area, 1000, { ...opts, walls, pitchMm: 10 });
    const cell = (xM: number, yM: number) => grid.db[Math.round(yM * 2) * grid.cols + Math.round(xM * 2)];
    expect(cell(6, 2.5)).toBe(-Infinity);
    expect(cell(6, 3.5)).toBeGreaterThan(60);
  });

  it("recomputes an A1 sheet at 2.5 mm with 20 loudspeakers and walls in under a second", () => {
    const many: SpeakerPlacement[] = [];
    for (let i = 0; i < 20; i++) {
      many.push(
        box({
          positionMm: { x: 80 + (i % 5) * 170, y: 80 + Math.floor(i / 5) * 140 },
          aim: "down",
          mountHeightM: 3,
          acoustics: viro5(),
          voltageV: 10,
        }),
      );
    }
    const walls: FloorplanWall[] = [];
    for (let i = 0; i < 10; i++) {
      walls.push({
        id: `w${i}`,
        material: "drywall",
        thicknessMm: 100,
        pointsMm: [
          { x: 60 + i * 80, y: 40 },
          { x: 60 + i * 80, y: 300 },
          { x: 120 + i * 80, y: 300 },
          { x: 120 + i * 80, y: 520 },
        ],
      });
    }
    const a1 = { x: 0, y: 0, w: 841, h: 594 };
    // The best of three: the suite runs in parallel, and one run on a busy machine says
    // more about the machine than about the computation.
    let best = Infinity;
    let samples = 0;
    for (let run = 0; run < 3; run++) {
      const started = performance.now();
      const grid = computeSplGrid(many, a1, "A", { scaleDenominator: 100, earHeightM: 1.2, walls, pitchMm: 2.5 });
      best = Math.min(best, performance.now() - started);
      samples = grid.db.length;
    }
    expect(samples).toBeGreaterThan(80_000);
    expect(best).toBeLessThan(1000);
  });
});

describe("areaStats", () => {
  /** A 5 × 4 grid at 1 m pitch with the given rows of levels. */
  function gridOf(rows: number[][]) {
    return {
      cols: rows[0].length,
      rows: rows.length,
      pitchMm: MM_PER_M,
      originMm: { x: 0, y: 0 },
      db: Float32Array.from(rows.flat()),
    };
  }
  const grid = gridOf([
    [70, 70, 70, 70, 70],
    [70, 80, 82, 84, 70],
    [70, 80, 82, 90, 70],
    [70, 70, 70, 70, 70],
  ]);
  /** The inner 3 × 2 block: x 0.5…3.5 m, y 0.5…2.5 m. */
  const inner = [at(0.5, 0.5), at(3.5, 0.5), at(3.5, 2.5), at(0.5, 2.5)];

  it("reports minimum, maximum, mean and spread of the samples inside the area", () => {
    const stats = areaStats(grid, inner)!;
    expect(stats.samples).toBe(6);
    expect(stats.minDb).toBe(80);
    expect(stats.maxDb).toBe(90);
    expect(stats.meanDb).toBeCloseTo(83, 6);
    expect(stats.spreadDb).toBe(10);
  });

  it("spreads the area over 3 dB steps, quietest first, adding up to the served share", () => {
    const stats = areaStats(grid, inner)!;
    expect(stats.distribution[0].fromDb).toBe(Math.floor(stats.minDb / 3) * 3);
    expect(stats.distribution.at(-1)!.fromDb).toBe(Math.floor(stats.maxDb / 3) * 3);
    const total = stats.distribution.reduce((sum, step) => sum + step.fraction, 0);
    expect(total).toBeCloseTo(1 - stats.silentFraction, 6);
  });

  it("reports the share of the area within ±3 dB of the mean", () => {
    // Mean 83: 80, 82, 84, 80, 82 are inside, 90 is not.
    expect(areaStats(grid, inner)!.within3DbFraction).toBeCloseTo(5 / 6, 6);
  });

  it("follows the outline of a polygon, not its bounding box", () => {
    // A triangle over the lower left: catches (1,1), (1,2), (2,2) only.
    const tri = [at(0.5, 0.4), at(0.5, 2.6), at(2.7, 2.6)];
    const stats = areaStats(grid, tri)!;
    expect(stats.samples).toBe(3);
    expect(stats.maxDb).toBe(82);
  });

  it("counts silent samples as area that is not served", () => {
    const withGap = gridOf([
      [70, 70, 70, 70, 70],
      [70, 80, -Infinity, 84, 70],
      [70, 80, 82, -Infinity, 70],
      [70, 70, 70, 70, 70],
    ]);
    const stats = areaStats(withGap, inner)!;
    expect(stats.samples).toBe(6);
    expect(stats.silentFraction).toBeCloseTo(2 / 6, 6);
    expect(stats.minDb).toBe(80);
    expect(stats.meanDb).toBeCloseTo(81.5, 6);
    // 80, 80, 82, 84 around 81.5 are all inside; the two silent ones are not.
    expect(stats.within3DbFraction).toBeCloseTo(4 / 6, 6);
  });

  it("has nothing to say about an area that catches no sample or no sound", () => {
    expect(areaStats(grid, [at(10, 10), at(11, 10), at(11, 11)])).toBeNull();
    expect(areaStats(grid, [at(0, 0), at(1, 0)])).toBeNull();
    const silent = gridOf([[-Infinity, -Infinity], [-Infinity, -Infinity]]);
    const all = [at(-1, -1), at(3, -1), at(3, 3), at(-1, 3)];
    expect(areaStats(silent, all)).toEqual({
      samples: 4, silentFraction: 1, minDb: -Infinity, maxDb: -Infinity, meanDb: -Infinity,
      spreadDb: 0, within3DbFraction: 0, distribution: [],
    });
  });
});

describe("the colour scale of the map", () => {
  const gridOf = (values: number[]) => ({
    cols: values.length, rows: 1, pitchMm: 10, originMm: { x: 0, y: 0 }, db: Float32Array.from(values),
  });

  it("starts at the map's loudest level, rounded up to a full 3 dB", () => {
    expect(splTopDb(gridOf([70, 91.2, 88]))).toBe(93);
    expect(splTopDb(gridOf([90, 60]))).toBe(90);
    expect(splTopDb(gridOf([-Infinity, 84.1]))).toBe(87);
  });

  it("has no scale for a map nothing reaches", () => {
    expect(splTopDb(gridOf([-Infinity, -Infinity]))).toBeNull();
    expect(splTopDb(gridOf([]))).toBeNull();
  });

  it("colours in 3 dB steps below the top, coarser where it is quiet, and ends 24 dB down", () => {
    const top = 93;
    expect(splColor(93, top)).toBe(SPL_STEPS[0].color);
    expect(splColor(90.1, top)).toBe(SPL_STEPS[0].color);
    expect(splColor(90, top)).toBe(SPL_STEPS[0].color); // the step's lower edge belongs to it
    expect(splColor(89.9, top)).toBe(SPL_STEPS[1].color);
    expect(splColor(84.5, top)).toBe(SPL_STEPS[2].color);
    expect(splColor(81.5, top)).toBe(SPL_STEPS[3].color);
    expect(splColor(69, top)).toBe(SPL_STEPS[SPL_STEPS.length - 1].color);
    // 24 dB down the scale ends: further out the sheet stays blank.
    expect(splColor(68.9, top)).toBeNull();
    expect(splColor(40, top)).toBeNull();
    // Steps are distinct colours, loudest first.
    expect(new Set(SPL_STEPS.map((s) => s.color)).size).toBe(SPL_STEPS.length);
    expect(SPL_STEPS.map((s) => s.downToDb)).toEqual([3, 6, 9, 12, 18, 24]);
  });

  it("names its steps in absolute levels for the colour key", () => {
    expect(splScaleRows(93).map((r) => r.label)).toEqual([
      "90 … 93 dB", "87 … 90 dB", "84 … 87 dB", "81 … 84 dB", "75 … 81 dB", "69 … 75 dB",
    ]);
    expect(splScaleRows(93)[0].color).toBe(SPL_STEPS[0].color);
  });
});

describe("splScaleTopDb", () => {
  const speakers = [box({ positionMm: at(2, 2), aim: "down", mountHeightM: 3, acoustics: viro5(), voltageV: 10 })];
  const area = { x: 0, y: 0, w: 8 * MM_PER_M, h: 6 * MM_PER_M };

  it("is the same whatever grid the picture is drawn on", () => {
    // The picture, the panel's colour key and the legend each need the scale. They must
    // agree, so the scale is worked out on a grid of its own rather than on theirs.
    const top = splScaleTopDb(speakers, area, 1000, opts)!;
    // Straight below: 86.2 dB + 20·log(10 / 2.83) − 10 − 20·log(1.8) = 82.1 dB → 84.
    expect(top).toBe(84);
    for (const pitchMm of [1, 2.5, 7, 10]) {
      const drawn = computeSplGrid(speakers, area, 1000, { ...opts, pitchMm });
      expect(splTopDb(drawn)! <= top + 3).toBe(true);
    }
  });

  it("has no scale without loudspeakers", () => {
    expect(splScaleTopDb([], area, "A", opts)).toBeNull();
  });
});

describe("the air in the room", () => {
  const K8 = SPEAKER_BANDS_HZ.indexOf(8000);

  it("changes nothing at 20 °C and 60 %", () => {
    const sp = [box()];
    expect(totalSplDb(sp, at(20), "A", { ...opts, air: { celsius: 20, humidityPercent: 60 } })).toBe(totalSplDb(sp, at(20), "A", opts));
  });

  it("takes more of the highs when the air is dry", () => {
    const dry = { celsius: 20, humidityPercent: 20 };
    const standard = splAtDb(box(), at(20), K8, opts);
    const inDry = splAtDb(box(), at(20), K8, { ...opts, air: dry });
    expect(standard - inDry).toBeCloseTo((airAbsorptionDbPerM(8000, 20, 20) - airAbsorptionDbPerM(8000)) * 20, 6);
    expect(standard - inDry).toBeGreaterThan(1);
    // The map goes the same way as the single point.
    const grid = (air?: { celsius: number; humidityPercent: number }) =>
      computeSplGrid([box()], { x: 20 * MM_PER_M, y: 0, w: 0, h: 0 }, 8000, { ...opts, pitchMm: 1, air }).db[0];
    expect(grid() - grid(dry)).toBeCloseTo(standard - inDry, 1);
  });

  it("sets the speed of sound, and with it where the notches lie", () => {
    expect(speedOfSoundMs(20)).toBeCloseTo(343.2, 1);
    expect(speedOfSoundMs(0)).toBeCloseTo(331.3, 1);
    // Two boxes 12 m apart; half a wavelength of path difference at 125 Hz is a notch.
    // That point moves with the wavelength when the hall is cold.
    const pair = [box(), box({ positionMm: at(12), rotationDeg: 180 })];
    const notchAt = (c: number) => 6 - c / 125 / 4;
    const level = (xM: number, celsius: number) =>
      totalSplDb(pair, at(xM), 125, { ...opts, coherent: true, narrow: true, air: { celsius, humidityPercent: 60 } });
    const warm = notchAt(speedOfSoundMs(20));
    const cold = notchAt(speedOfSoundMs(-10));
    expect(Math.abs(warm - cold)).toBeGreaterThan(0.02);
    expect(level(cold, -10)).toBeLessThan(level(warm, -10));
    expect(level(warm, 20)).toBeLessThan(level(cold, 20));
  });
});

describe("a listening area with a rising floor", () => {
  // A grandstand from x = 4 m to x = 14 m, rising 3 m towards +x.
  const stand: ListeningSlope = {
    pointsMm: [at(4, -3), at(14, -3), at(14, 3), at(4, 3)],
    fromM: 0,
    toM: 3,
    directionDeg: 0,
  };

  it("rises evenly along its direction and is flat outside", () => {
    expect(floorRiseM([stand], at(4.001).x, 0)).toBeCloseTo(0, 2);
    expect(floorRiseM([stand], at(9).x, 0)).toBeCloseTo(1.5, 6);
    expect(floorRiseM([stand], at(13.999).x, 0)).toBeCloseTo(3, 2);
    expect(floorRiseM([stand], at(2).x, 0)).toBe(0);
    expect(floorRiseM(undefined, 0, 0)).toBe(0);
    // Turned round, the same outline rises towards −x.
    expect(floorRiseM([{ ...stand, directionDeg: 180 }], at(6.5).x, 0)).toBeCloseTo(2.25, 6);
  });

  it("puts the listener at the height of the seat", () => {
    // The box hangs 2.7 m up; the seat at x = 9 m is 1.5 m up, ears at 2.7 m: level with it.
    const sp = box({ mountHeightM: 2.7 });
    const onStand = splAtDb(sp, at(9), KHZ1, { ...opts, slopes: [stand] });
    expect(onStand).toBeCloseTo(band(90, 9), 6);
    // On a flat floor the same seat is 1.5 m lower and a little further away.
    expect(splAtDb(sp, at(9), KHZ1, opts)).toBeCloseTo(band(90, Math.hypot(9, 1.5)), 6);
  });

  it("is drawn on the map as the single point reads", () => {
    const sp = [box({ mountHeightM: 2.7, acoustics: viro5() })];
    for (const model of [{}, { coherent: true }]) {
      const o = { ...opts, slopes: [stand], ...model };
      const grid = computeSplGrid(sp, { x: at(9).x, y: 0, w: 0, h: 0 }, 1000, { ...o, pitchMm: 1 });
      expect(grid.db[0]).toBeCloseTo(totalSplDb(sp, at(9), 1000, o), 1);
    }
  });
});

describe("splSpectrumDb", () => {
  it("is every band and the A-weighted sum at a point", () => {
    const sp = [box(), box({ positionMm: at(0, 4) })];
    const spectrum = splSpectrumDb(sp, at(5), opts);
    expect(spectrum.bandsDb).toHaveLength(BANDS);
    SPEAKER_BANDS_HZ.forEach((hz, b) => expect(spectrum.bandsDb[b]).toBe(totalSplDb(sp, at(5), hz, opts)));
    expect(spectrum.aDb).toBe(totalSplDb(sp, at(5), "A", opts));
    // The highs have lost more to the air than the mids.
    expect(spectrum.bandsDb[SPEAKER_BANDS_HZ.indexOf(16000)]).toBeLessThan(spectrum.bandsDb[KHZ1]);
  });
});

describe("floor and corner", () => {
  const K63 = 63 as const;
  const phase = { ...opts, coherent: true };
  const wall = (pts: [number, number][]): FloorplanWall => ({ id: "w", material: "concrete", thicknessMm: 240, pointsMm: pts.map(([x, y]) => at(x, y)) }) as FloorplanWall;

  const B63 = SPEAKER_BANDS_HZ.indexOf(K63);

  it("gives a subwoofer on the floor nearly 6 dB over the same one in free air, always", () => {
    const sub = [box({ mountHeightM: 0.01 })];
    // The GLL data is free field: what the loudspeaker alone sends.
    const free = splAtDb(sub[0], at(12), B63, opts);
    // 1 + 0.9 of the pressure: 5.6 dB — with phase, and as energy too.
    const half = 20 * Math.log10(1.9);
    expect(totalSplDb(sub, at(12), K63, phase) - free).toBeCloseTo(half, 1);
    expect(totalSplDb(sub, at(12), K63, opts) - free).toBeCloseTo(half, 1);
    // Standing on the floor it is mirrored whether the floor is switched on or not.
    expect(totalSplDb(sub, at(12), K63, { ...phase, reflectFloor: true })).toBe(totalSplDb(sub, at(12), K63, phase));
    // Only up to 250 Hz.
    expect(totalSplDb(sub, at(12), 1000, opts)).toBe(splAtDb(sub[0], at(12), KHZ1, opts));
  });

  it("leaves a loudspeaker above 0.5 m alone as long as the sum is energy", () => {
    const up = [box({ mountHeightM: 0.6 })];
    expect(totalSplDb(up, at(12), K63, opts)).toBe(splAtDb(up[0], at(12), B63, opts));
    expect(totalSplDb(up, at(12), K63, { ...opts, reflectFloor: true })).toBe(totalSplDb(up, at(12), K63, opts));
  });

  it("draws a subwoofer on the floor on the map as the single point reads", () => {
    const sub = [box({ mountHeightM: 0.3 })];
    for (const q of [K63, "A"] as const) {
      for (const x of [2, 6, 15]) {
        const grid = computeSplGrid(sub, { x: at(x).x, y: 0, w: 0, h: 0 }, q, { ...opts, pitchMm: 1 });
        expect(grid.db[0]).toBeCloseTo(totalSplDb(sub, at(x), q, opts), 1);
      }
    }
  });

  it("gives a flown subwoofer a notch where the floor's bounce is half a wavelength late", () => {
    // 6 m up, ears at 1.2 m: straight below the paths are 4.8 m and 7.2 m — 2.4 m apart,
    // half a wavelength at 71 Hz. Far away the two paths are nearly the same again.
    const flown = [box({ mountHeightM: 6, aim: "down" })];
    const o = { ...phase, narrow: true };
    const gain = (xM: number) => totalSplDb(flown, at(xM), K63, { ...o, reflectFloor: true }) - totalSplDb(flown, at(xM), K63, o);
    expect(gain(0)).toBeLessThan(-3);
    expect(gain(40)).toBeGreaterThan(4);
  });

  it("makes a corner louder than one wall, by the bounce off both", () => {
    // Walls along x = 0 and y = 0, the subwoofer 0.3 m out of the corner, a listener 10 m
    // out on the diagonal.
    const corner = [wall([[0, 12], [0, 0], [12, 0]])];
    const oneWall = [wall([[0, 12], [0, 0]])];
    const sub = [box({ positionMm: at(0.3, 0.3) })];
    const seat = at(7, 7);
    const free = totalSplDb(sub, seat, K63, phase);
    const atWall = totalSplDb(sub, seat, K63, { ...phase, reflectWalls: true, walls: oneWall }) - free;
    const inCorner = totalSplDb(sub, seat, K63, { ...phase, reflectWalls: true, walls: corner }) - free;
    expect(atWall).toBeGreaterThan(5);
    expect(atWall).toBeLessThan(5.7);
    // 1 + 0.9 + 0.9 + 0.81 of the pressure is 11.2 dB; two first bounces alone were 8.9.
    // (a little less in an octave band: the four arrivals are not quite in step.)
    expect(inCorner).toBeGreaterThan(9.8);
    expect(inCorner - atWall).toBeGreaterThan(4.5);
    expect(inCorner).toBeLessThan(11.2);
    // On the floor as well: every one of those once more.
    const low = box({ positionMm: at(0.3, 0.3), mountHeightM: 0.01 });
    const all = totalSplDb([low], seat, K63, { ...phase, reflectWalls: true, reflectFloor: true, walls: corner }) - splAtDb(low, seat, B63, opts);
    expect(all).toBeGreaterThan(15);
  });

  it("is drawn on the map as the single point reads", () => {
    const corner = [wall([[0, 12], [0, 0], [12, 0]])];
    const sub = [box({ positionMm: at(0.5, 0.8), mountHeightM: 2.5 })];
    const o = { ...phase, reflectWalls: true, reflectFloor: true, walls: corner };
    for (const [x, y] of [[7, 7], [3, 9], [10, 2]]) {
      const grid = computeSplGrid(sub, { x: at(x, y).x, y: at(x, y).y, w: 0, h: 0 }, K63, { ...o, pitchMm: 1 });
      expect(grid.db[0]).toBeCloseTo(totalSplDb(sub, at(x, y), K63, o), 1);
    }
  });
});

describe("ceiling and room modes", () => {
  const K63 = 63 as const;
  const phase = { ...opts, coherent: true };
  const wall = (pts: [number, number][]): FloorplanWall => ({ id: "w", material: "concrete", thicknessMm: 240, pointsMm: pts.map(([x, y]) => at(x, y)) }) as FloorplanWall;
  // A room of 7 m × 5 m, 3 m high.
  const shoebox = [wall([[0, 0], [7, 0], [7, 5], [0, 5], [0, 0]])];
  const inRoom = { ...phase, walls: shoebox, ceilingM: 3, modes: { rt60S: 0.8 } };

  it("gives a loudspeaker under the ceiling nearly 6 dB from it", () => {
    const sub = [box({ mountHeightM: 2.99 })];
    const o = { ...phase, earHeightM: 2.9 };
    const free = totalSplDb(sub, at(12), K63, o);
    expect(totalSplDb(sub, at(12), K63, { ...o, reflectCeiling: true, ceilingM: 3 }) - free).toBeCloseTo(20 * Math.log10(1.9), 1);
    // No ceiling height, no ceiling.
    expect(totalSplDb(sub, at(12), K63, { ...o, reflectCeiling: true })).toBe(free);
  });

  it("finds the room and the bands its modes take over", () => {
    const sub = [box({ positionMm: at(0.4, 0.4), mountHeightM: 0.2 })];
    const [info] = roomModesInfo(sub, inRoom);
    expect(info.room.lxM).toBeCloseTo(7, 6);
    expect(info.room.lyM).toBeCloseTo(5, 6);
    // Schroeder for 105 m³ and 0.8 s is 175 Hz: 63 and 125 Hz are modal, 250 Hz is not.
    expect(info.bandsHz).toEqual([63, 125]);
    expect(roomModesInfo(sub, { ...phase, walls: shoebox, ceilingM: 3 })).toEqual([]);
    expect(roomModesInfo(sub, { ...inRoom, walls: [] })).toEqual([]);
  });

  it("makes a subwoofer in the corner louder at a seat than one in the middle of the room", () => {
    const seat = at(5.5, 3.6);
    const corner = totalSplDb([box({ positionMm: at(0.3, 0.3), mountHeightM: 0.2 })], seat, K63, inRoom);
    const middle = totalSplDb([box({ positionMm: at(3.5, 2.5), mountHeightM: 1.5 })], seat, K63, inRoom);
    expect(corner - middle).toBeGreaterThan(5);
    // The bands above the room's Schroeder frequency do not change.
    const sub = [box({ positionMm: at(0.3, 0.3), mountHeightM: 0.2 })];
    expect(totalSplDb(sub, seat, 1000, inRoom)).toBe(totalSplDb(sub, seat, 1000, { ...phase, walls: shoebox }));
  });

  it("draws the map from the same sum as a single point", () => {
    const sub = [box({ positionMm: at(0.4, 0.6), mountHeightM: 0.2 }), box({ positionMm: at(6.5, 0.6), mountHeightM: 0.2, delayMs: 4 })];
    const grid = computeSplGrid(sub, { x: at(1).x, y: at(0, 1).y, w: at(5).x - at(0).x, h: at(0, 3).y - at(0, 0).y }, K63, { ...inRoom, pitchMm: 10 });
    for (const [c, r] of [[0, 0], [3, 2], [grid.cols - 1, grid.rows - 1]]) {
      const point = { x: grid.originMm.x + c * grid.pitchMm, y: grid.originMm.y + r * grid.pitchMm };
      expect(grid.db[r * grid.cols + c]).toBeCloseTo(totalSplDb(sub, point, K63, inRoom), 1);
    }
  });

  it("never lets the modes fall below the direct sound next to the loudspeaker", () => {
    const sub = [box({ positionMm: at(3.5, 2.5), mountHeightM: 1.2 })];
    const near = at(3.8, 2.5);
    expect(totalSplDb(sub, near, K63, inRoom)).toBeGreaterThanOrEqual(totalSplDb(sub, near, K63, phase) - 1e-9);
  });
});
