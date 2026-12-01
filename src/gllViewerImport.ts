/**
 * Reading the tables the EASE GLL Viewer exports ("File → Send Table To → File") and
 * turning the set for one loudspeaker into its acoustic data (SPEC-lautsprecher-pegel.md).
 *
 * Schematic does not read GLL files. A GLL is opened in AFMG's free viewer, which writes
 * what we need as tab-separated text: one polar table per octave band (horizontal and
 * vertical cut in 5° steps), the sensitivity and the maximum SPL. A table looks like this:
 *
 *     Data Shown:    VIRO5 (Audac)
 *     Display Parameters:   Frequency: 1000Hz (1/1 Octave)
 *
 *     Angle [deg]	Hor. Polar [dB]	Ver. Polar [dB]
 *     0	0	0
 *     5	0	-0,1
 *
 * Numbers carry a decimal comma on a German Windows, lines end in CRLF.
 *
 * Every table is identified by what its header says, never by its file name: the export
 * is driven by remote control, and when that falls out of step a table lands under
 * another band's name. Wrong data under the right name is the one failure this must not
 * let through.
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "./types";

export type GllTableKind = "polar" | "sensitivity" | "maxSpl";

/** One exported table, as its text says. */
export interface GllViewerTable {
  kind: GllTableKind;
  /** "VIRO5" out of "Data Shown: VIRO5 (Audac)". */
  model: string;
  manufacturer?: string;
  /** The frequency selected in the viewer. It is the band of a polar table; for the two
   *  spectra it is only what the frequency box happened to show. */
  frequencyHz?: number;
  /** "1/1 Octave", "1/3rd Octave", … as the viewer names it. */
  bandwidth?: string;
  /** polar: [angle, horizontal dB, vertical dB]; spectra: [frequency Hz, dB]. */
  rows: number[][];
}

/** A file handed to the import: its name (only for naming it in a problem) and its text. */
export interface GllTableFile {
  name: string;
  text: string;
}

/**
 * Why a file was left out. Codes, not sentences: the device dialog and the batch report
 * each word them in their own place.
 *
 * - unreadable: not a table of the viewer
 * - wrong-model: belongs to another loudspeaker
 * - wrong-bandwidth: not exported at 1/1 octave
 * - wrong-frequency: a polar table at a frequency that is no octave band
 * - wrong-steps: a polar table that is not 72 rows in 5° steps
 * - duplicate: a second table for something already read (same band, second spectrum)
 */
export interface GllImportProblem {
  code: "unreadable" | "wrong-model" | "wrong-bandwidth" | "wrong-frequency" | "wrong-steps" | "duplicate";
  file: string;
  expected?: string;
  found?: string;
}

export interface GllImportResult {
  /** Undefined when there is no sensitivity or not a single polar table: nothing a level
   *  could be computed from. */
  acoustics?: SpeakerAcousticSpec;
  model?: string;
  manufacturer?: string;
  problems: GllImportProblem[];
  /** What a complete set would still need. Bands without a polar table stay silent. */
  missing: { polarBandsHz: number[]; sensitivity: boolean; maxSpl: boolean };
}

/** The bandwidth everything is kept at. */
const BANDWIDTH = "1/1 Octave";
const POLAR_ROWS = 72;
const POLAR_STEP_DEG = 5;

/** "97,5" → 97.5. NaN for anything that is not one number. */
function toNumber(cell: string): number {
  const s = cell.trim().replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : Number.NaN;
}

/** Parse one exported table. Null when the text is not a table of the viewer. */
export function parseGllViewerTable(text: string): GllViewerTable | null {
  const lines = text.split(/\r?\n/);

  const shown = lines.map((l) => /^Data Shown:\s*(.+?)\s*$/.exec(l)).find(Boolean);
  if (!shown) return null;
  // "VIRO5 (Audac)" — the maker in the last pair of brackets.
  const named = /^(.*?)\s*\(([^()]*)\)$/.exec(shown[1]);
  const model = (named ? named[1] : shown[1]).trim();
  if (!model) return null;

  const headingAt = lines.findIndex((l) => /^(Angle \[deg\]|Freq \[Hz\])\t/.test(l));
  if (headingAt < 0) return null;
  const heading = lines[headingAt];
  let kind: GllTableKind;
  if (/^Angle \[deg\]\tHor\. Polar \[dB\]\tVer\. Polar \[dB\]/.test(heading)) kind = "polar";
  else if (/^Freq \[Hz\]\tSensitivity \[dB\]/.test(heading)) kind = "sensitivity";
  else if (/^Freq \[Hz\]\tMaximum SPL \[dBSPL\]/.test(heading)) kind = "maxSpl";
  else return null;

  const params = lines.map((l) => /^Display Parameters:\s*(.*)$/.exec(l)).find(Boolean);
  const freq = params ? /Frequency:\s*([\d.,]+)\s*Hz\s*\(([^)]*)\)/.exec(params[1]) : null;

  const columns = kind === "polar" ? 3 : 2;
  const rows: number[][] = [];
  for (const line of lines.slice(headingAt + 1)) {
    if (!line.trim()) continue;
    const cells = line.split("\t").map(toNumber);
    if (cells.length < columns || cells.slice(0, columns).some(Number.isNaN)) return null;
    rows.push(cells.slice(0, columns));
  }
  if (rows.length === 0) return null;

  return {
    kind,
    model,
    manufacturer: named ? named[2].trim() || undefined : undefined,
    frequencyHz: freq ? toNumber(freq[1]) : undefined,
    bandwidth: freq ? freq[2].trim() : undefined,
    rows,
  };
}

