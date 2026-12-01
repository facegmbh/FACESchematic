import { useState } from "react";
import type { Vec2 } from "../floorplan";
import { useSchematicStore } from "../store";
import type { FloorplanPage } from "../types";

/** With the aim arrows, over the symbols: the line has to stay grabbable. */
const LINE_Z = 31;
const INK = "#0f172a";

interface Props {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  zoom: number;
  /** The section as it is cut now — the stored line or the default. */
  lineMm: [Vec2, Vec2];
  interactive: boolean;
}

/**
 * The section line on the top view of a Simulationsplan: where the side section is cut,
 * with its two ends named A and B as on an architect's plan.
 *
 * Only the two ends take the mouse. Dragging one sets the line; until then the plan cuts
 * along a default through its loudspeakers and stores nothing.
 */
export default function FloorplanSectionLineLayer({ page, mmToPx, sheetPx, zoom, lineMm, interactive }: Props) {
  const updateFloorplanSimulation = useSchematicStore((s) => s.updateFloorplanSimulation);
  const [drag, setDrag] = useState<{ end: 0 | 1; startClient: Vec2; start: Vec2; at: Vec2 } | null>(null);
  const scale = Math.max(zoom, 0.05);
  const pxPerMm = mmToPx(1) || 1;
  const ends: [Vec2, Vec2] = drag ? (drag.end === 0 ? [drag.at, lineMm[1]] : [lineMm[0], drag.at]) : lineMm;
  const [a, b] = ends;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // The marks at the ends point the way the section is looked at: to the left of A → B.
  const nx = (b.y - a.y) / len;
  const ny = -(b.x - a.x) / len;
  const mark = 14 / scale;
  const r = 7 / scale;

  const finish = () => {
    if (!drag) return;
    if (drag.at.x !== drag.start.x || drag.at.y !== drag.start.y) updateFloorplanSimulation(page.id, { sectionLineMm: ends });
    setDrag(null);
  };

  return (
    <svg className="absolute" data-testid="simulation-section-line"
      style={{ left: 0, top: 0, width: sheetPx.w, height: sheetPx.h, zIndex: LINE_Z, pointerEvents: "none", overflow: "visible" }}>
      <line x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)} stroke="#fff" strokeWidth={4 / scale} />
      <line x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)} stroke={INK} strokeWidth={1.6 / scale}
        strokeDasharray={`${14 / scale} ${4 / scale} ${2 / scale} ${4 / scale}`} />
      {ends.map((p, i) => {
        const x = mmToPx(p.x);
        const y = mmToPx(p.y);
        return (
          <g key={i}>
            <line x1={x} y1={y} x2={x + nx * mark} y2={y + ny * mark} stroke={INK} strokeWidth={2.4 / scale} />
            <text x={x + nx * mark * 1.9} y={y + ny * mark * 1.9} fontSize={13 / scale} fontWeight={700} textAnchor="middle" dominantBaseline="middle"
              fill={INK} stroke="#fff" strokeWidth={3 / scale} paintOrder="stroke" style={{ userSelect: "none" }}>
              {i === 0 ? "A" : "B"}
            </text>
            {interactive && (
              <circle cx={x} cy={y} r={r} fill="#fff" stroke={INK} strokeWidth={1.6 / scale}
                data-testid={`section-line-end-${i}`}
                style={{ pointerEvents: "all", cursor: "move" }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation(); e.preventDefault();
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  setDrag({ end: i as 0 | 1, startClient: { x: e.clientX, y: e.clientY }, start: p, at: p });
                }}
                onPointerMove={(e) => {
                  if (!drag) return;
                  setDrag({ ...drag, at: {
                    x: drag.start.x + (e.clientX - drag.startClient.x) / scale / pxPerMm,
                    y: drag.start.y + (e.clientY - drag.startClient.y) / scale / pxPerMm,
                  } });
                }}
                onPointerUp={finish}
                onPointerCancel={finish}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
