import { useMemo } from "react";
import { useT } from "../i18n";
import {
  beschriftungsPlatz, kabelBeschriftung, kabelPunkte, kabelZeilen, trasseBeschriftung,
  KABEL_STRICH, KABEL_STRICH_MM, TRASSE_FARBE, VERLEGUNG_LABELS,
  type KabelKontext, type Vec2,
} from "../floorplanCables";
import type { FloorplanPage, KabelVerlegung } from "../types";

/** Over walls and structures, under the symbols a cable ends on. */
const CABLE_Z = 10;
const TRASSE_BREITE_MM: Record<"kanal" | "buehne", number> = { kanal: 1.6, buehne: 3 };
export const TRASSE_LABELS: Record<"kanal" | "buehne", string> = { kanal: "Duct", buehne: "Cable tray" };

export type KabelZiel = { kind: "cable" | "trasse"; id: string };
/** What the cable tool draws: a cable, or a duct or tray for cables to run along. */
export type KabelWerkzeugArt = "kabel" | "kanal" | "buehne";

interface Props {
  page: FloorplanPage;
  ctx: KabelKontext;
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  interactive: boolean;
  selected: KabelZiel | null;
  drawing?: { pointsMm: Vec2[]; cursorMm: Vec2; art: KabelWerkzeugArt; verlegung: KabelVerlegung } | null;
  /** Where the next click of the tool lands when it caught something. */
  fangMm?: Vec2 | null;
  onSelect: (ziel: KabelZiel) => void;
  /** Pressed on a run: the renderer moves it — all of it, or one vertex. */
  onStartDrag?: (e: React.MouseEvent, ziel: KabelZiel, vertex?: number) => void;
  /** Pressed on the grip in the middle of a segment: a vertex goes in there and is dragged. */
  onInsertVertex?: (e: React.MouseEvent, ziel: KabelZiel, segment: number, atMm: Vec2) => void;
  onRemoveVertex?: (ziel: KabelZiel, vertex: number) => void;
  hitPx?: number;
  onContextMenu?: (e: React.MouseEvent, ziel: KabelZiel) => void;
}

/** A run drawn as two parallel lines: a wide stroke in the colour with a white core. */
function strichProps(verlegung: KabelVerlegung, mmToPx: (mm: number) => number) {
  const s = KABEL_STRICH[verlegung];
  return {
    dash: s.dashMm ? s.dashMm.map((d) => mmToPx(d)).join(" ") : undefined,
    doppeltPx: s.doppeltMm ? mmToPx(s.doppeltMm) : 0,
  };
}

