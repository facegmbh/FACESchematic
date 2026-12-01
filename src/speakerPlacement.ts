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
import { DEFAULT_SPL_MAP, type FloorplanSplMap, type FloorplanWall } from "./types";
import { drawingAreaMm } from "./floorplan";
import { defaultTapW, pickTapW } from "./speakerLoad";
import { splScaleRows, splScaleTopDb, speakerVoltageV, type SpeakerPlacement } from "./speakerSpl";

/** What the plan needs to know about the device behind a symbol. */
export interface SpeakerDeviceInfo {
  isSpeaker: boolean;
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
}

/** A symbol's mounting with the model's defaults for whatever it does not say. The default
 *  height goes with the direction: turned to face the floor, a box hangs at ceiling height. */
export function effectiveSpeakerMount(
  mount: FloorplanSpeakerMount | undefined,
  planSymbol: Pick<PlanSymbolSpec, "shape" | "footprint"> | undefined,
  hint?: "down" | "horizontal",
): EffectiveSpeakerMount {
  const aim = mount?.aim ?? defaultSpeakerAim(planSymbol, hint);
  return { aim, mountHeightM: mount?.mountHeightM ?? DEFAULT_SPEAKER_HEIGHT_M[aim], tiltDeg: mount?.tiltDeg ?? 0 };
}

/** Limits of what can be typed: no room is 30 m high, no loudspeaker points past straight
 *  up or down. */
export const SPEAKER_MOUNT_LIMITS = { heightM: { min: 0, max: 30 }, tiltDeg: { min: -90, max: 90 } } as const;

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
  return { aim: same("aim"), mountHeightM: same("mountHeightM"), tiltDeg: same("tiltDeg") };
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
  },
  resolve: (deviceNodeId: string) => SpeakerDeviceInfo | undefined,
): CollectedSpeakers {
  const out: CollectedSpeakers = { speakers: [], withoutData: [], assumedPower: [], overRated: [], fromDatasheet: [] };
  for (const symbol of page.symbols) {
    if (!symbol.deviceNodeId) continue;
    if (page.groups.find((g) => g.id === symbol.groupId)?.hidden) continue;
    const device = resolve(symbol.deviceNodeId);
    if (!device?.isSpeaker) continue;
    if (!device.acoustics) {
      out.withoutData.push(symbol.id);
      continue;
    }
    const lineNo = (symbol.lineNo ?? "").trim();
    const line = lineNo ? page.lines?.find((l) => l.lineNo === lineNo) : undefined;
    const drive = speakerDrive(device.load, line);
    if (drive.basis === "assumed") out.assumedPower.push(symbol.id);
    if (device.load?.rmsPowerW !== undefined && device.load.rmsPowerW > 0 && drive.powerW > device.load.rmsPowerW + 1e-9) out.overRated.push(symbol.id);
    if (device.acoustics.source === "datasheet") out.fromDatasheet.push(symbol.id);
    const mount = effectiveSpeakerMount(symbol.speaker, device.planSymbol, device.acoustics.mountAim);
    out.speakers.push({
      id: symbol.id,
      positionMm: { ...symbol.positionMm },
      mountHeightM: mount.mountHeightM,
      aim: mount.aim,
      rotationDeg: symbol.rotationDeg ?? 0,
      tiltDeg: mount.tiltDeg,
      voltageV: speakerVoltageV({ powerW: drive.powerW, impedanceOhm: device.load?.impedanceOhm }),
      acoustics: device.acoustics,
    });
  }
  return out;
}

/** A plan's level map, as far as everything that shows it has to agree: which loudspeakers
 *  are in it, where its colour scale starts, and the rows of its colour key. */
export interface PlanSplKey {
  cfg: FloorplanSplMap;
  collected: CollectedSpeakers;
  speakers: SpeakerPlacement[];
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
  },
  resolve: (deviceNodeId: string) => SpeakerDeviceInfo | undefined,
): PlanSplKey | null {
  // The level map lives on the Simulationsplan. A floorplan carries none, whatever a file
  // from before that decision may still have stored on it.
  if (!page.simulationOf || !page.splMap?.visible || page.hidePlanning) return null;
  const cfg = { ...DEFAULT_SPL_MAP, ...page.splMap };
  const collected = collectSpeakers(page, resolve);
  const topDb = splScaleTopDb(collected.speakers, drawingAreaMm(page), cfg.quantity, {
    scaleDenominator: page.scaleDenominator,
    earHeightM: cfg.earHeightM,
    walls: page.walls ?? [],
  });
  if (topDb === null) return null;
  const steps = splScaleRows(topDb).map((row) => ({
    color: row.color,
    label: cfg.quantity === "A" ? `${row.label}(A)` : row.label,
  }));
  return { cfg, collected, speakers: collected.speakers, topDb, steps };
}
