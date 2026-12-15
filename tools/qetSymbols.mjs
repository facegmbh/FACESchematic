/**
 * Turn the QElectroTech element collection into the EN 60617-11 plan symbol library.
 *
 * Reads a local clone of github.com/qelectrotech/qelectrotech-elements, converts the
 * installation-plan symbols (see SCOPE) with tools/qetElement.mjs and writes
 *   public/symbols/qet/<category>/<file>.svg
 *   public/symbols/qet/catalog.json   — same shape as the BHE catalogue, ids prefixed "qet:"
 *   public/symbols/qet/LICENSE.md     — source, commit, CC-BY 3.0
 * The output is deterministic: the same clone gives the same bytes, so a re-run shows only
 * real changes in the diff. Unlike the BHE drawings these are committed — the collection is
 * CC-BY and may be redistributed with attribution (SPEC-plansymbole-elektro.md).
 *
 *   node tools/qetSymbols.mjs <path to qelectrotech-elements> [--sheet <file.html>] [--update]
 *
 * The clone must be at PINNED_COMMIT. A newer collection is taken on purpose: run with
 * --update, read the diff, then move PINNED_COMMIT.
 *
 * --sheet writes a contact sheet (every symbol with its name) for checking by eye that arcs
 * turn the right way and nothing is cut off.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { elmtToSvg, germanName, parseXml, QetSkip } from "./qetElement.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "symbols", "qet");
const PINNED_COMMIT = "661f5e9ce5caa76277cafd3ebf0e0320fc4af229";
const ID_PREFIX = "qet:";

const EN_60617_11 = "10_electric/91_en_60617/en_60617_11";
const HOME = "10_electric/11_singlepole/500_home_installation";

/** What goes in, in the order the picker lists it. Groups 11-01/02 (power stations) and
 *  11-18 (airfield lighting) are left out, as are home appliances and the VDI set (29.11.). */
const SCOPE = [
  { dir: `${HOME}/30_architectural`, no: "", section: "Haustechnik Installation" },
  { dir: `${HOME}/40_meters`, no: "", section: "Haustechnik Installation" },
  ...Array.from({ length: 15 }, (_, i) => {
    const g = String(i + 3).padStart(2, "0");
    return { dir: `${EN_60617_11}/en_60617_11_${g}`, no: `11-${g}`, section: "EN 60617-11 Installationspläne" };
  }),
];

/** Files in scope that are not plan symbols: these two "Schutzkontaktsteckdose mit
 *  Abdeckung" draw the socket's inside wiring instead (checked on the contact sheet). */
const EXCLUDE = new Set([
  `${HOME}/30_architectural/pc10.elmt`,
  `${HOME}/30_architectural/pc11.elmt`,
]);

function slug(s) {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ── Arguments ─────────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
let src;
let sheet;
let update = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--sheet") sheet = resolve(args[++i]);
  else if (args[i] === "--update") update = true;
  else src = resolve(args[i]);
}
if (!src || !existsSync(join(src, EN_60617_11))) {
  console.error("Usage: node tools/qetSymbols.mjs <path to qelectrotech-elements> [--sheet <file.html>] [--update]");
  process.exit(1);
}

