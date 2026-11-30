/**
 * Task 67: Weidmüller Klippon Connect AITB (multi-level installation terminals with N busbar)
 * and their accessories as FACESchematic templates for the Aufbauplan (SPEC-verteiler-aufbau.md).
 * The parts live in tools/weidmuellerTeile.ts. Writes the import file and a release list.
 * The optional CAD folder holds Weidmüller's unpacked DXF packages, one folder per order
 * number (<nr>/<nr>_front.DXF, as the eShop's <nr>_DXF.zip unpacks); they stay outside the repo.
 * Run bundled:
 *   npx esbuild tools/weidmuellerBibliothek.ts --bundle --platform=node --format=esm --outfile=/tmp/wm.mjs
 *   node /tmp/wm.mjs <weidmueller-bibliothek.json> <freigabe.html> [<cad-ordner>]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ansichtSvg } from "../src/verteiler/dxfAnsicht";
import { ART_NAME, weidmuellerTeile, weidmuellerVorlagen } from "./weidmuellerTeile";

const [outJson, outListe, cadOrdner] = process.argv.slice(2);
if (!outJson || !outListe) throw new Error("Aufruf: node wm.mjs <bibliothek.json> <freigabe.html> [<cad-ordner>]");

const frontDxf = (nr: string): string | undefined => {
  if (!cadOrdner) return undefined;
  for (const name of [`${nr}_front.DXF`, `${nr}_front.dxf`]) {
    const f = join(cadOrdner, nr, name);
    if (existsSync(f)) return readFileSync(f, "latin1");
  }
  return undefined;
};
const templates = weidmuellerVorlagen(frontDxf);
const TEILE = weidmuellerTeile(frontDxf);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const zahl = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));
const zeilen = TEILE.map((p) => {
  const s = p.spec;
  const offen = s.klaerung ? ` class="offen"` : "";
  return `<tr${offen}><td>${esc(ART_NAME[s.art])}</td><td><b>${esc(p.typ)}</b><br><small>${esc(p.name)}</small></td><td class="n">${s.bestellNr}</td>` +
    `<td class="n">${s.breiteMm === undefined ? "–" : zahl(s.breiteMm) + " mm"}</td><td>${esc((s.etagen ?? []).join(" · "))}${s.pole ? `${s.pole}-polig, ${zahl(s.rasterMm)} mm` : ""}${s.laengeMm ? `${s.laengeMm} mm` : ""}</td>` +
    `<td>${esc(s.serien.join(", "))}</td><td class="n">${s.vpe ?? ""}</td><td class="cad">${s.ansicht ? ansichtSvg(s.ansicht, { farbe: "currentColor", strich: 0.1 }) : ""}</td>` +
    `<td><small>${esc(p.quelle)}</small>${s.klaerung ? `<br><b>Klärpunkt:</b> ${esc(s.klaerung)}` : ""}</td></tr>`;
}).join("\n");
const offen = TEILE.filter((p) => p.spec.klaerung).length;
writeFileSync(outJson, JSON.stringify(templates));
writeFileSync(outListe, `<title>Weidmüller AITB Freigabe</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
:root{--bg:#fff;--fg:#1d1d1f;--mute:#6e6e73;--line:#d2d2d7;--warn:#fff4d6;--warnfg:#7a5300}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#1c1c1e;--fg:#f2f2f7;--mute:#a1a1a6;--line:#3a3a3c;--warn:#3a2f12;--warnfg:#ffd479;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#1c1c1e;--fg:#f2f2f7;--mute:#a1a1a6;--line:#3a3a3c;--warn:#3a2f12;--warnfg:#ffd479;color-scheme:dark}
body{background:var(--bg);color:var(--fg);font:14px/1.45 -apple-system,system-ui,sans-serif;margin:0}
main{max-width:1200px;margin:0 auto;padding-block:24px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
h1{font-size:22px;margin:0 0 4px}p{color:var(--mute);margin:4px 0 16px}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:860px}
th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}th{font-weight:600;color:var(--mute);font-size:12px}
td.n{font-variant-numeric:tabular-nums;white-space:nowrap}small{color:var(--mute)}
tr.offen td{background:var(--warn)}tr.offen b{color:var(--warnfg)}
td.cad{width:22px;padding:4px}td.cad svg{display:block;height:64px;width:auto}
</style>
<main lang="de">
<h1>Weidmüller AITB für die Bibliothek</h1>
<p>${TEILE.length} Teile als Vorlagen (Gerätetyp „terminal-block“), ${offen} davon mit Klärpunkt, ${TEILE.filter((p) => p.cad).length} mit Ansicht aus Weidmüllers CAD-Daten. Breiten stammen aus Weidmüllers Datenblättern; wo keins vorlag oder Quellen sich widersprechen, steht keine Breite, sondern ein Klärpunkt.</p>
<div class="wrap"><table><thead><tr><th>Art</th><th>Typ</th><th>Best.-Nr.</th><th>Breite</th><th>Etagen / Pole</th><th>Serie</th><th>VPE</th><th>CAD</th><th>Quelle</th></tr></thead><tbody>
${zeilen}
</tbody></table></div></main>`);
console.log(`${templates.length} Vorlagen, ${offen} mit Klärpunkt, ${TEILE.filter((p) => p.cad).length} mit CAD-Ansicht`);
