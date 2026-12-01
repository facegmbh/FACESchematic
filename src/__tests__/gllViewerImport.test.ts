import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  acousticsFromGllTables,
  parseGllViewerTable,
  type GllTableFile,
} from "../gllViewerImport";
import { SPEAKER_BANDS_HZ } from "../types";
import { directivityDb, splAtDb } from "../speakerSpl";

/** The tables the EASE GLL Viewer 1.1.61.260 wrote for Audac's VIRO5-V10.gll on 01.12.2026:
 *  nine polar tables, sensitivity and maximum SPL at 1/1 octave — and the sensitivity at
 *  1/3 octave, which is the wrong bandwidth on purpose. */
const dir = fileURLToPath(new URL("./fixtures/gll-viewer/viro5/", import.meta.url));
/** As the viewer writes them: CRLF. Git may hand the fixtures out with LF, so the line
 *  ends are put back here instead of being left to the checkout. */
const read = (name: string): GllTableFile => ({
  name,
  text: readFileSync(dir + name, "utf8").replace(/\r?\n/g, "\r\n"),
});
const all = (): GllTableFile[] =>
  readdirSync(dir)
    .filter((n) => n.endsWith(".txt") && n !== "sens_third.txt")
    .sort()
    .map(read);

const band = (hz: number) => SPEAKER_BANDS_HZ.indexOf(hz as (typeof SPEAKER_BANDS_HZ)[number]);

describe("parseGllViewerTable", () => {
  it("reads a polar table: model, maker, frequency, bandwidth and 72 rows", () => {
    const table = parseGllViewerTable(read("polar_1000.txt").text)!;
    expect(table.kind).toBe("polar");
    expect(table.model).toBe("VIRO5");
    expect(table.manufacturer).toBe("Audac");
    expect(table.frequencyHz).toBe(1000);
    expect(table.bandwidth).toBe("1/1 Octave");
    expect(table.rows).toHaveLength(72);
    expect(table.rows[0]).toEqual([0, 0, 0]);
    // Decimal comma: "80\t-6\t-6,1"
    expect(table.rows[16]).toEqual([80, -6, -6.1]);
    expect(table.rows[71][0]).toBe(355);
  });

  it("tells the sensitivity and the maximum SPL table apart by their column heading", () => {
    const sens = parseGllViewerTable(read("sens_oct.txt").text)!;
    expect(sens.kind).toBe("sensitivity");
    expect(sens.bandwidth).toBe("1/1 Octave");
    expect(sens.rows.find((r) => r[0] === 1000)).toEqual([1000, 86.2]);
    // "97,5\t…" — a frequency with a decimal comma
    expect(sens.rows.some((r) => r[0] === 97.5)).toBe(true);

    const max = parseGllViewerTable(read("maxspl_oct.txt").text)!;
    expect(max.kind).toBe("maxSpl");
    expect(max.rows).toHaveLength(10);
    expect(max.rows[1]).toEqual([63, 84.1]);
  });

  it("reads Windows line ends and plain ones alike", () => {
    const crlf = read("polar_2000.txt").text;
    expect(crlf).toContain("\r\n");
    expect(parseGllViewerTable(crlf)!.rows).toHaveLength(72);
    // Through the clipboard the carriage returns can be gone.
    expect(parseGllViewerTable(crlf.replace(/\r/g, ""))).toEqual(parseGllViewerTable(crlf));
  });

  it("returns null for a file that is not a table of the viewer", () => {
    expect(parseGllViewerTable("")).toBeNull();
    expect(parseGllViewerTable("Angle\t1\t2\n0\t0\t0\n")).toBeNull();
    expect(parseGllViewerTable("{ \"json\": true }")).toBeNull();
  });
});

