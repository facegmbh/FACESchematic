/**
 * From the symbols on a loudspeaker plan to what the level computation needs: where each
 * loudspeaker hangs, which way it points and how hard it is driven
 * (SPEC-lautsprecher-pegel.md).
 */

import {
  DEFAULT_SPEAKER_HEIGHT_M,
  type FloorplanLine,
  type FloorplanPage,
  type FloorplanSpeakerMount,
  type PlanSymbolSpec,
  type SpeakerAcousticSpec,
  type SpeakerLoadSpec,
} from "./types";
import { DEFAULT_SPL_MAP, type FloorplanListeningArea, type FloorplanSplMap, type FloorplanWall } from "./types";
import { drawingAreaMm } from "./floorplan";
import { defaultSectionHeightM } from "./splSection";
import { defaultTapW, pickTapW } from "./speakerLoad";
import { isBroadband, maxVoltageV, offTheWallMm, withCrossover, splScaleRows, splScaleTopDb, speakerVoltageV, type SpeakerPlacement, type SplModel } from "./speakerSpl";

/** Finds the loudspeaker behind a symbol: by its device, and — for a symbol that stands
 *  for a model without a device on the schematic — by the symbol and its layer. */
export type SpeakerResolver = ((deviceNodeId: string, symbol?: FloorplanPage["symbols"][number]) => SpeakerDeviceInfo | undefined) & {
  /** A plan line as it is run: wired to an amplifier channel, its mode and tap are the
   *  channel's (speakerLines.resolveLine). Missing = the line as stored. */
  resolveLine?: (line: FloorplanLine) => FloorplanLine;
};

/** Words that make a device or a layer a loudspeaker when nothing more formal says so. */
const SPEAKER_WORDS = /lautsprecher|loudspeaker|speaker|subwoofer|beschallung/i;

/** Is this, by its name, a loudspeaker? The last resort: plans drawn before device types
 *  were kept carefully still have layers called "Deckenlautsprecher". */
export function namedLikeSpeaker(...texts: (string | undefined)[]): boolean {
  return texts.some((t) => Boolean(t) && SPEAKER_WORDS.test(t as string));
}

/** What the plan needs to know about the device behind a symbol. */
export interface SpeakerDeviceInfo {
  isSpeaker: boolean;
  /** The maker's data file this loudspeaker's data would come from, if we keep one — so a
   *  plan knows what to fetch before it can draw. */
  brand?: string;
  acoustics?: SpeakerAcousticSpec;
  load?: SpeakerLoadSpec;
  planSymbol?: Pick<PlanSymbolSpec, "shape" | "footprint">;
}

/**
 * Which way a model radiates when nobody has said: a loudspeaker that lies in the ceiling
 * (its plan symbol shows width × height) or hangs from it (a round body) points at the
 * floor; everything else is a box on a wall or a stand and points where its symbol does.
 */
export function defaultSpeakerAim(
  planSymbol: Pick<PlanSymbolSpec, "shape" | "footprint"> | undefined,
  hint?: "down" | "horizontal",
): "down" | "horizontal" {
  if (planSymbol?.footprint === "height" || planSymbol?.shape === "circle") return "down";
  // A template that says nothing about how the model lies — most of the shared library —
  // leaves it to the acoustic data, which knows a ceiling speaker when it is one.
  return hint ?? "horizontal";
}

/** How a loudspeaker hangs once every default is filled in. */
export interface EffectiveSpeakerMount {
  aim: "down" | "horizontal";
  mountHeightM: number;
  tiltDeg: number;
  gainDb: number;
  delayMs: number;
  invert: boolean;
  muted: boolean;
  /** Crossover, Hz; undefined = none on that side. */
  lowPassHz?: number;
  highPassHz?: number;
}

/** A symbol's mounting with the model's defaults for whatever it does not say. The default
 *  height goes with the direction: turned to face the floor, a box hangs at ceiling height. */