/** Model names as they are compared: "VIRO 5", "viro-5" and "VIRO5" are one model. */
function modelKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * One loudspeaker's acoustic data from its exported tables.
 *
 * `model` names the loudspeaker the tables are meant for; without it the first readable
 * table decides, and the others have to agree with it.
 *
 * Each cut is shifted to 0 dB on the axis. The viewer scales every cut to its own maximum,
 * so the same point — straight ahead — can read -3.6 dB in the horizontal and -1.7 dB in
 * the vertical cut. The sensitivity is the level straight ahead; the pattern has to be
 * relative to that, or the level on the axis would depend on which cut is read.
 */
export function acousticsFromGllTables(
  files: readonly GllTableFile[],
  opts: { model?: string; origin?: SpeakerAcousticSpec["origin"] } = {},
): GllImportResult {
  const problems: GllImportProblem[] = [];
  const bands = SPEAKER_BANDS_HZ.length;
  const polarH: (number[] | undefined)[] = Array.from({ length: bands }, () => undefined);
  const polarV: (number[] | undefined)[] = Array.from({ length: bands }, () => undefined);
  let sensitivity: number[][] | undefined;
  let maxSpl: number[][] | undefined;
  let model = opts.model;
  let modelAsWritten: string | undefined;
  let manufacturer: string | undefined;

  for (const file of files) {
    const table = parseGllViewerTable(file.text);
    if (!table) {
      problems.push({ code: "unreadable", file: file.name });
      continue;
    }
    if (model === undefined) model = table.model;
    if (modelKey(table.model) !== modelKey(model)) {
      problems.push({ code: "wrong-model", file: file.name, expected: model, found: table.model });
      continue;
    }
    if (table.bandwidth !== BANDWIDTH) {
      problems.push({ code: "wrong-bandwidth", file: file.name, expected: BANDWIDTH, found: table.bandwidth ?? "?" });
      continue;
    }
    modelAsWritten ??= table.model;
    manufacturer ??= table.manufacturer;

    if (table.kind === "polar") {
      const band = SPEAKER_BANDS_HZ.indexOf(table.frequencyHz as (typeof SPEAKER_BANDS_HZ)[number]);
      if (band < 0) {
        problems.push({ code: "wrong-frequency", file: file.name, found: `${table.frequencyHz} Hz` });
        continue;
      }
      const inSteps =
        table.rows.length === POLAR_ROWS && table.rows.every((r, i) => r[0] === i * POLAR_STEP_DEG);
      if (!inSteps) {
        problems.push({ code: "wrong-steps", file: file.name, expected: String(POLAR_ROWS), found: String(table.rows.length) });
        continue;
      }
      if (polarH[band]) {
        problems.push({ code: "duplicate", file: file.name, found: `${table.frequencyHz} Hz` });
        continue;
      }
      const h0 = table.rows[0][1];
      const v0 = table.rows[0][2];
      polarH[band] = table.rows.map((r) => round1(r[1] - h0));
      polarV[band] = table.rows.map((r) => round1(r[2] - v0));
    } else if (table.kind === "sensitivity") {
      if (sensitivity) problems.push({ code: "duplicate", file: file.name, found: "sensitivity" });
      else sensitivity = table.rows;
    } else {
      if (maxSpl) problems.push({ code: "duplicate", file: file.name, found: "maxSpl" });
      else maxSpl = table.rows;
    }
  }

  const missing = {
    polarBandsHz: SPEAKER_BANDS_HZ.filter((_, b) => !polarH[b]) as number[],
    sensitivity: !sensitivity,
    maxSpl: !maxSpl,
  };
  const result: GllImportResult = { model: modelAsWritten ?? model, manufacturer, problems, missing };
  if (!sensitivity || missing.polarBandsHz.length === bands) return result;

  const at = (rows: number[][], hz: number) => rows.find((r) => r[0] === hz)?.[1] ?? Number.NaN;
  const silent = Array.from({ length: POLAR_ROWS }, () => 0);
  const spec: SpeakerAcousticSpec = {
    // A band without its polar table is not carried: a level without a pattern would be
    // drawn as if the loudspeaker radiated evenly all round.
    sensitivityDb: SPEAKER_BANDS_HZ.map((hz, b) => (polarH[b] ? at(sensitivity, hz) : Number.NaN)),
    polarH: polarH.map((cut) => cut ?? silent),
    polarV: polarV.map((cut) => cut ?? silent),
    source: "gll",
  };
  if (maxSpl) spec.maxSplDb = SPEAKER_BANDS_HZ.map((hz) => at(maxSpl, hz));
  if (opts.origin) spec.origin = opts.origin;
  result.acoustics = spec;
  return result;
}
