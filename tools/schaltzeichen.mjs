#!/usr/bin/env node
/**
 * The Schaltzeichen of the Verteilerplan (SPEC-stromlaufplan-symbole.md).
 *
 * Reads a local clone of github.com/qelectrotech/qelectrotech-elements at the pinned commit
 * plus FACE's own drawings under tools/schaltzeichen-eigen/, converts the files the role
 * table below names, and writes src/verteiler/schaltzeichen.generated.ts: per role and
 * representation the drawing as plain shapes, its size and its terminals with the pole each
 * one carries. A Verteilerplan asks for a role ("ls-1pn"), never for a file, so a better
 * drawing later changes no saved plan.
 *
 *   node tools/schaltzeichen.mjs <path to qelectrotech-elements> [--sheet <file.html>]
 *
 * --sheet writes a contact sheet: every symbol large, terminals as red dots with name and
 * pole — the check that drawing and terminals agree.
 *
 * The run stops, naming file and terminal, when a terminal is off the 10-unit grid, when the
 * terminals do not match the poles the role asks for, or when a file cannot be converted.
 * The output is deterministic: the same clone gives the same bytes.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { elmtToSchaltzeichen } from "./qetElement.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src", "verteiler", "schaltzeichen.generated.ts");
const OWN_DIR = join(ROOT, "tools", "schaltzeichen-eigen");
const PINNED_COMMIT = "661f5e9ce5caa76277cafd3ebf0e0320fc4af229";
const GRID = 10;

const AP = "10_electric/10_allpole";
const SP = "10_electric/11_singlepole";
const CB = `${AP}/200_fuses_protective_gears/11_circuit_breakers`;
const RCD = `${AP}/200_fuses_protective_gears/50_residual_current_circuit_breaker`;
const FUSE = `${AP}/200_fuses_protective_gears/10_fuses`;
const DISC = `${AP}/200_fuses_protective_gears/20_disconnecting_switches`;
const POWER = `${AP}/310_relays_contactors_contacts/02_contacts_cross_referencing/02_power_contacts`;
const AUX = `${AP}/310_relays_contactors_contacts/02_contacts_cross_referencing/01_auxiliary_contacts`;
const COIL = `${AP}/310_relays_contactors_contacts/01_coils`;
const SELECT = `${AP}/380_signaling_operating/21_selector_switches`;

const LS_1 = `${SP}/200_fuses_protective_gears/11_circuit_breakers/jistic_1p.elmt`;
const FI_1 = `${SP}/200_fuses_protective_gears/50_residual_current_circuit_breaker/rccb.elmt`;
const FILS_1 = `${SP}/200_fuses_protective_gears/50_residual_current_circuit_breaker/rcbo.elmt`;
const LAST_1 = `${SP}/200_fuses_protective_gears/11_circuit_breakers/disjoncteur1.elmt`;
const SICH_1 = `${FUSE}/pojistka1p.elmt`;
const NO_1 = `${POWER}/com_puiss1.elmt`;
const HAND_1 = `${SELECT}/contact_001.elmt`;

/**
 * One row per role. `allpolig` and `einpolig` name a file — `qet:` in the collection, `eigen:`
 * among FACE's own — and how its terminals map to poles:
 *  - `pole`: the poles left to right. Terminals facing up (n) are the inputs, facing down (s)
 *    the outputs; each side must have exactly one terminal per pole.
 *  - `map`: terminal name → pole, for symbols whose terminals are not one in, one out per pole
 *    (coils, a changeover contact, a power supply, the surge arrester's PE).
 * A single-line (einpolig) symbol always carries pole "L": the plan marks the pole count with
 * slashes on the line (EN 60617-3).
 *
 * The order in `pole` is the drawing's, checked on the contact sheet: in the collection's
 * LS 1P+N, LS 3P+N, FI and Sicherungstrenner 3P+N the neutral is the LEFT pole (no trip
 * marks, no fuse), so those rows start with "N". A changeover contact carries the EN 60947
 * numbers: 11 common, 12 break, 14 make.
 */
