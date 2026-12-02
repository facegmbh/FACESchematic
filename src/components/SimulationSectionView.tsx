import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../i18n";
import { useSchematicStore } from "../store";
import { effectiveSpeakerMount, speakerMountWith, SPEAKER_MOUNT_LIMITS } from "../speakerPlacement";
import { computeSplSection, floorRiseM, splColor } from "../speakerSpl";
import { planSection, sectionSpeakers, sectionWallCrossings, tiltFromSectionDrag, SECTION_IN_PLANE_M } from "../splSection";
import { useSplKey } from "../useSplKey";
import type { FloorplanPage } from "../types";

interface Props {
  /** The resolved Simulationsplan. */
  page: FloorplanPage;
}

const INK = "#0f172a";
/** Room left around the drawing for the scales, px. */
const PAD = { left: 56, right: 130, top: 28, bottom: 44 };
/** How long a loudspeaker's axis is drawn, metres in the room. */
const AXIS_M = 1.2;

type Drag =
  | { id: string; kind: "height"; heightM: number }
  | { id: string; kind: "tilt"; tiltDeg: number };

/**
 * The side section of a Simulationsplan (SPEC-lautsprecher-pegel.md): the level in the
 * vertical plane through the section line, with floor, ceiling, listening plane, the walls
 * the line crosses and the loudspeakers at their height.
 *
 * It is drawn to scale — a metre along the line is as long as a metre of height — because
 * the point of a section is to see angles: where an axis lands, what a tilt does.
 *
 * Aiming happens here too. Drag a loudspeaker up or down for its mounting height, drag the
 * tip of its axis for its tilt. Both are the loudspeaker's own and are written to its
 * symbol on the floorplan, once, when the mouse is released.
 */
/** The range of the level curve, top to bottom of the section: the colour key's range. */
const CURVE_RANGE_DB = 24;

