import { useT } from "../i18n";
import {
  isStructureVisible, structureCaption, structureGeometry,
  STRUCTURE_CAPTION_MM, STRUCTURE_COLOR, STRUCTURE_DASH_MM, STRUCTURE_EDGE_MM, STRUCTURE_LACING_MM,
  type Vec2,
} from "../floorplanStructures";
import type { FloorplanPage, FloorplanStructure, FloorplanStructureKind } from "../types";

/** Over the walls, under the symbols: what is hung or built, below the equipment on it. */
const STRUCTURE_Z = 9;

interface Props {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  interactive: boolean;
  selectedId: string | null;
  /** The run being drawn with the structure tool, plus the cursor. */
  drawing?: { pointsMm: Vec2[]; cursorMm: Vec2; kind: FloorplanStructureKind } | null;
  onSelect: (id: string) => void;
  /** Width of the invisible grab strip in local px (the renderer passes ~12 / zoom). */
  hitPx?: number;
}

export const STRUCTURE_KIND_LABELS: Record<FloorplanStructureKind, string> = {
  beam: "Beam",
  truss: "Truss",
};

/** Beams and trusses on the sheet, from the same geometry the PDF draws. */
export default function FloorplanStructureLayer({ page, mmToPx, sheetPx, interactive, selectedId, drawing, onSelect, hitPx = 10 }: Props) {
  const t = useT();
  const structures = page.structures ?? [];
  if (structures.length === 0 && !drawing) return null;

  const pts = (list: readonly Vec2[]) => list.map((p) => `${mmToPx(p.x).toFixed(2)},${mmToPx(p.y).toFixed(2)}`).join(" ");
  const edgePx = Math.max(1, mmToPx(STRUCTURE_EDGE_MM));
  const lacingPx = Math.max(0.75, mmToPx(STRUCTURE_LACING_MM));
  const dash = STRUCTURE_DASH_MM.map((d) => mmToPx(d)).join(" ");

  const draw = (s: FloorplanStructure, key: string, preview = false) => {
    if (s.pointsMm.length < 2) return null;
    const g = structureGeometry(s, page.scaleDenominator);
    const isSel = selectedId === s.id;
    const color = preview ? "#3b82f6" : STRUCTURE_COLOR;
    const caption = structureCaption(s, page.scaleDenominator, t(STRUCTURE_KIND_LABELS[s.kind]));
    return (
      <g key={key} data-structure-id={preview ? undefined : s.id} data-structure-kind={s.kind}>
        {!preview && (
          <polyline
            points={pts(s.pointsMm)}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(mmToPx(g.halfWidthMm * 2), hitPx)}
            strokeLinecap="butt"
            style={{ pointerEvents: interactive ? "stroke" : "none", cursor: interactive ? "pointer" : "default" }}
            onMouseDown={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              onSelect(s.id);
            }}
          >
            <title>{caption}</title>
          </polyline>
        )}
        {isSel && (
          <polyline
            points={pts(s.pointsMm)}
            fill="none"
            stroke="#3b82f6"
            strokeOpacity={0.25}
            strokeWidth={mmToPx(g.halfWidthMm * 2) + 6}
            strokeLinejoin="miter"
            style={{ pointerEvents: "none" }}
          />
        )}
        {g.edges.map((edge, i) => (
          <polyline
            key={i}
            points={pts(edge)}
            fill="none"
            stroke={color}
            strokeWidth={edgePx}
            strokeDasharray={g.dashed ? dash : undefined}
            strokeLinejoin="miter"
            style={{ pointerEvents: "none" }}
          />
        ))}
        {[...g.caps, ...g.lacing].map(([a, b], i) => (
          <line
            key={`l${i}`}
            x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)}
            stroke={color}
            strokeWidth={i < g.caps.length ? edgePx : lacingPx}
            strokeDasharray={g.dashed ? dash : undefined}
            style={{ pointerEvents: "none" }}
          />
        ))}
        {!preview && (
          <text
            x={mmToPx(g.caption.at.x)}
            y={mmToPx(g.caption.at.y)}
            transform={`rotate(${g.caption.angleDeg} ${mmToPx(g.caption.at.x)} ${mmToPx(g.caption.at.y)})`}
            fontSize={mmToPx(STRUCTURE_CAPTION_MM)}
            textAnchor="middle"
            dominantBaseline="text-after-edge"
            fill={color}
            style={{ pointerEvents: "none", fontFamily: "Helvetica, Arial, sans-serif" }}
            data-structure-caption
          >
            {caption}
          </text>
        )}
      </g>
    );
  };

  return (
    <svg
      className="absolute"
      width={sheetPx.w}
      height={sheetPx.h}
      style={{ left: 0, top: 0, zIndex: STRUCTURE_Z, pointerEvents: "none", overflow: "visible" }}
    >
      {structures.filter((s) => isStructureVisible(s, page.groups)).map((s) => draw(s, s.id))}
      {drawing && drawing.pointsMm.length > 0 && (
        <g style={{ pointerEvents: "none" }}>
          {draw({ id: "draft", kind: drawing.kind, pointsMm: [...drawing.pointsMm, drawing.cursorMm] }, "draft", true)}
          {drawing.pointsMm.map((p, i) => (
            <circle key={i} cx={mmToPx(p.x)} cy={mmToPx(p.y)} r={3} fill="#3b82f6" />
          ))}
        </g>
      )}
    </svg>
  );
}