const ROLES = [
  { rolle: "ls-1p", name: "Leitungsschutzschalter 1P", allpolig: { qet: `${CB}/disjonct-m_1f.elmt`, pole: ["L1"] }, einpolig: { qet: LS_1 } },
  { rolle: "ls-1pn", name: "Leitungsschutzschalter 1P+N", allpolig: { qet: `${CB}/disjonct-m_1fn.elmt`, pole: ["N", "L1"] }, einpolig: { qet: LS_1 } },
  { rolle: "ls-2p", name: "Leitungsschutzschalter 2P", allpolig: { qet: `${CB}/disjonct-m_2f2.elmt`, pole: ["L1", "L2"] }, einpolig: { qet: LS_1 } },
  { rolle: "ls-3p", name: "Leitungsschutzschalter 3P", allpolig: { qet: `${CB}/disjonct-m_3f.elmt`, pole: ["L1", "L2", "L3"] }, einpolig: { qet: LS_1 } },
  { rolle: "ls-3pn", name: "Leitungsschutzschalter 3P+N", allpolig: { qet: `${CB}/disjonct-m_3fn.elmt`, pole: ["N", "L1", "L2", "L3"] }, einpolig: { qet: LS_1 } },
  // The SLS has no symbol of its own in the collection: an LS 3P, the plan writes "SLS" beside it.
  { rolle: "sls-3p", name: "Selektiver Hauptleitungsschutzschalter 3P", allpolig: { qet: `${CB}/disjonct-m_3f.elmt`, pole: ["L1", "L2", "L3"] }, einpolig: { qet: LS_1 } },
  { rolle: "fi-2p", name: "Fehlerstromschutzschalter 1P+N", allpolig: { qet: `${RCD}/ddr2.elmt`, pole: ["N", "L1"] }, einpolig: { qet: FI_1 } },
  { rolle: "fi-4p", name: "Fehlerstromschutzschalter 3P+N", allpolig: { qet: `${RCD}/ddr5.elmt`, pole: ["N", "L1", "L2", "L3"] }, einpolig: { qet: FI_1 } },
  { rolle: "fils-1pn", name: "FI/LS-Schalter 1P+N", allpolig: { qet: `${RCD}/disjoncteur_differentiel_ph_n.elmt`, pole: ["N", "L1"] }, einpolig: { qet: FILS_1 } },
  { rolle: "hs-3p", name: "Hauptschalter 3P", allpolig: { qet: `${DISC}/itcv.elmt`, pole: ["L1", "L2", "L3"] }, einpolig: { qet: LAST_1 } },
  { rolle: "hs-4p", name: "Hauptschalter 4P", allpolig: { qet: `${CB}/disjoncteur5.elmt`, pole: ["L1", "L2", "L3", "N"] }, einpolig: { qet: LAST_1 } },
  { rolle: "sich-1p", name: "Sicherung 1P", allpolig: { qet: SICH_1, pole: ["L1"] }, einpolig: { qet: SICH_1 } },
  { rolle: "sich-3p", name: "Sicherung 3P", allpolig: { qet: `${FUSE}/pojistka3p.elmt`, pole: ["L1", "L2", "L3"] }, einpolig: { qet: SICH_1 } },
  { rolle: "sich-3pn", name: "Sicherungstrenner 3P+N", allpolig: { qet: `${FUSE}/sec_fus5.elmt`, pole: ["N", "L1", "L2", "L3"] }, einpolig: { qet: SICH_1 } },
  { rolle: "spd-1pn", name: "Überspannungsschutz 1P+N", allpolig: { eigen: "spd-2p.elmt", map: { 1: "L1", 2: "N", PE: "PE" } }, einpolig: { eigen: "spd-2p.elmt", map: { 1: "L", 2: "L", PE: "PE" } } },
  { rolle: "spd-3pn", name: "Überspannungsschutz 3P+N", allpolig: { eigen: "spd-4p.elmt", map: { 1: "L1", 2: "L2", 3: "L3", 4: "N", PE: "PE" } }, einpolig: { eigen: "spd-2p.elmt", map: { 1: "L", 2: "L", PE: "PE" } } },
  { rolle: "zaehler", name: "Wattstundenzähler", allpolig: { qet: `${AP}/500_home_installation/40_meters/wattheuremetre_08-04-03_en60617.elmt`, pole: ["L1", "N"] }, einpolig: { eigen: "zaehler-ein.elmt", map: { 1: "L", 2: "L" } } },
  { rolle: "schuetz-1p", name: "Schütz 1P", allpolig: { qet: NO_1, pole: ["L1"] }, einpolig: { qet: NO_1 } },
  { rolle: "schuetz-2p", name: "Schütz 2P", allpolig: { qet: `${POWER}/contact_puissance_2ph.elmt`, pole: ["L1", "N"] }, einpolig: { qet: NO_1 } },
  { rolle: "schuetz-3p", name: "Schütz 3P", allpolig: { qet: `${POWER}/com_puiss4.elmt`, pole: ["L1", "L2", "L3"] }, einpolig: { qet: NO_1 } },
  { rolle: "schuetz-4p", name: "Schütz 4P", allpolig: { qet: `${POWER}/com_puiss6.elmt`, pole: ["L1", "L2", "L3", "N"] }, einpolig: { qet: NO_1 } },
  { rolle: "schuetz-spule", name: "Schützspule", allpolig: { qet: `${COIL}/bobine3.elmt`, map: { A1: "A1", A2: "A2" } } },
  { rolle: "stromstoss", name: "Stromstoßschalter (Spule)", allpolig: { qet: `${COIL}/telerupteur.elmt`, map: { A1: "A1", A2: "A2" } } },
  { rolle: "kontakt-no", name: "Schließer", allpolig: { qet: `${AUX}/con_simple.elmt`, pole: ["L"] } },
  { rolle: "kontakt-nc", name: "Öffner", allpolig: { qet: `${AUX}/con_simple_nf.elmt`, pole: ["L"] } },
  { rolle: "kontakt-wechsler", name: "Wechsler", allpolig: { qet: `${AUX}/contnonc.elmt`, map: { T2: "11", T3: "12", T1: "14" } } },
  { rolle: "zeitschalter", name: "Zeitschaltuhr (Kontakt)", allpolig: { qet: `${AP}/390_sensors_instruments/60_timers/horloge.elmt`, pole: ["L"] } },
  { rolle: "netzteil", name: "Netzteil AC/DC", allpolig: { qet: `${AP}/330_transformers_power_supplies/30_power_supplies/ac2_dc.elmt`, map: { L: "L1", N: "N", "L+": "+", "L-": "-" } } },
  { rolle: "schalter-hand-1p", name: "Schalter mit Handbetätigung 1P", allpolig: { qet: HAND_1, pole: ["L1"] }, einpolig: { qet: HAND_1 } },
  { rolle: "schalter-hand-2p", name: "Schalter mit Handbetätigung 2P", allpolig: { qet: `${SELECT}/012_switch_dpst.elmt`, pole: ["L1", "N"] }, einpolig: { qet: HAND_1 } },
  { rolle: "einspeisung-pfeil", name: "Anschlusspfeil der Einspeisung", allpolig: { eigen: "einspeisung-pfeil.elmt", map: { 1: "L" } }, einpolig: { eigen: "einspeisung-pfeil.elmt", map: { 1: "L" } } },
  { rolle: "erde", name: "Erde, Schutzleiteranschluss", allpolig: { eigen: "erde.elmt", map: { PE: "PE" } }, einpolig: { eigen: "erde.elmt", map: { PE: "PE" } } },
];