describe("acousticsFromGllTables", () => {
  it("builds the VIRO5's acoustic data from its eleven tables", () => {
    const result = acousticsFromGllTables(all());
    expect(result.problems).toEqual([]);
    expect(result.missing).toEqual({ polarBandsHz: [], sensitivity: false, maxSpl: false });
    expect(result.model).toBe("VIRO5");
    expect(result.manufacturer).toBe("Audac");

    const spec = result.acoustics!;
    expect(spec.source).toBe("gll");
    expect(spec.sensitivityDb).toEqual([76.9, 84.6, 85.8, 84.3, 86.2, 86.8, 90.6, 89.4, 87.5]);
    expect(spec.maxSplDb).toEqual([84.1, 92.4, 93.8, 92.4, 94.1, 94.7, 98.2, 97.9, 94.2]);
    expect(spec.polarH).toHaveLength(9);
    expect(spec.polarV).toHaveLength(9);
    for (const cut of [...spec.polarH, ...spec.polarV]) expect(cut).toHaveLength(72);
    expect(spec.polarH[band(1000)][16]).toBe(-6);
    expect(spec.polarV[band(1000)][16]).toBe(-6.1);
    expect(spec.polarH[band(16000)][36]).toBe(-30.5);
  });

  it("puts every cut at 0 dB on the axis", () => {
    // The viewer scales each cut to its own maximum. At 63 Hz the VIRO5's horizontal cut
    // reads -3.6 dB on axis and the vertical one -1.7 dB — the same point twice. The
    // sensitivity is the level on the axis, so both are shifted to 0 dB there.
    const spec = acousticsFromGllTables(all()).acoustics!;
    for (let b = 0; b < 9; b++) {
      expect(spec.polarH[b][0]).toBe(0);
      expect(spec.polarV[b][0]).toBe(0);
    }
    expect(spec.polarH[band(63)][18]).toBe(-0.8); // -4.4 at 90°, on axis -3.6
    expect(spec.polarV[band(63)][18]).toBe(-0.6); // -2.3 at 90°, on axis -1.7
    expect(spec.polarH[band(63)][6]).toBe(3.6); // the cut's own maximum, 30° off axis
  });

  it("does not care what the files are called or in which order they come", () => {
    const shuffled = all()
      .reverse()
      .map((f, i) => ({ name: `export (${i}).txt`, text: f.text }));
    const a = acousticsFromGllTables(all()).acoustics;
    expect(acousticsFromGllTables(shuffled).acoustics).toEqual(a);
  });

  it("keeps where the figures come from", () => {
    const spec = acousticsFromGllTables(all(), {
      origin: { file: "VIRO5-V10.gll", viewer: "EASE GLL Viewer 1.1.61.260", date: "2026-12-01" },
    }).acoustics!;
    expect(spec.origin).toEqual({ file: "VIRO5-V10.gll", viewer: "EASE GLL Viewer 1.1.61.260", date: "2026-12-01" });
  });

  it("feeds the level computation: sensitivity on axis, the pattern off it", () => {
    const acoustics = acousticsFromGllTables(all()).acoustics!;
    const speaker = {
      positionMm: { x: 0, y: 0 }, mountHeightM: 1.2, aim: "horizontal" as const,
      rotationDeg: 0, tiltDeg: 0, voltageV: 2.83, acoustics,
    };
    const opts = { scaleDenominator: 50, earHeightM: 1.2 };
    expect(splAtDb(speaker, { x: 20, y: 0 }, band(4000), opts)).toBeCloseTo(90.6 - 10 - 0.03, 2); // a tenth of the power, 1 m of air
    expect(directivityDb(acoustics, band(1000), 80, 0)).toBeCloseTo(-6, 6);
  });

  it("says which bands are missing and leaves them silent", () => {
    const files = all().filter((f) => f.name !== "polar_63.txt" && f.name !== "polar_16000.txt");
    const result = acousticsFromGllTables(files);
    expect(result.missing.polarBandsHz).toEqual([63, 16000]);
    expect(result.problems).toEqual([]);
    const spec = result.acoustics!;
    expect(spec.sensitivityDb[band(63)]).toBeNaN();
    expect(spec.sensitivityDb[band(16000)]).toBeNaN();
    expect(spec.sensitivityDb[band(1000)]).toBe(86.2);
    expect(spec.polarH[band(63)]).toHaveLength(72);
  });

  it("says when sensitivity or maximum SPL are missing", () => {
    const noMax = acousticsFromGllTables(all().filter((f) => f.name !== "maxspl_oct.txt"));
    expect(noMax.missing.maxSpl).toBe(true);
    expect(noMax.acoustics!.maxSplDb).toBeUndefined();

    // Without a sensitivity there is no level to compute: no data at all.
    const noSens = acousticsFromGllTables(all().filter((f) => f.name !== "sens_oct.txt"));
    expect(noSens.missing.sensitivity).toBe(true);
    expect(noSens.acoustics).toBeUndefined();
  });

  it("goes by the header, not by the file name", () => {
    // The 1 kHz table under the 63 Hz file's name — what happened in the first hand run.
    const files = all().map((f) =>
      f.name === "polar_63.txt" ? { name: f.name, text: read("polar_1000.txt").text } : f,
    );
    const result = acousticsFromGllTables(files);
    expect(result.missing.polarBandsHz).toEqual([63]);
    expect(result.problems).toEqual([
      { code: "duplicate", file: "polar_63.txt", found: "1000 Hz" },
    ]);
    expect(result.acoustics!.polarH[band(1000)][16]).toBe(-6);
  });

  it("rejects a table of another loudspeaker", () => {
    const other = { name: "polar_2000.txt", text: read("polar_2000.txt").text.replace("VIRO5 (Audac)", "VIRO8 (Audac)") };
    const files = all().map((f) => (f.name === other.name ? other : f));
    const result = acousticsFromGllTables(files, { model: "VIRO5" });
    expect(result.problems).toEqual([
      { code: "wrong-model", file: "polar_2000.txt", expected: "VIRO5", found: "VIRO8" },
    ]);
    expect(result.missing.polarBandsHz).toEqual([2000]);
  });

  it("rejects every table when they belong to a model other than the one asked for", () => {
    const result = acousticsFromGllTables(all(), { model: "CALI660" });
    expect(result.acoustics).toBeUndefined();
    expect(result.problems).toHaveLength(11);
    expect(result.problems.every((p) => p.code === "wrong-model")).toBe(true);
  });

  it("compares model names loosely: case, blanks and dashes do not matter", () => {
    expect(acousticsFromGllTables(all(), { model: "viro 5" }).problems).toEqual([]);
    expect(acousticsFromGllTables(all(), { model: "VIRO-5" }).problems).toEqual([]);
  });

  it("rejects a table at another bandwidth", () => {
    const files = [...all().filter((f) => f.name !== "sens_oct.txt"), read("sens_third.txt")];
    const result = acousticsFromGllTables(files);
    expect(result.problems).toEqual([
      { code: "wrong-bandwidth", file: "sens_third.txt", expected: "1/1 Octave", found: "1/3rd Octave" },
    ]);
    expect(result.missing.sensitivity).toBe(true);
    expect(result.acoustics).toBeUndefined();
  });

  it("rejects a polar table that is not in 5° steps", () => {
    // Every second row: what a 10° export would look like.
    const lines = read("polar_500.txt").text.split("\r\n");
    const thinned = lines.filter((_, i) => i < 6 || (i - 6) % 2 === 0).join("\r\n");
    const files = all().map((f) => (f.name === "polar_500.txt" ? { name: f.name, text: thinned } : f));
    const result = acousticsFromGllTables(files);
    expect(result.problems).toEqual([{ code: "wrong-steps", file: "polar_500.txt", expected: "72", found: "36" }]);
    expect(result.missing.polarBandsHz).toEqual([500]);
  });

  it("rejects a polar table at a frequency that is no octave band", () => {
    const odd = { name: "polar_odd.txt", text: read("polar_1000.txt").text.replace("1000Hz", "1250Hz") };
    const result = acousticsFromGllTables([...all(), odd]);
    expect(result.problems).toEqual([{ code: "wrong-frequency", file: "polar_odd.txt", found: "1250 Hz" }]);
  });

  it("names a file it cannot read and carries on", () => {
    const result = acousticsFromGllTables([...all(), { name: "notes.txt", text: "not a table" }]);
    expect(result.problems).toEqual([{ code: "unreadable", file: "notes.txt" }]);
    expect(result.acoustics).toBeDefined();
  });

  it("has nothing for no files", () => {
    const result = acousticsFromGllTables([]);
    expect(result.acoustics).toBeUndefined();
    expect(result.missing.sensitivity).toBe(true);
    expect(result.missing.polarBandsHz).toEqual([...SPEAKER_BANDS_HZ]);
  });
});
