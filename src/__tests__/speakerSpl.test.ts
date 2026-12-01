import { describe, it, expect } from "vitest";
import {
  A_WEIGHTING_DB,
  datasheetAcoustics,
  directivityDb,
  speakerVoltageV,
  splAtDb,
  sumDb,
  totalSplDb,
  type SpeakerPlacement,
} from "../speakerSpl";
import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "../types";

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
  it("is the sensitivity on axis at 1 m and 2.83 V", () => {
    expect(splAtDb(box(), at(1), KHZ1, opts)).toBeCloseTo(90, 2);
  });

  it("falls 6 dB when the distance doubles", () => {
    const one = splAtDb(box(), at(1), KHZ1, opts);
    expect(splAtDb(box(), at(2), KHZ1, opts) - one).toBeCloseTo(-6.02, 2);
    expect(splAtDb(box(), at(4), KHZ1, opts) - one).toBeCloseTo(-12.04, 2);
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
    expect(below).toBeCloseTo(86.2 - 6.02, 2);
    expect(right - below).toBeCloseTo(-6.7, 2);
  });

  it("measures the distance in the room, not on the sheet", () => {
    // A ceiling speaker 3 m up, ears at 1.2 m: 1.8 m straight below.
    const ceiling = box({ aim: "down", mountHeightM: 3 });
    expect(splAtDb(ceiling, at(0), KHZ1, opts)).toBeCloseTo(90 - 20 * Math.log10(1.8), 2);
    // 2.4 m to the side: 3 m away.
    expect(splAtDb(ceiling, at(2.4), KHZ1, opts)).toBeCloseTo(90 - 20 * Math.log10(3), 2);
  });

  it("takes a ceiling speaker's pattern off the vertical", () => {
    // 1.8 m below the speaker, 1.8 m to the side: 45° off the axis that points down.
    const ceiling = box({ aim: "down", mountHeightM: 3, acoustics: viro5() });
    const r = Math.hypot(1.8, 1.8);
    // 45°: H -2.5, V -2.7. Towards the symbol's heading is the cabinet's top, so the
    // vertical cut applies there and the horizontal cut to the side.
    expect(splAtDb(ceiling, at(1.8, 0), KHZ1, opts)).toBeCloseTo(86.2 - 20 * Math.log10(r) - 2.7, 2);
    expect(splAtDb(ceiling, at(0, 1.8), KHZ1, opts)).toBeCloseTo(86.2 - 20 * Math.log10(r) - 2.5, 2);
  });

  it("tilts a box down towards the listeners", () => {
    // A box 3 m up, tilted 45° down: the seat 1.8 m in front is on axis.
    const tilted = box({ mountHeightM: 3, tiltDeg: 45, acoustics: viro5() });
    const level = box({ mountHeightM: 3, tiltDeg: 0, acoustics: viro5() });
    const r = Math.hypot(1.8, 1.8);
    expect(splAtDb(tilted, at(1.8), KHZ1, opts)).toBeCloseTo(86.2 - 20 * Math.log10(r), 2);
    // Untilted, the same seat is 45° below the axis: the vertical cut's lower side (315°).
    expect(splAtDb(level, at(1.8), KHZ1, opts)).toBeCloseTo(86.2 - 20 * Math.log10(r) - 2.7, 2);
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

  it("shows one octave band at the full voltage", () => {
    expect(totalSplDb([box()], at(1), 1000, opts)).toBeCloseTo(90, 2);
  });

  it("spreads the voltage over the bands for the A-weighted level (pink noise)", () => {
    // Flat 90 dB in nine bands: each band gets a ninth of the power, then A-weighting.
    const weights = SPEAKER_BANDS_HZ.map((hz) => A_WEIGHTING_DB[hz]);
    const expected = 90 - 10 * Math.log10(BANDS) + sumDb(weights);
    expect(totalSplDb([box()], at(1), "A", opts)).toBeCloseTo(expected, 2);
  });

  it("spreads the voltage only over the bands the data carries", () => {
    const spec = omni();
    spec.sensitivityDb[0] = Number.NaN; // no 63 Hz
    spec.sensitivityDb[8] = Number.NaN; // no 16 kHz
    const weights = SPEAKER_BANDS_HZ.slice(1, 8).map((hz) => A_WEIGHTING_DB[hz]);
    const expected = 90 - 10 * Math.log10(7) + sumDb(weights);
    expect(totalSplDb([box({ acoustics: spec })], at(1), "A", opts)).toBeCloseTo(expected, 2);
  });

  it("is silent without loudspeakers", () => {
    expect(totalSplDb([], at(1), "A", opts)).toBe(-Infinity);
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
    expect(splAtDb(speaker, at(1), KHZ1, opts)).toBeCloseTo(90, 2);
    expect(directivityDb(spec, KHZ1, 45, 0)).toBeCloseTo(-6, 6);
    expect(directivityDb(spec, KHZ1, 45, 90)).toBeCloseTo(-6, 6);
    expect(directivityDb(spec, KHZ1, 45, 180)).toBeCloseTo(-6, 6);
  });

  it("keeps falling outside the cone but not without limit", () => {
    expect(directivityDb(spec, KHZ1, 60, 0)).toBeLessThan(-6);
    expect(directivityDb(spec, KHZ1, 180, 0)).toBeGreaterThanOrEqual(-20);
  });
});
