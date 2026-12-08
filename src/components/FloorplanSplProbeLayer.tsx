import { useMemo, useState } from "react";
import type { Vec2 } from "../floorplan";
import { getLocale } from "../i18n";
import type { PlanSplKey } from "../speakerPlacement";
import { splUnit, totalSplDb } from "../speakerSpl";
import { useSchematicStore } from "../store";
import type { FloorplanPage } from "../types";

/** Above the listening areas, under the symbols. */
const PROBE_Z = 10;
const PROBE_COLOR = "#0f172a";

interface Props {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  /** The sheet is CSS-scaled by the zoom; pointer distances have to be divided by it. */
  zoom: number;
  /** The select tool is active: points can be dragged. */
  interactive: boolean;
  /** The plan's level map; null while it is off. */
  splKey: PlanSplKey | null;
  onContextMenu?: (e: React.MouseEvent, probeId: string) => void;
}

/**
 * Measuring points on a Simulationsplan (SPEC-lautsprecher-pegel.md): a small target per
 * point with its name and the level the map shows there. Drag it to another seat; its
 * levels in every octave band are in the panel on the right.
 *
 * A drag is shown from local state and written once, when the mouse is released.
 */
export default function FloorplanSplProbeLayer({ page, mmToPx, sheetPx, zoom, interactive, splKey, onContextMenu }: Props) {
  const updateFloorplanSplProbe = useSchematicStore((s) => s.updateFloorplanSplProbe);
  const [drag, setDrag] = useState<{ id: string; startClient: Vec2; start: Vec2; at: Vec2 } | null>(null);

  const probes = page.splProbes;
  const levels = useMemo(() => {
    const out = new Map<string, number>();
    if (!splKey) return out;
    for (const probe of probes ?? []) {
      out.set(
        probe.id,
        totalSplDb(splKey.speakers, probe.positionMm, splKey.cfg.quantity, {
          scaleDenominator: page.scaleDenominator,
          earHeightM: splKey.cfg.earHeightM,
          walls: page.walls ?? [],
          ...splKey.model,
        }),
      );
    }
    return out;
  }, [splKey, probes, page.scaleDenominator, page.walls]);

  if (!probes?.length || !splKey) return null;

  const pxPerMm = mmToPx(1) || 1;
  const scale = Math.max(zoom, 0.05);
  const r = 6 / scale;
  const unit = splUnit(splKey.cfg.quantity);
  const mark = getLocale() === "de" ? "," : ".";

  return (
    <svg
      className="absolute"
      data-testid="floorplan-spl-probes"
      style={{ left: 0, top: 0, width: sheetPx.w, height: sheetPx.h, zIndex: PROBE_Z, pointerEvents: "none", overflow: "visible" }}
    >
      {probes.map((probe, i) => {
        const at = drag?.id === probe.id ? drag.at : probe.positionMm;
        const x = mmToPx(at.x);
        const y = mmToPx(at.y);
        const level = levels.get(probe.id);
        const reading = drag?.id === probe.id ? "" : level !== undefined && Number.isFinite(level) ? `${level.toFixed(1).replace(".", mark)} ${unit}` : "—";
        return (
          <g key={probe.id} data-testid={`spl-probe-${probe.id}`}>
            <circle cx={x} cy={y} r={r} fill="#ffffff" fillOpacity={0.85} stroke={PROBE_COLOR} strokeWidth={1.5 / scale} />
            <line x1={x - r * 1.6} y1={y} x2={x + r * 1.6} y2={y} stroke={PROBE_COLOR} strokeWidth={1 / scale} />
            <line x1={x} y1={y - r * 1.6} x2={x} y2={y + r * 1.6} stroke={PROBE_COLOR} strokeWidth={1 / scale} />
            <text x={x + r * 1.9} y={y - r * 0.9} fontSize={11 / scale} fill={PROBE_COLOR} stroke="#ffffff" strokeWidth={3 / scale}
              paintOrder="stroke" style={{ userSelect: "none" }}>
              {probe.name || `M${i + 1}`}{reading ? ` · ${reading}` : ""}
            </text>
            {interactive && (
              <circle
                cx={x}
                cy={y}
                r={r * 1.8}
                fill="transparent"
                data-testid={`spl-probe-handle-${probe.id}`}
                style={{ pointerEvents: "all", cursor: "move" }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.preventDefault();
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  setDrag({ id: probe.id, startClient: { x: e.clientX, y: e.clientY }, start: probe.positionMm, at: probe.positionMm });
                }}
                onPointerMove={(e) => {
                  if (!drag) return;
                  setDrag({
                    ...drag,
                    at: {
                      x: drag.start.x + (e.clientX - drag.startClient.x) / scale / pxPerMm,
                      y: drag.start.y + (e.clientY - drag.startClient.y) / scale / pxPerMm,
                    },
                  });
                }}
                onPointerUp={() => {
                  if (!drag) return;
                  if (drag.at.x !== drag.start.x || drag.at.y !== drag.start.y) updateFloorplanSplProbe(page.id, drag.id, { positionMm: drag.at });
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
                onContextMenu={(e) => {
                  if (!onContextMenu) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onContextMenu(e, probe.id);
                }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
