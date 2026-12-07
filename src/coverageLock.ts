/**
 * What a device fixes about the area it covers.
 *
 * A PIR's 90° is ground into its lens: there is no zoom and no setting, so the plan must
 * not offer one either (asked for 02.12.2026). An area on a device whose model states its
 * detection figures keeps the maker's shape, angle, corridor width and reach (07.12.2026).
 * A wall in the way cuts the area short on the sheet; the figure itself stays the maker's.
 * A camera with a fixed lens keeps its angle and its sensor; how far it sees for a purpose
 * (DORI) is still the planner's choice. Everything about an area that hangs on no such
 * device stays free.
 *
 * A loudspeaker is the same: a wedge drawn for a box shows where it radiates, and that is
 * its data (−6 dB at 2 kHz to the left and to the right), not an angle to pick.
 */

import type { CameraLensSpec, DetectionSpec, DeviceData, DeviceTemplate, FloorplanCoverage, FloorplanPage, FloorplanWall, SchematicNode } from "./types";
import { getTemplateById } from "./templateApi";
import { effectiveSpeakerMount, type SpeakerResolver } from "./speakerPlacement";
import { clipToWalls, halfAngleDeg } from "./speakerCoverage";
import {
  DEFAULT_COVERAGE_ASPECT_RATIO,
  coverageAnchorMm,
  coverageLabelAnchorMm,
  coveragePointsOnSheet,
  defaultCameraOptics,
  isCameraDeviceType,
  type Vec2,
} from "./floorplan";

/** What the device holds the area to. `rangeM` 0 = the reach is not the device's to fix. */
export interface FixedCoverage extends DetectionSpec {
  /** A fixed camera lens: the angle above is its field of view, the sensor is fixed too. */
  lens?: CameraLensSpec;
}

type FixedFields = Pick<FloorplanCoverage, "shape" | "apertureDeg" | "widthM"> & Partial<Pick<FloorplanCoverage, "rangeM" | "optics">>;

function templateOf(
  coverage: Pick<FloorplanCoverage, "symbolId">,
  page: Pick<FloorplanPage, "symbols">,
  nodes: readonly SchematicNode[],
  customTemplates: DeviceTemplate[],
): DeviceTemplate | undefined {
  const symbol = coverage.symbolId ? page.symbols.find((s) => s.id === coverage.symbolId) : undefined;
  const node = symbol?.deviceNodeId ? nodes.find((n) => n.id === symbol.deviceNodeId) : undefined;
  const templateId = (node?.data as DeviceData | undefined)?.templateId;
  return templateId ? getTemplateById(templateId, customTemplates) : undefined;
}

/** The maker's figures this area is held to, or undefined when it may be shaped freely. */
export function fixedDetectionOf(
  coverage: Pick<FloorplanCoverage, "symbolId" | "mic">,
  page: Pick<FloorplanPage, "symbols">,
  nodes: readonly SchematicNode[],
  customTemplates: DeviceTemplate[] = [],
  /** With it, a box loudspeaker whose data is at hand fixes its wedge too. */
  speakers?: SpeakerResolver,
): FixedCoverage | undefined {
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
  const template = templateOf(coverage, page, nodes, customTemplates);
  if (template?.detection) return template.detection;
  const lens = template?.cameraLens;
  return lens ? { shape: "sector", rangeM: 0, apertureDeg: lens.hfovDeg, lens } : undefined;
}

/** Whether the device fixes the reach typed in metres — a detector's, not a lens's. */
export function fixesRange(spec: FixedCoverage | undefined): boolean {
  return Boolean(spec && !spec.lens && spec.rangeM > 0);
}

/** Shape, angle, width, reach and sensor as the maker states them. The DORI level of a
 *  camera's area is kept: it is the purpose, not the lens. */
export function fixedCoverageFields(spec: FixedCoverage, coverage?: Pick<FloorplanCoverage, "optics">): FixedFields {
  return {
    shape: spec.shape,
    apertureDeg: spec.shape === "sector" ? spec.apertureDeg : undefined,
    widthM: spec.shape === "rect" ? spec.widthM : undefined,
    ...(fixesRange(spec) ? { rangeM: spec.rangeM } : {}),
    ...(spec.lens
      ? {
          optics: {
            megapixels: spec.lens.megapixels,
            aspectRatio: spec.lens.aspectRatio ?? DEFAULT_COVERAGE_ASPECT_RATIO,
            dori: coverage?.optics?.dori ?? defaultCameraOptics().dori,
          },
        }
      : {}),
  };
}

const near = (a: number | undefined, b: number): boolean => a !== undefined && Math.abs(a - b) <= 1e-6;

/** Whether the area still is what the maker states — a drawing from before the lock may
 *  carry an angle or a reach somebody typed. */