export function effectiveSpeakerMount(
  mount: FloorplanSpeakerMount | undefined,
  planSymbol: Pick<PlanSymbolSpec, "shape" | "footprint"> | undefined,
  hint?: "down" | "horizontal",
): EffectiveSpeakerMount {
  const aim = mount?.aim ?? defaultSpeakerAim(planSymbol, hint);
  return {
    aim,
    mountHeightM: mount?.mountHeightM ?? DEFAULT_SPEAKER_HEIGHT_M[aim],
    tiltDeg: mount?.tiltDeg ?? 0,
    gainDb: mount?.gainDb ?? 0,
    delayMs: mount?.delayMs ?? 0,
    invert: mount?.invert ?? false,
    muted: mount?.muted ?? false,
    ...(mount?.lowPassHz ? { lowPassHz: mount.lowPassHz } : {}),
    ...(mount?.highPassHz ? { highPassHz: mount.highPassHz } : {}),
  };
}

/** Limits of what can be typed: no room is 30 m high, no loudspeaker points past straight
 *  up or down. */
export const SPEAKER_MOUNT_LIMITS = {
  heightM: { min: 0, max: 30 },
  tiltDeg: { min: -90, max: 90 },
  gainDb: { min: -60, max: 20 },
  delayMs: { min: 0, max: 1000 },
  crossoverHz: { min: 20, max: 20000 },
} as const;

const clamp = (v: number, range: { min: number; max: number }) => Math.min(range.max, Math.max(range.min, v));

/**
 * A symbol's mounting with some fields changed. A field given as undefined goes back to
 * the model's default; when nothing is left the symbol carries no mounting at all, so a
 * plan nobody has touched stays as small as it was.
 */
export function speakerMountWith(
  current: FloorplanSpeakerMount | undefined,
  patch: Partial<FloorplanSpeakerMount>,
): FloorplanSpeakerMount | undefined {
  const next: FloorplanSpeakerMount = { ...(current ?? {}), ...patch };
  if (next.mountHeightM !== undefined) next.mountHeightM = clamp(next.mountHeightM, SPEAKER_MOUNT_LIMITS.heightM);
  if (next.tiltDeg !== undefined) next.tiltDeg = clamp(next.tiltDeg, SPEAKER_MOUNT_LIMITS.tiltDeg);
  if (next.gainDb !== undefined) next.gainDb = clamp(next.gainDb, SPEAKER_MOUNT_LIMITS.gainDb);
  if (next.delayMs !== undefined) next.delayMs = clamp(next.delayMs, SPEAKER_MOUNT_LIMITS.delayMs);
  if (next.lowPassHz !== undefined) next.lowPassHz = clamp(next.lowPassHz, SPEAKER_MOUNT_LIMITS.crossoverHz);
  if (next.highPassHz !== undefined) next.highPassHz = clamp(next.highPassHz, SPEAKER_MOUNT_LIMITS.crossoverHz);
  // No trim, no delay, normal polarity is what a loudspeaker has anyway: not worth storing.
  if (next.gainDb === 0) delete next.gainDb;
  if (next.delayMs === 0) delete next.delayMs;
  if (next.invert === false) delete next.invert;
  if (next.muted === false) delete next.muted;
  for (const key of Object.keys(next) as (keyof FloorplanSpeakerMount)[]) {
    if (next[key] === undefined) delete next[key];
  }
  return Object.keys(next).length ? next : undefined;
}

/** What several loudspeakers have in common, field by field — what a form for all of them
 *  shows. Undefined where they differ. */
export function sharedMount(mounts: readonly EffectiveSpeakerMount[]): Partial<EffectiveSpeakerMount> {
  const same = <K extends keyof EffectiveSpeakerMount>(key: K): EffectiveSpeakerMount[K] | undefined =>
    mounts.length > 0 && mounts.every((m) => m[key] === mounts[0][key]) ? mounts[0][key] : undefined;
  return {
    aim: same("aim"),
    mountHeightM: same("mountHeightM"),
    tiltDeg: same("tiltDeg"),
    gainDb: same("gainDb"),
    delayMs: same("delayMs"),
    invert: same("invert"),
    muted: same("muted"),
    lowPassHz: same("lowPassHz"),
    highPassHz: same("highPassHz"),
  };
}

