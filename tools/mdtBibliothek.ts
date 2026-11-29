/**
 * Task 65: MDT's DIN-rail devices as FACESchematic templates with their terminal layout, from
 * MDT's public CAD packages (one DXF front view per device; the AMI/AMS series and single
 * devices MDT publishes as DWG only, converted beforehand with LibreDWG's dwg2dxf). Each
 * template carries the front view the Verteilerplan draws. Writes the import file and a
 * review list with a Verteilerplan preview per device. Run bundled, the MDT files stay outside the repo:
 *   npx esbuild tools/mdtBibliothek.ts --bundle --platform=node --format=esm --outfile=/tmp/mdt.mjs
 *   node /tmp/mdt.mjs <entpackte MDT_CAD_*-Ordner> <mdt-bibliothek.json> <liste.json>
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { klemmenbildAusDxf, teAusDxf, typAusDateiname } from "../src/verteiler/klemmenDxf";
import { ansichtLesen } from "../src/verteiler/dxfAnsicht";
import { layoutVerteiler } from "../src/verteiler/layout";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen } from "../src/verteiler/model";
import { verteilerBandSvg } from "../src/verteiler/svg";
import { checkStoredTemplate } from "../src/mcp/templateValidation";
import { parseJsonImport } from "../src/import/parseJson";
import type { DeviceTemplate, VerteilerGeraetKlemme, VerteilerGeraetSpec } from "../src/types";

const [xdir, outJson, outListe] = process.argv.slice(2);

/** German name and device type by type prefix; channels from the type number. */
function familie(typ: string, en: string): { name: string; deviceType: string; signal?: "out" | "in" | "dim" | "blind" } {
  const n = Number(/-(\d{2})/.exec(typ)?.[1] ?? 0);
  const fach = n ? `${n}-fach ` : "";
  const strom = /-\d{2}(\d{2})\./.exec(typ)?.[1];
  const a = strom && ["10", "16", "20"].includes(strom) ? `${Number(strom)} A ` : "";
  if (/^AKS-/.test(typ)) return { name: `Schaltaktor ${fach}${a}C-Last`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AMI-/.test(typ)) return { name: `Schaltaktor ${fach}16/20 A C-Last, mit Strommessung`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AMS-/.test(typ)) return { name: `Schaltaktor ${fach}16 A C-Last, mit Strommessung`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^SCN-MBG/.test(typ)) return { name: "Modbus-Gateway RTU485", deviceType: "control-processor" };
  if (/^AKI-/.test(typ)) return { name: `Schaltaktor ${fach}${a}Industrie, C-Last`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AKK-04FC/.test(typ)) return { name: "Schaltaktor 4-fach kompakt FanCoil", deviceType: "knx-actuator", signal: "out" };
  if (/^AKK-/.test(typ)) return { name: `Schaltaktor ${fach}${a}kompakt`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AKU-/.test(typ)) return { name: `Universalaktor ${fach}${a}`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AKH-/.test(typ)) return { name: `Heizungsaktor ${fach}24/230 V`.trim(), deviceType: "knx-actuator", signal: "out" };
  if (/^AKD-\d{2}01/.test(typ)) return { name: `Dimmaktor ${fach}250 W`.trim(), deviceType: "knx-dimmer", signal: "dim" };
  if (/^AKD-0410V/.test(typ)) return { name: "Steuergerät 4-fach 1–10 V", deviceType: "knx-dimmer", signal: "out" };
  if (/^AKD-0424R2/.test(typ)) return { name: "LED-Controller RGBW 4-fach 12/24 V DC, 2 A", deviceType: "knx-dimmer" };
  if (/^AKD-0424R/.test(typ)) return { name: "LED-Controller RGBW 4-fach 12/24 V DC", deviceType: "knx-dimmer" };
  if (/^JAL-\d{4}D/.test(typ)) return { name: `Jalousieaktor ${fach}24 V DC`.trim(), deviceType: "knx-blind-actuator", signal: "blind" };
  if (/^JAL-\d{4}M/.test(typ)) return { name: `Jalousieaktor ${fach}230 V, mit Handbedienung`.trim(), deviceType: "knx-blind-actuator", signal: "blind" };
  if (/^JAL-/.test(typ)) return { name: `Jalousieaktor ${fach}230 V`.trim(), deviceType: "knx-blind-actuator", signal: "blind" };
  if (/^BE-\d{2}000/.test(typ)) return { name: `Binäreingang ${fach}potentialfrei`.trim(), deviceType: "knx-sensor", signal: "in" };
  if (/^BE-\d{2}024/.test(typ)) return { name: `Binäreingang ${fach}12–24 V AC/DC`.trim(), deviceType: "knx-sensor", signal: "in" };
  if (/^BE-\d{2}230/.test(typ)) return { name: `Binäreingang ${fach}230 V AC`.trim(), deviceType: "knx-sensor", signal: "in" };
  if (/^EZ-0320/.test(typ)) return { name: "Energiezähler 3-phasig 20 A, direkt", deviceType: "knx-sensor" };
  if (/^EZ-0363/.test(typ)) return { name: "Energiezähler 3-phasig, Wandlermessung", deviceType: "knx-sensor" };
  if (/^STV-0024/.test(typ)) return { name: "Netzteil 24 V DC 750 mA", deviceType: "power-supply" };
  if (/^ST[CRV]-/.test(typ)) {
    const ma = Number(/-(\d{4})/.exec(typ)?.[1] ?? 0) / 1; // 0640 → 640
    return { name: `KNX-Spannungsversorgung ${ma} mA${/^STR/.test(typ) ? ", redundant" : /^STC/.test(typ) ? ", Diagnose" : ""}`, deviceType: "knx-power-supply" };
  }
  if (/^SCN-DA642/.test(typ)) return { name: "DALI-Gateway 2×64", deviceType: "knx-dali-gateway" };
  if (/^SCN-DA641P/.test(typ)) return { name: "DALI-Gateway PRO 64, IP", deviceType: "knx-dali-gateway" };
  if (/^SCN-DALI64/.test(typ)) return { name: "DALI-Gateway 64, IP", deviceType: "knx-dali-gateway" };
  if (/^SCN-DA641/.test(typ)) return { name: "DALI-Gateway 64", deviceType: "knx-dali-gateway" };
  if (/^SCN-IP000/.test(typ)) return { name: "IP-Interface", deviceType: "knx-ip-interface" };
  if (/^SCN-IP100/.test(typ)) return { name: "IP-Router", deviceType: "knx-ip-router" };
  if (/^SCN-LK/.test(typ)) return { name: "Linienkoppler", deviceType: "control-processor" };
  if (/^SCN-LOG/.test(typ)) return { name: "Logikmodul", deviceType: "control-processor" };
  if (/^SCN-RTC/.test(typ)) return { name: "Zeitschaltuhr 20 Kanäle", deviceType: "control-processor" };
  if (/^SCN-RT8REG/.test(typ)) return { name: "Raumtemperaturregler 8-fach REG", deviceType: "control-processor" };
  if (/^SCN-USBR/.test(typ)) return { name: "USB-Schnittstelle REG", deviceType: "control-processor" };
  if (/^SCN-SAFE/.test(typ)) return { name: "Sicherheitsmodul (KNX Secure)", deviceType: "control-processor" };
  if (/^VC-EASY/.test(typ)) return { name: "VisuControl Easy, Visu-Server", deviceType: "control-processor" };
  if (/^AIO-/.test(typ)) return { name: "Analog-Ein-/Ausgang 4-fach 0–10 V / 0–20 mA", deviceType: "knx-actuator" };
  return { name: en || typ, deviceType: "knx-actuator" };
}

