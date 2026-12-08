/**
 * Writes the balloon of every model a night of `balloon-all.ps1` exported into the makers'
 * acoustic data files: each line of the list it ran on, through the maps `models-*.json`
 * (one GLL folder can be several models of the library), into `build-balloon.ts`.
 *
 * Run it again after `build-acoustics.ts`, which writes a maker's file anew from the cuts
 * and leaves the balloons out.
 *
 *   npx tsx tools/gll-export/build-balloons.ts <copy of gll\balloon> <balloon-list.txt>
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const [root, listFile] = process.argv.slice(2);
if (!root || !listFile) {
  console.error("usage: build-balloons.ts <balloon folder> <balloon-list.txt>");
  process.exit(2);
}

/** Folder below gll\balloon → the maker's data file and map. */
const MAKERS: Record<string, string> = { bose: "bose", audac: "audac", voice: "voice-acoustic" };
type MapTarget = string | string[] | null | { to: string | string[] };

let failed = 0;
for (const raw of readFileSync(listFile, "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) continue;
  const folder = line.split(";", 2)[1].replace(/\\/g, "/");
  const [dir, key] = [folder.slice(0, folder.indexOf("/")), folder.slice(folder.indexOf("/") + 1)];
  const maker = MAKERS[dir];
  if (!maker) throw new Error(`no maker for ${folder}`);
  const map = JSON.parse(readFileSync(`tools/gll-export/models-${maker}.json`, "utf8")) as Record<string, MapTarget>;
  const entry = map[key];
  const to = entry && typeof entry === "object" && !Array.isArray(entry) ? entry.to : entry;
  if (!to) { console.log(`${folder}: not in the library, left out`); continue; }
  for (const model of Array.isArray(to) ? to : [to]) {
    try {
      const out = execFileSync("npx", ["tsx", "tools/gll-export/build-balloon.ts", join(root, folder), `src/devices/acoustics/${maker}.json`, model], { encoding: "utf8" });
      process.stdout.write(out);
    } catch (e) {
      failed++;
      console.error(`${folder} → ${model}: ${(e as { stderr?: string }).stderr?.trim() || e}`);
    }
  }
}
if (failed) process.exit(1);
