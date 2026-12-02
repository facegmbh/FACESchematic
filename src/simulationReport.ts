/**
 * The report of a Simulationsplan: what was assumed, what every listening area and
 * measuring point gets, and which loudspeakers hang where — as tables of text, ready for
 * the PDF sheet behind the top view and the side section (SPEC-lautsprecher-pegel.md,
 * "Bericht").
 */

import { SPEAKER_BANDS_HZ, type FloorplanLine, type FloorplanListeningArea, type FloorplanPage, type FloorplanSplProbe, type FloorplanWall } from "./types";
import { t, getLocale } from "./i18n";
import { listeningAreaStats } from "./listeningAreas";
import { effectiveSpeakerMount, speakerDrive, type PlanSplKey, type SpeakerResolver } from "./speakerPlacement";
import { roomModesInfo, splSpectrumDb, splUnit } from "./speakerSpl";
import { listeningAreaSti, stiAt } from "./speechIntelligibility";

export interface ReportTable {
  title: string;
  head: string[];
  rows: string[][];
  /** Columns that hold figures and are set flush right. */
  numeric: number[];
}

export interface SimulationReport {
  /** "what: value" lines — the assumptions behind every figure below. */
  settings: [string, string][];
  tables: ReportTable[];
}

type ReportPage = {
  scaleDenominator: number;
  symbols: FloorplanPage["symbols"];
  groups: readonly { id: string; label: string }[];
  lines?: readonly FloorplanLine[];
  walls?: readonly FloorplanWall[];
  listeningAreas?: readonly FloorplanListeningArea[];
  splProbes?: readonly FloorplanSplProbe[];
};

