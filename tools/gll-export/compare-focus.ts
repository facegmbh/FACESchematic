/**
 * Checks our level computation against a scene in EASE Focus 3 (SPEC-lautsprecher-pegel.md,
 * Checkpoint B): geometry — distance, height, tilt, heading — and the sum of several
 * loudspeakers, which the comparison against the GLL Viewer (compare-probe.ts) leaves out.
 *
 * Focus shows the level under the mouse in its status line ("X=… m Y=… m Z=… m Level=… dB").
 * The readings file holds those lines, taken on the same grid of points once per setting
 * of Focus's mapping bar. This recomputes each point from our data and reports, per
 * setting, the mean difference (an offset: how Focus spreads the input voltage over the
 * spectrum) and the scatter around it (what geometry and pattern get wrong).
 *
 *   npx tsx tools/gll-export/compare-focus.ts <readings.txt> <scene.json>
 *
 * scene.json: { "data": "src/devices/acoustics/audac.json", "inputDbV": 26.8,
 *   "settings": ["250", "1000", "A", "Z"],            one per block of readings, in order
 *   "speakers": [{ "model": "VIRO5", "x": 40, "y": 0, "z": 4.2, "hor": 0, "ver": -20 }] }
 * Focus's frame: X forward, Y to the left, Z up; Hor. turns towards +Y, Ver. negative = down.
 */
import { readFileSync } from "node:fs";
import { splAtDb, sumDb, totalSplDb, A_WEIGHTING_DB, type SpeakerPlacement, type SplOptions } from "../../src/speakerSpl";
import { sanitizeSpeakerAcoustics } from "../../src/speakerAcousticsData";
import { SPEAKER_BANDS_HZ, type SpeakerBandHz } from "../../src/types";

const [readingsFile, sceneFile, flag] = process.argv.slice(2);
const scene = JSON.parse(readFileSync(sceneFile, "utf8"));
const models = JSON.parse(readFileSync(scene.data, "utf8")).models;

// One paper millimetre is one metre: the sheet is Focus's top view, y mirrored (the sheet's
// y runs down, headings clockwise).
const speakers: SpeakerPlacement[] = scene.speakers.map((s: Record<string, number | string>) => {
  const acoustics = sanitizeSpeakerAcoustics(models[s.model as string]);
  if (!acoustics) throw new Error(`no acoustic data for ${s.model}`);
  return {
    positionMm: { x: Number(s.x), y: -Number(s.y) },
    mountHeightM: Number(s.z),
    aim: "horizontal" as const,
    rotationDeg: -Number(s.hor ?? 0),
    tiltDeg: -Number(s.ver ?? 0) + 0,
    voltageV: 10 ** (Number(s.inputDbV ?? scene.inputDbV) / 20),
    acoustics,
  };
});

const points = readFileSync(readingsFile, "utf8")
  .split(/\r?\n/)
  .map((l) => /X=([-\d.]+) m Y=([-\d.]+) m Z=([-\d.]+) m Level=([-\d,]+) dB/.exec(l))
  .filter((m): m is RegExpExecArray => Boolean(m))
  .map((m) => ({ x: Number(m[1]), y: Number(m[2]), z: Number(m[3]), focus: Number(m[4].replace(",", ".")) }));
const perSetting = points.length / scene.settings.length;
if (!Number.isInteger(perSetting)) throw new Error(`${points.length} readings do not divide into ${scene.settings.length} settings`);

/** Pink noise over the carried bands, unweighted — `totalSplDb(…, "A")` without the weighting. */
function flat(point: { x: number; y: number }, opts: SplOptions): number {
  const perBand = SPEAKER_BANDS_HZ.map(() => 0);
  for (const sp of speakers) {
    const carried = SPEAKER_BANDS_HZ.map((_, b) => b).filter((b) => Number.isFinite(sp.acoustics.sensitivityDb[b]));
    for (const b of carried) perBand[b] += 10 ** ((splAtDb(sp, point, b, opts) - 10 * Math.log10(carried.length)) / 10);
  }
  return sumDb(perBand.map((e) => (e > 0 ? 10 * Math.log10(e) : -Infinity)));
}
void A_WEIGHTING_DB;

const fmt = (v: number) => (v >= 0 ? "+" : "") + v.toFixed(1);
console.log("setting   points   offset   scatter(rms)   worst   worst at             per metre   scatter without it");
scene.settings.forEach((setting: string, i: number) => {
  const block = points.slice(i * perSetting, (i + 1) * perSetting);
  const rows = block.map((p) => {
    const opts: SplOptions = { scaleDenominator: 1000, earHeightM: p.z };
    const at = { x: p.x, y: -p.y };
    const ours =
      setting === "Z" ? flat(at, opts) : setting === "A" ? totalSplDb(speakers, at, "A", opts) : totalSplDb(speakers, at, Number(setting) as SpeakerBandHz, opts);
    // Distance to the first loudspeaker: what a loss per metre (air) would grow with.
    const s0 = speakers[0];
    const r = Math.hypot(at.x - s0.positionMm.x, at.y - s0.positionMm.y, p.z - s0.mountHeightM);
    return { ...p, ours, diff: ours - p.focus, r };
  });
  const offset = rows.reduce((s, r) => s + r.diff, 0) / rows.length;
  const rms = Math.sqrt(rows.reduce((s, r) => s + (r.diff - offset) ** 2, 0) / rows.length);
  const worst = rows.reduce((a, r) => (Math.abs(r.diff - offset) > Math.abs(a.diff - offset) ? r : a));
  // A straight line through difference over distance: its slope is what Focus takes off per
  // metre and we do not (air absorption), the rest is pattern and geometry.
  const rMean = rows.reduce((s, r) => s + r.r, 0) / rows.length;
  const slope = rows.reduce((s, r) => s + (r.r - rMean) * (r.diff - offset), 0) / rows.reduce((s, r) => s + (r.r - rMean) ** 2, 0);
  const rest = Math.sqrt(rows.reduce((s, r) => s + (r.diff - offset - slope * (r.r - rMean)) ** 2, 0) / rows.length);
  console.log(
    `${setting.padEnd(8)} ${String(rows.length).padStart(5)}   ${fmt(offset).padStart(6)}   ${rms.toFixed(2).padStart(8)}       ${fmt(worst.diff - offset).padStart(5)}   ${`X=${worst.x} Y=${worst.y}`.padEnd(20)} ${slope.toFixed(3).padStart(7)}     ${rest.toFixed(2)}`,
  );
  if (flag === "--points") for (const r of rows) console.log(`   X=${r.x} Y=${r.y}  focus ${r.focus.toFixed(1)}  ours ${r.ours.toFixed(1)}  ${fmt(r.diff - offset)}`);
});
