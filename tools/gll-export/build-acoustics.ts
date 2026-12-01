/**
 * Builds a maker's acoustic data file from the tables the EASE GLL Viewer exported
 * (SPEC-lautsprecher-pegel.md, tasks/lautsprecher-pegel.md).
 *
 * Input: one folder per GLL, as export.ps1 writes them — nine polar tables, sensitivity and
 * maximum SPL at 1/1 octave, and `origin.json` saying where they come from.
 *
 * A maker names its GLL files and the loudspeakers inside them as it pleases
 * ("DM5C Loadspeaker", "AUDAC-CALI660I-Focus"), so which folder belongs to which model of
 * our library is said in a map file: { "<folder>": "<model>" | ["<model>", …] | null }, or
 * { "to": …, "aim": "down" } for a model that lies in or hangs from the ceiling and whose
 * template does not say so.
 * A model is written as the library has it in `modelNumber`; null leaves a folder out on
 * purpose (a sub, an array that is no single loudspeaker). Folders the map does not name
 * are reported and left out — nothing gets into the data by accident. Without a map the
 * model is taken from the tables, which is right for a maker whose GLLs carry the
 * library's own model names.
 *
 * Output: src/devices/acoustics/<maker>.json, a report as JSON next to it when asked for,
 * and on the console a line per folder. Run:
 *
 *   npx tsx tools/gll-export/build-acoustics.ts <folder of GLL folders> <out.json> <Maker> [map.json] [report.json]
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acousticsFromGllTables, type GllTableFile } from "../../src/gllViewerImport";
import type { SpeakerAcousticSpec } from "../../src/types";

const [root, outFile, maker, mapFile, reportFile] = process.argv.slice(2);
if (!root || !outFile || !maker) {
  console.error("usage: build-acoustics.ts <folder of GLL folders> <out.json> <Maker> [map.json] [report.json]");
  process.exit(2);
}
type MapTarget = string | string[] | null | { to: string | string[]; aim?: "down" | "horizontal" };
const map: Record<string, MapTarget> | undefined = mapFile
  ? JSON.parse(readFileSync(mapFile, "utf8").replace(/^﻿/, ""))
  : undefined;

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

interface Row { folder: string; gllModel?: string; models: string[]; status: "ok" | "left out" | "not mapped" | "no data" | "duplicate"; notes: string[] }
const rows: Row[] = [];
const models: Record<string, SpeakerAcousticSpec> = {};

for (const name of readdirSync(root).sort()) {
  const dir = join(root, name);
  if (name.startsWith("_") || !statSync(dir).isDirectory()) continue;
  const files: GllTableFile[] = readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".txt"))
    .sort()
    .map((f) => ({ name: f, text: readFileSync(join(dir, f), "utf8") }));
  const originFile = join(dir, "origin.json");
  // PowerShell writes UTF-8 with a byte order mark, which JSON.parse does not take.
  const origin = existsSync(originFile)
    ? (JSON.parse(readFileSync(originFile, "utf8").replace(/^﻿/, "")) as SpeakerAcousticSpec["origin"])
    : undefined;

  const result = acousticsFromGllTables(files, { origin });
  const notes: string[] = [];
  if (result.missing.polarBandsHz.length) notes.push(`ohne Polardaten: ${result.missing.polarBandsHz.join(", ")} Hz`);
  if (result.missing.sensitivity) notes.push("ohne Empfindlichkeit");
  if (result.missing.maxSpl) notes.push("ohne Maximalpegel");
  for (const p of result.problems) notes.push(`${p.file}: ${p.code}${p.found ? ` (${p.found})` : ""}`);
  const row: Row = { folder: name, gllModel: result.model, models: [], status: "ok", notes };
  rows.push(row);

  if (!result.acoustics || !result.model) { row.status = "no data"; continue; }
  let targets: string[];
  let acoustics = result.acoustics;
  if (map) {
    if (!(name in map)) { row.status = "not mapped"; continue; }
    const entry = map[name];
    if (entry === null) { row.status = "left out"; continue; }
    const to = typeof entry === "object" && !Array.isArray(entry) ? entry.to : entry;
    if (typeof entry === "object" && !Array.isArray(entry) && entry.aim) acoustics = { ...acoustics, mountAim: entry.aim };
    targets = Array.isArray(to) ? to : [to];
  } else {
    targets = [result.model];
  }
  const taken = targets.filter((m) => models[m]);
  if (taken.length) { row.status = "duplicate"; notes.push(`schon belegt: ${taken.join(", ")}`); continue; }
  for (const m of targets) models[m] = acoustics;
  row.models = targets;
}

for (const r of rows) {
  const label = { ok: "OK      ", "left out": "AUS     ", "not mapped": "OHNE ZUORDNUNG", "no data": "FEHLT   ", duplicate: "DOPPELT " }[r.status];
  console.log(`${label} ${r.folder}${r.gllModel ? ` [${r.gllModel}]` : ""}${r.models.length ? ` → ${r.models.join(", ")}` : ""}${r.notes.length ? ` — ${r.notes.join("; ")}` : ""}`);
}
writeFileSync(outFile, `${stringify({ maker, models })}\n`);
if (reportFile) writeFileSync(reportFile, `${JSON.stringify({ maker, rows }, null, 1)}\n`);
const count = (s: Row["status"]) => rows.filter((r) => r.status === s).length;
console.log(`${Object.keys(models).length} Modelle aus ${count("ok")} GLLs nach ${outFile}; ${count("left out")} bewusst aus, ${count("not mapped")} ohne Zuordnung, ${count("no data")} ohne Daten, ${count("duplicate")} doppelt`);
