import { useEffect, useMemo, useRef } from "react";
import { computeSplGrid, splColor, type SpeakerPlacement } from "../speakerSpl";
import { drawingAreaMm } from "../floorplan";
import { DEFAULT_SPL_MAP, type FloorplanPage } from "../types";
import { planCeilingM, splModel } from "../speakerPlacement";

/** With the Wi-Fi heatmap, under the walls and the symbols: the map is the ground the
 *  plan sits on, not something laid over the equipment. */
const SPL_Z = 6;

interface Props {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  speakers: readonly SpeakerPlacement[];
  /** Where the plan's colour scale starts (speakerPlacement.planSplKey) — the plan's, not
   *  this picture's: the colour key beside it and in the legend must show the same steps. */
  topDb: number | null;
  /** A loudspeaker is being dragged: the map waits (useSplHold) and is drawn paler. */
  coarse?: boolean;
}

/**
 * The loudspeaker level map (SPEC-lautsprecher-pegel.md): direct sound on the listening
 * plane, from every loudspeaker on the plan that has acoustic data.
 *
 * A canvas, for the reason the Wi-Fi heatmap is one: tens of thousands of samples are a
 * picture, not a document. One pixel per sample, stretched smoothly by the browser.
 *
 * Recomputed whenever a loudspeaker moves, a wall changes or a setting is switched. A map
 * that lags the plan invites a decision on a picture that is no longer true.
 */
export default function FloorplanSplLayer({ page, mmToPx, speakers, topDb: top, coarse }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // An execution plan carries no level map: it is planning, not something that gets built.
  const cfg = { ...DEFAULT_SPL_MAP, ...(page.splMap ?? {}), ...(page.hidePlanning ? { visible: false } : {}) };

  // Inside the sheet margins — the map has no business over the border or the title block.
  // By value as well: the page object is new with every mouse move of a drag.
  const areaKey = JSON.stringify(drawingAreaMm(page));
  const area = useMemo(() => JSON.parse(areaKey) as ReturnType<typeof drawingAreaMm>, [areaKey]);

  // By value: the settings object is new on every render, the model only changes when a
  // switch does.
  const modelKey = JSON.stringify(splModel(cfg, page.listeningAreas, planCeilingM(page, speakers)));

  const grid = useMemo(() => {
    if (!cfg.visible || speakers.length === 0) return null;
    return computeSplGrid(speakers, area, cfg.quantity, {
      scaleDenominator: page.scaleDenominator,
      earHeightM: cfg.earHeightM,
      walls: page.walls ?? [],
      pitchMm: cfg.gridMm,
      ...(JSON.parse(modelKey) as ReturnType<typeof splModel>),
    });
  }, [cfg.visible, cfg.quantity, cfg.earHeightM, cfg.gridMm, modelKey, speakers, area, page.scaleDenominator, page.walls]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!grid || top === null) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    canvas.width = grid.cols;
    canvas.height = grid.rows;
    const img = ctx.createImageData(grid.cols, grid.rows);
    const rgb = new Map<string, [number, number, number]>();
    for (let i = 0; i < grid.db.length; i++) {
      const db = grid.db[i];
      const o = i * 4;
      if (!Number.isFinite(db)) {
        img.data[o + 3] = 0; // behind a wall from every loudspeaker
        continue;
      }
      const color = splColor(db, top);
      if (!color) {
        img.data[o + 3] = 0; // too far below the loudspeakers' level to count as served
        continue;
      }
      let c = rgb.get(color);
      if (!c) {
        c = hexToRgb(color);
        rgb.set(color, c);
      }
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [grid, top]);

  if (!cfg.visible || !grid) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="floorplan-spl-map"
      data-spl-top={top ?? ""}
      className="absolute"
      style={{
        left: mmToPx(grid.originMm.x),
        top: mmToPx(grid.originMm.y),
        width: mmToPx((grid.cols - 1) * grid.pitchMm),
        height: mmToPx((grid.rows - 1) * grid.pitchMm),
        // Paler while a loudspeaker is being dragged: the picture is the one from before.
        opacity: coarse ? cfg.opacity * 0.5 : cfg.opacity,
        zIndex: SPL_Z,
        pointerEvents: "none",
        imageRendering: "auto",
      }}
    />
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
