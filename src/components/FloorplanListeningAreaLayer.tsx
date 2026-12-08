import { useState } from "react";
import type { Vec2 } from "../floorplan";
import { insertVertex, movePolygon, moveVertex, nearestEdge, removeVertex } from "../listeningAreas";
import { useSchematicStore } from "../store";
import type { FloorplanListeningArea, FloorplanPage } from "../types";

/** Over the walls, under the symbols: an area is drawn on the building, and a loudspeaker
 *  standing on its outline must still be the thing a click gets. */
const AREA_Z = 9;
const AREA_COLOR = "#0f172a";

interface Props {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  /** The sheet is CSS-scaled by the zoom; pointer distances have to be divided by it. */
  zoom: number;
  /** The select tool is active: outlines can be dragged. */
  interactive: boolean;
  onContextMenu?: (e: React.MouseEvent, areaId: string) => void;
}

type Drag =
  | { areaId: string; kind: "body"; startClient: Vec2; start: Vec2[]; points: Vec2[] }
  | { areaId: string; kind: "vertex"; index: number; startClient: Vec2; start: Vec2[]; points: Vec2[] };

/**
 * Listening areas on the sheet (SPEC-lautsprecher-pegel.md): a dashed outline per area,
 * with its name.
 *
 * Only the outline and its corners take the mouse — never the inside. An area usually
 * covers most of a room, and an inside that caught clicks would put everything in that
 * room out of reach. Drag the outline to move the area, a corner to reshape it;
 * double-click the outline for a new corner, a corner to take it out.
 *
 * A drag is shown from local state and written once, when the mouse is released: one
 * undo step per move, not one per pixel.
 */
export default function FloorplanListeningAreaLayer({ page, mmToPx, sheetPx, zoom, interactive, onContextMenu }: Props) {
  const updateFloorplanListeningArea = useSchematicStore((s) => s.updateFloorplanListeningArea);
  const [drag, setDrag] = useState<Drag | null>(null);

  const areas = page.listeningAreas ?? [];
  if (areas.length === 0 || !page.simulationOf || !page.splMap?.visible || page.hidePlanning) return null;

  const pxPerMm = mmToPx(1) || 1;
  const scale = Math.max(zoom, 0.05);
  const toMm = (clientDelta: number) => clientDelta / scale / pxPerMm;
  const pointsOf = (area: FloorplanListeningArea) => (drag && drag.areaId === area.id ? drag.points : area.pointsMm);
  const path = (pts: readonly Vec2[]) => pts.map((p) => `${mmToPx(p.x).toFixed(2)},${mmToPx(p.y).toFixed(2)}`).join(" ");
  // Handles and grab strip keep their size on screen whatever the zoom.
  const handle = 8 / scale;
  const grab = 12 / scale;

  const begin = (e: React.PointerEvent, next: Drag) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag(next);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const d = { x: toMm(e.clientX - drag.startClient.x), y: toMm(e.clientY - drag.startClient.y) };
    const points =
      drag.kind === "body"
        ? movePolygon(drag.start, d)
        : moveVertex(drag.start, drag.index, { x: drag.start[drag.index].x + d.x, y: drag.start[drag.index].y + d.y });
    setDrag({ ...drag, points });
  };
  const end = () => {
    if (!drag) return;
    const moved = drag.points.some((p, i) => p.x !== drag.start[i].x || p.y !== drag.start[i].y);
    if (moved) updateFloorplanListeningArea(page.id, drag.areaId, { pointsMm: drag.points });
    setDrag(null);
  };
  /** Where on the sheet, in paper mm, a mouse event happened. */
  const eventMm = (e: React.MouseEvent): Vec2 | null => {
    const svg = (e.currentTarget as SVGElement).ownerSVGElement;
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    return { x: (e.clientX - box.left) / scale / pxPerMm, y: (e.clientY - box.top) / scale / pxPerMm };
  };

  return (
    <svg
      className="absolute"
      data-testid="floorplan-listening-areas"
      style={{ left: 0, top: 0, width: sheetPx.w, height: sheetPx.h, zIndex: AREA_Z, pointerEvents: "none", overflow: "visible" }}
    >
      {areas.map((area) => {
        const pts = pointsOf(area);
        if (pts.length < 3) return null;
        const top = pts.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
        return (
          <g key={area.id} data-testid={`listening-area-${area.id}`}>
            <polygon points={path(pts)} fill="none" stroke="#ffffff" strokeWidth={3 / scale} strokeOpacity={0.7} />
            <polygon points={path(pts)} fill="none" stroke={AREA_COLOR} strokeWidth={1.5 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} />
            {area.name && (
              <text x={mmToPx(top.x) + 4 / scale} y={mmToPx(top.y) - 4 / scale} fontSize={11 / scale} fill={AREA_COLOR}
                stroke="#ffffff" strokeWidth={3 / scale} paintOrder="stroke" style={{ userSelect: "none" }}>
                {area.name}
              </text>
            )}
            {interactive && (
              <>
                {/* The grab strip: the outline, wide enough to catch. */}
                <polygon
                  points={path(pts)}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={grab}
                  data-testid={`listening-area-outline-${area.id}`}
                  style={{ pointerEvents: "stroke", cursor: "move" }}
                  onPointerDown={(e) => begin(e, { areaId: area.id, kind: "body", startClient: { x: e.clientX, y: e.clientY }, start: pts, points: pts })}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={end}
                  onContextMenu={(e) => {
                    if (!onContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onContextMenu(e, area.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    const at = eventMm(e);
                    const edge = at ? nearestEdge(area.pointsMm, at) : null;
                    if (edge) updateFloorplanListeningArea(page.id, area.id, { pointsMm: insertVertex(area.pointsMm, edge.index, edge.pointMm) });
                  }}
                />
                {pts.map((p, index) => (
                  <rect
                    key={index}
                    x={mmToPx(p.x) - handle / 2}
                    y={mmToPx(p.y) - handle / 2}
                    width={handle}
                    height={handle}
                    fill="#ffffff"
                    stroke={AREA_COLOR}
                    strokeWidth={1.5 / scale}
                    data-testid={`listening-area-corner-${area.id}-${index}`}
                    style={{ pointerEvents: "all", cursor: "crosshair" }}
                    onPointerDown={(e) => begin(e, { areaId: area.id, kind: "vertex", index, startClient: { x: e.clientX, y: e.clientY }, start: pts, points: pts })}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={end}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (area.pointsMm.length > 3) updateFloorplanListeningArea(page.id, area.id, { pointsMm: removeVertex(area.pointsMm, index) });
                    }}
                  />
                ))}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
