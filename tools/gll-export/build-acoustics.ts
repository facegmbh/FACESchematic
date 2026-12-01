/**
 * Builds a maker's acoustic data file from the tables the EASE GLL Viewer exported
 * (SPEC-lautsprecher-pegel.md, tasks/lautsprecher-pegel.md).
 *
 * Input: one folder per loudspeaker, holding its tables as .txt — nine polar tables,
 * sensitivity and maximum SPL at 1/1 octave — and optionally an `origin.json`
 * ({ "file": "VIRO5-V10.gll", "viewer": "…", "date": "2026-12-01" }) saying where they
 * come from. The folder's name does not matter; the model is read from the tables.
 *
 * Output: src/devices/acoustics/<maker>.json, and on the console a line per folder with
 * what was read, what is missing and what was refused. Run:
 *
 *   npx tsx tools/gll-export/build-acoustics.ts <folder of loudspeaker folders> <out.json> <Maker>
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acousticsFromGllTables, type GllTableFile } from "../../src/gllViewerImport";
import type { SpeakerAcousticSpec } from "../../src/types";

const [root, outFile, maker] = process.argv.slice(2);
if (!root || !outFile || !maker) {
  console.error("usage: build-acoustics.ts <folder of loudspeaker folders> <out.json> <Maker>");
  process.exit(2);
}

/** Arrays of numbers on one line each: a pattern is 72 numbers, and one per line would
 *  make the file unreadable and every diff enormous. NaN (a band not carried) → null. */
function stringify(value: unknown, indent = ""): string {
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === "number" || v === null)) {
      return `[${value.map((v) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "null")).join(",")}]`;
    }
    const inner = value.map((v) => `${indent}  ${stringify(v, indent + "  ")}`).join(",\n");
    return `[\n${inner}\n${indent}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    const inner = entries.map(([k, v]) => `${indent}  ${JSON.stringify(k)}: ${stringify(v, indent + "  ")}`).join(",\n");
    return `{\n${inner}\n${indent}}`;
  }
  return JSON.stringify(value);
}

const models: Record<string, SpeakerAcousticSpec> = {};
let failed = 0;
for (const name of readdirSync(root).sort()) {
  const dir = join(root, name);
  if (!statSync(dir).isDirectory()) continue;
  const files: GllTableFile[] = readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".txt"))
    .sort()
    .map((f) => ({ name: f, text: readFileSync(join(dir, f), "utf8") }));
  const originFile = join(dir, "origin.json");
  // PowerShell writes UTF-8 with a byte order mark, which JSON.parse does not take.
  const origin = existsSync(originFile)
    ? (JSON.parse(readFileSync(originFile, "utf8").replace(/^\uFEFF/, "")) as SpeakerAcousticSpec["origin"])
    : undefined;

  const result = acousticsFromGllTables(files, { origin });
  const notes: string[] = [];
  if (result.missing.polarBandsHz.length) notes.push(`ohne Polardaten: ${result.missing.polarBandsHz.join(", ")} Hz`);
  if (result.missing.sensitivity) notes.push("ohne Empfindlichkeit");
  if (result.missing.maxSpl) notes.push("ohne Maximalpegel");
  for (const p of result.problems) notes.push(`${p.file}: ${p.code}${p.found ? ` (${p.found})` : ""}`);

  if (!result.acoustics || !result.model) {
    failed++;
    console.log(`FEHLT  ${name}: ${notes.join("; ") || "keine lesbaren Tabellen"}`);
    continue;
  }
  if (models[result.model]) {
    failed++;
    console.log(`DOPPELT ${name}: ${result.model} kam schon aus einem anderen Ordner`);
    continue;
  }
  models[result.model] = result.acoustics;
  console.log(`OK     ${name}: ${result.model}${notes.length ? ` — ${notes.join("; ")}` : ""}`);
}

writeFileSync(outFile, `${stringify({ maker, models })}\n`);
console.log(`${Object.keys(models).length} Lautsprecher nach ${outFile}${failed ? `, ${failed} ohne Daten` : ""}`);