export function matchesDetection(coverage: FixedFields, spec: FixedCoverage): boolean {
  if (coverage.shape !== spec.shape) return false;
  if (spec.shape === "sector" && spec.apertureDeg !== undefined && !near(coverage.apertureDeg, spec.apertureDeg)) return false;
  if (spec.shape === "rect" && spec.widthM !== undefined && !near(coverage.widthM, spec.widthM)) return false;
  if (fixesRange(spec) && !near(coverage.rangeM, spec.rangeM)) return false;
  if (spec.lens) {
    const optics = coverage.optics;
    if (!optics || !near(optics.megapixels, spec.lens.megapixels)) return false;
    if (!near(optics.aspectRatio ?? DEFAULT_COVERAGE_ASPECT_RATIO, spec.lens.aspectRatio ?? DEFAULT_COVERAGE_ASPECT_RATIO)) return false;
  }
  return true;
}

const GLASS = new Set(["glass", "glass-coated"]);

/**
 * The walls each device's area ends at, by symbol. A detector sees no further than the
 * wall in front of it — not through glass either, which blocks the infrared a PIR looks
 * for. A camera looks through a window, so glass does not stop it. Every other area (an
 * access point's radio, a microphone's floor) is drawn whole, as before.
 */
export function coverageWallStops(
  page: Pick<FloorplanPage, "symbols"> & Partial<Pick<FloorplanPage, "walls">>,
  nodes: readonly SchematicNode[],
  customTemplates: DeviceTemplate[] = [],
): Map<string, FloorplanWall[]> {
  const stops = new Map<string, FloorplanWall[]>();
  const walls = (page.walls ?? []).filter((w) => !w.hidden);
  if (walls.length === 0) return stops;
  const opaque = walls.filter((w) => !GLASS.has(w.material));
  for (const symbol of page.symbols) {
    const node = symbol.deviceNodeId ? nodes.find((n) => n.id === symbol.deviceNodeId) : undefined;
    const data = node?.data as DeviceData | undefined;
    if (!data) continue;
    const template = data.templateId ? getTemplateById(data.templateId, customTemplates) : undefined;
    if (template?.detection) stops.set(symbol.id, walls);
    else if (isCameraDeviceType(data.deviceType) && opaque.length > 0) stops.set(symbol.id, opaque);
  }
  return stops;
}

/** Longest straight piece of an outline before it is cut at walls, paper mm: each point is
 *  pulled back along its own ray, so the edge between two rays must be short to follow a
 *  wall that crosses it. */
const CLIP_STEP_MM = 1.5;

function densify(points: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    out.push(a);
    const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / CLIP_STEP_MM);
    for (let k = 1; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

/** The area on the sheet as far as the room lets it reach: the outline of
 *  `coveragePointsOnSheet`, cut where a wall stands between the device and the point. */
export function coverageOnSheet(
  coverage: FloorplanCoverage,
  page: Pick<FloorplanPage, "symbols" | "scaleDenominator" | "groups" | "symbolSizeMm">,
  walls?: readonly FloorplanWall[],
): Vec2[] {
  const points = coveragePointsOnSheet(coverage, page);
  if (!walls?.length || points.length < 3 || coverage.shape === "box") return points;
  return clipToWalls(coverageAnchorMm(coverage, page), densify(points), walls, page.scaleDenominator / 1000);
}

/** Where the caption goes: past the far edge as `coverageLabelAnchorMm` puts it, or — when a
 *  wall cuts the area short — just inside that wall, so the number stays in the room the
 *  device watches instead of floating in the next one. */
export function coverageLabelOnSheet(
  coverage: FloorplanCoverage,
  page: Pick<FloorplanPage, "symbols" | "scaleDenominator" | "groups" | "symbolSizeMm">,
  walls?: readonly FloorplanWall[],
): Vec2 {
  const label = coverageLabelAnchorMm(coverage, page);
  if (!walls?.length || coverage.shape === "box") return label;
  const anchor = coverageAnchorMm(coverage, page);
  const len = Math.hypot(label.x - anchor.x, label.y - anchor.y);
  if (len <= LABEL_GAP_MM) return label;
  const d = { x: (label.x - anchor.x) / len, y: (label.y - anchor.y) / len };
  const edge = { x: anchor.x + d.x * (len - LABEL_GAP_MM), y: anchor.y + d.y * (len - LABEL_GAP_MM) };
  const cut = clipToWalls(anchor, [edge], walls, page.scaleDenominator / 1000)[0];
  if (cut.x === edge.x && cut.y === edge.y) return label;
  const back = Math.min(LABEL_INSIDE_MM, Math.hypot(cut.x - anchor.x, cut.y - anchor.y) / 2);
  return { x: cut.x - d.x * back, y: cut.y - d.y * back };
}

/** The gap `coverageLabelAnchorMm` leaves past the edge, and how far inside a wall a cut
 *  area's caption sits, paper mm. */
const LABEL_GAP_MM = 2;
const LABEL_INSIDE_MM = 3;