// ── Arguments ─────────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
let src;
let sheet;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--sheet") sheet = resolve(args[++i]);
  else src = resolve(args[i]);
}
if (!src || !existsSync(join(src, AP))) {
  console.error("Usage: node tools/schaltzeichen.mjs <path to qelectrotech-elements> [--sheet <file.html>]");
  process.exit(1);
}
let commit;
try {
  commit = execFileSync("git", ["-C", src, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  console.error(`${src} is not a git clone — the commit is what the symbols are pinned to.`);
  process.exit(1);
}
if (commit !== PINNED_COMMIT) {
  console.error(`The clone is at ${commit}, the symbols are pinned to ${PINNED_COMMIT}.`);
  process.exit(1);
}

// ── Conversion ────────────────────────────────────────────────────────────────────────

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Terminals with their pole, in drawing order of the source, checked against the role. */
function assignPoles(label, terminals, spec, darstellung) {
  for (const t of terminals) {
    if (t.x % GRID || t.y % GRID) fail(`${label}: terminal ${t.name} at ${t.x},${t.y} is off the ${GRID}-unit grid.`);
  }
  if (spec.map) {
    const names = Object.keys(spec.map).sort();
    const have = terminals.map((t) => t.name).sort();
    if (names.join("|") !== have.join("|")) fail(`${label}: terminals ${have.join(", ")}, the role maps ${names.join(", ")}.`);
    return terminals.map((t) => ({ ...t, pole: spec.map[t.name] }));
  }
  const pole = darstellung === "einpolig" ? ["L"] : spec.pole;
  const side = (dir) => terminals.filter((t) => t.dir === dir).sort((a, b) => a.x - b.x || a.y - b.y);
  const ins = side("n");
  const outs = side("s");
  if (ins.length !== pole.length || outs.length !== pole.length || ins.length + outs.length !== terminals.length) {
    fail(`${label}: ${ins.length} terminals up, ${outs.length} down, ${terminals.length} in all; the role needs ${pole.length} each way (${pole.join(", ")}).`);
  }
  const byName = new Map();
  ins.forEach((t, i) => byName.set(t.name, pole[i]));
  outs.forEach((t, i) => byName.set(t.name, pole[i]));
  return terminals.map((t) => ({ ...t, pole: byName.get(t.name) }));
}

function convert(role, darstellung) {
  const spec = role[darstellung];
  const file = spec.qet ? join(src, spec.qet) : join(OWN_DIR, spec.eigen);
  const source = spec.qet ? `qet:${spec.qet.replace(/\.elmt$/, "")}` : `eigen:${spec.eigen.replace(/\.elmt$/, "")}`;
  const label = `${role.rolle}/${darstellung} (${source})`;
  if (!existsSync(file)) fail(`${label}: file not found.`);
  let z;
  try {
    z = elmtToSchaltzeichen(readFileSync(file, "utf8"), { grid: GRID });
  } catch (e) {
    fail(`${label}: ${e.message}`);
  }
  const terminals = assignPoles(label, z.terminals, spec, darstellung)
    // Stable order for the output: inputs before outputs, left to right.
    .sort((a, b) => a.y - b.y || a.x - b.x || a.name.localeCompare(b.name));
  return { name: role.name, source, sourceName: z.name, width: z.width, height: z.height, shapes: z.shapes, terminals };
}

const entries = [];
for (const role of ROLES) {
  for (const darstellung of ["allpolig", "einpolig"]) {
    if (!role[darstellung]) continue;
    entries.push([`${role.rolle}/${darstellung}`, convert(role, darstellung)]);
  }
}

// ── Output ────────────────────────────────────────────────────────────────────────────

const lines = [
  "// Generated by tools/schaltzeichen.mjs from qelectrotech-elements (CC-BY 3.0) at",
  `// ${PINNED_COMMIT} and tools/schaltzeichen-eigen/. Do not edit by hand.`,
  "// Source and licence: public/symbols/qet/LICENSE.md, SPEC-stromlaufplan-symbole.md.",
  "",
  'import type { Schaltzeichen } from "./schaltzeichen";',
  "",
  `export const SCHALTZEICHEN_COMMIT = "${PINNED_COMMIT}";`,
  "",
  "export const SCHALTZEICHEN: Record<string, Schaltzeichen> = {",
];
for (const [key, z] of entries) {
  lines.push(`  ${JSON.stringify(key)}: {`);
  lines.push(`    name: ${JSON.stringify(z.name)},`);
  lines.push(`    source: ${JSON.stringify(z.source)},`);
  lines.push(`    sourceName: ${JSON.stringify(z.sourceName)},`);
  lines.push(`    width: ${z.width},`);
  lines.push(`    height: ${z.height},`);
  lines.push("    terminals: [");
  for (const t of z.terminals) lines.push(`      ${JSON.stringify(t)},`);
  lines.push("    ],");
  lines.push("    shapes: [");
  for (const s of z.shapes) lines.push(`      ${JSON.stringify(s)},`);
  lines.push("    ],");
  lines.push("  },");
}
lines.push("};", "");
writeFileSync(OUT, lines.join("\n"));
console.log(`${entries.length} Schaltzeichen for ${ROLES.length} roles (commit ${PINNED_COMMIT.slice(0, 7)})\n  → ${OUT.slice(ROOT.length + 1)}`);

// ── Contact sheet ─────────────────────────────────────────────────────────────────────

/** SVG elements for a shape list; the app has the same in src/verteiler/schaltzeichen.ts. */
function shapesToSvg(shapes) {
  const n = (v) => String(v);
  const stroke = (s) =>
    s.stroke === "none" ? ' stroke="none"' : ` stroke="${s.stroke}" stroke-width="${n(s.width)}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}`;
  return shapes
    .map((s) => {
      switch (s.k) {
        case "line": return `<line x1="${n(s.x1)}" y1="${n(s.y1)}" x2="${n(s.x2)}" y2="${n(s.y2)}" fill="none"${stroke(s)}/>`;
        case "poly": {
          const pts = s.pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ");
          return s.closed ? `<polygon points="${pts}" fill="${s.fill}"${stroke(s)}/>` : `<polyline points="${pts}" fill="${s.fill}"${stroke(s)}/>`;
        }
        case "ellipse": return `<ellipse cx="${n(s.cx)}" cy="${n(s.cy)}" rx="${n(s.rx)}" ry="${n(s.ry)}" fill="${s.fill}"${stroke(s)}/>`;
        case "path": return `<path d="${s.d.map(([op, ...v]) => op + v.map(n).join(" ")).join("")}" fill="${s.fill}"${stroke(s)}/>`;
        case "text": {
          const rot = s.rot ? ` transform="rotate(${n(s.rot)} ${n(s.x)} ${n(s.y)})"` : "";
          const body = s.lines.length === 1
            ? esc(s.lines[0])
            : s.lines.map((l, i) => `<tspan x="${n(s.x)}" dy="${i === 0 ? 0 : n(Math.round(s.size * 115) / 100)}">${esc(l)}</tspan>`).join("");
          return `<text x="${n(s.x)}" y="${n(s.y)}" font-family="Liberation Sans, Arial, Helvetica, sans-serif" font-size="${n(s.size)}" fill="${s.color}"${rot}>${body}</text>`;
        }
        default: throw new Error(`unknown shape ${s.k}`);
      }
    })
    .join("");
}

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

if (sheet) {
  const scale = 3;
  const cards = entries.map(([key, z]) => {
    const dots = z.terminals
      .map((t) => `<circle cx="${t.x}" cy="${t.y}" r="1.6" fill="#e00000"/><text x="${t.x + 2.5}" y="${t.y + (t.dir === "n" ? -2 : 6)}" font-size="4.5" fill="#e00000" font-family="sans-serif">${esc(t.name)}·${esc(t.pole)}</text>`)
      .join("");
    const pad = 12;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${z.width + 2 * pad} ${z.height + 2 * pad}" width="${(z.width + 2 * pad) * scale}" height="${(z.height + 2 * pad) * scale}" stroke-linecap="square" stroke-linejoin="bevel"><rect x="0" y="0" width="${z.width}" height="${z.height}" fill="none" stroke="#9ec5ff" stroke-width="0.3" stroke-dasharray="1 1"/>${shapesToSvg(z.shapes)}${dots}</svg>`;
    return `<figure><div class="sym">${svg}</div><figcaption><b>${esc(key)}</b><br>${esc(z.name)}<br><small>${esc(z.source)}<br>${esc(z.sourceName)} · ${z.width}×${z.height}</small></figcaption></figure>`;
  });
  writeFileSync(
    sheet,
    `<!doctype html><meta charset="utf-8"><title>Schaltzeichen</title><style>body{font:12px system-ui;margin:16px;background:#fff;color:#111}main{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;border:1px solid #ddd;border-radius:6px;padding:8px;width:260px}.sym{display:flex;justify-content:center;align-items:center;min-height:120px}.sym svg{max-width:240px;height:auto}small{color:#666}</style><h1>Schaltzeichen (${entries.length})</h1><p>Rot: Anschlusspunkt · Pol. Blau gestrichelt: Rasterkasten.</p><main>${cards.join("")}</main>`,
  );
  console.log(`  contact sheet → ${sheet}`);
}