const hzLabel = (hz: number) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`);

export function buildSimulationReport(
  page: ReportPage,
  key: PlanSplKey,
  resolve: SpeakerResolver,
  /** The model behind a symbol, as it should read: "Audac CENA506". */
  nameOf: (symbol: FloorplanPage["symbols"][number]) => string,
): SimulationReport {
  const mark = getLocale() === "de" ? "," : ".";
  const num = (v: number, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits).replace(".", mark) : "–");
  const { cfg, model } = key;
  const unit = splUnit(cfg.quantity);
  const opts = { scaleDenominator: page.scaleDenominator, earHeightM: cfg.earHeightM, walls: page.walls ?? [], ...model };
  const withSti = Boolean(model.reverb || cfg.noiseDbA !== undefined);
  const stiOpts = { ...opts, noiseDbA: cfg.noiseDbA };

  const sum: string[] = [model.coherent ? (model.narrow ? t("with phase, third-octave") : t("with phase, octave")) : t("as energy")];
  if (model.reflectWalls) sum.push(t("walls"));
  if (model.reflectFloor) sum.push(t("floor"));
  if (model.reflectCeiling) sum.push(t("ceiling"));
  const settings: [string, string][] = [
    [t("Shows"), cfg.quantity === "A" ? t("Broadband, A-weighted") : cfg.quantity === "C" ? t("Broadband, C-weighted") : hzLabel(cfg.quantity)],
    [t("Signal"), cfg.atMax ? t("pink noise, every loudspeaker at its maximum") : t("pink noise, every loudspeaker at its tap")],
    [t("Sum"), sum.join(" · ")],
    [t("Listening height"), `${num(cfg.earHeightM, 2)} m`],
  ];
  if (model.reverb) settings.push([t("Room"), `${t("Reverb time")} ${num(model.reverb.rt60S)} s · ${num(model.reverb.volumeM3, 0)} m³`]);
  for (const info of roomModesInfo(key.speakers, opts)) {
    settings.push([
      t("Room modes"),
      `${num(info.room.lxM)} × ${num(info.room.lyM)} × ${num(info.room.lzM)} m` +
        (info.bandsHz.length ? ` · ${t("modes up to {hz} Hz", { hz: info.bandsHz[info.bandsHz.length - 1] })}` : ""),
    ]);
  }
  if (cfg.noiseDbA !== undefined) settings.push([t("Noise"), `${num(cfg.noiseDbA, 0)} dB(A)`]);
  if (model.air) settings.push([t("Air"), `${num(model.air.celsius, 0)} °C · ${num(model.air.humidityPercent, 0)} %`]);
  const left = [
    key.collected.muted.length ? t("{n} hidden", { n: key.collected.muted.length }) : "",
    key.collected.withoutData.length ? t("{n} without acoustic data", { n: key.collected.withoutData.length }) : "",
  ].filter(Boolean);
  settings.push([t("Loudspeakers"), [String(key.speakers.length), ...left].join(" · ")]);

  const tables: ReportTable[] = [];

  const areas = (page.listeningAreas ?? []).filter((a) => a.pointsMm.length >= 3);
  if (areas.length) {
    const rows = areas.map((area, i) => {
      const f = listeningAreaStats(key.speakers, area.pointsMm, cfg.quantity, opts);
      const sti = withSti ? listeningAreaSti(key.speakers, area.pointsMm, stiOpts) : null;
      const heard = f && f.silentFraction < 1;
      return [
        area.name || t("Area {n}", { n: i + 1 }),
        heard ? num(f.meanDb) : "–",
        heard ? num(f.minDb) : "–",
        heard ? num(f.maxDb) : "–",
        heard ? `${Math.round(f.within3DbFraction * 100)} %` : "–",
        area.targetDb !== undefined ? num(area.targetDb, 0) : "",
        ...(withSti ? [sti ? num(sti.mean, 2) : "–", sti ? num(sti.min, 2) : "–"] : []),
      ];
    });
    tables.push({
      title: t("Listening areas"),
      head: [t("Area"), `${t("mean")} ${unit}`, "min", "max", t("within ±3 dB"), `${t("Target")} ${unit}`, ...(withSti ? ["STI", "STI min"] : [])],
      rows,
      numeric: [1, 2, 3, 4, 5, 6, 7],
    });
  }

  const probes = page.splProbes ?? [];
  if (probes.length) {
    tables.push({
      title: t("Measuring points"),
      head: [t("Point"), "dB(A)", ...SPEAKER_BANDS_HZ.map((hz) => (hz >= 1000 ? `${hz / 1000}k` : String(hz))), ...(withSti ? ["STI"] : [])],
      rows: probes.map((probe, i) => {
        const spectrum = splSpectrumDb(key.speakers, probe.positionMm, opts);
        const sti = withSti ? stiAt(key.speakers, probe.positionMm, stiOpts) : null;
        return [probe.name || `M${i + 1}`, num(spectrum.aDb), ...spectrum.bandsDb.map((v) => num(v, 0)), ...(withSti ? [sti === null ? "–" : num(sti, 2)] : [])];
      }),
      numeric: Array.from({ length: SPEAKER_BANDS_HZ.length + 2 }, (_, i) => i + 1),
    });
  }

  // The loudspeakers in the map, in the order of their numbers.
  const inMap = new Set(key.speakers.map((s) => s.id));
  const symbols = page.symbols.filter((s) => inMap.has(s.id)).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  if (symbols.length) {
    const counts = new Map<string, number>();
    const rows = symbols.map((symbol) => {
      const device = resolve(symbol.deviceNodeId ?? "", symbol);
      const mount = effectiveSpeakerMount(symbol.speaker, device?.planSymbol, device?.acoustics?.mountAim);
      const lineNo = (symbol.lineNo ?? "").trim();
      const drive = speakerDrive(device?.load, lineNo ? page.lines?.find((l) => l.lineNo === lineNo) : undefined);
      const name = nameOf(symbol);
      counts.set(name, (counts.get(name) ?? 0) + 1);
      const crossover = [mount.highPassHz ? `HP ${mount.highPassHz}` : "", mount.lowPassHz ? `LP ${mount.lowPassHz}` : ""].filter(Boolean).join(" · ");
      return [
        symbol.label,
        name,
        num(mount.mountHeightM, 2),
        mount.aim === "down" ? t("down") : `${Math.round(((symbol.rotationDeg ?? 0) % 360 + 360) % 360)}°`,
        num(mount.tiltDeg, 0),
        cfg.atMax ? "max" : num(drive.powerW, drive.powerW < 10 ? 1 : 0),
        mount.gainDb ? num(mount.gainDb) : "",
        mount.delayMs ? num(mount.delayMs, 2) : "",
        mount.invert ? "−" : "",
        crossover,
      ];
    });
    tables.push({
      title: t("Parts"),
      head: [t("Qty"), t("Model")],
      rows: [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, n]) => [String(n), name]),
      numeric: [0],
    });
    tables.push({
      title: t("Loudspeakers"),
      head: [t("No."), t("Model"), `${t("Height")} m`, t("Direction"), `${t("Tilt")} °`, "W", `${t("Gain")} dB`, `${t("Delay")} ms`, t("Pol."), t("Crossover Hz")],
      rows,
      numeric: [2, 4, 5, 6, 7],
    });
  }
  return { settings, tables };
}
