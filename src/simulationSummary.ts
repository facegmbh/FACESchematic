/**
 * A Simulationsplan in figures, for Claude (get_floorplan_simulation): what the map
 * assumes, every loudspeaker with its mounting and drive, and what the listening areas,
 * the measuring points and any point asked for get — the same numbers the panel shows,
 * from the same functions (SPEC-lautsprecher-pegel.md).
 */

import { SPEAKER_BANDS_HZ, type FloorplanLine, type FloorplanListeningArea, type FloorplanPage, type FloorplanSplProbe, type FloorplanWall } from "./types";
import type { Vec2 } from "./floorplan";
import { listeningAreaStats } from "./listeningAreas";
import { effectiveSpeakerMount, speakerDrive, type PlanSplKey, type SpeakerResolver } from "./speakerPlacement";
import { isBroadband, roomModesInfo, splSpectrumDb, totalSplDb } from "./speakerSpl";
import { listeningAreaSti, stiAt } from "./speechIntelligibility";

type SummaryPage = {
  scaleDenominator: number;
  symbols: FloorplanPage["symbols"];
  lines?: readonly FloorplanLine[];
  walls?: readonly FloorplanWall[];
  listeningAreas?: readonly FloorplanListeningArea[];
  splProbes?: readonly FloorplanSplProbe[];
};

const r1 = (v: number) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const r2 = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

export function simulationSummary(
  page: SummaryPage,
  key: PlanSplKey,
  resolve: SpeakerResolver,
  nameOf: (symbol: FloorplanPage["symbols"][number]) => string,
  /** Paper mm → metres from the drawing area's corner, as every other tool reports places. */
  toM: (pos: Vec2) => { xM: number; yM: number },
  /** Extra points to read the level at, in paper mm. */
  pointsMm: readonly Vec2[] = [],
) {
  const { cfg, model } = key;
  const opts = { scaleDenominator: page.scaleDenominator, earHeightM: cfg.earHeightM, walls: page.walls ?? [], ...model };
  const withSti = Boolean(model.reverb || cfg.noiseDbA !== undefined);
  const stiOpts = { ...opts, noiseDbA: cfg.noiseDbA };
  const at = (pointMm: Vec2) => {
    const spectrum = splSpectrumDb(key.speakers, pointMm, opts);
    return {
      levelDb: r1(totalSplDb(key.speakers, pointMm, cfg.quantity, opts)),
      aDb: r1(spectrum.aDb),
      bandsDb: Object.fromEntries(SPEAKER_BANDS_HZ.map((hz, i) => [String(hz), r1(spectrum.bandsDb[i])])),
      ...(withSti ? { sti: (() => { const v = stiAt(key.speakers, pointMm, stiOpts); return v === null ? null : r2(v); })() } : {}),
    };
  };
  const placed = new Map(key.speakers.map((s) => [s.id, s]));
  const state = (id: string) =>
    placed.has(id) ? "in-map" : key.collected.muted.includes(id) ? "hidden" : key.collected.withoutData.includes(id) ? "no-acoustic-data" : "not-a-loudspeaker";

  return {
    map: {
      /** What `levelDb` means everywhere below. */
      quantity: isBroadband(cfg.quantity) ? `dB(${cfg.quantity}), broadband` : `dB in the ${cfg.quantity} Hz octave`,
      signal: cfg.atMax ? "pink noise, every loudspeaker at the maximum its data allows" : "pink noise over ten octaves, every loudspeaker at its tap (70/100 V) or its continuous rating (Lo-Z)",
      listeningHeightM: cfg.earHeightM,
      sum: model.coherent ? (model.narrow ? "with phase, third-octave" : "with phase, octave") : "energy",
      reflects: [model.reflectWalls ? "walls" : "", model.reflectFloor ? "floor" : "", model.reflectCeiling ? "ceiling" : ""].filter(Boolean),
      ceilingM: model.ceilingM ?? null,
      roomModes: roomModesInfo(key.speakers, opts).map((info) => ({
        sizeM: [r2(info.room.lxM), r2(info.room.lyM), r2(info.room.lzM)],
        speakerSymbolIds: info.speakerIds,
        schroederHz: Math.round(info.schroederHz),
        modalBandsHz: info.bandsHz,
      })),
      reverb: model.reverb ?? null,
      noiseDbA: cfg.noiseDbA ?? null,
      air: model.air ?? { celsius: 20, humidityPercent: 60 },
      scaleTopDb: key.topDb,
    },
    speakers: page.symbols
      .filter((s) => state(s.id) !== "not-a-loudspeaker")
      .map((symbol) => {
        const device = resolve(symbol.deviceNodeId ?? "", symbol);
        const mount = effectiveSpeakerMount(symbol.speaker, device?.planSymbol, device?.acoustics?.mountAim);
        const lineNo = (symbol.lineNo ?? "").trim();
        const drive = speakerDrive(device?.load, lineNo ? page.lines?.find((l) => l.lineNo === lineNo) : undefined);
        const sp = placed.get(symbol.id);
        const data = device?.acoustics;
        return {
          symbolId: symbol.id,
          label: symbol.label,
          model: nameOf(symbol),
          state: state(symbol.id),
          ...toM(symbol.positionMm),
          mountHeightM: mount.mountHeightM,
          aim: mount.aim,
          rotationDeg: symbol.rotationDeg ?? 0,
          tiltDeg: mount.tiltDeg,
          lineNo: lineNo || null,
          /** What the map drives it with, and where that figure comes from. */
          powerW: drive.powerW,
          powerFrom: drive.basis === "tap" ? "tap" : drive.basis === "rated" ? "continuous rating" : "assumed 1 W",
          voltageV: sp ? r1(sp.voltageV) : null,
          gainDb: mount.gainDb,
          delayMs: mount.delayMs,
          polarityReversed: mount.invert,
          lowPassHz: mount.lowPassHz ?? null,
          highPassHz: mount.highPassHz ?? null,
          acousticData: data ? { source: data.source, sensitivityDb: Object.fromEntries(SPEAKER_BANDS_HZ.map((hz, i) => [String(hz), data.sensitivityDb[i] ?? null])) } : null,
        };
      }),
    listeningAreas: (page.listeningAreas ?? []).filter((a) => a.pointsMm.length >= 3).map((area) => {
      const f = listeningAreaStats(key.speakers, area.pointsMm, cfg.quantity, opts);
      const sti = withSti ? listeningAreaSti(key.speakers, area.pointsMm, stiOpts) : null;
      return {
        areaId: area.id,
        name: area.name ?? null,
        cornersM: area.pointsMm.map(toM),
        risingFloor: area.slope ?? null,
        targetDb: area.targetDb ?? null,
        ...(f && f.silentFraction < 1
          ? { meanDb: r1(f.meanDb), minDb: r1(f.minDb), maxDb: r1(f.maxDb), spreadDb: r1(f.spreadDb), within3DbPercent: Math.round(f.within3DbFraction * 100), notReachedPercent: Math.round(f.silentFraction * 100) }
          : { meanDb: null, notReachedPercent: 100 }),
        ...(withSti ? { sti: sti ? { mean: r2(sti.mean), min: r2(sti.min), max: r2(sti.max) } : null } : {}),
      };
    }),
    measuringPoints: (page.splProbes ?? []).map((probe, i) => ({ probeId: probe.id, name: probe.name || `M${i + 1}`, ...toM(probe.positionMm), ...at(probe.positionMm) })),
    points: pointsMm.map((p) => ({ ...toM(p), ...at(p) })),
  };
}
