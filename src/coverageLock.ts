/**
 * What a device fixes about the area it covers.
 *
 * A PIR's 90° is ground into its lens: there is no zoom and no setting, so the plan must
 * not offer one either (asked for 02.12.2026). An area on a device whose model states its
 * detection figures keeps the maker's shape, angle and corridor width. The reach stays the
 * planner's — a wall or a mounting height cuts it short — and so does everything about an
 * area that hangs on no such device.
 */

import type { DetectionSpec, DeviceData, DeviceTemplate, FloorplanCoverage, FloorplanPage, SchematicNode } from "./types";
import { getTemplateById } from "./templateApi";

type FixedFields = Pick<FloorplanCoverage, "shape" | "apertureDeg" | "widthM">;

/** The maker's figures this area is held to, or undefined when it may be shaped freely. */
export function fixedDetectionOf(
  coverage: Pick<FloorplanCoverage, "symbolId" | "mic">,
  page: Pick<FloorplanPage, "symbols">,
  nodes: readonly SchematicNode[],
  customTemplates: DeviceTemplate[] = [],
): DetectionSpec | undefined {
  if (!coverage.symbolId || coverage.mic) return undefined;
  const symbol = page.symbols.find((s) => s.id === coverage.symbolId);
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