/** Every KNX device has a bus terminal: where the front view does not show one, underneath
 *  without a place on it. */
function mitBus(spec: VerteilerGeraetSpec): VerteilerGeraetSpec {
  if (spec.klemmen.some((k) => k.funktion === "bus+" || k.funktion === "bus-")) return spec;
  const pos = Math.max(0, ...spec.klemmen.filter((k) => k.seite === "unten").map((k) => k.pos));
  const bus: VerteilerGeraetKlemme[] = [
    { name: "KNX +", seite: "unten", pos: pos + 1, funktion: "bus+" },
    { name: "KNX −", seite: "unten", pos: pos + 2, funktion: "bus-" },
  ];
  return { ...spec, klemmen: [...spec.klemmen, ...bus] };
}

function vorschau(spec: VerteilerGeraetSpec): string {
  let page = createVerteilerPage("v", "V");
  const ls = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 } }]);
  const a = elementeHinzufuegen(ls.page, ls.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "t", kanaele: (spec.kanaele ?? []).map((k) => ({ nr: k.nr, abgaenge: [] })) }]);
  page = a.page;
  const band = layoutVerteiler(page, { vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: spec }) });
  const v = band.ansichten.find((k) => k.elementId === a.ids[0])!;
  const x = v.x - 22, y = v.y - 10, w = v.ansicht.w * v.m + 28, h = v.ansicht.h * v.m + 18;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${(w * 3.2).toFixed(0)}" height="${(h * 3.2).toFixed(0)}">${verteilerBandSvg(band)}</svg>`;
}

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const templates: DeviceTemplate[] = [];
const liste: unknown[] = [];
const fehlt: { datei: string; grund: string }[] = [];