/** How a power figure was arrived at. "assumed" is shown as a warning. */
export type SpeakerDriveBasis = "tap" | "rated" | "assumed";

/**
 * The power a loudspeaker is run at, for the level map.
 *
 * On a 70 / 100 V line it is the tap: the line's, or the model's highest. On a
 * low-impedance line the plan does not know the amplifier's level, so it is the model's
 * continuous rating — the loudest it can sensibly be run. A loudspeaker that is on no
 * line yet counts as on a 100 V line if it has taps: that is how these are installed here.
 *
 * With no figure at all it is 1 W, which makes the map read as sensitivity minus distance.
 */
export function speakerDrive(
  spec: SpeakerLoadSpec | undefined,
  line: FloorplanLine | undefined,
): { powerW: number; basis: SpeakerDriveBasis } {
  const hiZ = line?.mode === "70v" || line?.mode === "100v" || (!line?.mode && defaultTapW(spec) !== undefined);
  if (hiZ) {
    const tap = pickTapW(spec, line?.tapW);
    if (tap !== undefined && tap > 0) return { powerW: tap, basis: "tap" };
  }
  if (spec?.rmsPowerW !== undefined && spec.rmsPowerW > 0) return { powerW: spec.rmsPowerW, basis: "rated" };
  return { powerW: 1, basis: "assumed" };
}

/** The data's rated input has to be this many times what the driver itself could take
 *  before it counts as a line input: a CENA506 is rated at 100 V where 10 W into 8 Ω would
 *  be 9 V; a touring box rated at 120 V is rated there because it takes 1800 W. */
const LINE_INPUT_FACTOR = 2.2;

/**
 * Some makers' data describe a 100 V loudspeaker at its 100 V terminals: the sensitivity is
 * for 2.83 V on the line, where the transformer leaves the driver a fraction of a watt, and
 * the rated input is the line voltage. Such data is recognised by that rated input — about
 * 70 or 100 V, far above anything the driver's own rating allows — and the loudspeaker is
 * then driven with the line voltage it would see for its power, not with the voltage that
 * power means at the driver. Without this a 6 W ceiling speaker reads some 20 dB too quiet.
 *
 * `powerW` is what the loudspeaker takes at `volts`: its highest tap, or, for a
 * low-impedance sibling that shares the data, its continuous rating.
 */
export function lineInputOf(
  acoustics: SpeakerAcousticSpec,
  load: SpeakerLoadSpec | undefined,
): { volts: 70 | 100; powerW: number } | undefined {
  const ratedV = maxVoltageV(acoustics);
  if (ratedV === undefined || ratedV < 60 || ratedV > 120) return undefined;
  const ownW = load?.rmsPowerW;
  if (!(ownW !== undefined && ownW > 0)) return undefined;
  if (ratedV < LINE_INPUT_FACTOR * speakerVoltageV({ powerW: ownW, impedanceOhm: load?.impedanceOhm })) return undefined;
  return { volts: ratedV >= 85 ? 100 : 70, powerW: defaultTapW(load) ?? ownW };
}

export interface CollectedSpeakers {
  speakers: SpeakerPlacement[];
  /** Symbols of loudspeakers that have no acoustic data and so are missing from the map. */
  withoutData: string[];
  /** Symbols of loudspeakers drawn at an assumed 1 W. */
  assumedPower: string[];
  /** Symbols of loudspeakers driven above their continuous rating — a tap the model does
   *  not have, set by hand. The map then shows a level the loudspeaker cannot hold. */
  overRated: string[];
  /** Symbols of loudspeakers whose pattern is built from datasheet figures, not measured. */
  fromDatasheet: string[];
  /** Symbols of loudspeakers switched off in the simulation. */
  muted: string[];
}

/**
 * Every loudspeaker on a plan, as the level map needs it. Symbols on a hidden layer are
 * left out, like access points on the Wi-Fi map: what is switched off does not sound.
 */
