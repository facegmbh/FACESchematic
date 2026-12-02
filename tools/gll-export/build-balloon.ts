/**
 * Puts a loudspeaker's full balloon into a maker's acoustic data file, for a model whose two
 * cuts do not describe it (Bose EdgeMax: it throws sideways out of the ceiling, and its
 * pattern is lopsided in every direction).
 *
 * Input: the folder `balloon.ps1` writes — one "Frequency Spectrum" table of the EASE GLL
 * Viewer per direction, `spec_m<meridian>_p<parallel>.txt`, SPL at 10 m per octave band.
 * Each band is taken against its own level on the axis.
 *
 * The viewer's meridian 0° is the loudspeaker's left, 90° its top, 180° its right
 * (tools/gll-export/VERGLEICH.md); the model's φ is 0° right, 90° up — so φ = 180° − meridian.
 * The parallel is the angle off the axis.
 *
 *   npx tsx tools/gll-export/build-balloon.ts <balloon folder> <maker.json> <model>
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SPEAKER_BANDS_HZ } from "../../src/types";

const [folder, jsonFile, model] = process.argv.slice(2);
if (!folder || !jsonFile || !model) {
  console.error("usage: build-balloon.ts <balloon folder> <maker.json> <model>");
  process.exit(2);
}

/** Band → SPL from one spectrum table; decimal commas as the viewer writes them. */
function readSpectrum(file: string): Map<number, number> {
  const out = new Map<number, number>();
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([\d.,]+)\t(-?[\d.,]+)\s*$/.exec(line.trim());
    if (!m) continue;
    out.set(Math.round(Number(m[1].replace(",", "."))), Number(m[2].replace(",", ".")));
  }
  return out;
}

/** Nothing below this, dB against the axis. */
const FLOOR_DB = -40;

const tables = new Map<string, Map<number, number>>();
const mers = new Set<number>();
const pars = new Set<number>();
for (const name of readdirSync(folder)) {
  const m = /^spec_m(\d+)_p(\d+)\.txt$/.exec(name);
  if (!m) continue;
  const mer = Number(m[1]);
  const par = Number(m[2]);
  tables.set(`${mer}/${par}`, readSpectrum(join(folder, name)));
  if (par > 0 && par < 180) { mers.add(mer); pars.add(par); }
}
const merList = [...mers].sort((a, b) => a - b);
const parList = [...pars].sort((a, b) => a - b);
const phiStep = merList[1] - merList[0];
const thetaStep = parList[0];
if (!(phiStep > 0) || !(thetaStep > 0) || 360 % phiStep || 180 % thetaStep) throw new Error(`grid does not add up: ${phiStep}° / ${thetaStep}°`);
const cols = 360 / phiStep;
const rows = 180 / thetaStep + 1;
const axis = tables.get("0/0");
if (!axis) throw new Error("no table on the axis (spec_m0_p0.txt)");

const missing: string[] = [];
const db = SPEAKER_BANDS_HZ.map((hz) => {
  const ref = axis.get(hz);
  const grid: number[] = [];
  for (let r = 0; r < rows; r++) {
    const par = r * thetaStep;
    for (let c = 0; c < cols; c++) {
      const phi = c * phiStep;
      const mer = (((180 - phi) % 360) + 360) % 360;
      // Straight ahead and straight back are one direction for every φ.
      const key = par === 0 ? "0/0" : par === 180 ? "0/180" : `${mer}/${par}`;
      const level = tables.get(key)?.get(hz);
      if (level === undefined || ref === undefined) {
        // Straight back may not have been asked for: the row before it stands in.
        if (par === 180 && r > 0) { grid.push(grid[grid.length - cols]); continue; }
        missing.push(`${hz} Hz ${key}`);
        grid.push(0);
        continue;
      }
      // Behind a ceiling the viewer has −200 dB; the cuts stop at −40, and so does this.
      grid.push(Math.round(Math.max(FLOOR_DB, level - ref) * 10) / 10);
    }
  }
  return grid;
});
if (missing.length) throw new Error(`missing: ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? ` … (${missing.length})` : ""}`);

const text = readFileSync(jsonFile, "utf8");
const data = JSON.parse(text) as { models: Record<string, Record<string, unknown>> };
if (!data.models[model]) throw new Error(`${model} is not in ${jsonFile}`);
const balloon = JSON.stringify({ thetaStepDeg: thetaStep, phiStepDeg: phiStep, db });
// The file keeps its layout: one line per pattern. The balloon goes in after the vertical
// cut of this model, on one line per band.
const start = text.indexOf(`    ${JSON.stringify(model)}: {`);
const end = text.indexOf("\n    }", start);
let block = text.slice(start, end);
block = block.replace(/,\n {6}"balloon": \{[\s\S]*?\n {6}\}(?=,\n|$)/, "");
const lines = db.map((grid) => `          ${JSON.stringify(grid)}`).join(",\n");
const insert = `,\n      "balloon": {\n        "thetaStepDeg": ${thetaStep},\n        "phiStepDeg": ${phiStep},\n        "db": [\n${lines}\n        ]\n      }`;
const at = block.indexOf('\n      "source"');
if (at < 0) throw new Error(`no "source" line in ${model}`);
block = `${block.slice(0, at - 1)}${insert},${block.slice(at)}`;
const out = text.slice(0, start) + block + text.slice(end);
if (JSON.stringify((JSON.parse(out) as typeof data).models[model].balloon) !== balloon) throw new Error("balloon did not land as written");
writeFileSync(jsonFile, out);
console.log(`${model}: ${rows} × ${cols} directions (${thetaStep}° / ${phiStep}°), ${tables.size} tables`);
