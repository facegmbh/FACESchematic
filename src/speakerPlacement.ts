/**
 * From the symbols on a loudspeaker plan to what the level computation needs: where each
 * loudspeaker hangs, which way it points and how hard it is driven
 * (SPEC-lautsprecher-pegel.md).
 */

import {
  DEFAULT_SPEAKER_HEIGHT_M,
  type FloorplanLine,
  type FloorplanPage,
  type PlanSymbolSpec,
  type SpeakerAcousticSpec,
  type SpeakerLoadSpec,
} from "./types";
import { defaultTapW, pickTapW } from "./speakerLoad";
import { speakerVoltageV, type SpeakerPlacement } from "./speakerSpl";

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
): "down" | "horizontal" {
  return planSymbol?.footprint === "height" || planSymbol?.shape === "circle" ? "down" : "horizontal";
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
  const out: CollectedSpeakers = { speakers: [], withoutData: [], assumedPower: [] };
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
    const aim = symbol.speaker?.aim ?? defaultSpeakerAim(device.planSymbol);
    out.speakers.push({
      id: symbol.id,
      positionMm: { ...symbol.positionMm },
      mountHeightM: symbol.speaker?.mountHeightM ?? DEFAULT_SPEAKER_HEIGHT_M[aim],
      aim,
      rotationDeg: symbol.rotationDeg ?? 0,
      tiltDeg: symbol.speaker?.tiltDeg ?? 0,
      voltageV: speakerVoltageV({ powerW: drive.powerW, impedanceOhm: device.load?.impedanceOhm }),
      acoustics: device.acoustics,
    });
  }
  return out;
}