export function collectSpeakers(
  page: {
    symbols: FloorplanPage["symbols"];
    groups: readonly { id: string; hidden?: boolean }[];
    lines?: readonly FloorplanLine[];
    splMap?: Pick<FloorplanSplMap, "atMax">;
    /** With the walls and the scale, a loudspeaker drawn on a wall sounds from in front of it. */
    walls?: readonly FloorplanWall[];
    scaleDenominator?: number;
  },
  resolve: SpeakerResolver,
): CollectedSpeakers {
  const metresPerMm = page.scaleDenominator ? page.scaleDenominator / 1000 : 0;
  const out: CollectedSpeakers = { speakers: [], withoutData: [], assumedPower: [], overRated: [], fromDatasheet: [], muted: [] };
  for (const symbol of page.symbols) {
    if (page.groups.find((g) => g.id === symbol.groupId)?.hidden) continue;
    const device = resolve(symbol.deviceNodeId ?? "", symbol);
    if (!device?.isSpeaker) continue;
    // Switched off: not in the map, and nothing to warn about either.
    if (symbol.speaker?.muted) {
      out.muted.push(symbol.id);
      continue;
    }
    if (!device.acoustics) {
      out.withoutData.push(symbol.id);
      continue;
    }
    const lineNo = (symbol.lineNo ?? "").trim();
    const stored = lineNo ? page.lines?.find((l) => l.lineNo === lineNo) : undefined;
    const line = stored && resolve.resolveLine ? resolve.resolveLine(stored) : stored;
    const drive = speakerDrive(device.load, line);
    if (drive.basis === "assumed") out.assumedPower.push(symbol.id);
    if (device.load?.rmsPowerW !== undefined && device.load.rmsPowerW > 0 && drive.powerW > device.load.rmsPowerW + 1e-9) out.overRated.push(symbol.id);
    if (device.acoustics.source === "datasheet") out.fromDatasheet.push(symbol.id);
    const mount = effectiveSpeakerMount(symbol.speaker, device.planSymbol, device.acoustics.mountAim);
    // "At maximum" replaces the tap by what the data says the loudspeaker can take; a
    // model whose data carries no maximum stays at its tap or rating.
    // Data stated at the 100 V terminals wants the line voltage for this power.
    const lineInput = lineInputOf(device.acoustics, device.load);
    const tapV = lineInput
      ? lineInput.volts * Math.sqrt(drive.powerW / lineInput.powerW)
      : speakerVoltageV({ powerW: drive.powerW, impedanceOhm: device.load?.impedanceOhm });
    const voltageV = (page.splMap?.atMax ? maxVoltageV(device.acoustics) : undefined) ?? tapV;
    const rotationDeg = symbol.rotationDeg ?? 0;
    const soundsAt = offTheWallMm({ positionMm: symbol.positionMm, aim: mount.aim, rotationDeg, acoustics: device.acoustics }, page.walls, metresPerMm);
    out.speakers.push({
      id: symbol.id,
      positionMm: { ...soundsAt },
      ...(soundsAt !== symbol.positionMm ? { symbolMm: { ...symbol.positionMm } } : {}),
      mountHeightM: mount.mountHeightM,
      aim: mount.aim,
      rotationDeg,
      tiltDeg: mount.tiltDeg,
      voltageV: voltageV * 10 ** (mount.gainDb / 20),
      ...(mount.delayMs > 0 ? { delayMs: mount.delayMs } : {}),
      ...(mount.invert ? { invert: true } : {}),
      acoustics: withCrossover(device.acoustics, mount.lowPassHz, mount.highPassHz),
    });
  }
  return out;
}

/** How a plan's map adds its loudspeakers and what its room does, as the level functions
 *  take it. */
