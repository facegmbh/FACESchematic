import { useMemo } from "react";
import {
  coverageLabelOf,
  coverageAnchorMm,
  coverageColor,
  coveragePathD,
  coverageRotationDeg,
  effectiveRangeM,
  coveragesOnScreen,
  formatCoverageSpec,
  micReachOnSheet,
  DEFAULT_COVERAGE_OPACITY,
  realMmToPaperMm,
  type Vec2,
} from "../floorplan";
import { useT } from "../i18n";
import type { FloorplanCoverage, FloorplanPage, FloorplanWall } from "../types";
import { coverageLabelOnSheet, coverageOnSheet } from "../coverageLock";

/** Above the white covers (5, or 6 while one is selected) so an area is never whited out,
 *  and below the symbols (10) so a device always stays on top of its own area. */
const COVERAGE_Z = 7;

interface Props {
  page: FloorplanPage;
  /** Paper mm → screen px at the current zoom. */
  mmToPx: (mm: number) => number;
  /** Sheet size in px, so the overlay covers exactly the paper. */
  sheetPx: { w: number; h: number };
  /** Only the select tool grabs areas; every other tool clicks straight through them. */
  interactive: boolean;
  /** Areas drawn as selected: the one picked on its own, or those of the selected devices. */
  selectedIds: ReadonlySet<string>;
  /** Devices picked in the plan list: only their areas are drawn, for the moment. */
  focusSymbolIds?: readonly string[];
  /** The area being aimed right now, drawn with its handle lit. */
  aimingId: string | null;
  /** Symbols whose areas carry no caption of their own accord: loudspeakers. The wedge
   *  starts at the symbol that has the number; a second one at its far end reads as a
   *  number without a device (reported 02.12.2026). */
  uncaptionedSymbolIds?: ReadonlySet<string>;
  /** The walls each symbol's area ends at — a detector's, a camera's (coverageWallStops). */
  wallStops?: ReadonlyMap<string, FloorplanWall[]>;
  onSelect: (id: string) => void;
  onContextMenu: (e: React.MouseEvent, id: string) => void;
  onMoveStart: (e: React.MouseEvent, coverage: FloorplanCoverage) => void;
  onAimStart: (e: React.MouseEvent, coverage: FloorplanCoverage) => void;
}

/**
 * What the cameras see and what the detectors reach, drawn under the symbols.
 *
 * One SVG over the whole sheet rather than a div per area: the shapes are wedges, rings
 * and corridors, and a filled path is the only honest way to draw a 90° sector. The
 * overlay itself never takes the pointer — only the filled paths do — so clicking bare
 * paper still deselects, and placing a symbol inside a detection area works normally.
 *
 * Areas are drawn largest first. A big room detector would otherwise sit on top of the
 * small curtain lens inside it and make the smaller one unclickable.
 */