/** Cables, ducts and trays on the sheet, from the same data the PDF draws. */
export default function FloorplanCableLayer({ page, ctx, mmToPx, sheetPx, interactive, selected, drawing, fangMm, onSelect, onStartDrag, onInsertVertex, onRemoveVertex, hitPx = 10, onContextMenu }: Props) {
  const t = useT();
  const zeilen = useMemo(() => new Map(kabelZeilen(page, ctx).map((z) => [z.id, z])), [page, ctx]);
  const cables = page.cables ?? [];
  const trassen = page.trassen ?? [];
  if (page.hideCables && !drawing) return null;
  if (cables.length === 0 && trassen.length === 0 && !drawing) return null;

  const pts = (list: readonly Vec2[]) => list.map((p) => `${mmToPx(p.x).toFixed(2)},${mmToPx(p.y).toFixed(2)}`).join(" ");
  const strokePx = Math.max(1.25, mmToPx(KABEL_STRICH_MM));
  const fontPx = mmToPx(Math.max(1.8, page.labelSizeMm * 0.6));

  const hit = (ziel: KabelZiel, punkte: readonly Vec2[], title: string, widthPx: number) => (
    <polyline
      points={pts(punkte)}
      fill="none"
      stroke="transparent"
      strokeWidth={Math.max(widthPx, hitPx)}
      style={{ pointerEvents: interactive ? "stroke" : "none", cursor: interactive ? "move" : "default" }}
      onMouseDown={(e) => {
        if (!interactive || e.button !== 0) return;
        e.stopPropagation();
        onSelect(ziel);
        onStartDrag?.(e, ziel);
      }}
      onContextMenu={(e) => {
        if (!interactive) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect(ziel);
        onContextMenu?.(e, ziel);
      }}
    >
      <title>{title}</title>
    </polyline>
  );

  const grips = (ziel: KabelZiel, punkte: readonly Vec2[]) => (
    <>
      {punkte.slice(0, -1).map((a, i) => {
        const b = punkte[i + 1];
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return (
          <circle
            key={`m${i}`}
            cx={mmToPx(m.x)} cy={mmToPx(m.y)} r={Math.max(3, hitPx * 0.28)}
            fill="#dbeafe" stroke="#3b82f6" strokeWidth={Math.max(1, hitPx * 0.08)}
            data-cable-midpoint={i}
            style={{ pointerEvents: "all", cursor: "copy" }}
            onMouseDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); onInsertVertex?.(e, ziel, i, m); }}
          >
            <title>{t("Drag to add a point")}</title>
          </circle>
        );
      })}
      {punkte.map((p, i) => (
        <circle
          key={`v${i}`}
          cx={mmToPx(p.x)} cy={mmToPx(p.y)} r={Math.max(4, hitPx * 0.4)}
          fill="#fff" stroke="#3b82f6" strokeWidth={Math.max(1.5, hitPx * 0.12)}
          data-cable-vertex={i}
          style={{ pointerEvents: "all", cursor: "crosshair" }}
          onMouseDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); onStartDrag?.(e, ziel, i); }}
          onDoubleClick={(e) => { e.stopPropagation(); if (punkte.length > 2) onRemoveVertex?.(ziel, i); }}
        >
          <title>{t("Drag to move, double-click to remove the point")}</title>
        </circle>
      ))}
    </>
  );

  const caption = (punkte: readonly Vec2[], text: string, color: string, offsetPx: number, attr: Record<string, string>) => {
    const platz = text ? beschriftungsPlatz(punkte) : null;
    if (!platz) return null;
    const x = mmToPx(platz.at.x);
    const y = mmToPx(platz.at.y);
    return (
      <text
        x={x} y={offsetPx >= 0 ? y - offsetPx : y - offsetPx + fontPx * 0.75}
        transform={`rotate(${platz.angleDeg} ${x} ${y})`}
        fontSize={fontPx}
        textAnchor="middle"
        fill={color}
        stroke="#fff" strokeWidth={fontPx * 0.22} paintOrder="stroke"
        style={{ pointerEvents: "none", fontFamily: "Helvetica, Arial, sans-serif" }}
        {...attr}
      >
        {text}
      </text>
    );
  };

  const line = (punkte: readonly Vec2[], verlegung: KabelVerlegung, color: string) => {
    const s = strichProps(verlegung, mmToPx);
    if (s.doppeltPx) {
      return (
        <>
          <polyline points={pts(punkte)} fill="none" stroke={color} strokeWidth={s.doppeltPx + 2 * strokePx * 0.6} strokeLinejoin="round" style={{ pointerEvents: "none" }} />
          <polyline points={pts(punkte)} fill="none" stroke="#fff" strokeWidth={s.doppeltPx} strokeLinejoin="round" style={{ pointerEvents: "none" }} />
        </>
      );
    }
    return <polyline points={pts(punkte)} fill="none" stroke={color} strokeWidth={strokePx} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap={verlegung === "boden" ? "round" : "butt"} style={{ pointerEvents: "none" }} />;
  };

  const trasse = (punkte: readonly Vec2[], art: "kanal" | "buehne", color: string) => {
    const w = mmToPx(TRASSE_BREITE_MM[art]);
    return (
      <>
        <polyline points={pts(punkte)} fill="none" stroke={color} strokeWidth={w + 2 * Math.max(1, strokePx * 0.6)} strokeLinejoin="miter" style={{ pointerEvents: "none" }} />
        <polyline points={pts(punkte)} fill="none" stroke={art === "buehne" ? "#e2e8f0" : "#f8fafc"} strokeWidth={w} strokeLinejoin="miter" style={{ pointerEvents: "none" }} />
      </>
    );
  };

  return (
    <svg
      className="absolute"
      width={sheetPx.w}
      height={sheetPx.h}
      style={{ left: 0, top: 0, zIndex: CABLE_Z, pointerEvents: "none", overflow: "visible" }}
      data-testid="floorplan-cable-layer"
    >
      {!page.hideCables && trassen.filter((x) => x.punkteMm.length >= 2).map((x) => {
        const ziel: KabelZiel = { kind: "trasse", id: x.id };
        const isSel = selected?.kind === "trasse" && selected.id === x.id;
        const text = trasseBeschriftung(x, page, t(TRASSE_LABELS[x.art]), t("cables"));
        return (
          <g key={x.id} data-trasse-id={x.id} data-trasse-art={x.art}>
            {hit(ziel, x.punkteMm, text, mmToPx(TRASSE_BREITE_MM[x.art]))}
            {isSel && <polyline points={pts(x.punkteMm)} fill="none" stroke="#3b82f6" strokeOpacity={0.3} strokeWidth={mmToPx(TRASSE_BREITE_MM[x.art]) + 8} style={{ pointerEvents: "none" }} />}
            {trasse(x.punkteMm, x.art, TRASSE_FARBE)}
            {/* Below the run: the cables in it are captioned above. */}
            {caption(x.punkteMm, text, TRASSE_FARBE, -(mmToPx(TRASSE_BREITE_MM[x.art]) / 2 + fontPx * 0.5), { "data-trasse-caption": "" })}
            {isSel && interactive && grips(ziel, x.punkteMm)}
          </g>
        );
      })}
      {!page.hideCables && cables.filter((c) => c.punkteMm.length >= 2).map((c) => {
        const ziel: KabelZiel = { kind: "cable", id: c.id };
        const isSel = selected?.kind === "cable" && selected.id === c.id;
        const z = zeilen.get(c.id);
        const punkte = kabelPunkte(c, page);
        const color = z?.tot ? "#dc2626" : z?.farbe ?? "#6b7280";
        const text = z ? kabelBeschriftung(z) : "";
        const title = [text, t(VERLEGUNG_LABELS[c.verlegung]), z?.bezug, z?.laenge.ohneHoehe ? t("without height") : ""].filter(Boolean).join("\n");
        return (
          <g key={c.id} data-cable-id={c.id} data-cable-verlegung={c.verlegung}>
            {hit(ziel, punkte, title, strokePx)}
            {isSel && <polyline points={pts(punkte)} fill="none" stroke="#3b82f6" strokeOpacity={0.3} strokeWidth={strokePx + 8} strokeLinejoin="round" style={{ pointerEvents: "none" }} />}
            {line(punkte, c.verlegung, color)}
            {caption(punkte, text, color, fontPx * 0.45 + strichProps(c.verlegung, mmToPx).doppeltPx / 2, { "data-cable-caption": "" })}
            {isSel && interactive && grips(ziel, punkte)}
          </g>
        );
      })}
      {drawing && drawing.pointsMm.length > 0 && (() => {
        const punkte = [...drawing.pointsMm, drawing.cursorMm];
        return (
          <g style={{ pointerEvents: "none" }} data-testid="floorplan-cable-draft">
            {drawing.art === "kabel" ? line(punkte, drawing.verlegung, "#3b82f6") : trasse(punkte, drawing.art, "#3b82f6")}
            {drawing.pointsMm.map((p, i) => <circle key={i} cx={mmToPx(p.x)} cy={mmToPx(p.y)} r={3} fill="#3b82f6" />)}
          </g>
        );
      })()}
      {fangMm && (
        <circle cx={mmToPx(fangMm.x)} cy={mmToPx(fangMm.y)} r={7} fill="none" stroke="#f59e0b" strokeWidth={2} style={{ pointerEvents: "none" }} data-testid="floorplan-cable-snap" />
      )}
    </svg>
  );
}
