/**
 * What a device fixes about the area it covers.
 *
 * A PIR's 90° is ground into its lens: there is no zoom and no setting, so the plan must
 * not offer one either (asked for 02.12.2026). An area on a device whose model states its
 * detection figures keeps the maker's shape, angle and corridor width. The reach stays the
 * planner's — a wall or a mounting height cuts it short — and so does everything about an
 * area that hangs on no such device.
 *
 * A loudspeaker is the same: a wedge drawn for a box shows where it radiates, and that is
 * its data (−6 dB at 2 kHz to the left and to the right), not an angle to pick.
 */

import type { DetectionSpec, DeviceData, DeviceTemplate, FloorplanCoverage, FloorplanPage, SchematicNode } from "./types";
import { getTemplateById } from "./templateApi";
import { effectiveSpeakerMount, type SpeakerResolver } from "./speakerPlacement";
import { halfAngleDeg } from "./speakerCoverage";

type FixedFields = Pick<FloorplanCoverage, "shape" | "apertureDeg" | "widthM">;

/** The maker's figures this area is held to, or undefined when it may be shaped freely. */
export function fixedDetectionOf(
  coverage: Pick<FloorplanCoverage, "symbolId" | "mic">,
  page: Pick<FloorplanPage, "symbols">,
  nodes: readonly SchematicNode[],
  customTemplates: DeviceTemplate[] = [],
  /** With it, a box loudspeaker whose data is at hand fixes its wedge too. */
  speakers?: SpeakerResolver,
): DetectionSpec | undefined {
  if (!coverage.symbolId || coverage.mic) return undefined;
  const symbol = page.symbols.find((s) => s.id === coverage.symbolId);
  const speaker = symbol && speakers ? speakers(symbol.deviceNodeId ?? "", symbol) : undefined;
  if (symbol && speaker?.isSpeaker && speaker.acoustics) {
    const mount = effectiveSpeakerMount(symbol.speaker, speaker.planSymbol, speaker.acoustics.mountAim);
    // What radiates at the floor has no wedge on the sheet; its area stays the planner's.
    if (mount.aim !== "horizontal") return undefined;
    const apertureDeg = Math.min(360, halfAngleDeg(speaker.acoustics, 0) + halfAngleDeg(speaker.acoustics, 180));
    return { shape: "sector", rangeM: 0, apertureDeg };
  }
  const node = symbol?.deviceNodeId ? nodes.find((n) => n.id === symbol.deviceNodeId) : undefined;
  const templateId = (node?.data as DeviceData | undefined)?.templateId;
  return templateId ? getTemplateById(templateId, customTemplates)?.detection : undefined;
}

/** Shape, angle and width as the maker states them. */
export function fixedCoverageFields(spec: DetectionSpec): FixedFields {
  return {
    shape: spec.shape,
    apertureDeg: spec.shape === "sector" ? spec.apertureDeg : undefined,
    widthM: spec.shape === "rect" ? spec.widthM : undefined,
  };
}

/** Whether the area still is what the maker states — a drawing from before the lock may
 *  carry an angle somebody typed. */
export function matchesDetection(coverage: FixedFields, spec: DetectionSpec): boolean {
  if (coverage.shape !== spec.shape) return false;
  if (spec.shape === "sector" && spec.apertureDeg !== undefined && Math.abs((coverage.apertureDeg ?? NaN) - spec.apertureDeg) > 1e-6) return false;
  if (spec.shape === "rect" && spec.widthM !== undefined && Math.abs((coverage.widthM ?? NaN) - spec.widthM) > 1e-6) return false;
  return true;
}