export default function FloorplanCoverageLayer({
  page, mmToPx, sheetPx, interactive, selectedIds, focusSymbolIds, aimingId, uncaptionedSymbolIds, wallStops,
  onSelect, onContextMenu, onMoveStart, onAimStart,
}: Props) {
  const t = useT();
  const visible = useMemo(() => {
    // One switch takes them all off — for an export that is about mounting points — and a
    // focus from the plan list leaves only the picked devices' areas.
    const areas = coveragesOnScreen(page, focusSymbolIds);
    // Sort by drawn extent, biggest at the back. Ties keep their document order.
    return areas
      .map((c, i) => ({ c, i, reach: effectiveRangeM(c) }))
      .sort((a, b) => b.reach - a.reach || a.i - b.i)
      .map((e) => e.c);
  }, [page, focusSymbolIds]);

  if (visible.length === 0) return null;

  return (
    <svg
      className="absolute"
      width={sheetPx.w}
      height={sheetPx.h}
      style={{ left: 0, top: 0, zIndex: COVERAGE_Z, pointerEvents: "none", overflow: "visible" }}
    >
      {visible.map((coverage) => {
        const walls = coverage.symbolId ? wallStops?.get(coverage.symbolId) : undefined;
        const points = coverageOnSheet(coverage, page, walls);
        if (points.length < 3) return null;
        const fill = coverageColor(coverage, page.groups);
        const isSel = selectedIds.has(coverage.id);
        const isAiming = aimingId === coverage.id;
        const opacity = coverage.opacity ?? DEFAULT_COVERAGE_OPACITY;
        const outline = coverage.showOutline !== false;
        const anchor = coverageAnchorMm(coverage, page);
        const turn = coverageRotationDeg(coverage, page.symbols);
        const rPaper = realMmToPaperMm(effectiveRangeM(coverage) * 1000, page.scaleDenominator);
        const handle = handlePosMm(anchor, rPaper, turn);
        const labelAt = coverageLabelOnSheet(coverage, page, walls);
        // Read from the device, not copied at creation — see coverageLabelOf.
        const labelText = !coverage.ownLabel && coverage.symbolId && uncaptionedSymbolIds?.has(coverage.symbolId) ? "" : coverageLabelOf(coverage, page.symbols);
        const grabbable = interactive && !coverage.locked;
        // A microphone's area against its reach: the part a talker is heard in is drawn
        // full, the rest pale, with the reach as a dashed ring around the device.
        const reach = micReachOnSheet(coverage, page);
        const movable = !coverage.symbolId || Boolean(coverage.mic);

        return (
          <g key={coverage.id}>
            <path
              d={coveragePathD(points, mmToPx)}
              fill={fill}
              fillOpacity={reach ? opacity * 0.35 : opacity}
              stroke={isSel ? "#3b82f6" : outline ? fill : "none"}
              strokeOpacity={isSel ? 1 : 0.85}
              strokeWidth={isSel ? 1.5 : outline ? 1 : 0}
              strokeDasharray={isSel ? "4 3" : undefined}
              style={{
                pointerEvents: interactive ? "auto" : "none",
                cursor: grabbable ? (movable ? "move" : "pointer") : "default",
              }}
              data-coverage-id={coverage.id}
              onMouseDown={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onSelect(coverage.id);
                if (!coverage.locked) onMoveStart(e, coverage);
              }}
              onContextMenu={(e) => {
                if (!interactive) return;
                e.preventDefault();
                e.stopPropagation();
                onSelect(coverage.id);
                onContextMenu(e, coverage.id);
              }}
            >
              <title>{[labelText, formatCoverageSpec(coverage)].filter(Boolean).join(" · ")}</title>
            </path>

            {reach && reach.within.length >= 3 && (
              <path d={coveragePathD(reach.within, mmToPx)} fill={fill} fillOpacity={opacity}
                style={{ pointerEvents: "none" }} data-coverage-within={coverage.id} />
            )}
            {reach && reach.ring.length >= 3 && (
              <path d={coveragePathD(reach.ring, mmToPx)} fill="none" stroke={fill} strokeWidth={1}
                strokeDasharray="5 4" style={{ pointerEvents: "none" }} data-coverage-reach={coverage.id} />
            )}

            {/* The caption sits outside the fill, upright — a plan is read from one side. */}
            {labelText && (
              <text
                x={mmToPx(labelAt.x)}
                y={mmToPx(labelAt.y)}
                fontSize={mmToPx(page.labelSizeMm * 0.85)}
                fill="#111"
                textAnchor="middle"
                dominantBaseline="middle"
                style={{ pointerEvents: "none", fontWeight: 600 }}
              >
                {labelText}
              </text>
            )}

            {/* Aim handle at the far edge: one drag sets both direction and reach, which is
                how a detector is actually adjusted — point it, then dial in the range. */}
            {(isSel || isAiming) && grabbable && coverage.shape !== "box" && (
              <circle
                cx={mmToPx(handle.x)}
                cy={mmToPx(handle.y)}
                r={5}
                fill={isAiming ? "#3b82f6" : "#fff"}
                stroke="#3b82f6"
                strokeWidth={2}
                style={{ pointerEvents: "auto", cursor: "crosshair" }}
                data-coverage-aim={coverage.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onAimStart(e, coverage);
                }}
              >
                <title>{coverage.optics ? t("Drag to aim it — the reach follows the lens") : t("Drag to set range and direction")}</title>
              </circle>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The handle's spot: on the far edge, along the direction the area faces. */
function handlePosMm(anchor: Vec2, rPaper: number, turnDeg: number): Vec2 {
  const rad = (turnDeg * Math.PI) / 180;
  return { x: anchor.x + rPaper * Math.cos(rad), y: anchor.y + rPaper * Math.sin(rad) };
}
