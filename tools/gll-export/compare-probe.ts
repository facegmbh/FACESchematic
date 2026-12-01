/**
 * Checks our directivity model against the EASE GLL Viewer, direction by direction
 * (SPEC-lautsprecher-pegel.md, Checkpoint B).
 *
 * probe.ps1 exports the viewer's "Frequency Spectrum" — the level at 10 m for the rated
 * input — on the axis and at a set of meridians and parallels. The viewer computes that
 * from the GLL's full balloon; we compute it from two cuts and a rule for the directions
 * in between. The difference to the on-axis level is the directivity, and comparing the
 * two says how far the rule is off, band by band.
 *
 *   npx tsx tools/gll-export/compare-probe.ts <probe folder> <acoustics.json> <model>
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { directivityDb } from "../../src/speakerSpl";
import { sanitizeSpeakerAcoustics } from "../../src/speakerAcousticsData";
import { SPEAKER_BANDS_HZ } from "../../src/types";

const [dir, dataFile, model] = process.argv.slice(2);
const data = JSON.parse(readFileSync(dataFile, "utf8")).models[model];
const spec = sanitizeSpeakerAcoustics(data);
if (!spec) { console.error(`no acoustic data for ${model}`); process.exit(2); }

/** Level per octave band out of one exported spectrum. */
function spectrum(file: string): number[] {
  const rows = new Map<number, number>();
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const cells = line.split("\t").map((c) => Number(c.trim().replace(",", ".")));
    if (cells.length >= 2 && cells.every(Number.isFinite)) rows.set(cells[0], cells[1]);
  }
  return SPEAKER_BANDS_HZ.map((hz) => rows.get(hz) ?? Number.NaN);
}

const axis = spectrum(join(dir, "spec_m0_p0.txt"));
const probes = readdirSync(dir)
  .map((f) => /^spec_m(\d+)_p(\d+)\.txt$/.exec(f))
  .filter((m): m is RegExpExecArray => Boolean(m) && m![2] !== "0")
  .map((m) => ({ mer: Number(m[1]), par: Number(m[2]), level: spectrum(join(dir, m[0])) }));

// How the viewer's meridian maps onto our φ (0° = the loudspeaker's right, 90° = up). The
// viewer calls meridian 0° "Left", 180° "Right", 90° "Top" (checked 01.12.2026 through its
// Transfer Function Overlays), so the first mapping is the one that should win; the others
// are kept as a check that it does.
const mappings: [string, (mer: number) => number][] = [
  ["φ = 180° − meridian", (m) => 180 - m],
  ["φ = meridian", (m) => m],
  ["φ = −meridian", (m) => -m],
  ["φ = meridian + 180°", (m) => m + 180],
];
const bands = [2, 3, 4, 5, 6, 7]; // 250 Hz … 8 kHz: where a pattern is a pattern
const report = mappings.map(([name, phi]) => {
  let sum = 0, n = 0, worst = 0;
  const inCut: number[] = [], between: number[] = [];
  for (const p of probes) {
    for (const b of bands) {
      const theirs = p.level[b] - axis[b];
      const ours = directivityDb(spec, b, p.par, phi(p.mer));
      if (!Number.isFinite(theirs)) continue;
      const d = ours - theirs;
      sum += d * d; n++; worst = Math.max(worst, Math.abs(d));
      (p.mer % 90 === 0 ? inCut : between).push(Math.abs(d));
    }
  }
  const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : Number.NaN);
  return { name, rms: Math.sqrt(sum / n), worst, inCut: mean(inCut), between: mean(between) };
});
report.sort((a, b) => a.rms - b.rms);
console.log(`${model}: ${probes.length} directions × ${bands.length} bands`);
for (const r of report) {
  console.log(`  ${r.name.padEnd(22)} rms ${r.rms.toFixed(2)} dB | in the cuts ${r.inCut.toFixed(2)} | between ${r.between.toFixed(2)} | worst ${r.worst.toFixed(1)}`);
}

// The best mapping, by how far off the axis.
const best = mappings.find(([n]) => n === report[0].name)![1];
for (const par of [30, 60, 90, 120]) {
  const errs: number[] = [];
  for (const p of probes.filter((q) => q.par === par && q.mer % 90 !== 0)) {
    for (const b of bands) {
      const theirs = p.level[b] - axis[b];
      if (Number.isFinite(theirs)) errs.push(Math.abs(directivityDb(spec, b, p.par, best(p.mer)) - theirs));
    }
  }
  if (errs.length) console.log(`  between the cuts at ${par}° off axis: mean ${(errs.reduce((x, y) => x + y, 0) / errs.length).toFixed(2)} dB, worst ${Math.max(...errs).toFixed(1)} dB`);
}
// Absolute level on the axis: the viewer's spectrum at 10 m against our maximum SPL at 1 m.
if (spec.maxSplDb) {
  const d = bands.map((b) => axis[b] - (spec.maxSplDb![b] - 20));
  console.log(`  on axis, spectrum at 10 m − (max SPL at 1 m − 20 dB): ${d.map((v) => v.toFixed(1)).join(", ")} dB`);
}