for (const pkg of readdirSync(xdir).sort()) {
  if (pkg === "MDT_CAD_Symbols") continue;
  const files = walk(join(xdir, pkg));
  for (const f of files.filter((p) => /\.dwg$/i.test(p)).sort()) {
    if (!files.some((p) => p.toLowerCase() === f.toLowerCase().replace(/\.dwg$/, ".dxf"))) fehlt.push({ datei: basename(f), grund: "nur als DWG, ohne DXF" });
  }
  for (const f of files.filter((p) => /\.dxf$/i.test(p)).sort()) {
    const text = readFileSync(f, "utf8");
    let typ: string | undefined, en = "", spec: VerteilerGeraetSpec, hinweise: string[] = [];
    try {
      const r = klemmenbildAusDxf(text, { datei: basename(f) });
      typ = r.typ; en = r.bezeichnung ?? ""; spec = r.spec; hinweise = r.hinweise;
    } catch {
      // No terminal names: the front view and the drawn bus terminal still are there.
      typ = typAusDateiname(basename(f));
      const { ansicht, orte } = ansichtLesen(text);
      const bus: VerteilerGeraetKlemme[] = orte.bus.map((b, i) => ({ name: b.pol === "+" ? "KNX +" : "KNX −", seite: "unten", pos: i + 1, funktion: b.pol === "+" ? "bus+" : "bus-", x: b.x }));
      spec = { teBreite: teAusDxf(text) ?? 2, klemmen: bus, ...(ansicht ? { ansicht } : {}) };
      hinweise = ["Keine Klemmenbezeichnungen in der Datei: nur die Busklemme."];
    }
    if (!typ) { fehlt.push({ datei: basename(f), grund: "Typ nicht lesbar" }); continue; }
    const fam = familie(typ, en);
    hinweise = hinweise.filter((h) => !/Busklemme/.test(h));
    // Corrections where MDT's labels say something else than the rule reads.
    if (/^STV-0024/.test(typ)) {
      spec = { ...spec, klemmen: spec.klemmen.map((k) => (k.funktion === "bus+" || k.funktion === "bus-" ? { ...k, name: `24V ${k.name}`, funktion: "sonstiges" as const } : k)) };
      hinweise.push("+/− unten sind der 24-V-Ausgang, nicht der Bus.");
    } else spec = mitBus(spec);
    if (/^AKU-/.test(typ) && spec.kanaele) {
      spec = { ...spec, kanaele: spec.kanaele.map((k) => ({ ...k, art: "schliesser" as const })) };
      hinweise.push("Universalaktor: Kanäle als Schalter angelegt; je zwei lassen sich als Jalousie nutzen.");
    }
    const kanaele = spec.kanaele ?? [];
    const ports = [
      { id: "knx", label: "KNX Bus", signalType: "knx", direction: "bidirectional", connectorType: "terminal-block" },
      ...(/^SCN-(IP|DALI64|DA641P)|^VC-/.test(typ) ? [{ id: "lan", label: "LAN", signalType: "ethernet", direction: "bidirectional", connectorType: "rj45" }] : []),
      ...(/^SCN-DA/.test(typ) ? [{ id: "dali", label: "DALI", signalType: "dali", direction: "output", connectorType: "terminal-block" }] : []),
      ...(fam.deviceType === "knx-power-supply" || /^(STV-0024|SCN-DA|EZ-)/.test(typ) ? [{ id: "ac", label: "230 V AC", signalType: "power", direction: "input", connectorType: "terminal-block" }] : []),
      ...kanaele.map((k) => ({
        id: `k-${k.nr}`,
        label: fam.signal === "in" ? `Eingang ${k.nr}` : fam.signal === "blind" ? `Jalousie ${k.nr}` : fam.signal === "dim" ? `Dimmausgang ${k.nr}` : `Ausgang ${k.nr}`,
        signalType: fam.signal === "in" ? "contact-closure" : "power",
        direction: fam.signal === "in" ? "input" : "output",
        connectorType: "terminal-block",
      })),
    ];
    const id = `mdt-${typ.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`;
    const t = {
      id,
      label: `MDT ${fam.name} ${typ}`,
      deviceType: fam.deviceType,
      category: "Building Automation",
      manufacturer: "MDT technologies",
      modelNumber: typ,
      referenceUrl: "https://www.mdt.de/",
      searchTerms: ["mdt", "knx", "reg", typ.toLowerCase(), ...(en ? [en] : [])],
      widthMm: spec.teBreite * 18,
      heightMm: 90,
      ports,
      verteiler: spec,
    };
    const parsed = parseJsonImport(JSON.stringify(t)).templates[0];
    const problem = checkStoredTemplate(parsed.template) ?? (parsed.validation.ok ? null : parsed.validation.errors.join("; "));
    if (problem) { fehlt.push({ datei: basename(f), grund: problem }); continue; }
    if (templates.some((x) => x.id === id)) { fehlt.push({ datei: basename(f), grund: `doppelt: ${id}` }); continue; }
    templates.push({ ...parsed.template, id } as DeviceTemplate);
    liste.push({ paket: pkg.replace("MDT_CAD_", ""), typ, name: fam.name, en, te: spec.teBreite, klemmen: spec.klemmen.length, kanaele: kanaele.length, kanalArt: kanaele[0]?.art ?? "", deviceType: fam.deviceType, hinweise, svg: vorschau(spec) });
  }
}
writeFileSync(outJson, JSON.stringify(templates));
writeFileSync(outListe, JSON.stringify({ liste, fehlt }, null, 1));
console.log(`${templates.length} Vorlagen, ${fehlt.length} nicht dabei`);
for (const x of fehlt) console.log("  fehlt:", x.datei, "—", x.grund);