let commit = "";
try {
  commit = execFileSync("git", ["-C", src, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  console.error(`${src} is not a git clone — the commit is what the library is pinned to.`);
  process.exit(1);
}
if (commit !== PINNED_COMMIT && !update) {
  console.error(`The clone is at ${commit}, the library is pinned to ${PINNED_COMMIT}.`);
  console.error("Check out the pinned commit, or pass --update to take the newer collection on purpose.");
  process.exit(1);
}

// ── Convert ───────────────────────────────────────────────────────────────────────────

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const categories = [];
const skipped = [];
let bytes = 0;
let count = 0;

for (const scope of SCOPE) {
  const dir = join(src, scope.dir);
  const directoryName = germanName(parseXml(readFileSync(join(dir, "qet_directory"), "utf8")));
  if (!directoryName) throw new Error(`${scope.dir}: qet_directory has no name`);
  // "13- Steckdosen" → number from SCOPE, label "Steckdosen".
  const label = directoryName.replace(/^\d+\s*-\s*/, "").trim();
  const catSlug = slug(scope.no ? `${scope.no}-${label}` : label);
  const category = { id: `${ID_PREFIX}${catSlug}`, no: scope.no, label, section: scope.section, symbols: [] };

  const files = readdirSync(dir).filter((f) => f.endsWith(".elmt") && statSync(join(dir, f)).isFile()).sort();
  for (const file of files) {
    const rel = `${scope.dir}/${file}`;
    if (EXCLUDE.has(rel)) continue;
    let result;
    try {
      result = elmtToSvg(readFileSync(join(dir, file), "utf8"));
    } catch (err) {
      if (err instanceof QetSkip) {
        skipped.push(`${rel}: ${err.message}`);
        continue;
      }
      throw err;
    }
    // The id comes from the file name, not the German name: translations get edited far
    // more often upstream than files get renamed, and a plan stores the id.
    const symSlug = slug(basename(file, ".elmt"));
    const id = `${ID_PREFIX}${catSlug}/${symSlug}`;
    const outFile = join(OUT_DIR, catSlug, `${symSlug}.svg`);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, result.svg);
    bytes += Buffer.byteLength(result.svg);
    count++;
    category.symbols.push({ id, name: result.name });
  }
  if (category.symbols.length) categories.push(category);
}

// FACE's own plan symbols, drawn on top of a QElectroTech one (tools/plansymbole-eigen/):
// the Fernmeldesteckdose 11-13-09 with one or two Keystone openings. Copied as they are.
const EIGENE = [
  { category: "11-13", file: "fernmeldesteckdose-keystone-1", name: "Fernmeldesteckdose, Keystone 1-fach (Simplex)" },
  { category: "11-13", file: "fernmeldesteckdose-keystone-2", name: "Fernmeldesteckdose, Keystone 2-fach (Duplex)" },
];
for (const e of EIGENE) {
  const category = categories.find((c) => c.no === e.category);
  if (!category) throw new Error(`${e.file}: no category ${e.category}`);
  const svg = readFileSync(join(ROOT, "tools", "plansymbole-eigen", `${e.file}.svg`), "utf8");
  const catSlug = category.id.slice(ID_PREFIX.length);
  writeFileSync(join(OUT_DIR, catSlug, `${e.file}.svg`), svg);
  bytes += Buffer.byteLength(svg);
  count++;
  category.symbols.push({ id: `${category.id}/${e.file}`, name: e.name });
}

writeFileSync(
  join(OUT_DIR, "catalog.json"),
  `${JSON.stringify({ source: "qelectrotech-elements", commit, categories }, null, 2)}\n`,
);

writeFileSync(
  join(OUT_DIR, "LICENSE.md"),
  `# Plansymbole EN 60617-11 — Quelle und Lizenz

Die Symbole in diesem Verzeichnis stammen aus der Elementsammlung von QElectroTech:
https://github.com/qelectrotech/qelectrotech-elements, Commit \`${commit}\`.

Autor: The QElectroTech team. Lizenz: Creative Commons Namensnennung 3.0 (CC-BY 3.0),
https://creativecommons.org/licenses/by/3.0/ — siehe auch
https://qelectrotech.org/wiki/doc/elements_license.

Aus der Lizenz der Sammlung (ELEMENTS.LICENSE): Die Verwendung, Änderung und Einbindung
der Elemente in Schaltpläne ist ohne Bedingung erlaubt, gleich unter welcher Lizenz die
Pläne stehen. Wer die Sammlung ganz oder teilweise außerhalb eines Plans weitergibt, muss
die Bedingungen der CC-BY-Lizenz einhalten.

Ebenfalls aus ELEMENTS.LICENSE: Es wird keine Erlaubnis erteilt, diese Software oder
zugehörige Dateien als Beispieldaten zum Erstellen von Machine-Learning-Modellen zu
verwenden.

Änderungen gegenüber dem Original (tools/qetSymbols.mjs): aus dem .elmt-Format in SVG
umgewandelt, auf die gezeichnete Fläche beschnitten, Bezeichnungsfelder (dynamic_text)
und Anschlusspunkte entfernt. Aufgenommen sind ${count} Symbole aus „Haustechnik
Installation“ (Architektur, Zähler) und EN 60617-11, Gruppen 03–17.

## Schaltzeichen des Verteilerplans

Aus derselben Sammlung und demselben Commit stammen die Schaltzeichen des Verteilerplans
(LS, FI, Sicherungen, Schütze, Kontakte und weitere, SPEC-stromlaufplan-symbole.md). Sie
liegen nicht in diesem Verzeichnis, sondern im Programmcode
(src/verteiler/schaltzeichen.generated.ts), erzeugt von tools/schaltzeichen.mjs.
Änderungen gegenüber dem Original: in einfache Grundformen (Linie, Polygon, Ellipse,
Bézierkurve, Text) umgewandelt, auf ein Raster von 10 Einheiten verschoben,
Bezeichnungsfelder entfernt, Anschlusspunkte behalten und je einem Leiter zugeordnet.
Aus der Sammlung stammen dort nur noch Spulen, Öffner, Wechsler, Zeitschaltuhr und Netzteil.
LS, FI, FI/LS, Schalter, Schütz- und Relaiskontakte, Sicherungen, Überspannungsschutz,
Zähler, SLS, Einspeisungspfeil und Erde sind eigene Zeichnungen der FACE GmbH nach
DIN EN 60617-7 im Stil von DIN 18015-1 Anhang C (tools/schaltzeichen-eigen/erzeugen.mjs).

## Eigene Plansymbole

„Fernmeldesteckdose, Keystone 1-fach (Simplex)“ und „… 2-fach (Duplex)“ in 11-13 sind
eigene Zeichnungen der FACE GmbH: das Zeichen 11-13-09 aus der Sammlung mit einer bzw.
zwei RJ45-Keystone-Öffnungen im Bügel (tools/plansymbole-eigen/).
`,
);

console.log(`${count} symbols in ${categories.length} categories, ${(bytes / 1024).toFixed(0)} KB of SVG (commit ${commit.slice(0, 7)})`);
console.log(`  → ${relative(ROOT, OUT_DIR)}`);
if (skipped.length) {
  console.log(`${skipped.length} skipped:`);
  for (const s of skipped) console.log(`  - ${s}`);
}

// ── Contact sheet ─────────────────────────────────────────────────────────────────────

if (sheet) {
  const cells = categories
    .map((c) => {
      const items = c.symbols
        .map((s) => {
          const file = join(OUT_DIR, `${s.id.slice(ID_PREFIX.length)}.svg`);
          const svg = readFileSync(file, "utf8");
          return `<figure>${svg}<figcaption>${escapeHtml(s.name)}<br><code>${escapeHtml(s.id)}</code></figcaption></figure>`;
        })
        .join("\n");
      return `<h2>${escapeHtml(`${c.no} ${c.label}`.trim())} <small>${escapeHtml(c.section)}</small></h2>\n<div class="grid">${items}</div>`;
    })
    .join("\n");
  mkdirSync(dirname(sheet), { recursive: true });
  writeFileSync(
    sheet,
    `<!doctype html><meta charset="utf-8"><title>EN 60617-11 Kontaktbogen</title>
<style>
body{font:12px/1.3 system-ui,sans-serif;margin:16px;background:#fff;color:#111}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
figure{margin:0;border:1px solid #ddd;padding:6px;display:flex;flex-direction:column;align-items:center}
figure svg{width:90px;height:90px;outline:1px dashed #f0b0b0}
figcaption{text-align:center;margin-top:4px}
code{font-size:9px;color:#777;word-break:break-all}
small{color:#777;font-weight:normal}
</style>
<h1>${count} Symbole · Commit ${commit.slice(0, 7)}</h1>
${cells}
`,
  );
  console.log(`  → contact sheet ${sheet}`);
}