export function splModel(
  cfg: Pick<FloorplanSplMap, "coherent" | "narrow" | "reflectWalls" | "reflectFloor" | "reflectCeiling" | "modes" | "room" | "air">,
  areas?: readonly FloorplanListeningArea[],
  ceilingM?: number,
): SplModel {
  const slopes = (areas ?? [])
    .filter((a) => a.slope && a.pointsMm.length >= 3 && (a.slope.fromM !== 0 || a.slope.toM !== 0))
    .map((a) => ({ pointsMm: a.pointsMm, ...a.slope! }));
  const up = cfg.coherent && (cfg.reflectCeiling || cfg.modes) && ceilingM !== undefined && ceilingM > 0;
  return {
    ...(cfg.air && (cfg.air.celsius !== 20 || cfg.air.humidityPercent !== 60) ? { air: { ...cfg.air } } : {}),
    ...(slopes.length ? { slopes } : {}),
    ...(cfg.coherent ? { coherent: true, ...(cfg.narrow ? { narrow: true } : {}), ...(cfg.reflectWalls ? { reflectWalls: true } : {}), ...(cfg.reflectFloor ? { reflectFloor: true } : {}) } : {}),
    ...(up ? { ceilingM, ...(cfg.reflectCeiling ? { reflectCeiling: true } : {}) } : {}),
    // The modes ring down with the reverberation time typed for the room, switched on or
    // not; a second where nobody has typed one.
    ...(up && cfg.modes ? { modes: { rt60S: cfg.room && cfg.room.rt60S > 0 ? cfg.room.rt60S : 1 } } : {}),
    ...(cfg.room?.enabled && cfg.room.rt60S > 0 && cfg.room.volumeM3 > 0
      ? { reverb: { rt60S: cfg.room.rt60S, volumeM3: cfg.room.volumeM3 } }
      : {}),
  };
}

/** Floor to ceiling on a Simulationsplan: what has been typed for its section, or a little
 *  above the highest loudspeaker. */
export function planCeilingM(page: { simulation?: { roomHeightM?: number } }, speakers: readonly SpeakerPlacement[]): number {
  const given = page.simulation?.roomHeightM;
  return given !== undefined && given > 0 ? given : defaultSectionHeightM(speakers);
}

/** A plan's level map, as far as everything that shows it has to agree: which loudspeakers
 *  are in it, where its colour scale starts, and the rows of its colour key. */
export interface PlanSplKey {
  cfg: FloorplanSplMap;
  collected: CollectedSpeakers;
  speakers: SpeakerPlacement[];
  /** How the loudspeakers add and what the room does — to hand to every level function. */
  model: SplModel;
  topDb: number;
  /** The colour key in absolute levels; "dB(A)" when the map shows the broadband level. */
  steps: { color: string; label: string }[];
}

/**
 * The level map of a Simulationsplan (resolved, see src/simulationPlan.ts) — null on any
 * other plan, while it is switched off, or when no loudspeaker with acoustic data is on it.
 *
 * The sheet, the Planning tab, the legend and the PDF all go through here, so they show
 * the same loudspeakers on the same scale.
 */
export function planSplKey(
  page: Parameters<typeof drawingAreaMm>[0] & {
    symbols: FloorplanPage["symbols"];
    groups: readonly { id: string; hidden?: boolean }[];
    lines?: readonly FloorplanLine[];
    walls?: readonly FloorplanWall[];
    scaleDenominator: number;
    splMap?: FloorplanSplMap;
    hidePlanning?: boolean;
    simulationOf?: string;
    simulation?: { roomHeightM?: number };
    listeningAreas?: readonly FloorplanListeningArea[];
  },
  resolve: SpeakerResolver,
): PlanSplKey | null {
  // The level map lives on the Simulationsplan. A floorplan carries none, whatever a file
  // from before that decision may still have stored on it.
  if (!page.simulationOf || !page.splMap?.visible || page.hidePlanning) return null;
  const cfg = { ...DEFAULT_SPL_MAP, ...page.splMap };
  const collected = collectSpeakers(page, resolve);
  const model = splModel(cfg, page.listeningAreas, planCeilingM(page, collected.speakers));
  const topDb = splScaleTopDb(collected.speakers, drawingAreaMm(page), cfg.quantity, {
    scaleDenominator: page.scaleDenominator,
    earHeightM: cfg.earHeightM,
    walls: page.walls ?? [],
    ...model,
  });
  if (topDb === null) return null;
  const steps = splScaleRows(topDb).map((row) => ({
    color: row.color,
    label: isBroadband(cfg.quantity) ? `${row.label}(${cfg.quantity})` : row.label,
  }));
  return { cfg, collected, speakers: collected.speakers, model, topDb, steps };
}