export default function SimulationSectionView({ page }: Props) {
  const t = useT();
  const updateFloorplanSymbol = useSchematicStore((s) => s.updateFloorplanSymbol);
  const { key, lookup } = useSplKey(page);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 900, h: 500 });
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const speakers = useMemo(() => key?.speakers ?? [], [key]);
  const { lineMm, heightM } = useMemo(() => planSection(page, speakers), [page, speakers]);
  const earM = key?.cfg.earHeightM ?? page.splMap?.earHeightM ?? 1.2;

  const section = useMemo(() => {
    if (!key) return null;
    const metres = Math.hypot(lineMm[1].x - lineMm[0].x, lineMm[1].y - lineMm[0].y) * page.scaleDenominator / 1000;
    return computeSplSection(key.speakers, lineMm, key.cfg.quantity, {
      scaleDenominator: page.scaleDenominator,
      heightM,
      walls: page.walls ?? [],
      // About four hundred samples along the line: smooth at any length, quick at all.
      pitchM: Math.max(0.03, metres / 400),
      ...key.model,
    });
  }, [key, lineMm, heightM, page.scaleDenominator, page.walls]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !section || !key) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = section.cols;
    canvas.height = section.rows;
    const img = ctx.createImageData(section.cols, section.rows);
    for (let i = 0; i < section.db.length; i++) {
      const db = section.db[i];
      const color = Number.isFinite(db) ? splColor(db, key.topDb) : null;
      if (!color) continue;
      const n = parseInt(color.slice(1), 16);
      const o = i * 4;
      img.data[o] = (n >> 16) & 255;
      img.data[o + 1] = (n >> 8) & 255;
      img.data[o + 2] = n & 255;
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [section, key]);

  const lengthM = section?.lengthM ?? Math.hypot(lineMm[1].x - lineMm[0].x, lineMm[1].y - lineMm[0].y) * page.scaleDenominator / 1000;
  // One scale for both directions, as large as the window allows.
  const pxPerM = Math.max(4, Math.min((size.w - PAD.left - PAD.right) / Math.max(lengthM, 0.1), (size.h - PAD.top - PAD.bottom) / Math.max(heightM, 0.1)));
  const w = lengthM * pxPerM;
  const h = heightM * pxPerM;
  const x0 = PAD.left + Math.max(0, (size.w - PAD.left - PAD.right - w) / 2);
  const y0 = PAD.top;
  const X = (alongM: number) => x0 + alongM * pxPerM;
  const Y = (upM: number) => y0 + (heightM - upM) * pxPerM;

  // Where the line crosses a listening area with a rising floor, the listeners sit higher.
  const slopes = key?.model.slopes;
  const riseAt = (alongM: number) => {
    if (!slopes?.length || !(lengthM > 0)) return 0;
    const f = Math.min(1, alongM / lengthM);
    return floorRiseM(slopes, lineMm[0].x + (lineMm[1].x - lineMm[0].x) * f, lineMm[0].y + (lineMm[1].y - lineMm[0].y) * f);
  };
  let raisedFloor: string | null = null;
  if (slopes?.length && h > 0) {
    const pts: string[] = [];
    for (let i = 0; i <= 200; i++) {
      const d = (lengthM * i) / 200;
      pts.push(`${X(d).toFixed(1)},${Y(Math.min(heightM, riseAt(d) + earM)).toFixed(1)}`);
    }
    raisedFloor = pts.join(" ");
  }

  // The level along the line at listening height, as a curve over the section.
  let curve: string | null = null;
  if (section && key && h > 0) {
    const points: string[] = [];
    for (let c = 0; c < section.cols; c++) {
      const row = Math.min(section.rows - 1, Math.max(0, Math.round((heightM - earM - riseAt(c * section.pitchM)) / section.pitchM)));
      const level = section.db[row * section.cols + c];
      if (!Number.isFinite(level)) continue;
      const below = Math.min(CURVE_RANGE_DB, Math.max(0, key.topDb - level));
      points.push(`${X(Math.min(lengthM, c * section.pitchM)).toFixed(1)},${(y0 + (below / CURVE_RANGE_DB) * h).toFixed(1)}`);
    }
    if (points.length > 1) curve = points.join(" ");
  }

  const inSection = sectionSpeakers(speakers, lineMm, page.scaleDenominator);
  const walls = sectionWallCrossings(lineMm, page.walls, page.scaleDenominator);
  const tick = lengthM > 40 ? 5 : lengthM > 16 ? 2 : 1;
  const ticks: number[] = [];
  for (let d = 0; d <= lengthM + 1e-6; d += tick) ticks.push(d);
  const heights: number[] = [];
  for (let z = 0; z <= heightM + 1e-6; z += 1) heights.push(z);

  const symbolOf = (id: string | undefined) => page.symbols.find((s) => s.id === id);
  const commit = () => {
    if (!drag) return;
    const symbol = symbolOf(drag.id);
    if (symbol) {
      const patch = drag.kind === "height" ? { mountHeightM: drag.heightM } : { tiltDeg: drag.tiltDeg };
      updateFloorplanSymbol(page.id, symbol.id, { speaker: speakerMountWith(symbol.speaker, patch) });
    }
    setDrag(null);
  };
  /** Pointer position in the section, metres along and up. */
  const pointer = (e: React.PointerEvent) => {
    const box = wrapRef.current!.getBoundingClientRect();
    return { alongM: (e.clientX - box.left - x0) / pxPerM, upM: heightM - (e.clientY - box.top - y0) / pxPerM };
  };

  return (
    <div ref={wrapRef} className="relative flex-1 overflow-hidden bg-[var(--color-bg)]" data-testid="simulation-section"
      onPointerMove={(e) => {
        if (!drag) return;
        const p = pointer(e);
        const sp = inSection.find((s) => s.id === drag.id);
        const placed = speakers.find((s) => s.id === drag.id);
        if (!sp || !placed) return;
        if (drag.kind === "height") {
          const z = Math.round(Math.min(SPEAKER_MOUNT_LIMITS.heightM.max, Math.max(0, p.upM)) * 20) / 20;
          setDrag({ ...drag, heightM: z });
        } else {
          setDrag({ ...drag, tiltDeg: tiltFromSectionDrag(placed.aim, sp.axis.along, p.alongM - sp.alongM, p.upM - (drag.kind === "tilt" ? sp.heightM : 0)) });
        }
      }}
      onPointerUp={commit}
      onPointerLeave={commit}
    >
      {!key && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-[var(--color-text-muted)]">
          {t("No loudspeaker with acoustic data on this plan — nothing to cut through.")}
        </p>
      )}
      <canvas ref={canvasRef} className="absolute" data-testid="simulation-section-map"
        style={{ left: x0, top: y0, width: w, height: h, opacity: key ? 0.85 : 0, imageRendering: "auto", pointerEvents: "none" }} />
      <svg className="absolute inset-0" width={size.w} height={size.h} style={{ pointerEvents: "none" }}>
        {/* The room: floor, ceiling, the two ends. */}
        <rect x={x0} y={y0} width={w} height={h} fill="none" stroke={INK} strokeWidth={1} />
        <line x1={x0} y1={Y(0)} x2={x0 + w} y2={Y(0)} stroke={INK} strokeWidth={3} />
        {walls.map((d, i) => <line key={i} x1={X(d)} y1={Y(0)} x2={X(d)} y2={Y(heightM)} stroke="#64748b" strokeWidth={4} data-testid="section-wall" />)}
        {/* The listening plane. */}
        {raisedFloor
          ? <polyline points={raisedFloor} fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="7 5" data-testid="section-ear" />
          : <line x1={x0} y1={Y(earM)} x2={x0 + w} y2={Y(earM)} stroke={INK} strokeWidth={1.2} strokeDasharray="7 5" data-testid="section-ear" />}
        <text x={x0 + w - 4} y={Y(earM) - 5} fontSize={11} textAnchor="end" fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">
          {t("Listening height")} {earM.toFixed(2)} m
        </text>
        {/* The level along the line at listening height, on the colour key's range: the top
            of the section is the top of the scale, the floor 24 dB below. */}
        {curve && (
          <g data-testid="section-level-curve">
            <polyline points={curve} fill="none" stroke="#fff" strokeWidth={4} strokeLinejoin="round" opacity={0.85} />
            <polyline points={curve} fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
            <text x={x0 + w + 6} y={y0 + 10} fontSize={10} fill="var(--color-text-muted)">{key!.topDb} dB</text>
            <text x={x0 + w + 6} y={Y(0)} fontSize={10} fill="var(--color-text-muted)">{key!.topDb - CURVE_RANGE_DB} dB</text>
            <text x={x0 + w + 6} y={y0 + 24} fontSize={10} fill={INK}>{t("Level at listening height")}</text>
          </g>
        )}
        {/* Scales, in metres. */}
        {ticks.map((d) => (
          <g key={`t${d}`}>
            <line x1={X(d)} y1={Y(0)} x2={X(d)} y2={Y(0) + 6} stroke={INK} strokeWidth={1} />
            <text x={X(d)} y={Y(0) + 19} fontSize={11} textAnchor="middle" fill="var(--color-text-muted)">{d}</text>
          </g>
        ))}
        {heights.map((z) => (
          <g key={`h${z}`}>
            <line x1={x0 - 6} y1={Y(z)} x2={x0} y2={Y(z)} stroke={INK} strokeWidth={1} />
            <text x={x0 - 10} y={Y(z) + 4} fontSize={11} textAnchor="end" fill="var(--color-text-muted)">{z}</text>
          </g>
        ))}
        <text x={x0 + w / 2} y={Y(0) + 36} fontSize={11} textAnchor="middle" fill="var(--color-text-muted)">{t("along the section line, m")}</text>
        <text x={x0} y={y0 - 10} fontSize={12} fontWeight={700} fill={INK}>A</text>
        <text x={x0 + w} y={y0 - 10} fontSize={12} fontWeight={700} textAnchor="end" fill={INK}>B</text>
      </svg>
      {/* The loudspeakers: these take the mouse. */}
      <svg className="absolute inset-0" width={size.w} height={size.h} style={{ pointerEvents: "none" }}>
        {inSection.map((sp, i) => {
          const placed = speakers[i];
          const symbol = symbolOf(sp.id);
          const beside = Math.abs(sp.besideM) > SECTION_IN_PLANE_M;
          const dragged = drag && drag.id === sp.id ? drag : null;
          const z = dragged?.kind === "height" ? dragged.heightM : sp.heightM;
          // While the tilt is dragged the axis follows the pointer, not the stored tilt.
          let axis = sp.axis;
          if (dragged?.kind === "tilt") {
            const tilt = (dragged.tiltDeg * Math.PI) / 180;
            const side = sp.axis.along < 0 ? -1 : 1;
            axis = placed.aim === "down" ? { along: Math.sin(tilt) * side, up: -Math.cos(tilt) } : { along: Math.cos(tilt) * side, up: -Math.sin(tilt) };
          }
          const cx = X(sp.alongM);
          const cy = Y(z);
          const ex = cx + axis.along * AXIS_M * pxPerM;
          const ey = cy - axis.up * AXIS_M * pxPerM;
          const mount = symbol ? effectiveSpeakerMount(symbol.speaker, lookup(symbol.deviceNodeId ?? "", symbol)?.planSymbol, lookup(symbol.deviceNodeId ?? "", symbol)?.acoustics?.mountAim) : undefined;
          return (
            <g key={sp.id ?? i} opacity={beside ? 0.4 : 1} data-testid={`section-speaker-${sp.id ?? i}`} data-height={z.toFixed(2)} data-tilt={dragged?.kind === "tilt" ? dragged.tiltDeg : mount?.tiltDeg ?? 0}>
              <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="#fff" strokeWidth={4} strokeLinecap="round" />
              <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
              <circle cx={ex} cy={ey} r={6} fill="#fff" stroke={INK} strokeWidth={1.5} data-testid={`section-axis-${sp.id ?? i}`}
                style={{ pointerEvents: "all", cursor: "crosshair" }}
                onPointerDown={(e) => { if (!sp.id) return; e.preventDefault(); setDrag({ id: sp.id, kind: "tilt", tiltDeg: mount?.tiltDeg ?? 0 }); }}>
                <title>{t("Drag to tilt the loudspeaker")}</title>
              </circle>
              <rect x={cx - 8} y={cy - 8} width={16} height={16} rx={3} fill="#dc2626" stroke="#fff" strokeWidth={1.5} data-testid={`section-body-${sp.id ?? i}`}
                style={{ pointerEvents: "all", cursor: "ns-resize" }}
                onPointerDown={(e) => { if (!sp.id) return; e.preventDefault(); setDrag({ id: sp.id, kind: "height", heightM: sp.heightM }); }}>
                <title>{t("Drag up or down to set the mounting height")}</title>
              </rect>
              <text x={cx + 12} y={cy - 10} fontSize={11} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">
                {symbol?.label ?? ""} · {z.toFixed(2)} m{beside ? ` · ${Math.abs(sp.besideM).toFixed(1)} m ${t("beside the cut")}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
