import { coverageWallStops } from "../coverageLock";
import { drehe, eigenesZeichen, zeichenIdVon, zeichenPatches, zeichenVon, zielEbene } from "../planZeichen";
import SymbolLibraryPicker from "./SymbolLibraryPicker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { micCoverageSpecFor } from "../micCoverageData";
import { useSchematicStore, loadSpecLookup, beginGesture, endGesture } from "../store";
import { resolveDeviceLabel } from "../displayName";
import { buildLegendLineRows, computeLineLoads, legendShowsLines } from "../speakerLines";
import {
  buildLegendRows,
  legendRowKey,
  clampToSheet,
  nudgeForKey,
  rotateStepOf,
  turnForKey,
  turnedBy,
  drawingAreaMm,
  DIMENSION_COLOR,
  DIMENSION_LINE_MM,
  DIMENSION_TEXT_MM,
  dimensionLayout,
  formatMetres,
  formatScale,
  layoutDrawingBlock,
  layoutNote,
  legendHeightMm,
  legendRowImage,
  legendDescriptionFor,
  companyProfileLines,
  legendShowsCompany,
  hasCompanyProfile,
  planSymbolFor,
  LEGEND_COMPANY_GAP_MM,
  LEGEND_COMPANY_LINE_MM,
  LEGEND_COMPANY_LOGO_MM,
  measureRealDistanceMm,
  snapMeasurePoint,
  type MeasureSnap,
  rectFromDrag,
  symbolsInRect,
  MASK_MIN_SIZE_MM,
  coverageAnchorMm,
  coverageRotationDeg,
  micCoverageFor,
  detectionCoverageFor,
  lensCoverageFor,
  rotateVec,
  defaultCoverage,
  paperMmToRealMm,
  COVERAGE_MAX_RANGE_M,
  COVERAGE_MIN_RANGE_M,
  sheetSizeMm,
  isGroupVisible,
  legendNotesTitleOf,
  legendTitleOf,
  symbolLabelAnchor,
  LEGEND_NOTES_GAP_MM,
  LEGEND_NOTES_TITLE_MM,
  LEGEND_NOTE_LINE_MM,
  LEGEND_NOTE_WRAP_MM,
  LEGEND_LABEL_FONT_MM,
  LEGEND_SMALL_FONT_MM,
  LEGEND_LABEL_LINE_MM,
  LEGEND_SMALL_LINE_MM,
  legendRowLayout,
  legendNoteLines,
  LEGEND_LINES_GAP_MM,
  LEGEND_LINES_TITLE_MM,
  LEGEND_RSSI_GAP_MM,
  LEGEND_RSSI_TITLE_MM,
  LEGEND_RSSI_ROW_MM,
  LEGEND_RSSI_SWATCH_SHARE,
  legendColorKeys,
  symbolFootprintMm,
  symbolViewStroke,
  legendKeyRows,
  LEGEND_LINE_ROW_MM,
  LEGEND_LINE_COLS,
  DEFAULT_LEGEND_LINES_TITLE,
  LEGEND_PAD_MM,
  LEGEND_ROW_WITH_IMAGE_MM,
  formatTurnDeg,
  numberingForDevice,
  normalizeTurnDeg,
  straightenTurnDeg,
  type Vec2,
} from "../floorplan";
import { TITLE_BLOCK_HEIGHT_IN } from "../printConfig";
import { type TrackpadGesture, createTrackpadGesture, nextWheelViewport } from "../wheelViewport";
import TitleBlockSVG from "./TitleBlockSVG";
import FloorplanSymbolSvg from "./FloorplanSymbolSvg";
import FloorplanSymbolContextMenu from "./FloorplanSymbolContextMenu";
import FloorplanMaskContextMenu from "./FloorplanMaskContextMenu";
import FloorplanCoverageLayer from "./FloorplanCoverageLayer";
import FloorplanProjectionLayer from "./FloorplanProjectionLayer";
import { DISPLAY_BAR_MIN_DEPTH_MM, DISPLAY_DEPTH_M, SECTION_BOX_MIN_WIDTH_MM, displayOnSymbol, pictureSize, projectionGeometry, symbolRotationFacing } from "../projection";
import { resizeAudienceFromCorner } from "../projectionViewing";
import { useFloorplanPanelTab } from "../floorplanPanelTab";
import FloorplanCoverageContextMenu from "./FloorplanCoverageContextMenu";
import FloorplanObjectContextMenu, { type FloorplanMenuTarget } from "./FloorplanObjectContextMenu";
import { copyOnFloorplan, duplicateOnFloorplan, pasteOnFloorplan, type FloorplanObjectRef } from "../floorplanClipboard";
import FloorplanWallLayer from "./FloorplanWallLayer";
import FloorplanStructureLayer, { STRUCTURE_KIND_LABELS } from "./FloorplanStructureLayer";
import FloorplanCableLayer, { TRASSE_LABELS, type KabelWerkzeugArt, type KabelZiel } from "./FloorplanCableLayer";
import { SteigepunktLayer } from "./FloorplanSteigepunkte";
import { RaumLayer } from "./FloorplanRaeume";
import { kabelLegendeZeilen, KABEL_STRICH, KABEL_STRICH_MM, LEGEND_KABEL_ROW_MM } from "../floorplanCables";
import { bezugVorschlaege, kabelFang, kabelPunkte, naechsterPunktAufLinie, symbolEnde, KABEL_TOLERANZ_MM, VERLEGUNG_LABELS } from "../floorplanCables";
import { useKabelKontext } from "../floorplanCableContext";
import { raumAusWaenden } from "../raeume";
import { FLOORPLAN_SYMBOL_MIME } from "./FloorplanSymbolPalette";
import { KABEL_VERLEGUNGEN, type FloorplanCable, type KabelVerlegung } from "../types";
import { buildLegendStructureRows, legendStructureDetail, legendStructureSwatch, LEGEND_STRUCTURE_DASH_MM, LEGEND_STRUCTURE_ROW_MM } from "../floorplanStructures";
import FloorplanHeatmapLayer from "./FloorplanHeatmapLayer";
import FloorplanSplLayer from "./FloorplanSplLayer";
import FloorplanListeningAreaLayer from "./FloorplanListeningAreaLayer";
import FloorplanSplProbeLayer from "./FloorplanSplProbeLayer";
import FloorplanSpeakerAimLayer from "./FloorplanSpeakerAimLayer";
import FloorplanSectionLineLayer from "./FloorplanSectionLineLayer";
import { planSection } from "../splSection";
import FloorplanDrawingBlockView from "./FloorplanDrawingBlockView";
import { FLOORPLAN_DEVICE_MIME, FLOORPLAN_TEMPLATE_MIME } from "./FloorplanSidebar";
import type { DeviceData, FloorplanCoverage, FloorplanNote, FloorplanPage, FloorplanStructureKind, FloorplanSymbol, FloorplanSymbolGroup } from "../types";
import { DEFAULT_HEATMAP, DEFAULT_TRUSS_TYPE, DEFAULT_WALL_MATERIAL, DEFAULT_WALL_THICKNESS_MM } from "../types";
import { collectAccessPoints } from "../wifiCoverage";
import { useSplHold, useSplKey } from "../useSplKey";
import { collectSpeakers } from "../speakerPlacement";
import type { SpeakerPlacement } from "../speakerSpl";
import type { WallCandidateSet } from "../pdfWalls";
import { getTemplateById } from "../templateApi";
import type { FloorplanTool } from "./FloorplanPage";
import { useT } from "../i18n";
import { OHNE_STROMKREIS_FARBE, STROMKREIS_SCHILD_FAKTOR, stromkreisFarben, stromkreisIndex, stromkreisKey } from "../verteiler/verbraucher";
import { CAT_MAX_M, dosenSchild, panelReihe } from "../catVerkabelung";
import { useDatenLaengen } from "../catContext";

const IN_TO_MM = 25.4;
const SCREEN_PPI = 96;
/** Symbol positions snap to this grid on paper; hold Alt for free placement. */
const SNAP_MM = 0.5;
/** How close, in screen pixels, the measuring tool has to come to something to catch it. */
const MEASURE_SNAP_PX = 10;

interface Props {
  page: FloorplanPage;
  tool: FloorplanTool;
  onToolChange: (tool: FloorplanTool) => void;
  activeGroupId: string | null;
  onActiveGroupChange: (groupId: string) => void;
  /** Amplifier line new symbols are numbered on; empty = none. */
  activeLine: string;
  /** What is selected on the sheet. Owned by FloorplanPage so the options panel on the
   *  right can show and edit whatever the click landed on. */
  selection: Selection;
  onSelectionChange: (selection: Selection) => void;
  /** Walls read out of the PDF, offered on the sheet for picking. */
  wallCandidates?: WallCandidateSet | null;
  onWallCandidatesChange?: (set: WallCandidateSet | null) => void;
  /** Devices picked in the plan list whose coverage areas alone are drawn, for the moment. */
  coverageFocus?: readonly string[];
}

export type Selection =
  | { kind: "none" }
  | { kind: "symbols"; ids: string[] }
  | { kind: "underlay" }
  | { kind: "legend" }
  | { kind: "drawing" }
  | { kind: "note"; id: string }
  | { kind: "mask"; id: string }
  | { kind: "coverage"; id: string }
  | { kind: "wall"; id: string }
  | { kind: "structure"; id: string }
  | { kind: "cable"; id: string }
  | { kind: "trasse"; id: string }
  | { kind: "steigepunkt"; id: string }
  | { kind: "room"; id: string }
  | { kind: "dimension"; id: string };

/** What on the sheet a selection is, for duplicating and copying. */
function refOfSelection(sel: Selection): FloorplanObjectRef | null {
  switch (sel.kind) {
    case "symbols": return sel.ids.length > 0 ? sel : null;
    case "structure": case "wall": case "note": case "dimension": case "mask": return sel;
    default: return null;
  }
}

/** The selection for something just made. Listening areas and measuring points have none. */
function selectionOfRef(ref: FloorplanObjectRef | { kind: "legend" | "drawing" | "underlay" }): Selection {
  switch (ref.kind) {
    case "listening-area": case "probe": return { kind: "none" };
    default: return ref;
  }
}

/** One empty list for every render, so the level map's memo does not see a new one. */
const NO_SPEAKERS: readonly SpeakerPlacement[] = [];

type DragState =
  | { kind: "symbols"; startClient: Vec2; starts: Record<string, Vec2> }
  | { kind: "underlay"; startClient: Vec2; start: Vec2 }
  | { kind: "underlay-resize"; startClient: Vec2; startSize: { w: number; h: number } }
  | { kind: "legend"; startClient: Vec2; start: Vec2 }
  | { kind: "legend-resize"; startClient: Vec2; startWidth: number }
  | { kind: "drawing"; startClient: Vec2; start: Vec2 }
  | { kind: "drawing-resize"; startClient: Vec2; startWidth: number }
  | { kind: "note"; noteId: string; startClient: Vec2; start: Vec2 }
  | { kind: "note-resize"; noteId: string; startClient: Vec2; startWidth: number }
  | { kind: "legend-height"; startClient: Vec2; startHeight: number }
  | { kind: "drawing-height"; startClient: Vec2; startHeight: number }
  | { kind: "mask-draw"; start: Vec2; current: Vec2 }
  /** Moving a beam or truss — the whole run, or one vertex of it. */
  | { kind: "structure"; structureId: string; vertex?: number; startClient: Vec2; startPoints: Vec2[] }
  /** Moving a cable, duct or tray — the whole run, or one vertex of it. */
  | { kind: "run"; ziel: KabelZiel; vertex?: number; startClient: Vec2; startPoints: Vec2[] }
  /** A selection rectangle over the symbols; `base` is what was selected before and stays. */
  | { kind: "marquee"; start: Vec2; current: Vec2; base: string[] }
  | { kind: "mask"; maskId: string; startClient: Vec2; start: Vec2 }
  | { kind: "mask-resize"; maskId: string; startClient: Vec2; startSize: { w: number; h: number } }
  | { kind: "coverage"; coverageId: string; startClient: Vec2; start: Vec2 }
  /** Dragging an area's far edge: the pointer sets direction and reach at once. */
  | { kind: "coverage-offset"; coverageId: string; startClient: Vec2; start: Vec2 }
  | { kind: "coverage-aim"; coverageId: string }
  | { kind: "label"; symbolId: string; startClient: Vec2; start: Vec2 }
  /** Moving a projection's picture to its wall; the projector stays where it is. */
  | { kind: "projection-screen"; projectionId: string; startClient: Vec2; start: Vec2 }
  /** Turning the picture about its middle. The projector keeps its place relative to it
   *  (`distanceMm` in front, `lateralMm` to the side, paper mm) and swings round. */
  | { kind: "projection-turn"; projectionId: string; distanceMm: number; lateralMm: number }
  | { kind: "projection-section"; projectionId: string; startClient: Vec2; start: Vec2 }
  | { kind: "projection-section-resize"; projectionId: string; startClient: Vec2; startWidth: number }
  /** A projection's audience area: moved, sized from one corner, or turned about its middle. */
  | { kind: "projection-audience"; projectionId: string; startClient: Vec2; start: Vec2 }
  | { kind: "projection-audience-resize"; projectionId: string; corner: number }
  | { kind: "projection-audience-turn"; projectionId: string };

/** One symbol drawn on the sheet: the shape, an optional glyph inside, plus its number. */
function SymbolGlyph({ group, sizePx, rotationDeg, symbolSizeMm }: { group: Pick<FloorplanSymbolGroup, "shape" | "color" | "glyph" | "symbolImageSrc" | "symbolLibraryId" | "tintSymbol" | "symbolFill" | "outlineColor" | "outlineWidthMm">; sizePx: number; rotationDeg?: number; symbolSizeMm: number }) {
  return <FloorplanSymbolSvg group={group} sizePx={sizePx} rotationDeg={rotationDeg} symbolSizeMm={symbolSizeMm} />;
}

export default function FloorplanRenderer({ page, tool, onToolChange, activeGroupId, onActiveGroupChange, activeLine, selection, onSelectionChange, wallCandidates, onWallCandidatesChange, coverageFocus }: Props) {
  const t = useT();
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const allPages = useSchematicStore((s) => s.pages);
  const titleBlock = useSchematicStore((s) => s.titleBlock);
  const titleBlockLayout = useSchematicStore((s) => s.titleBlockLayout);
  const panMode = useSchematicStore((s) => s.panMode);
  const useShortNames = useSchematicStore((s) => s.useShortNames);
  const addFloorplanSymbol = useSchematicStore((s) => s.addFloorplanSymbol);
  const updateFloorplanSymbol = useSchematicStore((s) => s.updateFloorplanSymbol);
  const patchFloorplanSymbols = useSchematicStore((s) => s.patchFloorplanSymbols);
  const removeFloorplanSymbol = useSchematicStore((s) => s.removeFloorplanSymbol);
  const addFloorplanGroup = useSchematicStore((s) => s.addFloorplanGroup);
  const updateFloorplanUnderlay = useSchematicStore((s) => s.updateFloorplanUnderlay);
  const updateFloorplanLegend = useSchematicStore((s) => s.updateFloorplanLegend);
  const updateFloorplanDrawingBlock = useSchematicStore((s) => s.updateFloorplanDrawingBlock);
  const addFloorplanNote = useSchematicStore((s) => s.addFloorplanNote);
  const updateFloorplanNote = useSchematicStore((s) => s.updateFloorplanNote);
  const removeFloorplanNote = useSchematicStore((s) => s.removeFloorplanNote);
  const addFloorplanMask = useSchematicStore((s) => s.addFloorplanMask);
  const updateFloorplanMask = useSchematicStore((s) => s.updateFloorplanMask);
  const removeFloorplanMask = useSchematicStore((s) => s.removeFloorplanMask);
  const addFloorplanCoverage = useSchematicStore((s) => s.addFloorplanCoverage);
  const updateFloorplanCoverage = useSchematicStore((s) => s.updateFloorplanCoverage);
  const updateFloorplanProjection = useSchematicStore((s) => s.updateFloorplanProjection);
  const setPanelTab = useFloorplanPanelTab((s) => s.setTab);
  const showProperties = useCallback(() => setPanelTab("properties"), [setPanelTab]);
  /** False until the first step of a projection drag has been written, so the whole drag
   *  lands in the undo history as one step. */
  const projectionDragStartedRef = useRef(false);
  const removeFloorplanCoverage = useSchematicStore((s) => s.removeFloorplanCoverage);
  const addFloorplanWall = useSchematicStore((s) => s.addFloorplanWall);
  const removeFloorplanWall = useSchematicStore((s) => s.removeFloorplanWall);
  const addFloorplanStructures = useSchematicStore((s) => s.addFloorplanStructures);
  const updateFloorplanStructure = useSchematicStore((s) => s.updateFloorplanStructure);
  const removeFloorplanStructure = useSchematicStore((s) => s.removeFloorplanStructure);
  /** False until the first step of a structure drag has been written: one drag, one undo step. */
  const structureDragStartedRef = useRef(false);
  const startStructureDrag = useCallback((e: React.MouseEvent, id: string, vertex?: number) => {
    const st = (page.structures ?? []).find((s) => s.id === id);
    if (!st || st.locked) return;
    didMoveRef.current = false;
    structureDragStartedRef.current = false;
    setDragging({ kind: "structure", structureId: id, vertex, startClient: { x: e.clientX, y: e.clientY }, startPoints: st.pointsMm.map((p) => ({ ...p })) });
  }, [page.structures]);
  // ── Cables, ducts and trays (SPEC-grundriss-kabel.md) ──
  const addFloorplanCable = useSchematicStore((s) => s.addFloorplanCable);
  const updateFloorplanCable = useSchematicStore((s) => s.updateFloorplanCable);
  const removeFloorplanCable = useSchematicStore((s) => s.removeFloorplanCable);
  const addFloorplanTrasse = useSchematicStore((s) => s.addFloorplanTrasse);
  const updateFloorplanTrasse = useSchematicStore((s) => s.updateFloorplanTrasse);
  const removeFloorplanTrasse = useSchematicStore((s) => s.removeFloorplanTrasse);
  const kabelCtx = useKabelKontext();
  /** What the cable tool draws next, and how a new cable is laid. */
  const [kabelArt, setKabelArt] = useState<KabelWerkzeugArt | "steigepunkt">("kabel");
  const addSteigepunkt = useSchematicStore((s) => s.addSteigepunkt);
  const removeSteigepunkt = useSchematicStore((s) => s.removeSteigepunkt);
  const [kabelVerlegung, setKabelVerlegung] = useState<KabelVerlegung>("decke");
  /** Where the cable tool caught a symbol, an end, a duct or a cable under the pointer. */
  const [kabelFangMm, setKabelFangMm] = useState<Vec2 | null>(null);
  const runDragStartedRef = useRef(false);
  const runPoints = useCallback((ziel: KabelZiel): Vec2[] | null => {
    if (ziel.kind === "cable") {
      const c = (page.cables ?? []).find((x) => x.id === ziel.id);
      return c ? kabelPunkte(c, page).map((p) => ({ ...p })) : null;
    }
    const tr = (page.trassen ?? []).find((x) => x.id === ziel.id);
    return tr ? tr.punkteMm.map((p) => ({ ...p })) : null;
  }, [page]);
  const writeRun = useCallback((ziel: KabelZiel, punkteMm: Vec2[], extra: Partial<FloorplanCable> = {}, continuing = false) => {
    if (ziel.kind === "cable") updateFloorplanCable(page.id, ziel.id, { punkteMm, ...extra }, continuing);
    else updateFloorplanTrasse(page.id, ziel.id, { punkteMm }, continuing);
  }, [page.id, updateFloorplanCable, updateFloorplanTrasse]);
  const startRunDrag = useCallback((e: React.MouseEvent, ziel: KabelZiel, vertex?: number) => {
    const pts = runPoints(ziel);
    if (!pts) return;
    setPanning(null);
    runDragStartedRef.current = false;
    setDragging({ kind: "run", ziel, vertex, startClient: { x: e.clientX, y: e.clientY }, startPoints: pts });
  }, [runPoints]);
  /** The grip in the middle of a segment: put a vertex there and go on dragging it. */
  const insertRunVertex = useCallback((e: React.MouseEvent, ziel: KabelZiel, segment: number, atMm: Vec2) => {
    const pts = runPoints(ziel);
    if (!pts) return;
    const next = [...pts.slice(0, segment + 1), atMm, ...pts.slice(segment + 1)];
    writeRun(ziel, next);
    setPanning(null);
    runDragStartedRef.current = true;
    setDragging({ kind: "run", ziel, vertex: segment + 1, startClient: { x: e.clientX, y: e.clientY }, startPoints: next });
  }, [runPoints, writeRun]);
  const removeRunVertex = useCallback((ziel: KabelZiel, vertex: number) => {
    const pts = runPoints(ziel);
    if (!pts || pts.length <= 2) return;
    const next = pts.filter((_, i) => i !== vertex);
    const extra: Partial<FloorplanCable> = {};
    if (ziel.kind === "cable") {
      // An end vertex that goes takes the symbol it hung on with it.
      if (vertex === 0) extra.von = symbolEnde(page, next[0]);
      if (vertex === pts.length - 1) extra.nach = symbolEnde(page, next[next.length - 1]);
    }
    writeRun(ziel, next, extra);
  }, [runPoints, writeRun, page]);
  /** What the structure tool draws next: a beam or a truss, picked next to the tool. */
  const [structureKind, setStructureKind] = useState<FloorplanStructureKind>("truss");
  const addFloorplanDimension = useSchematicStore((s) => s.addFloorplanDimension);
  const removeFloorplanDimension = useSchematicStore((s) => s.removeFloorplanDimension);
  const wallMaterials = useSchematicStore((s) => s.wallMaterials);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const companyProfile = useSchematicStore((s) => s.companyProfile);
  const schematicName = useSchematicStore((s) => s.schematicName);
  const calibrateFloorplan = useSchematicStore((s) => s.calibrateFloorplan);
  const addToast = useSchematicStore((s) => s.addToast);
  const addDeviceForFloorplan = useSchematicStore((s) => s.addDeviceForFloorplan);

  const containerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  const sheet = sheetSizeMm(page);
  const pageWPx = (sheet.w / IN_TO_MM) * SCREEN_PPI;
  const pageHPx = (sheet.h / IN_TO_MM) * SCREEN_PPI;
  const mmToPx = useCallback((mm: number) => (mm / IN_TO_MM) * SCREEN_PPI, []);

  const area = drawingAreaMm(page);
  const marginPx = mmToPx(area.x);

  // Title block geometry — same placement as print sheets.
  const tbHeightPx = (titleBlockLayout?.heightIn ?? TITLE_BLOCK_HEIGHT_IN) * SCREEN_PPI;
  const tbWidthPx = Math.min((titleBlockLayout?.widthIn ?? 3) * SCREEN_PPI, pageWPx - 2 * marginPx);
  const tbLeftPx = pageWPx - marginPx - tbWidthPx;
  const tbTopPx = pageHPx - marginPx - tbHeightPx;
  const floorplanPages = allPages.filter((p) => p.type === "floorplan");
  const pageNum = floorplanPages.findIndex((p) => p.id === page.id) + 1;

  const groupById = useMemo(() => new Map(page.groups.map((g) => [g.id, g])), [page.groups]);
  // Circuits (SPEC-verteiler-grundriss.md): resolved once per render pass, and only in a
  // project that has a Verteiler — a plan without one draws exactly what it drew before.
  const circuits = useMemo(() => {
    if (!allPages.some((p) => p.type === "verteiler")) return null;
    return { index: stromkreisIndex(allPages), farben: stromkreisFarben(allPages) };
  }, [allPages]);
  const datenLaengen = useDatenLaengen();
  const deviceDataMap = useMemo(() => {
    const m = new Map<string, DeviceData>();
    for (const n of nodes) if (n.type === "device") m.set(n.id, n.data as DeviceData);
    return m;
  }, [nodes]);

  // ── Zoom / pan ───────────────────────────────────────────────────
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const vpRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } });
  const setViewport = useCallback((z: number, p: Vec2) => {
    vpRef.current = { zoom: z, pan: p };
    setZoom(z);
    setPan(p);
  }, []);

  const [spaceHeld, setSpaceHeld] = useState(false);
  const spaceHeldRef = useRef(false);
  const ctrlHeldRef = useRef(false);

  const fitView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const padding = 40;
    const z = Math.min((el.clientWidth - padding * 2) / pageWPx, (el.clientHeight - padding * 2) / pageHPx, 2);
    setViewport(z, { x: (el.clientWidth - pageWPx * z) / 2, y: (el.clientHeight - pageHPx * z) / 2 });
  }, [pageWPx, pageHPx, setViewport]);

  useEffect(() => { fitView(); }, [page.id, page.paperId, page.orientation, fitView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control") ctrlHeldRef.current = true;
      if (e.key === " ") {
        const el = document.activeElement as HTMLElement | null;
        if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
        e.preventDefault();
        spaceHeldRef.current = true;
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control") ctrlHeldRef.current = false;
      if (e.key === " ") { spaceHeldRef.current = false; setSpaceHeld(false); }
    };
    const onBlur = () => { ctrlHeldRef.current = false; spaceHeldRef.current = false; setSpaceHeld(false); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const trackpadRef = useRef<TrackpadGesture | null>(null);
  if (!trackpadRef.current) trackpadRef.current = createTrackpadGesture();
  useEffect(() => {
    const el = containerRef.current;
    const gesture = trackpadRef.current!;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("[data-allow-scroll]")) return;
      e.preventDefault();
      const cfg = useSchematicStore.getState().scrollConfig;
      const { zoom: z, pan: p } = vpRef.current;
      const rect = el.getBoundingClientRect();
      gesture.saw(e, cfg.trackpadEnabled, ctrlHeldRef.current);
      const next = nextWheelViewport(e, { x: p.x, y: p.y, zoom: z }, cfg, {
        pointer: { x: e.clientX - rect.left, y: e.clientY - rect.top },
        ctrlHeld: ctrlHeldRef.current,
        trackpadActive: gesture.isActive(),
        minZoom: 0.05,
        maxZoom: 6,
      });
      setViewport(next.zoom, { x: next.x, y: next.y });
    };
    el.addEventListener("wheel", handler, { passive: false, capture: true });
    return () => { el.removeEventListener("wheel", handler, { capture: true }); gesture.dispose(); };
  }, [setViewport]);

  // ── Interaction state ────────────────────────────────────────────
  const setSelection = onSelectionChange;
  const selectionRef = useRef<Selection>(selection);
  useEffect(() => { selectionRef.current = selection; }, [selection]);

  /** Picking an area: one on a device picks the device — the area belongs to it, and what
   *  it sees is set on the device's panel (asked for 30.11.2026). A free-standing area is
   *  picked on its own. */
  const selectCoverage = useCallback((id: string) => {
    const coverage = (page.coverages ?? []).find((c) => c.id === id);
    const device = coverage?.symbolId ? page.symbols.find((s) => s.id === coverage.symbolId) : undefined;
    if (device) {
      const next: Selection = { kind: "symbols", ids: [device.id] };
      setSelection(next);
      selectionRef.current = next;
      setPanelTab("properties");
      return;
    }
    setSelection({ kind: "coverage", id });
    showProperties();
  }, [page.coverages, page.symbols, setSelection, setPanelTab, showProperties]);

  const [dragging, setDragging] = useState<DragState | null>(null);
  const [hoverMaskId, setHoverMaskId] = useState<string | null>(null);
  const [symbolMenu, setSymbolMenu] = useState<{ x: number; y: number; ids: string[] } | null>(null);
  /** The symbols "Zeichen…" from the right-click menu is choosing a picture for. */
  const [zeichenFuer, setZeichenFuer] = useState<string[] | null>(null);
  const [maskMenu, setMaskMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [coverageMenu, setCoverageMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [objectMenu, setObjectMenu] = useState<{ x: number; y: number; target: FloorplanMenuTarget } | null>(null);
  const openObjectMenu = useCallback((e: React.MouseEvent, target: FloorplanMenuTarget) => {
    e.preventDefault();
    e.stopPropagation();
    setObjectMenu({ x: e.clientX, y: e.clientY, target });
  }, []);
  /** The wall run being drawn: vertices fixed so far, plus where the cursor is. */
  const [wallDraft, setWallDraft] = useState<{ pointsMm: Vec2[]; cursorMm: Vec2 } | null>(null);
  const wallDraftRef = useRef(wallDraft);
  wallDraftRef.current = wallDraft;
  const [panning, setPanning] = useState<{ startClient: Vec2; startPan: Vec2 } | null>(null);
  const didMoveRef = useRef(false);
  // State mirror of didMoveRef, used only for cursor styling during render — the ref
  // still drives the synchronous handler logic.
  const [didMove, setDidMove] = useState(false);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  // Calibration picks, in paper mm.
  const [calibPicks, setCalibPicks] = useState<Vec2[]>([]);
  const [calibCursor, setCalibCursor] = useState<Vec2 | null>(null);
  const [calibInput, setCalibInput] = useState("");

  // The measuring tool: two clicks, the distance between them at the page's scale. Nothing
  // of it is kept — it answers a question, it does not draw a dimension onto the plan.
  const [measurePicks, setMeasurePicks] = useState<Vec2[]>([]);
  const [measureCursor, setMeasureCursor] = useState<Vec2 | null>(null);
  // What the pointer has caught — a wall corner, a wall face, the level of the first point.
  const [measureSnap, setMeasureSnap] = useState<MeasureSnap | null>(null);

  // Switching tools drops any half-finished calibration. Adjusting state during render
  // (React's "derive state from props" pattern) keeps this off the effect path, so the
  // stale picks never get a frame to render in.
  const [toolAtLastRender, setToolAtLastRender] = useState<FloorplanTool>(tool);
  if (toolAtLastRender !== tool) {
    setToolAtLastRender(tool);
    if (calibPicks.length > 0) setCalibPicks([]);
    if (calibCursor) setCalibCursor(null);
    if (measurePicks.length > 0) setMeasurePicks([]);
    if (measureCursor) setMeasureCursor(null);
    if (measureSnap) setMeasureSnap(null);
  }

  /** Client coordinates → paper mm on the sheet. */
  const clientToPaperMm = useCallback((clientX: number, clientY: number): Vec2 => {
    const el = paperRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const { zoom: z } = vpRef.current;
    return {
      x: ((clientX - rect.left) / z / SCREEN_PPI) * IN_TO_MM,
      y: ((clientY - rect.top) / z / SCREEN_PPI) * IN_TO_MM,
    };
  }, []);

  /** Client pixel delta → paper mm delta. */
  const clientDeltaToMm = useCallback((dx: number, dy: number): Vec2 => {
    const { zoom: z } = vpRef.current;
    return { x: (dx / z / SCREEN_PPI) * IN_TO_MM, y: (dy / z / SCREEN_PPI) * IN_TO_MM };
  }, []);

  /** A measuring point under the pointer: caught by what is drawn within ~10 screen pixels,
   *  free with Alt held — the same key that frees every other placement. */
  const measurePointAt = useCallback((e: React.MouseEvent): { pointMm: Vec2; snap: MeasureSnap | null } => {
    const pos = clientToPaperMm(e.clientX, e.clientY);
    if (e.altKey) return { pointMm: pos, snap: null };
    const caught = snapMeasurePoint(
      pos,
      { walls: page.walls, dimensions: page.dimensions, scaleDenominator: page.scaleDenominator },
      clientDeltaToMm(MEASURE_SNAP_PX, 0).x,
      measurePicks.length === 1 ? measurePicks[0] : null,
    );
    return { pointMm: caught?.pointMm ?? pos, snap: caught };
  }, [clientToPaperMm, clientDeltaToMm, page.walls, page.dimensions, page.scaleDenominator, measurePicks]);

  const snap = (v: number, free: boolean) => (free ? v : Math.round(v / SNAP_MM) * SNAP_MM);

  // ── Placing symbols ──────────────────────────────────────────────

  /** Group a dropped device belongs in: the one already bound to its model, else a new one
   *  seeded from the device itself.
   *
   *  The active group is deliberately not consulted here. It used to win, and that is how a
   *  switch dropped while a camera group happened to be active came out wearing a camera
   *  symbol. Dragging a specific device says which device it is; the model decides what it
   *  looks like and which legend row it belongs to. The active group stays what it is for
   *  the Place tool, where the user picked it on purpose. */
  const resolveGroupForDevice = useCallback((data: DeviceData | undefined): string | null => {
    if (data?.templateId) {
      const byTemplate = page.groups.find((g) => g.templateId === data.templateId);
      if (byTemplate) return byTemplate.id;
    }
    // Nothing to go on: the active group beats dropping the symbol nowhere.
    if (!data) return activeGroupId;
    // The library speaks for the model: manufacturer, model number, the fixed install
    // cable and the standing install note come from the template (device values win when
    // the planner overrode them), and the template's product shot becomes the row's picture.
    const template = data.templateId ? getTemplateById(data.templateId, customTemplates) : undefined;
    const source = {
      label: data.label,
      manufacturer: data.manufacturer ?? template?.manufacturer,
      modelNumber: data.modelNumber ?? template?.modelNumber,
      model: data.model,
      installCable: data.installCable ?? template?.installCable,
      installNotes: data.installNotes ?? template?.installNotes,
    };
    // The model's standing symbol (library) beats the palette rotation, so the same
    // speaker looks the same on every plan.
    const symbol = planSymbolFor({
      planSymbol: data.planSymbol ?? template?.planSymbol,
      deviceType: data.deviceType ?? template?.deviceType,
      templateId: data.templateId,
      modelNumber: source.modelNumber,
      label: data.label,
    });
    const id = addFloorplanGroup(page.id, {
      shape: symbol.shape,
      color: symbol.color,
      glyph: symbol.glyph,
      symbolImageSrc: symbol.imageSrc,
      symbolLibraryId: symbol.libraryId,
      // A model with a top view in the library arrives drawn to scale.
      trueSize: symbol.trueSize,
      footprint: symbol.footprint,
      symbolView: symbol.view,
      label: data.model ?? data.label,
      description: legendDescriptionFor(source),
      // The model's mounting note stands at its own legend row, not in the notes block.
      installNote: source.installNotes?.trim() || undefined,
      templateId: data.templateId,
      imageUrl: template?.imageUrl || undefined,
      imageCaption: source.modelNumber ?? undefined,
      // Speakers number per amplifier line, access points as AP1, AP2 … — each trade on
      // the plan with its own numbering, no plan type to switch.
      ...numberingForDevice({
        deviceType: data.deviceType ?? template?.deviceType,
        hasSpeakerLoad: Boolean(data.speakerLoad ?? template?.speakerLoad),
        hasWifi: Boolean(template?.wifi),
      }),
    });
    onActiveGroupChange(id);
    return id;
  }, [page.groups, page.id, activeGroupId, addFloorplanGroup, onActiveGroupChange, customTemplates]);

  /** Place a symbol for a device that is on the schematic. */
  const placeDeviceSymbol = useCallback((nodeId: string, data: DeviceData | undefined, e: React.DragEvent) => {
    const groupId = resolveGroupForDevice(data);
    if (!groupId) return;
    const pos = clampToSheet(clientToPaperMm(e.clientX, e.clientY), page);
    const id = addFloorplanSymbol(page.id, {
      groupId,
      deviceNodeId: nodeId,
      positionMm: { x: snap(pos.x, e.altKey), y: snap(pos.y, e.altKey) },
      lineNo: activeLine.trim() || undefined,
    });
    // A ceiling microphone arrives with the floor it covers, the way its maker states it.
    const tpl = data?.templateId ? getTemplateById(data.templateId, customTemplates) : undefined;
    const mic = micCoverageSpecFor(tpl ?? data);
    if (mic) {
      addFloorplanCoverage(page.id, { ...micCoverageFor(mic), symbolId: id, groupId, positionMm: { x: pos.x, y: pos.y } });
    } else if (tpl?.detection) {
      // So does a detector: the reach and angle off its datasheet, ready to be aimed.
      addFloorplanCoverage(page.id, { ...detectionCoverageFor(tpl.detection), symbolId: id, groupId, positionMm: { x: pos.x, y: pos.y } });
    } else if (tpl?.cameraLens) {
      // And a camera with a fixed lens: its field of view and sensor.
      addFloorplanCoverage(page.id, { ...lensCoverageFor(tpl.cameraLens), symbolId: id, groupId, positionMm: { x: pos.x, y: pos.y } });
    }
    setSelection({ kind: "symbols", ids: [id] });
  }, [resolveGroupForDevice, clientToPaperMm, page, addFloorplanSymbol, addFloorplanCoverage, customTemplates, activeLine, setSelection]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    // A symbol out of the palette: into the active free layer, else into "Elektro" or
    // "Sicherheitstechnik" — the layer is the container, the symbol keeps its own picture
    // (SPEC-plansymbole-je-symbol.md §3).
    const symbolId = e.dataTransfer.getData(FLOORPLAN_SYMBOL_MIME);
    if (symbolId) {
      e.preventDefault();
      const ziel = zielEbene(page.groups, activeGroupId ?? undefined, symbolId);
      const groupId = "groupId" in ziel ? ziel.groupId : addFloorplanGroup(page.id, ziel.neu);
      onActiveGroupChange(groupId);
      const group = useSchematicStore.getState().pages.find((p): p is FloorplanPage => p.id === page.id && p.type === "floorplan")?.groups.find((g) => g.id === groupId);
      const eigenes = group ? eigenesZeichen(group, symbolId) : undefined;
      const pos = clampToSheet(clientToPaperMm(e.clientX, e.clientY), page);
      const id = addFloorplanSymbol(page.id, { groupId, positionMm: { x: snap(pos.x, e.altKey), y: snap(pos.y, e.altKey) }, ...(eigenes ? { symbolLibraryId: eigenes } : {}) });
      setSelection({ kind: "symbols", ids: [id] });
      return;
    }
    const nodeId = e.dataTransfer.getData(FLOORPLAN_DEVICE_MIME);
    if (nodeId) {
      e.preventDefault();
      placeDeviceSymbol(nodeId, deviceDataMap.get(nodeId), e);
      return;
    }

    // A model straight from the library: the schematic has no such device yet, so it gets
    // created there first — in a room named after this plan, so it is findable — and the
    // symbol links to it exactly like any other.
    const templateId = e.dataTransfer.getData(FLOORPLAN_TEMPLATE_MIME);
    if (!templateId) return;
    e.preventDefault();
    const template = getTemplateById(templateId, customTemplates);
    if (!template) {
      addToast(t("That model is not in the library any more."), "error");
      return;
    }
    const createdId = addDeviceForFloorplan(template, page.label || t("From the plan"));
    if (!createdId) return;
    const created = useSchematicStore.getState().nodes.find((n) => n.id === createdId);
    placeDeviceSymbol(createdId, created?.data as DeviceData | undefined, e);
  }, [deviceDataMap, placeDeviceSymbol, customTemplates, addDeviceForFloorplan, page, addToast, t, addFloorplanGroup, addFloorplanSymbol, onActiveGroupChange, activeGroupId, clientToPaperMm, setSelection]);

  // Which symbols are access points, for the band the heatmap shows. Recomputed when a
  // symbol moves or the band changes — a stale AP list would draw coverage from nowhere.
  const heatmapCfg = useMemo(() => ({ ...DEFAULT_HEATMAP, ...(page.heatmap ?? {}) }), [page.heatmap]);
  const accessPoints = useMemo(() => {
    if (!heatmapCfg.visible) return [];
    return collectAccessPoints(page, heatmapCfg.band, (nodeId) => {
      const data = deviceDataMap.get(nodeId);
      const templateId = data?.templateId;
      return templateId ? getTemplateById(templateId, customTemplates)?.wifi : undefined;
    });
  }, [heatmapCfg.visible, heatmapCfg.band, page, deviceDataMap, customTemplates]);

  // The loudspeakers of the level map. Only worked out while the map is on: the makers'
  // data files are fetched on demand, and a plan without a map never asks for them.
  const isSimulation = Boolean(page.simulationOf);
  const { key: splKey, lookup: splLookup } = useSplKey(page);
  const splSpeakers = splKey?.speakers ?? NO_SPEAKERS;
  // The map waits while a loudspeaker is dragged and is worked out when it is let go.
  const draggingSymbols = dragging?.kind === "symbols";
  const setSplHeld = useSplHold((s) => s.setHeld);
  useEffect(() => {
    setSplHeld(draggingSymbols);
    return () => setSplHeld(false);
  }, [draggingSymbols, setSplHeld]);
  const speakerSymbolIds = useMemo(
    () => new Set(page.symbols.filter((s) => splLookup(s.deviceNodeId ?? "", s)?.isSpeaker).map((s) => s.id)),
    [page.symbols, splLookup],
  );
  // A detector's and a camera's area end at the wall in front of them.
  const coverageWalls = useMemo(
    () => coverageWallStops(page, nodes, customTemplates),
    [page, nodes, customTemplates],
  );
  // The arrows that show where each loudspeaker points still follow the mouse.
  const aimSpeakers = useMemo(
    () => (draggingSymbols && splKey ? collectSpeakers(page, splLookup).speakers : splSpeakers),
    [draggingSymbols, splKey, page, splLookup, splSpeakers],
  );

  const snapVec = useCallback((p: Vec2, free: boolean): Vec2 => ({ x: snap(p.x, free), y: snap(p.y, free) }), []);

  /** Commit a drawn run. Two vertices is the shortest wall worth keeping; one is a
   *  slipped click. The build-up starts at a stud partition and is changed in the panel. */
  const finishWall = useCallback((pointsMm: Vec2[]) => {
    if (pointsMm.length < 2) return;
    const id = addFloorplanWall(page.id, {
      pointsMm,
      material: DEFAULT_WALL_MATERIAL,
      thicknessMm: DEFAULT_WALL_THICKNESS_MM,
    });
    setSelection({ kind: "wall", id });
  }, [addFloorplanWall, page.id]);

  /** Commit a drawn beam or truss, filed under the active layer so it switches off with it. */
  const finishStructure = useCallback((pointsMm: Vec2[]) => {
    if (pointsMm.length < 2) return;
    const [id] = addFloorplanStructures(page.id, [{
      kind: structureKind,
      pointsMm,
      ...(structureKind === "truss" ? { trussType: DEFAULT_TRUSS_TYPE } : {}),
      ...(activeGroupId ? { groupId: activeGroupId } : {}),
    }]);
    setSelection({ kind: "structure", id });
  }, [addFloorplanStructures, page.id, structureKind, activeGroupId]);
  /** Where a click of the cable tool lands: on what it catches, else on the grid; Shift keeps
   *  the segment horizontal or vertical. Ducts and trays only take the grid. */
  const kabelPunktAt = useCallback((pos: Vec2, e: { altKey: boolean; shiftKey: boolean }, last?: Vec2): { punkt: Vec2; fang: boolean } => {
    const fang = !e.altKey && kabelArt === "kabel" ? kabelFang(page, pos, clientDeltaToMm(10, 0).x) : null;
    if (fang) return { punkt: fang.punkt, fang: true };
    let p = snapVec(pos, e.altKey);
    if (e.shiftKey && last) p = Math.abs(p.x - last.x) >= Math.abs(p.y - last.y) ? { x: p.x, y: last.y } : { x: last.x, y: p.y };
    return { punkt: p, fang: false };
  }, [page, kabelArt, clientDeltaToMm, snapVec]);

  /** Commit a drawn cable, duct or tray. A cable that starts on the free end of another
   *  one continues it; one that starts on a cable or on a symbol a cable passes branches
   *  off with the same reference. */
  const finishCable = useCallback((pointsMm: Vec2[]) => {
    if (pointsMm.length < 2 || kabelArt === "steigepunkt") return;
    if (kabelArt !== "kabel") {
      const id = addFloorplanTrasse(page.id, { art: kabelArt, punkteMm: pointsMm });
      setSelection({ kind: "trasse", id });
      showProperties();
      return;
    }
    const start = pointsMm[0];
    const end = pointsMm[pointsMm.length - 1];
    const von = symbolEnde(page, start);
    const nach = symbolEnde(page, end);
    const cables = (page.cables ?? []).filter((c) => c.punkteMm.length >= 2);
    const nah = (p: Vec2) => Math.hypot(p.x - start.x, p.y - start.y) <= KABEL_TOLERANZ_MM;
    if (!von) {
      for (const c of cables) {
        const pts = kabelPunkte(c, page);
        if (nah(pts[pts.length - 1]) && c.nach?.art !== "symbol") {
          updateFloorplanCable(page.id, c.id, { punkteMm: [...pts, ...pointsMm.slice(1)], nach });
          setSelection({ kind: "cable", id: c.id });
          showProperties();
          return;
        }
        if (nah(pts[0]) && c.von?.art !== "symbol") {
          updateFloorplanCable(page.id, c.id, { punkteMm: [...pointsMm.slice(1).reverse(), ...pts], von: nach });
          setSelection({ kind: "cable", id: c.id });
          showProperties();
          return;
        }
      }
    }
    const eltern = cables.find((c) => (naechsterPunktAufLinie(kabelPunkte(c, page), start)?.abstandMm ?? Infinity) <= KABEL_TOLERANZ_MM);
    const vorschlag = bezugVorschlaege({ von, nach }, page, kabelCtx);
    const bezug = eltern?.bezug ?? (vorschlag.length === 1 ? vorschlag[0] : undefined);
    const id = addFloorplanCable(page.id, {
      punkteMm: pointsMm,
      verlegung: kabelVerlegung,
      ...(von ? { von } : {}),
      ...(nach ? { nach } : {}),
      ...(bezug ? { bezug } : {}),
    });
    setSelection({ kind: "cable", id });
    showProperties();
  }, [kabelArt, kabelVerlegung, kabelCtx, page, addFloorplanCable, addFloorplanTrasse, updateFloorplanCable, showProperties]);
  /** The run tools share one draft: whichever is active finishes it. */
  /** Commit a room drawn by hand: its corners in the order clicked, named so it can be found and renamed. */
  const finishRoom = useCallback((gezeichnet: Vec2[]) => {
    const st = useSchematicStore.getState();
    let pointsMm = gezeichnet;
    // One spot clicked twice: fill the area the plan's walls close in around it.
    if (gezeichnet.length === 1) {
      const plan = st.pages.find((p) => p.id === page.id) as FloorplanPage | undefined;
      const umriss = plan ? raumAusWaenden(plan, gezeichnet[0]) : undefined;
      if (!umriss) { st.addToast(t("No walls close this spot in — draw the room corner by corner."), "info", 4000); return; }
      pointsMm = umriss;
    }
    if (pointsMm.length < 3) return;
    const n = ((st.pages.find((p) => p.id === page.id) as { rooms?: { vorschlag?: boolean }[] } | undefined)?.rooms ?? []).filter((r) => !r.vorschlag).length + 1;
    const ortMm = pointsMm.reduce((a, p) => ({ x: a.x + p.x / pointsMm.length, y: a.y + p.y / pointsMm.length }), { x: 0, y: 0 });
    const id = st.addFloorplanRoom(page.id, { name: `${t("Room")} ${n}`, umrissMm: pointsMm, ortMm, quelle: "hand" });
    if (id) { setSelection({ kind: "room", id }); showProperties(); }
    onToolChange("select");
  }, [page.id, t, showProperties, onToolChange]);
  const finishRun = tool === "structure" ? finishStructure : tool === "cable" ? finishCable : tool === "room" ? finishRoom : finishWall;

  // ── Mouse handling on the sheet ──────────────────────────────────
  const handleSheetMouseDown = useCallback((e: React.MouseEvent) => {
    // A new press starts a new gesture, for every tool. The click handler drops any click
    // that ends a drag, so this has to be cleared before the calibrate tool returns below —
    // it used to return first, and after one drag or pan every calibration click counted as
    // the end of that drag and was dropped: calibrating took no point at all.
    didMoveRef.current = false;
    setDidMove(false);
    if (tool === "calibrate" || tool === "straighten" || tool === "measure") return; // handled on click
    // As on the schematic: with "pan first" a plain drag moves the view and Shift draws
    // the selection rectangle; otherwise a plain drag selects and Space or the wheel pans.
    const willPan = e.button === 1 || spaceHeld || (panMode === "pan-first" && !(tool === "select" && e.shiftKey));
    if (e.button === 1) e.preventDefault();
    setPanning({ startClient: { x: e.clientX, y: e.clientY }, startPan: { ...vpRef.current.pan } });
    if (willPan) return;
    if (tool === "place" || tool === "note" || tool === "coverage" || tool === "wall" || tool === "structure" || tool === "cable" || tool === "room") return; // handled on click
    if (tool === "erase") {
      // Drag out a white cover — the only way to "remove" something from a raster plan.
      setPanning(null);
      const start = clientToPaperMm(e.clientX, e.clientY);
      setDragging({ kind: "mask-draw", start, current: start });
      return;
    }
    if (tool === "select" && e.button === 0) {
      setPanning(null);
      const additive = e.metaKey || e.ctrlKey || (e.shiftKey && panMode !== "pan-first");
      const current = selectionRef.current;
      const base = additive && current.kind === "symbols" ? current.ids : [];
      const start = clientToPaperMm(e.clientX, e.clientY);
      setDragging({ kind: "marquee", start, current: start, base });
      if (base.length > 0) return;
    }
    setSelection({ kind: "none" });
    selectionRef.current = { kind: "none" };
  }, [tool, spaceHeld, panMode, clientToPaperMm]);

  const handleSheetClick = useCallback((e: React.MouseEvent) => {
    if (didMoveRef.current) return;
    const pos = clientToPaperMm(e.clientX, e.clientY);

    if (tool === "measure") {
      // A third click starts the next measurement.
      const { pointMm } = measurePointAt(e);
      setMeasurePicks(measurePicks.length >= 2 ? [pointMm] : [...measurePicks, pointMm]);
      setMeasureCursor(null);
      setMeasureSnap(null);
      return;
    }

    if (tool === "straighten") {
      if (!page.underlay) return;
      if (calibPicks.length === 0) {
        setCalibPicks([pos]);
        return;
      }
      const delta = straightenTurnDeg(calibPicks[0], pos);
      setCalibPicks([]);
      setCalibCursor(null);
      if (Math.abs(delta) < 0.01) {
        addToast(t("That line is already straight — the plan stays as it is."), "info");
      } else {
        const total = normalizeTurnDeg((page.underlay.rotationDeg ?? 0) + delta);
        updateFloorplanUnderlay(page.id, { rotationDeg: total });
        addToast(t("Plan turned by {delta}° — it now stands at {total}°.", { delta: formatTurnDeg(delta), total: formatTurnDeg(total) }), "success");
      }
      onToolChange("select");
      return;
    }
    if (tool === "calibrate") {
      if (!page.underlay) return;
      const picks = calibPicks.length >= 2 ? [pos] : [...calibPicks, pos];
      setCalibPicks(picks);
      // Seed the input with what the plan currently claims, so accepting it is a no-op
      // and correcting it is one edit.
      if (picks.length === 2) {
        setCalibInput((measureRealDistanceMm(picks[0], picks[1], page.scaleDenominator) / 1000).toFixed(2));
      }
      return;
    }
    if (tool === "cable" && kabelArt === "steigepunkt") {
      // A riser point is one click; it appears on the neighbouring storeys by itself.
      const id = addSteigepunkt(page.id, snapVec(pos, e.altKey));
      if (id) { setSelection({ kind: "steigepunkt", id }); showProperties(); }
      return;
    }
    if (tool === "wall" || tool === "structure" || tool === "cable" || tool === "room") {
      // A run is built vertex by vertex. Clicking the last point again closes it, which
      // is how every CAD polyline behaves and saves reaching for a key.
      // Read the draft from the ref and commit outside the state updater: React runs an
      // updater twice in development, and a commit inside it drew every run twice.
      const cur = wallDraftRef.current;
      const next = tool === "cable" ? kabelPunktAt(pos, e, cur?.pointsMm[cur.pointsMm.length - 1]).punkt : snapVec(pos, e.altKey);
      if (!cur) {
        setWallDraft({ pointsMm: [next], cursorMm: next });
      } else {
        const last = cur.pointsMm[cur.pointsMm.length - 1];
        if (Math.hypot(next.x - last.x, next.y - last.y) < 1) {
          setWallDraft(null);
          finishRun(cur.pointsMm);
        } else if (tool === "structure" && structureKind === "beam") {
          // A beam is one straight piece: the second click finishes it (asked for
          // 01.12.2026: "Balken soll nicht weiterlaufen wie eine Linie").
          setWallDraft(null);
          finishRun([...cur.pointsMm, next]);
        } else {
          setWallDraft({ pointsMm: [...cur.pointsMm, next], cursorMm: next });
        }
      }
      return;
    }
    if (tool === "coverage") {
      // Dropped where it was clicked and left selected, so the aim handle is right there
      // to point it — placing and aiming is one gesture.
      const id = addFloorplanCoverage(page.id, {
        ...defaultCoverage("sector"),
        positionMm: { x: snap(pos.x, e.altKey), y: snap(pos.y, e.altKey) },
        groupId: activeGroupId ?? undefined,
      });
      setSelection({ kind: "coverage", id });
      showProperties();
      onToolChange("select");
      return;
    }
    if (tool === "place") {
      if (!activeGroupId) {
        addToast(t("Add a symbol group first — it defines the color and legend row."), "info");
        return;
      }
      const id = addFloorplanSymbol(page.id, {
        groupId: activeGroupId,
        positionMm: { x: snap(pos.x, e.altKey), y: snap(pos.y, e.altKey) },
        lineNo: activeLine.trim() || undefined,
      });
      setSelection({ kind: "symbols", ids: [id] });
      return;
    }
    if (tool === "note") {
      const id = addFloorplanNote(page.id, { positionMm: { x: snap(pos.x, e.altKey), y: snap(pos.y, e.altKey) }, text: t("Note") });
      setSelection({ kind: "note", id });
      setEditingNoteId(id);
      setNoteDraft(t("Note"));
      onToolChange("select");
    }
  }, [tool, page.underlay, page.id, page.scaleDenominator, activeGroupId, activeLine, calibPicks, measurePicks, measurePointAt, clientToPaperMm, addFloorplanSymbol, addFloorplanNote, addFloorplanCoverage, updateFloorplanUnderlay, finishRun, structureKind, snapVec, addToast, onToolChange]);

  const handleSymbolMouseDown = useCallback((e: React.MouseEvent, symbol: FloorplanSymbol) => {
    if (tool === "calibrate" || tool === "straighten") return;
    e.stopPropagation();
    // A symbol is set under Properties — a projector's or a display's picture too.
    setPanelTab("properties");
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    const current = selectionRef.current;
    const currentIds = current.kind === "symbols" ? current.ids : [];
    let ids: string[];
    if (additive) {
      ids = currentIds.includes(symbol.id) ? currentIds.filter((id) => id !== symbol.id) : [...currentIds, symbol.id];
    } else if (currentIds.includes(symbol.id)) {
      ids = currentIds;
    } else {
      ids = [symbol.id];
    }
    const next: Selection = ids.length > 0 ? { kind: "symbols", ids } : { kind: "none" };
    setSelection(next);
    selectionRef.current = next;

    const starts: Record<string, Vec2> = {};
    for (const id of ids) {
      const s = page.symbols.find((sym) => sym.id === id);
      if (s) starts[id] = { ...s.positionMm };
    }
    didMoveRef.current = false;
    setDragging({ kind: "symbols", startClient: { x: e.clientX, y: e.clientY }, starts });
  }, [tool, page.symbols, page.projections, setPanelTab]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if ((tool === "calibrate" || tool === "straighten") && calibPicks.length === 1) {
      setCalibCursor(clientToPaperMm(e.clientX, e.clientY));
    }
    if (tool === "measure") {
      const at = measurePointAt(e);
      setMeasureSnap(at.snap);
      if (measurePicks.length === 1) setMeasureCursor(at.pointMm);
    }
    if (tool === "cable") {
      const cur = wallDraftRef.current;
      const at = kabelPunktAt(clientToPaperMm(e.clientX, e.clientY), e, cur?.pointsMm[cur.pointsMm.length - 1]);
      setKabelFangMm(at.fang ? at.punkt : null);
      if (cur) setWallDraft({ ...cur, cursorMm: at.punkt });
    }
    if (tool === "wall" || tool === "structure" || tool === "room") {
      // Deliberately no `wallDraft` read here: the updater sees the live value, so the
      // rubber band cannot lag behind a captured one.
      setWallDraft((cur) => cur ? { ...cur, cursorMm: clientToPaperMm(e.clientX, e.clientY) } : cur);
    }

    if (dragging) {
      didMoveRef.current = true;
      // One drag, one undo step and one save — not one per pointer move.
      beginGesture();
      const free = e.altKey;
      if (dragging.kind === "symbols") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        const patches: Record<string, Partial<FloorplanSymbol>> = {};
        for (const [id, start] of Object.entries(dragging.starts)) {
          patches[id] = { positionMm: clampToSheet({ x: snap(start.x + d.x, free), y: snap(start.y + d.y, free) }, page) };
        }
        patchFloorplanSymbols(page.id, patches);
      } else if (dragging.kind === "label") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanSymbol(page.id, dragging.symbolId, {
          labelOffsetMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) },
        });
      } else if (dragging.kind === "underlay") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanUnderlay(page.id, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "underlay-resize") {
        // The corner handle turns with the plan, so the pull is read in the plan's own frame.
        const d = rotateVec(clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y), -(page.underlay?.rotationDeg ?? 0));
        // Uniform scale — a distorted architect's drawing would silently corrupt every
        // distance measured off it, so only the aspect-preserving diagonal is honored.
        const factor = Math.max(0.05, 1 + (d.x / dragging.startSize.w + d.y / dragging.startSize.h) / 2);
        updateFloorplanUnderlay(page.id, { sizeMm: { w: dragging.startSize.w * factor, h: dragging.startSize.h * factor } });
      } else if (dragging.kind === "legend") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanLegend(page.id, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "legend-resize") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, 0);
        updateFloorplanLegend(page.id, { widthMm: Math.max(40, snap(dragging.startWidth + d.x, free)) });
      } else if (dragging.kind === "drawing") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanDrawingBlock(page.id, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "drawing-resize") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, 0);
        updateFloorplanDrawingBlock(page.id, { widthMm: Math.max(50, snap(dragging.startWidth + d.x, free)) });
      } else if (dragging.kind === "note") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanNote(page.id, dragging.noteId, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "note-resize") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, 0);
        updateFloorplanNote(page.id, dragging.noteId, { widthMm: Math.max(15, snap(dragging.startWidth + d.x, free)) });
      } else if (dragging.kind === "legend-height") {
        const d = clientDeltaToMm(0, e.clientY - dragging.startClient.y);
        updateFloorplanLegend(page.id, { minHeightMm: Math.max(0, snap(dragging.startHeight + d.y, free)) });
      } else if (dragging.kind === "drawing-height") {
        const d = clientDeltaToMm(0, e.clientY - dragging.startClient.y);
        updateFloorplanDrawingBlock(page.id, { minHeightMm: Math.max(0, snap(dragging.startHeight + d.y, free)) });
      } else if (dragging.kind === "marquee") {
        const current = clientToPaperMm(e.clientX, e.clientY);
        setDragging({ ...dragging, current });
        const hit = symbolsInRect(dragging.start, current, page);
        const ids = [...dragging.base, ...hit.filter((id) => !dragging.base.includes(id))];
        const before = selectionRef.current;
        const beforeIds = before.kind === "symbols" ? before.ids : [];
        if (ids.length !== beforeIds.length || ids.some((id, i) => id !== beforeIds[i])) {
          const next: Selection = ids.length > 0 ? { kind: "symbols", ids } : { kind: "none" };
          setSelection(next);
          selectionRef.current = next;
        }
      } else if (dragging.kind === "mask-draw") {
        setDragging({ ...dragging, current: clientToPaperMm(e.clientX, e.clientY) });
      } else if (dragging.kind === "structure") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        const pts = dragging.startPoints;
        let next: Vec2[];
        if (dragging.vertex === undefined) {
          // The run keeps its shape: its first point snaps, the rest follow by the same offset.
          const first = { x: snap(pts[0].x + d.x, free), y: snap(pts[0].y + d.y, free) };
          const dx = first.x - pts[0].x;
          const dy = first.y - pts[0].y;
          next = pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        } else {
          next = pts.map((p, i) => (i === dragging.vertex ? { x: snap(p.x + d.x, free), y: snap(p.y + d.y, free) } : p));
        }
        updateFloorplanStructure(page.id, dragging.structureId, { pointsMm: next }, structureDragStartedRef.current);
        structureDragStartedRef.current = true;
      } else if (dragging.kind === "run") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        const pts = dragging.startPoints;
        const { ziel, vertex } = dragging;
        const extra: Partial<FloorplanCable> = {};
        let next: Vec2[];
        if (vertex === undefined) {
          const first = { x: snap(pts[0].x + d.x, free), y: snap(pts[0].y + d.y, free) };
          const dx = first.x - pts[0].x;
          const dy = first.y - pts[0].y;
          next = pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        } else {
          const raw = { x: pts[vertex].x + d.x, y: pts[vertex].y + d.y };
          // A cable's vertex catches symbols, ducts and other cables — never the cable itself.
          const fang = ziel.kind === "cable" && !free
            ? kabelFang({ ...page, cables: (page.cables ?? []).filter((c) => c.id !== ziel.id) }, raw, clientDeltaToMm(10, 0).x)
            : null;
          const at = fang?.punkt ?? { x: snap(raw.x, free), y: snap(raw.y, free) };
          next = pts.map((p, i) => (i === vertex ? at : p));
          if (ziel.kind === "cable" && (vertex === 0 || vertex === pts.length - 1)) {
            const key = vertex === 0 ? "von" : "nach";
            const cur = (page.cables ?? []).find((c) => c.id === ziel.id)?.[key];
            if (fang?.art === "symbol") extra[key] = { art: "symbol", symbolId: fang.symbolId };
            else if (cur?.art === "symbol") extra[key] = undefined;
          }
        }
        writeRun(ziel, next, extra, runDragStartedRef.current);
        runDragStartedRef.current = true;
      } else if (dragging.kind === "mask") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanMask(page.id, dragging.maskId, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "mask-resize") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanMask(page.id, dragging.maskId, {
          sizeMm: { w: Math.max(MASK_MIN_SIZE_MM, snap(dragging.startSize.w + d.x, free)), h: Math.max(MASK_MIN_SIZE_MM, snap(dragging.startSize.h + d.y, free)) },
        });
      } else if (dragging.kind === "coverage") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanCoverage(page.id, dragging.coverageId, { positionMm: { x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) } });
      } else if (dragging.kind === "projection-screen") {
        const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
        updateFloorplanProjection(
          page.id,
          dragging.projectionId,
          { screenCenterMm: clampToSheet({ x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) }, page) },
          { continuing: projectionDragStartedRef.current },
        );
        projectionDragStartedRef.current = true;
      } else if (dragging.kind === "projection-section" || dragging.kind === "projection-section-resize") {
        const projection = (page.projections ?? []).find((pr) => pr.id === dragging.projectionId);
        if (projection) {
          const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
          const section = dragging.kind === "projection-section"
            ? { ...projection.section, positionMm: clampToSheet({ x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) }, page) }
            : { ...projection.section, widthMm: Math.max(SECTION_BOX_MIN_WIDTH_MM, snap(dragging.startWidth + d.x, free)) };
          updateFloorplanProjection(page.id, dragging.projectionId, { section }, { continuing: projectionDragStartedRef.current });
          projectionDragStartedRef.current = true;
        }
      } else if (dragging.kind === "projection-audience" || dragging.kind === "projection-audience-resize" || dragging.kind === "projection-audience-turn") {
        const projection = (page.projections ?? []).find((pr) => pr.id === dragging.projectionId);
        const current = projection?.audience;
        if (current) {
          let audience = current;
          if (dragging.kind === "projection-audience") {
            const d = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
            audience = { ...current, centerMm: clampToSheet({ x: snap(dragging.start.x + d.x, free), y: snap(dragging.start.y + d.y, free) }, page) };
          } else if (dragging.kind === "projection-audience-resize") {
            audience = resizeAudienceFromCorner(current, dragging.corner, snapVec(clientToPaperMm(e.clientX, e.clientY), free), page.scaleDenominator);
          } else {
            const at = clientToPaperMm(e.clientX, e.clientY);
            const dx = at.x - current.centerMm.x, dy = at.y - current.centerMm.y;
            if (Math.hypot(dx, dy) > 0.5) {
              const raw = (Math.atan2(dy, dx) * 180) / Math.PI;
              const deg = free ? raw : Math.round(raw / 5) * 5;
              audience = { ...current, rotationDeg: ((deg % 360) + 360) % 360 };
            }
          }
          if (audience !== current) {
            updateFloorplanProjection(page.id, dragging.projectionId, { audience }, { continuing: projectionDragStartedRef.current });
            projectionDragStartedRef.current = true;
          }
        }
      } else if (dragging.kind === "projection-turn") {
        const projection = (page.projections ?? []).find((pr) => pr.id === dragging.projectionId);
        const at = clientToPaperMm(e.clientX, e.clientY);
        if (projection) {
          const c = projection.screenCenterMm;
          const dx = at.x - c.x, dy = at.y - c.y;
          if (Math.hypot(dx, dy) > 0.5) {
            // The handle sits on the surface's own line, a quarter turn from where it faces.
            const raw = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
            const deg = free ? raw : Math.round(raw / 5) * 5;
            const rad = (deg * Math.PI) / 180;
            const n = { x: Math.cos(rad), y: Math.sin(rad) };
            updateFloorplanProjection(
              page.id,
              dragging.projectionId,
              { screenRotationDeg: ((deg % 360) + 360) % 360 },
              {
                symbolPositionMm: {
                  x: c.x + n.x * dragging.distanceMm - n.y * dragging.lateralMm,
                  y: c.y + n.y * dragging.distanceMm + n.x * dragging.lateralMm,
                },
                symbolRotationDeg: symbolRotationFacing(deg),
                continuing: projectionDragStartedRef.current,
              },
            );
            projectionDragStartedRef.current = true;
          }
        }
      } else if (dragging.kind === "coverage-offset") {
        const coverage = (page.coverages ?? []).find((c) => c.id === dragging.coverageId);
        if (coverage) {
          // Pointer travel on paper, turned back into the area's own axes and into metres.
          const dPaper = clientDeltaToMm(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y);
          const local = rotateVec(dPaper, -coverageRotationDeg(coverage, page.symbols));
          const toM = (mm: number) => paperMmToRealMm(mm, page.scaleDenominator) / 1000;
          const round = (m: number) => (free ? m : Math.round(m * 10) / 10);
          const next = { x: round(dragging.start.x + toM(local.x)), y: round(dragging.start.y + toM(local.y)) };
          updateFloorplanCoverage(page.id, dragging.coverageId, { offsetM: next.x === 0 && next.y === 0 ? undefined : next });
        }
      } else if (dragging.kind === "coverage-aim") {
        const coverage = (page.coverages ?? []).find((c) => c.id === dragging.coverageId);
        if (coverage) {
          const anchor = coverageAnchorMm(coverage, page);
          const at = clientToPaperMm(e.clientX, e.clientY);
          const dx = at.x - anchor.x, dy = at.y - anchor.y;
          // Reach comes out of the pointer distance measured in the building, not on paper.
          const rangeM = paperMmToRealMm(Math.hypot(dx, dy), page.scaleDenominator) / 1000;
          const patch: Partial<FloorplanCoverage> = {};
          // A camera's reach comes out of its lens, so dragging only aims it. Writing a
          // range here would be a number the optics immediately contradict.
          if (!coverage.optics) {
            patch.rangeM = Math.min(COVERAGE_MAX_RANGE_M, Math.max(COVERAGE_MIN_RANGE_M, free ? rangeM : Math.round(rangeM * 10) / 10));
          }
          // A ring has no direction to set; for everything else the pointer aims it.
          if (coverage.shape !== "circle" && Math.hypot(dx, dy) > 0.5) {
            const absolute = (Math.atan2(dy, dx) * 180) / Math.PI;
            const round = (deg: number) => (free ? deg : Math.round(deg / 5) * 5);
            if (coverage.symbolId) {
              // Anchored: aiming the area aims the device, so the camera on the sheet ends
              // up pointing where it looks. The area's own rotationDeg stays the offset it
              // was built to be — a lens mounted off-axis keeps its offset, and the device
              // is turned by the remainder so the area still lands under the pointer.
              const offset = coverage.rotationDeg ?? 0;
              updateFloorplanSymbol(page.id, coverage.symbolId, { rotationDeg: round(absolute - offset) });
            } else {
              // Free-standing: the area carries its own direction, there is no device to turn.
              patch.rotationDeg = round(absolute);
            }
          }
          if (Object.keys(patch).length > 0) updateFloorplanCoverage(page.id, dragging.coverageId, patch);
        }
      }
      return;
    }

    if (panning) {
      const dx = e.clientX - panning.startClient.x;
      const dy = e.clientY - panning.startClient.y;
      if ((Math.abs(dx) > 2 || Math.abs(dy) > 2) && !didMoveRef.current) {
        didMoveRef.current = true;
        setDidMove(true);
      }
      if (didMoveRef.current) {
        setViewport(vpRef.current.zoom, { x: panning.startPan.x + dx, y: panning.startPan.y + dy });
      }
    }
  }, [tool, calibPicks.length, measurePicks.length, measurePointAt, dragging, panning, page, clientToPaperMm, clientDeltaToMm, updateFloorplanSymbol, patchFloorplanSymbols, updateFloorplanUnderlay, updateFloorplanLegend, updateFloorplanDrawingBlock, updateFloorplanNote, updateFloorplanMask, updateFloorplanCoverage, updateFloorplanProjection, setViewport]);

  const handleMouseUp = useCallback(() => {
    endGesture();
    if (dragging?.kind === "mask-draw") {
      const rect = rectFromDrag(dragging.start, dragging.current, page);
      if (rect.sizeMm.w >= MASK_MIN_SIZE_MM && rect.sizeMm.h >= MASK_MIN_SIZE_MM) {
        const id = addFloorplanMask(page.id, {
          positionMm: { x: snap(rect.positionMm.x, false), y: snap(rect.positionMm.y, false) },
          sizeMm: { w: snap(rect.sizeMm.w, false), h: snap(rect.sizeMm.h, false) },
        });
        setSelection({ kind: "mask", id });
        onToolChange("select");
      }
    }
    setDragging(null);
    setPanning(null);
    setDidMove(false);
  }, [dragging, page, addFloorplanMask, onToolChange]);

  /**
   * Turn (degrees) or nudge (paper mm) what is selected, from the keyboard. Each symbol
   * turns about its own middle from its own rotation, and moves by the same offset. An
   * area hung on a device turns and moves its device — the camera is what gets aimed,
   * the area follows. Locked covers and areas stay put. Returns whether anything moved.
   */
  const applyKeyMove = useCallback((turn: number | null, nudge: Vec2 | null): boolean => {
    const moved = (p: Vec2) => (nudge ? clampToSheet({ x: p.x + nudge.x, y: p.y + nudge.y }, page) : p);
    const symbolPatches = (ids: string[]) => {
      const gewaehlt = page.symbols.filter((sym) => ids.includes(sym.id));
      const patches: Record<string, Partial<FloorplanSymbol>> = turn !== null
        ? drehe(gewaehlt, turn)
        : Object.fromEntries(gewaehlt.map((sym) => [sym.id, { positionMm: moved(sym.positionMm) }]));
      patchFloorplanSymbols(page.id, patches);
      return Object.keys(patches).length > 0;
    };
    switch (selection.kind) {
      case "symbols":
        return symbolPatches(selection.ids);
      case "coverage": {
        const area = page.coverages.find((c) => c.id === selection.id);
        if (!area || area.locked) return false;
        if (area.symbolId && page.symbols.some((s) => s.id === area.symbolId)) return symbolPatches([area.symbolId]);
        updateFloorplanCoverage(page.id, area.id, turn !== null ? { rotationDeg: turnedBy(area.rotationDeg, turn) } : { positionMm: moved(area.positionMm) });
        return true;
      }
      case "mask": {
        const mask = page.masks.find((m) => m.id === selection.id);
        if (!mask || mask.locked) return false;
        updateFloorplanMask(page.id, mask.id, turn !== null ? { rotationDeg: turnedBy(mask.rotationDeg, turn) } : { positionMm: moved(mask.positionMm) });
        return true;
      }
      case "note": {
        const note = page.notes.find((n) => n.id === selection.id);
        if (!note || !nudge) return false;
        updateFloorplanNote(page.id, note.id, { positionMm: moved(note.positionMm) });
        return true;
      }
      case "legend":
        if (!nudge) return false;
        updateFloorplanLegend(page.id, { positionMm: moved(page.legend.positionMm) });
        return true;
      case "structure": {
        // A beam or a truss moves with the arrows and turns with R about its middle.
        const st = (page.structures ?? []).find((s) => s.id === selection.id);
        if (!st || st.locked) return false;
        if (nudge) {
          updateFloorplanStructure(page.id, st.id, { pointsMm: st.pointsMm.map((p) => ({ x: p.x + nudge.x, y: p.y + nudge.y })) });
          return true;
        }
        if (turn === null || st.pointsMm.length === 0) return false;
        const cx = st.pointsMm.reduce((a, p) => a + p.x, 0) / st.pointsMm.length;
        const cy = st.pointsMm.reduce((a, p) => a + p.y, 0) / st.pointsMm.length;
        const rad = (turn * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        updateFloorplanStructure(page.id, st.id, {
          pointsMm: st.pointsMm.map((p) => ({ x: cx + (p.x - cx) * cos - (p.y - cy) * sin, y: cy + (p.x - cx) * sin + (p.y - cy) * cos })),
        });
        return true;
      }
      default:
        return false;
    }
  }, [page, selection, patchFloorplanSymbols, updateFloorplanCoverage, updateFloorplanMask, updateFloorplanNote, updateFloorplanLegend, updateFloorplanStructure]);

  // R turns, the arrow keys nudge. On the window, not the sheet: a symbol picked in the
  // plan list on the left must turn too, and the focus is in the list then. Never while
  // typing — a label, a note, a number in the side panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || editingNoteId !== null) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      // ⌘D duplicates, ⌘C copies, ⌘V pastes beside the original (floorplanClipboard.ts).
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        const key = e.key.toLowerCase();
        const sel = selectionRef.current;
        const ref = refOfSelection(sel);
        if (key === "d" && ref) {
          e.preventDefault();
          const made = duplicateOnFloorplan(page, ref);
          if (made) setSelection(selectionOfRef(made));
          return;
        }
        if (key === "c" && ref) {
          if (copyOnFloorplan(page, ref)) e.preventDefault();
          return;
        }
        if (key === "v") {
          const made = pasteOnFloorplan(page);
          if (made) { e.preventDefault(); setSelection(selectionOfRef(made)); }
          return;
        }
      }
      const turn = turnForKey(e, rotateStepOf(page));
      const nudge = turn === null ? nudgeForKey(e) : null;
      if ((turn !== null || nudge) && applyKeyMove(turn, nudge)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, applyKeyMove, editingNoteId, setSelection]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      // A half-drawn run is abandoned first — Escape should not also drop the tool and
      // the selection in one press.
      if (wallDraft) {
        setWallDraft(null);
        return;
      }
      if (wallCandidates && onWallCandidatesChange) {
        onWallCandidatesChange(null);
        return;
      }
      if (tool !== "select") onToolChange("select");
      setSelection({ kind: "none" });
      setCalibPicks([]);
      return;
    }
    // W takes up the cable tool and puts it down again.
    if ((e.key === "w" || e.key === "W") && !e.metaKey && !e.ctrlKey && !e.altKey && !page.simulationOf) {
      const el = e.target as HTMLElement | null;
      if (!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable))) {
        e.preventDefault();
        setWallDraft(null);
        onToolChange(tool === "cable" ? "select" : "cable");
        return;
      }
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "room") {
      e.preventDefault();
      useSchematicStore.getState().removeFloorplanRoom(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "steigepunkt") {
      // Off this plan only; "Delete everywhere" is in its properties.
      e.preventDefault();
      removeSteigepunkt(selection.id, page.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && (selection.kind === "cable" || selection.kind === "trasse")) {
      e.preventDefault();
      if (selection.kind === "cable") removeFloorplanCable(page.id, selection.id);
      else removeFloorplanTrasse(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if (e.key === "Enter" && wallDraft) {
      e.preventDefault();
      finishRun(wallDraft.pointsMm);
      setWallDraft(null);
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "dimension") {
      e.preventDefault();
      removeFloorplanDimension(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "structure") {
      e.preventDefault();
      removeFloorplanStructure(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "wall") {
      e.preventDefault();
      removeFloorplanWall(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "symbols") {
      e.preventDefault();
      for (const id of selection.ids) removeFloorplanSymbol(page.id, id);
      setSelection({ kind: "none" });
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "note" && editingNoteId === null) {
      e.preventDefault();
      removeFloorplanNote(page.id, selection.id);
      setSelection({ kind: "none" });
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "coverage") {
      e.preventDefault();
      removeFloorplanCoverage(page.id, selection.id);
      setSelection({ kind: "none" });
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selection.kind === "mask") {
      e.preventDefault();
      removeFloorplanMask(page.id, selection.id);
      setSelection({ kind: "none" });
    }
  }, [tool, onToolChange, selection, page.id, removeFloorplanSymbol, removeFloorplanNote, removeFloorplanMask, removeFloorplanCoverage, removeFloorplanWall, removeFloorplanStructure, wallDraft, finishRun, wallCandidates, onWallCandidatesChange, editingNoteId, removeFloorplanCable, removeFloorplanTrasse, page.simulationOf]);

  // ── Calibration dialog ───────────────────────────────────────────
  const calibDistanceMm = calibPicks.length === 2
    ? measureRealDistanceMm(calibPicks[0], calibPicks[1], page.scaleDenominator)
    : calibPicks.length === 1 && calibCursor
      ? measureRealDistanceMm(calibPicks[0], calibCursor, page.scaleDenominator)
      : 0;

  const applyCalibration = () => {
    const metres = Number(calibInput.replace(",", "."));
    if (!(metres > 0)) {
      addToast(t("Enter the real distance in metres."), "error");
      return;
    }
    const wasLocked = Boolean(page.underlay?.locked);
    const ok = calibrateFloorplan(page.id, calibPicks[0], calibPicks[1], metres * 1000);
    if (ok) {
      // Read the scale back from the store: a locked plan changes the page's scale, and
      // `page` here is still the one from before the calibration.
      const after = useSchematicStore.getState().pages.find((p) => p.id === page.id) as FloorplanPage | undefined;
      const scale = formatScale(after?.scaleDenominator ?? page.scaleDenominator);
      addToast(
        wasLocked
          ? t("The plan is locked, so it stayed where it is — the page's scale is now {scale}.", { scale })
          : t("Plan calibrated at {scale}.", { scale }),
        "success",
        wasLocked ? 6000 : 4000,
      );
      onToolChange("select");
    } else {
      addToast(t("Could not calibrate from those two points."), "error");
    }
    setCalibPicks([]);
  };

  // ── Legend ───────────────────────────────────────────────────────
  const legendRows = useMemo(() => buildLegendRows(page), [page]);
  const legendStructureRows = useMemo(() => buildLegendStructureRows(page), [page]);
  const legendKabelRows = useMemo(() => kabelLegendeZeilen(page, kabelCtx, t), [page, kabelCtx, t]);
  const legendLineRows = useMemo(
    () => (legendShowsLines(page) ? buildLegendLineRows(computeLineLoads(page, nodes, edges, loadSpecLookup({ customTemplates }))) : []),
    [page, nodes, edges, customTemplates],
  );
  const legendNotes = legendNoteLines(page.legend);
  const showCompany = legendShowsCompany(page.legend) && hasCompanyProfile(companyProfile);
  // The signal colour key prints on a coverage plan whose heatmap is on — a heatmap
  // handed over without its scale cannot be read by the customer.
  // The same goes for the heatmap of a projection's audience area.
  // And for the loudspeaker level map: its steps are levels, which only the key names.
  const legendKeys = legendColorKeys(page, undefined, splKey);
  const legendH = legendHeightMm(legendRows, page.legend, companyProfile, legendLineRows.length, legendKeys.map(legendKeyRows), page.symbolSizeMm, legendStructureRows.length + legendKabelRows.length);

  const blockLogo = titleBlock.logo || companyProfile.logo || undefined;
  const drawingLayout = useMemo(
    () => layoutDrawingBlock(page.drawingBlock, { titleBlock, page, projectName: schematicName, company: companyProfile }, { hasLogo: Boolean(blockLogo) }),
    [page, titleBlock, schematicName, companyProfile, blockLogo],
  );

  const selectedSymbolIds = selection.kind === "symbols" ? selection.ids : [];
  const selectedCoverageIds = useMemo(() => {
    if (selection.kind === "coverage") return new Set([selection.id]);
    if (selection.kind !== "symbols") return new Set<string>();
    return new Set((page.coverages ?? []).filter((c) => c.symbolId && selection.ids.includes(c.symbolId)).map((c) => c.id));
  }, [selection, page.coverages]);
  const isPanning = panning !== null && didMove;
  const underlay = page.underlay;

  return (
    <div className="flex-1 relative overflow-hidden">
      <div
        ref={containerRef}
        className="absolute inset-0 bg-neutral-300 outline-none"
        tabIndex={0}
        style={{
          cursor: tool === "calibrate" || tool === "straighten" || tool === "measure" || tool === "erase" || tool === "coverage" || tool === "wall" || tool === "structure" || tool === "cable" || tool === "room" ? "crosshair" : tool === "place" ? "copy" : tool === "note" ? "text" : isPanning ? "grabbing" : spaceHeld ? "grab" : "default",
          userSelect: "none",
        }}
        onKeyDown={handleKeyDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        // Ohne preventDefault verweigert der Browser den Abwurf — beide Nutzlasten muessen
        // hier stehen, sonst laesst sich ein Bibliotheksmodell gar nicht erst fallen lassen.
        onDragOver={(e) => {
          const t = e.dataTransfer.types;
          if (t.includes(FLOORPLAN_DEVICE_MIME) || t.includes(FLOORPLAN_TEMPLATE_MIME) || t.includes(FLOORPLAN_SYMBOL_MIME)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }
        }}
        onDrop={handleDrop}
      >
        {/* Paper */}
        <div
          ref={paperRef}
          className="bg-white shadow-xl absolute"
          style={{ width: pageWPx, height: pageHPx, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }}
          onMouseDown={handleSheetMouseDown}
          onClick={handleSheetClick}
          onContextMenu={(e) => {
            if (tool !== "select") return;
            openObjectMenu(e, { kind: "sheet", atMm: clientToPaperMm(e.clientX, e.clientY) });
          }}
        >
          {/* Underlay */}
          {underlay && (
            <div
              className="absolute"
              style={{
                left: mmToPx(underlay.positionMm.x),
                top: mmToPx(underlay.positionMm.y),
                width: mmToPx(underlay.sizeMm.w),
                height: mmToPx(underlay.sizeMm.h),
                opacity: underlay.opacity ?? 1,
                transform: underlay.rotationDeg ? `rotate(${underlay.rotationDeg}deg)` : undefined,
                cursor: underlay.locked || tool !== "select" ? "default" : "move",
                pointerEvents: underlay.locked || tool !== "select" ? "none" : "auto",
              }}
              onMouseDown={(e) => {
                if (underlay.locked || tool !== "select") return;
                e.stopPropagation();
                didMoveRef.current = false;
                setSelection({ kind: "underlay" });
                setDragging({ kind: "underlay", startClient: { x: e.clientX, y: e.clientY }, start: { ...underlay.positionMm } });
              }}
              onContextMenu={(e) => { setSelection({ kind: "underlay" }); openObjectMenu(e, { kind: "underlay" }); }}
            >
              <img
                src={underlay.src}
                alt={underlay.sourceName ?? t("Floorplan underlay")}
                draggable={false}
                style={{ width: "100%", height: "100%", display: "block" }}
              />
              {selection.kind === "underlay" && (
                <>
                  <div className="absolute inset-0 border-2 border-blue-500 pointer-events-none" />
                  <div
                    className="absolute bg-blue-500"
                    style={{ right: -5, bottom: -5, width: 10, height: 10, cursor: "nwse-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "underlay-resize", startClient: { x: e.clientX, y: e.clientY }, startSize: { ...underlay.sizeMm } });
                    }}
                    title={t("Resize the underlay (aspect locked)")}
                  />
                </>
              )}
            </div>
          )}

          {/* Content border */}
          <div
            className="absolute pointer-events-none"
            style={{ left: marginPx, top: marginPx, right: marginPx, bottom: marginPx, border: "0.72px solid #000" }}
          />

          {/* Covers over the underlay — white, so what is under them is gone from the print */}
          {page.masks.map((mask) => {
            const isSel = selection.kind === "mask" && selection.id === mask.id;
            return (
              <div
                key={mask.id}
                data-floorplan-mask
                className="absolute bg-white"
                onMouseEnter={() => setHoverMaskId(mask.id)}
                onMouseLeave={() => setHoverMaskId((cur) => (cur === mask.id ? null : cur))}
                style={{
                  left: mmToPx(mask.positionMm.x),
                  top: mmToPx(mask.positionMm.y),
                  width: mmToPx(mask.sizeMm.w),
                  height: mmToPx(mask.sizeMm.h),
                  opacity: mask.opacity ?? 1,
                  transform: mask.rotationDeg ? `rotate(${mask.rotationDeg}deg)` : undefined,
                  // A cover is a white patch over the architect's drawing — it has to look
                  // like nothing at all, or the plan cannot be judged as it will print. The
                  // dashed hint appears only under the pointer, or when it is selected.
                  outline: isSel ? "2px solid #3b82f6" : tool === "select" && hoverMaskId === mask.id ? "1px dashed #cbd5e1" : undefined,
                  outlineOffset: -1,
                  cursor: tool === "select" ? (mask.locked ? "default" : "move") : "inherit",
                  zIndex: isSel ? 6 : 5,
                }}
                onMouseDown={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  didMoveRef.current = false;
                  setSelection({ kind: "mask", id: mask.id });
                  // A locked cover can still be selected and edited — it just does not move.
                  if (mask.locked) return;
                  setDragging({ kind: "mask", maskId: mask.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...mask.positionMm } });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelection({ kind: "mask", id: mask.id });
                  setMaskMenu({ x: e.clientX, y: e.clientY, id: mask.id });
                }}
                title={mask.locked
                  ? t("Cover (locked) — right-click to turn, fade or unlock it.")
                  : t("Cover — hides the underlay beneath it. Drag to move, corner to resize, Delete to remove. Right-click for turn, fade and lock.")}
              >
                {isSel && !mask.locked && (
                  <div
                    className="absolute bg-blue-500"
                    style={{ right: -5, bottom: -5, width: 10, height: 10, cursor: "nwse-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "mask-resize", maskId: mask.id, startClient: { x: e.clientX, y: e.clientY }, startSize: { ...mask.sizeMm } });
                    }}
                  />
                )}
              </div>
            );
          })}

          {/* Selection rectangle */}
          {dragging?.kind === "marquee" && (
            <div
              className="absolute border border-blue-500 bg-blue-500/10 pointer-events-none"
              data-testid="floorplan-marquee"
              style={{
                left: mmToPx(Math.min(dragging.start.x, dragging.current.x)),
                top: mmToPx(Math.min(dragging.start.y, dragging.current.y)),
                width: mmToPx(Math.abs(dragging.current.x - dragging.start.x)),
                height: mmToPx(Math.abs(dragging.current.y - dragging.start.y)),
                zIndex: 45,
                borderWidth: 1 / zoom,
              }}
            />
          )}

          {/* Cover being drawn */}
          {dragging?.kind === "mask-draw" && (() => {
            const r = rectFromDrag(dragging.start, dragging.current, page);
            return (
              <div
                className="absolute bg-white/80 border border-dashed border-blue-500 pointer-events-none"
                style={{ left: mmToPx(r.positionMm.x), top: mmToPx(r.positionMm.y), width: mmToPx(r.sizeMm.w), height: mmToPx(r.sizeMm.h), zIndex: 45 }}
              />
            );
          })()}

          {/* Wi-Fi coverage, computed from the access points on the plan and attenuated
              through the walls. Under everything else — it is the ground, not an overlay. */}
          <FloorplanHeatmapLayer
            page={page}
            mmToPx={mmToPx}
            aps={accessPoints}
            materialOverrides={wallMaterials}
          />

          {/* The loudspeaker level map: direct sound on the listening plane. The ground of a
              loudspeaker plan, as the Wi-Fi heatmap is of a coverage plan. */}
          <FloorplanSplLayer
            page={page}
            mmToPx={mmToPx}
            speakers={splSpeakers}
            topDb={splKey?.topDb ?? null}
            coarse={draggingSymbols}
          />

          {/* Beams and trusses: what is built or hung, at its real width. */}
          <FloorplanStructureLayer
            page={page}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            interactive={tool === "select"}
            selectedId={selection.kind === "structure" ? selection.id : null}
            drawing={tool === "structure" && wallDraft ? { ...wallDraft, kind: structureKind } : null}
            // A click on it always shows its properties, even when it was selected already.
            onSelect={(id) => { setSelection({ kind: "structure", id }); setPanelTab("properties"); }}
            onStartDrag={startStructureDrag}
            hitPx={12 / Math.max(zoom, 0.05)}
            onContextMenu={(e, id) => openObjectMenu(e, { kind: "structure", id })}
          />

          {/* Cables with the ducts and trays they run along. */}
          <FloorplanCableLayer
            page={page}
            ctx={kabelCtx}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            interactive={tool === "select" && !isSimulation}
            selected={selection.kind === "cable" || selection.kind === "trasse" ? selection : null}
            drawing={tool === "cable" && wallDraft && kabelArt !== "steigepunkt" ? { ...wallDraft, art: kabelArt, verlegung: kabelVerlegung } : null}
            fangMm={tool === "cable" ? kabelFangMm : null}
            onSelect={(ziel) => { setSelection(ziel); setPanelTab("properties"); }}
            onStartDrag={startRunDrag}
            onInsertVertex={insertRunVertex}
            onRemoveVertex={removeRunVertex}
            hitPx={12 / Math.max(zoom, 0.05)}
            onContextMenu={(e, ziel) => openObjectMenu(e, ziel)}
          />
          <RaumLayer
            page={page}
            mmToPx={mmToPx}
            interactive={tool === "select" && !isSimulation}
            selectedId={selection.kind === "room" ? selection.id : null}
            onSelect={(id) => { setSelection({ kind: "room", id }); setPanelTab("properties"); }}
            drawing={tool === "room" ? wallDraft : null}
            clientDeltaToMm={clientDeltaToMm}
            snap={snapVec}
            pxScale={1 / Math.max(zoom, 0.05)}
          />
          <SteigepunktLayer
            page={page}
            mmToPx={mmToPx}
            interactive={tool === "select" && !isSimulation}
            selectedId={selection.kind === "steigepunkt" ? selection.id : null}
            onSelect={(id) => { setSelection({ kind: "steigepunkt", id }); setPanelTab("properties"); }}
            clientDeltaToMm={clientDeltaToMm}
            snap={snapVec}
          />

          {/* The building's walls: their own geometry, and what the heatmap attenuates through. */}
          <FloorplanWallLayer
            page={page}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            interactive={tool === "select"}
            selectedId={selection.kind === "wall" ? selection.id : null}
            drawing={tool === "wall" ? wallDraft : null}
            onSelect={(id) => { setSelection({ kind: "wall", id }); setPanelTab("properties"); }}
            onContextMenu={(e, id) => openObjectMenu(e, { kind: "wall", id })}
            candidates={wallCandidates?.candidates}
            // A grab strip of ~12 real pixels whatever the zoom — at fit-to-window on A1
            // a local pixel is a fifth of a screen pixel.
            hitPx={12 / Math.max(zoom, 0.05)}
            onPickCandidate={(index) => {
              if (!wallCandidates || !onWallCandidatesChange) return;
              const c = wallCandidates.candidates[index];
              if (!c) return;
              const id = addFloorplanWall(page.id, {
                pointsMm: [{ ...c.pointsMm[0] }, { ...c.pointsMm[1] }],
                material: wallCandidates.material,
                thicknessMm: c.thicknessMm ?? wallCandidates.defaultThicknessMm,
              });
              setSelection({ kind: "wall", id });
              const rest = wallCandidates.candidates.filter((_, i) => i !== index);
              onWallCandidatesChange(rest.length ? { ...wallCandidates, candidates: rest } : null);
            }}
          />

          {/* Listening areas: where the level map's figures are taken. Only while the map
              is on — without it an outline on the sheet explains nothing. */}
          <FloorplanListeningAreaLayer
            page={page}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            zoom={zoom}
            interactive={tool === "select"}
            onContextMenu={(e, id) => openObjectMenu(e, { kind: "listening-area", id })}
          />
          {/* Measuring points: the level at a seat, band by band in the panel. */}
          {isSimulation && (
            <FloorplanSplProbeLayer page={page} mmToPx={mmToPx} sheetPx={{ w: pageWPx, h: pageHPx }} zoom={zoom}
              interactive={tool === "select"} splKey={splKey} onContextMenu={(e, id) => openObjectMenu(e, { kind: "probe", id })} />
          )}

          {/* On a Simulationsplan every loudspeaker shows where it points. */}
          {isSimulation && (
            <FloorplanSpeakerAimLayer mmToPx={mmToPx} sheetPx={{ w: pageWPx, h: pageHPx }} zoom={zoom} speakers={aimSpeakers}
              coverage={splKey && splKey.cfg.coverage !== false ? { earHeightM: splKey.cfg.earHeightM, metresPerMm: page.scaleDenominator / 1000, walls: page.walls } : undefined} />
          )}
          {/* …and the plan shows where its side section is cut. */}
          {isSimulation && splSpeakers.length > 0 && (
            <FloorplanSectionLineLayer page={page} mmToPx={mmToPx} sheetPx={{ w: pageWPx, h: pageHPx }} zoom={zoom}
              lineMm={planSection(page, splSpeakers).lineMm} interactive={tool === "select"} />
          )}

          <FloorplanProjectionLayer
            page={page}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            interactive={tool === "select"}
            selectedSymbolIds={selection.kind === "symbols" ? selection.ids : []}
            onSelect={(projection) => {
              const next: Selection = { kind: "symbols", ids: [projection.symbolId] };
              setSelection(next);
              selectionRef.current = next;
              // A picture or an audience area is planned under the projector's properties.
              showProperties();
            }}
            onMoveStart={(e, projection) => {
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-screen", projectionId: projection.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...projection.screenCenterMm } });
            }}
            onTurnStart={(_e, projection) => {
              const symbol = page.symbols.find((sym) => sym.id === projection.symbolId);
              if (!symbol) return;
              const g = projectionGeometry(projection, symbol.positionMm, page.scaleDenominator);
              const mmPerM = 1000 / page.scaleDenominator;
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-turn", projectionId: projection.id, distanceMm: g.distanceM * mmPerM, lateralMm: g.lateralM * mmPerM });
            }}
            onSectionMoveStart={(e, projection, at) => {
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-section", projectionId: projection.id, startClient: { x: e.clientX, y: e.clientY }, start: at });
            }}
            onSectionResizeStart={(e, projection, widthMm) => {
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-section-resize", projectionId: projection.id, startClient: { x: e.clientX, y: e.clientY }, startWidth: widthMm });
            }}
            onAudienceMoveStart={(e, projection) => {
              if (!projection.audience) return;
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-audience", projectionId: projection.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...projection.audience.centerMm } });
            }}
            onAudienceResizeStart={(_e, projection, corner) => {
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-audience-resize", projectionId: projection.id, corner });
            }}
            onAudienceTurnStart={(_e, projection) => {
              didMoveRef.current = false;
              projectionDragStartedRef.current = false;
              setDragging({ kind: "projection-audience-turn", projectionId: projection.id });
            }}
            onContextMenu={(e, projection) => openObjectMenu(e, { kind: "projection", id: projection.id })}
          />

          {/* What the cameras see and the detectors reach — under the symbols, so a device
              is never hidden behind its own area. */}
          <FloorplanCoverageLayer
            page={page}
            uncaptionedSymbolIds={speakerSymbolIds}
            wallStops={coverageWalls}
            mmToPx={mmToPx}
            sheetPx={{ w: pageWPx, h: pageHPx }}
            interactive={tool === "select"}
            selectedIds={selectedCoverageIds}
            focusSymbolIds={coverageFocus}
            aimingId={dragging?.kind === "coverage-aim" ? dragging.coverageId : null}
            onSelect={selectCoverage}
            onContextMenu={(e, id) => setCoverageMenu({ x: e.clientX, y: e.clientY, id })}
            onMoveStart={(e, coverage) => {
              didMoveRef.current = false;
              // An anchored area is moved by moving its device — dragging the wedge itself
              // would silently break the link the plan relies on.
              // A microphone's area is the exception: it lies where the seats are, so it
              // is dragged against its device and stays tied to it.
              if (coverage.symbolId && coverage.mic && coverage.shape === "box") {
                setDragging({ kind: "coverage-offset", coverageId: coverage.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...(coverage.offsetM ?? { x: 0, y: 0 }) } });
                return;
              }
              if (coverage.symbolId) return;
              setDragging({ kind: "coverage", coverageId: coverage.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...coverage.positionMm } });
            }}
            onAimStart={(_e, coverage) => {
              didMoveRef.current = false;
              selectCoverage(coverage.id);
              setDragging({ kind: "coverage-aim", coverageId: coverage.id });
            }}
          />

          {/* Symbols */}
          {page.symbols.map((symbol) => {
            const group = groupById.get(symbol.groupId);
            // A switched-off layer draws nothing; its symbols stay in the project.
            if (!group || !isGroupVisible(group)) return null;
            const sizePx = mmToPx(page.symbolSizeMm);
            const cx = mmToPx(symbol.positionMm.x);
            const cy = mmToPx(symbol.positionMm.y);
            const anchor = symbolLabelAnchor(symbol, page.symbolSizeMm);
            const isSelected = selectedSymbolIds.includes(symbol.id);
            const device = symbol.deviceNodeId ? deviceDataMap.get(symbol.deviceNodeId) : undefined;
            const deviceLabel = device ? resolveDeviceLabel(device, { useShortNames, wrapDeviceLabels: false }).text : undefined;
            return (
              <div key={symbol.id}>
                <div
                  className="absolute"
                  style={{
                    left: cx - sizePx / 2,
                    top: cy - sizePx / 2,
                    width: sizePx,
                    height: sizePx,
                    cursor: tool === "select" ? "move" : "inherit",
                    zIndex: isSelected ? 20 : 10,
                    // A loudspeaker switched off in the simulation stays where it is, pale.
                    ...(isSimulation && symbol.speaker?.muted ? { opacity: 0.25 } : {}),
                  }}
                  data-floorplan-symbol={symbol.id}
                  data-muted={isSimulation && symbol.speaker?.muted ? "true" : undefined}
                  onMouseDown={(e) => handleSymbolMouseDown(e, symbol)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    // Right-clicking outside the current selection makes this the selection,
                    // so the menu always acts on what the user pointed at.
                    const ids = selectedSymbolIds.includes(symbol.id) ? selectedSymbolIds : [symbol.id];
                    if (!selectedSymbolIds.includes(symbol.id)) setSelection({ kind: "symbols", ids });
                    setSymbolMenu({ x: e.clientX, y: e.clientY, ids });
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingLabelId(symbol.id);
                    setLabelDraft(symbol.label);
                  }}
                  title={[symbol.label, deviceLabel, symbol.notes].filter(Boolean).join(" · ")}
                >
                  {(() => {
                    // A display with a size is drawn as what it is on the wall: a bar of
                    // its true width. It is a child of the symbol, so grabbing it anywhere
                    // along its length drags the symbol.
                    const display = displayOnSymbol(page, symbol);
                    // A group drawn in true size: the device's own outline in plan. A
                    // device that does not say how large it is keeps its pictogram.
                    const footprint = display ? null : symbolFootprintMm(group, device, page.scaleDenominator);
                    if (footprint) {
                      return (
                        <div
                          className="absolute"
                          data-symbol-footprint={symbol.id}
                          style={{
                            left: "50%", top: "50%", width: mmToPx(footprint.wMm), height: mmToPx(footprint.hMm),
                            transform: `translate(-50%, -50%) rotate(${symbol.rotationDeg ?? 0}deg)`,
                            // The maker's drawing is drawn in the layer colour instead of a filled
                            // area: a filled box would show corners the device does not have.
                            background: group.symbolView ? "transparent" : group.color,
                            borderRadius: footprint.round ? "50%" : 0,
                            outline: group.symbolView ? undefined : `1px solid ${group.outlineColor || "#111"}`,
                          }}
                        >
                          {group.symbolView && (
                            <svg
                              data-symbol-view={symbol.id}
                              className="absolute inset-0 overflow-visible pointer-events-none"
                              width="100%"
                              height="100%"
                              viewBox={`0 0 ${group.symbolView.w} ${group.symbolView.h}`}
                              preserveAspectRatio="none"
                            >
                              {group.symbolView.linien.map((l, i) => (
                                <polyline key={i} points={l.join(" ")} fill="none" stroke={symbolViewStroke(group.color)} strokeWidth={1.25} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                              ))}
                            </svg>
                          )}
                        </div>
                      );
                    }
                    if (!display) return <SymbolGlyph group={zeichenVon(symbol, group)} sizePx={sizePx} rotationDeg={symbol.rotationDeg} symbolSizeMm={page.symbolSizeMm} />;
                    const mmPerM = 1000 / page.scaleDenominator;
                    const w = mmToPx(pictureSize(display.widthM, display.heightM, display.aspect).widthM * mmPerM);
                    const d = mmToPx(Math.max(DISPLAY_BAR_MIN_DEPTH_MM, DISPLAY_DEPTH_M * mmPerM));
                    return (
                      <div
                        className="absolute"
                        data-display-bar={symbol.id}
                        style={{
                          left: "50%", top: "50%", width: w, height: d,
                          transform: `translate(-50%, -50%) rotate(${symbol.rotationDeg ?? 0}deg)`,
                          background: group.color,
                          outline: "1px solid #111",
                        }}
                      >
                        {/* The side the picture is on. */}
                        <div className="absolute" style={{ left: "50%", top: "100%", width: 0, height: 0, transform: "translateX(-50%)", borderLeft: "4px solid transparent", borderRight: "4px solid transparent", borderTop: `5px solid ${group.color}` }} />
                      </div>
                    );
                  })()}
                  {isSelected && (
                    <div
                      className="absolute pointer-events-none border-2 border-blue-500 rounded-sm"
                      style={{ left: -3, top: -3, right: -3, bottom: -3 }}
                    />
                  )}
                  {/* Its circuit: a ring in the circuit's colour when the plan is coloured
                      by circuit, and the breaker's Kennzeichen under the symbol. */}
                  {symbol.daten?.ports.length ? (() => {
                    const l = datenLaengen.get(symbol.id);
                    const zuLang = Boolean(l && l.m > CAT_MAX_M);
                    return (
                      <div
                        className="absolute pointer-events-none whitespace-nowrap leading-none"
                        data-testid="floorplan-daten-schild"
                        data-zu-lang={zuLang ? "1" : "0"}
                        style={{
                          left: "50%", top: "100%", transform: "translateX(-50%)",
                          marginTop: mmToPx(0.4 + (symbol.stromkreis && circuits && !page.hideStromkreise ? page.labelSizeMm * STROMKREIS_SCHILD_FAKTOR * 1.15 : 0)),
                          fontSize: mmToPx(page.labelSizeMm * STROMKREIS_SCHILD_FAKTOR),
                          color: zuLang ? "#b91c1c" : "#111",
                          background: "rgba(255,255,255,0.8)",
                        }}
                      >
                        {dosenSchild(symbol.daten.ports, (id) => { const d = deviceDataMap.get(id); return d && { label: d.label, ports: panelReihe(d) }; })}
                        {zuLang ? ` ⚠ ${l!.geschaetzt ? "≈" : ""}${l!.m.toFixed(0)} m` : ""}
                      </div>
                    );
                  })() : null}
                  {(() => {
                    if (!circuits) return null;
                    const key = symbol.stromkreis ? stromkreisKey(symbol.stromkreis) : "";
                    const kreis = key ? circuits.index.get(key) : undefined;
                    const color = kreis ? (circuits.farben.get(key) ?? OHNE_STROMKREIS_FARBE) : OHNE_STROMKREIS_FARBE;
                    return (
                      <>
                        {page.stromkreisFarben && (
                          <div
                            className="absolute pointer-events-none rounded-full"
                            data-stromkreis-ring={kreis ? key : "none"}
                            style={{ left: -4, top: -4, right: -4, bottom: -4, border: `2px ${kreis ? "solid" : "dashed"} ${color}` }}
                          />
                        )}
                        {!page.hideStromkreise && symbol.stromkreis && (
                          <div
                            className="absolute pointer-events-none whitespace-nowrap leading-none"
                            data-testid="floorplan-stromkreis-schild"
                            style={{
                              left: "50%", top: "100%", transform: "translateX(-50%)", marginTop: page.stromkreisFarben ? mmToPx(1.6) : mmToPx(0.4),
                              fontSize: mmToPx(page.labelSizeMm * STROMKREIS_SCHILD_FAKTOR),
                              color: kreis ? "#111" : "#b91c1c",
                              background: "rgba(255,255,255,0.8)",
                            }}
                          >
                            {kreis ? kreis.kennzeichen : "?"}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Number */}
                {editingLabelId === symbol.id ? (
                  <input
                    autoFocus
                    className="absolute border border-blue-400 rounded px-0.5 outline-none bg-white"
                    style={{
                      left: mmToPx(anchor.x),
                      top: mmToPx(anchor.y) - mmToPx(page.labelSizeMm),
                      width: mmToPx(page.labelSizeMm) * 5,
                      fontSize: mmToPx(page.labelSizeMm),
                      zIndex: 30,
                    }}
                    value={labelDraft}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    onMouseDown={(e) => e.stopPropagation()}
                    onBlur={() => {
                      if (labelDraft.trim()) updateFloorplanSymbol(page.id, symbol.id, { label: labelDraft.trim() });
                      setEditingLabelId(null);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setEditingLabelId(null);
                    }}
                  />
                ) : (
                  <div
                    className="absolute whitespace-nowrap"
                    style={{
                      left: mmToPx(anchor.x),
                      top: mmToPx(anchor.y),
                      // Rotate about the anchor, after sliding the text so its start/middle/end
                      // sits on it — the same geometry the PDF export reproduces.
                      transformOrigin: "0 0",
                      transform: `rotate(${symbol.labelRotationDeg ?? 0}deg) translate(${symbol.labelAlign === "end" ? "-100%" : symbol.labelAlign === "middle" ? "-50%" : "0"}, -50%)`,
                      fontSize: mmToPx(page.labelSizeMm),
                      fontWeight: 600,
                      color: "#111",
                      cursor: tool === "select" ? "move" : "inherit",
                      zIndex: 15,
                    }}
                    onMouseDown={(e) => {
                      if (tool !== "select") return;
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setSelection({ kind: "symbols", ids: [symbol.id] });
                      setDragging({
                        kind: "label",
                        symbolId: symbol.id,
                        startClient: { x: e.clientX, y: e.clientY },
                        start: symbol.labelOffsetMm ?? { x: page.symbolSizeMm * 0.75 + 1.5, y: 0 },
                      });
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingLabelId(symbol.id);
                      setLabelDraft(symbol.label);
                    }}
                  >
                    {symbol.label}
                  </div>
                )}
              </div>
            );
          })}

          {/* Straighten overlay: the line being laid along a wall, and how far off level it is */}
          {tool === "straighten" && calibPicks.length > 0 && calibCursor && (() => {
            const a = calibPicks[0];
            const b = calibCursor;
            const off = straightenTurnDeg(a, b);
            // Screen pixels, whatever the zoom: the sheet is scaled, the guide should not be.
            const k = 1 / Math.max(zoom, 0.01);
            return (
              <svg className="absolute inset-0 pointer-events-none" width={pageWPx} height={pageHPx} style={{ zIndex: 40 }}>
                <line x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)} stroke="#0284c7" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${4 * k}`} />
                <circle cx={mmToPx(a.x)} cy={mmToPx(a.y)} r={4 * k} fill="#0284c7" />
                <text x={mmToPx(b.x) + 10 * k} y={mmToPx(b.y) - 10 * k} fontSize={13 * k} fill="#075985" fontWeight={600} stroke="#ffffff" strokeWidth={3 * k} paintOrder="stroke">
                  {`${formatTurnDeg(off)}°`}
                </text>
              </svg>
            );
          })()}

          {/* Calibration overlay */}
          {tool === "calibrate" && calibPicks.length > 0 && (() => {
            const a = calibPicks[0];
            const b = calibPicks[1] ?? calibCursor;
            if (!b) return null;
            return (
              <svg className="absolute inset-0 pointer-events-none" width={pageWPx} height={pageHPx} style={{ zIndex: 40 }}>
                <line
                  x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)}
                  stroke="#d97706" strokeWidth={2} strokeDasharray="6 4"
                />
                <circle cx={mmToPx(a.x)} cy={mmToPx(a.y)} r={4} fill="#d97706" />
                <circle cx={mmToPx(b.x)} cy={mmToPx(b.y)} r={4} fill="#d97706" />
                <text
                  x={mmToPx((a.x + b.x) / 2)} y={mmToPx((a.y + b.y) / 2) - 8}
                  textAnchor="middle" fontSize={13} fill="#92400e" fontWeight={600}
                >
                  {formatMetres(calibDistanceMm)}
                </text>
              </svg>
            );
          })()}

          {/* Dimension lines kept from the measuring tool */}
          {(page.dimensions ?? []).length > 0 && (
            <svg className="absolute inset-0" width={pageWPx} height={pageHPx} style={{ zIndex: 22, pointerEvents: "none" }} data-testid="floorplan-dimensions">
              {(page.dimensions ?? []).map((dim) => {
                const l = dimensionLayout(dim, page.scaleDenominator);
                if (!l) return null;
                const selected = selection.kind === "dimension" && selection.id === dim.id;
                const color = selected ? "#059669" : DIMENSION_COLOR;
                return (
                  <g key={dim.id} data-dimension-id={dim.id}>
                    <line x1={mmToPx(dim.fromMm.x)} y1={mmToPx(dim.fromMm.y)} x2={mmToPx(dim.toMm.x)} y2={mmToPx(dim.toMm.y)} stroke={color} strokeWidth={Math.max(1, mmToPx(DIMENSION_LINE_MM)) * (selected ? 2 : 1)} />
                    {l.ticksMm.map(([p, q], i) => (
                      <line key={i} x1={mmToPx(p.x)} y1={mmToPx(p.y)} x2={mmToPx(q.x)} y2={mmToPx(q.y)} stroke={color} strokeWidth={Math.max(1, mmToPx(DIMENSION_LINE_MM))} />
                    ))}
                    <text
                      x={mmToPx(l.labelAtMm.x)} y={mmToPx(l.labelAtMm.y)}
                      transform={`rotate(${l.labelAngleDeg} ${mmToPx(l.labelAtMm.x)} ${mmToPx(l.labelAtMm.y)})`}
                      textAnchor="middle" fontSize={mmToPx(DIMENSION_TEXT_MM)} fill={color} fontWeight={500}
                      stroke="#ffffff" strokeWidth={mmToPx(0.6)} paintOrder="stroke"
                    >
                      {l.text}
                    </text>
                    {/* A grab strip of ~12 real pixels whatever the zoom. */}
                    {tool === "select" && (
                      <line
                        x1={mmToPx(dim.fromMm.x)} y1={mmToPx(dim.fromMm.y)} x2={mmToPx(dim.toMm.x)} y2={mmToPx(dim.toMm.y)}
                        stroke="transparent" strokeWidth={12 / Math.max(zoom, 0.05)}
                        style={{ pointerEvents: "stroke", cursor: "pointer" }}
                        onMouseDown={(e) => { e.stopPropagation(); setSelection({ kind: "dimension", id: dim.id }); }}
                        onContextMenu={(e) => { setSelection({ kind: "dimension", id: dim.id }); openObjectMenu(e, { kind: "dimension", id: dim.id }); }}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          )}

          {/* Measuring overlay */}
          {tool === "measure" && measurePicks.length > 0 && (() => {
            const a = measurePicks[0];
            const b = measurePicks[1] ?? measureCursor;
            if (!b) return <svg className="absolute inset-0 pointer-events-none" width={pageWPx} height={pageHPx} style={{ zIndex: 40 }}><circle cx={mmToPx(a.x)} cy={mmToPx(a.y)} r={4} fill="#2563eb" /></svg>;
            return (
              <svg className="absolute inset-0 pointer-events-none" width={pageWPx} height={pageHPx} style={{ zIndex: 40 }} data-testid="floorplan-measure-line">
                <line x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)} stroke="#2563eb" strokeWidth={2} />
                <circle cx={mmToPx(a.x)} cy={mmToPx(a.y)} r={4} fill="#2563eb" />
                <circle cx={mmToPx(b.x)} cy={mmToPx(b.y)} r={4} fill="#2563eb" />
                <text
                  x={mmToPx((a.x + b.x) / 2)} y={mmToPx((a.y + b.y) / 2) - 8}
                  textAnchor="middle" fontSize={13} fill="#1e3a8a" fontWeight={600}
                  stroke="#ffffff" strokeWidth={3} paintOrder="stroke"
                >
                  {formatMetres(measureRealDistanceMm(a, b, page.scaleDenominator))}
                </text>
              </svg>
            );
          })()}

          {/* What the measuring point has caught: a square on a corner, a diamond on a wall
              face, a ring where only the level of the first point is held. */}
          {tool === "measure" && measureSnap && (() => {
            const x = mmToPx(measureSnap.pointMm.x);
            const y = mmToPx(measureSnap.pointMm.y);
            const r = 7 / Math.max(zoom, 0.05);
            const stroke = { fill: "none", stroke: "#f97316", strokeWidth: 2 / Math.max(zoom, 0.05) };
            return (
              <svg className="absolute inset-0 pointer-events-none" width={pageWPx} height={pageHPx} style={{ zIndex: 41, overflow: "visible" }} data-testid="floorplan-measure-snap" data-snap-kind={measureSnap.kind}>
                {measureSnap.kind === "corner" && <rect x={x - r} y={y - r} width={2 * r} height={2 * r} {...stroke} />}
                {measureSnap.kind === "edge" && <path d={`M${x - r},${y} L${x},${y - r} L${x + r},${y} L${x},${y + r} Z`} {...stroke} />}
                {measureSnap.kind === "axis" && <circle cx={x} cy={y} r={r} {...stroke} />}
              </svg>
            );
          })()}

          {/* Legend box */}
          {page.legend.visible && (legendRows.length > 0 || legendStructureRows.length > 0 || legendKabelRows.length > 0 || legendNotes.length > 0 || legendKeys.length > 0) && (
            <div
              className="absolute bg-white"
              style={{
                left: mmToPx(page.legend.positionMm.x),
                top: mmToPx(page.legend.positionMm.y),
                width: mmToPx(page.legend.widthMm),
                height: mmToPx(legendH),
                border: "0.72px solid #444",
                zIndex: 25,
                cursor: tool === "select" ? "move" : "default",
              }}
              onMouseDown={(e) => {
                if (tool !== "select") return;
                e.stopPropagation();
                didMoveRef.current = false;
                setSelection({ kind: "legend" });
                setDragging({ kind: "legend", startClient: { x: e.clientX, y: e.clientY }, start: { ...page.legend.positionMm } });
              }}
              onContextMenu={(e) => { if (tool !== "select") return; setSelection({ kind: "legend" }); openObjectMenu(e, { kind: "legend" }); }}
            >
              <div style={{ padding: mmToPx(LEGEND_PAD_MM) }}>
                <div
                  style={{
                    fontSize: mmToPx(4.5),
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    borderBottom: "1.5px solid #c00",
                    paddingBottom: mmToPx(1.5),
                    marginBottom: mmToPx(2),
                  }}
                >
                  {legendTitleOf(page)}
                </div>
                {legendRows.map((row) => {
                  // Broken into lines by the same layout as the PDF, so the sheet shows
                  // exactly where the printed legend wraps.
                  const layout = legendRowLayout(row, page.legend, page.symbolSizeMm);
                  const small = (color: string) => ({
                    fontSize: mmToPx(LEGEND_SMALL_FONT_MM), height: mmToPx(LEGEND_SMALL_LINE_MM),
                    lineHeight: `${mmToPx(LEGEND_SMALL_LINE_MM)}px`, color, whiteSpace: "nowrap" as const,
                  });
                  return (
                  <div
                    key={legendRowKey(row)}
                    data-legend-row={legendRowKey(row)}
                    className="flex items-center"
                    style={{ height: mmToPx(layout.heightMm), gap: mmToPx(2) }}
                  >
                    {row.symbolView ? (
                      // The maker's drawing, as on the plan, fitted into the symbol square.
                      <svg
                        data-legend-symbol-view={row.groupId}
                        className="shrink-0"
                        width={mmToPx(page.symbolSizeMm)}
                        height={mmToPx(page.symbolSizeMm)}
                        viewBox={`0 0 ${row.symbolView.w} ${row.symbolView.h}`}
                        preserveAspectRatio="xMidYMid meet"
                      >
                        {row.symbolView.linien.map((l, i) => (
                          <polyline key={i} points={l.join(" ")} fill="none" stroke={symbolViewStroke(row.color)} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                        ))}
                      </svg>
                    ) : (
                      <SymbolGlyph group={row} sizePx={mmToPx(page.symbolSizeMm)} symbolSizeMm={page.symbolSizeMm} />
                    )}
                    <div className="flex-1 min-w-0" style={{ maxWidth: mmToPx(layout.textWidthMm) }}>
                      <div style={{ fontSize: mmToPx(LEGEND_LABEL_FONT_MM), height: mmToPx(LEGEND_LABEL_LINE_MM), lineHeight: `${mmToPx(LEGEND_LABEL_LINE_MM)}px`, fontWeight: 700, whiteSpace: "nowrap" }}>{row.label}</div>
                      {layout.descriptionLines.map((line, i) => (
                        <div key={`d${i}`} style={small("#333")}>{line}</div>
                      ))}
                      {layout.noteLines.map((line, i) => (
                        <div key={`n${i}`} style={small("#555")} data-legend-install-note={row.groupId}>{line}</div>
                      ))}
                    </div>
                    {page.legend.showImages && legendRowImage(row) && (
                      <div className="flex items-center shrink-0" style={{ gap: mmToPx(1.5) }}>
                        <img
                          src={legendRowImage(row)}
                          alt=""
                          style={{ height: mmToPx(LEGEND_ROW_WITH_IMAGE_MM - 3), width: mmToPx(18), objectFit: "contain" }}
                        />
                        {row.imageCaption && <span style={{ fontSize: mmToPx(2.4), fontWeight: 600 }}>{row.imageCaption}</span>}
                      </div>
                    )}
                  </div>
                  );
                })}
                {/* Beams and trusses: one row per kind and truss type, with the total length. */}
                {legendStructureRows.map((row) => {
                  const swatchW = page.symbolSizeMm;
                  const g = legendStructureSwatch(row.kind, 0, LEGEND_STRUCTURE_ROW_MM / 2, swatchW, row.style);
                  const dash = g.dashed ? LEGEND_STRUCTURE_DASH_MM.map((d) => mmToPx(d)).join(" ") : undefined;
                  const line = ([a, b]: [{ x: number; y: number }, { x: number; y: number }], i: number, w: number) => (
                    <line key={i} x1={mmToPx(a.x)} y1={mmToPx(a.y)} x2={mmToPx(b.x)} y2={mmToPx(b.y)} stroke={row.style.color} strokeWidth={Math.max(0.75, mmToPx(w))} strokeDasharray={dash} />
                  );
                  return (
                    <div key={row.key} className="flex items-center" style={{ height: mmToPx(LEGEND_STRUCTURE_ROW_MM), gap: mmToPx(2) }} data-legend-structure={row.key}>
                      <svg width={mmToPx(swatchW)} height={mmToPx(LEGEND_STRUCTURE_ROW_MM)} className="shrink-0" style={{ overflow: "visible" }}>
                        {row.style.fill && (
                          <polygon points={g.outline.map((p) => `${mmToPx(p.x)},${mmToPx(p.y)}`).join(" ")} fill={row.style.fill.color} fillOpacity={row.style.fill.opacity} />
                        )}
                        {g.edges.map((e, i) => line([e[0], e[e.length - 1]], i, row.style.edgeMm))}
                        {g.caps.map((c, i) => line(c, 10 + i, row.style.edgeMm))}
                        {g.lacing.map((c, i) => line(c, 20 + i, row.style.lacingMm))}
                      </svg>
                      <div className="flex-1 min-w-0">
                        <div style={{ fontSize: mmToPx(LEGEND_LABEL_FONT_MM), height: mmToPx(LEGEND_LABEL_LINE_MM), lineHeight: `${mmToPx(LEGEND_LABEL_LINE_MM)}px`, fontWeight: 700, whiteSpace: "nowrap" }}>
                          {row.trussType ? `${t("Truss")} ${row.trussType}` : t("Beam")}
                        </div>
                        <div style={{ fontSize: mmToPx(LEGEND_SMALL_FONT_MM), height: mmToPx(LEGEND_SMALL_LINE_MM), lineHeight: `${mmToPx(LEGEND_SMALL_LINE_MM)}px`, color: "#333", whiteSpace: "nowrap" }}>
                          {legendStructureDetail(row, t("total"))}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {/* Cables: ways of laying, metres per type, ducts and trays. */}
                {legendKabelRows.map((row) => {
                  const w = mmToPx(page.symbolSizeMm);
                  const h = mmToPx(LEGEND_KABEL_ROW_MM);
                  const strich = KABEL_STRICH[row.verlegung ?? "decke"];
                  const doppelt = row.trasse ? mmToPx(row.trasse === "kanal" ? 1.6 : 3) : strich.doppeltMm ? mmToPx(strich.doppeltMm) : 0;
                  const sw = Math.max(1, mmToPx(KABEL_STRICH_MM));
                  return (
                    <div key={row.key} className="flex items-center" style={{ height: h, gap: mmToPx(2) }} data-legend-kabel={row.key}>
                      <svg width={w} height={h} className="shrink-0" style={{ overflow: "visible" }}>
                        {doppelt ? (
                          <>
                            <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={row.farbe} strokeWidth={doppelt + 2 * sw * 0.6} />
                            <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={row.trasse === "buehne" ? "#e2e8f0" : "#fff"} strokeWidth={doppelt} />
                          </>
                        ) : (
                          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={row.farbe} strokeWidth={sw} strokeDasharray={strich.dashMm?.map((d) => mmToPx(d)).join(" ")} strokeLinecap={row.verlegung === "boden" ? "round" : "butt"} />
                        )}
                      </svg>
                      <div className="min-w-0">
                        <div className="truncate" style={{ fontSize: mmToPx(LEGEND_LABEL_FONT_MM), fontWeight: 700, color: "#111", lineHeight: 1.15 }}>{row.titel}</div>
                        <div className="truncate" style={{ fontSize: mmToPx(LEGEND_SMALL_FONT_MM), color: "#333", lineHeight: 1.15 }}>{row.detail}</div>
                      </div>
                    </div>
                  );
                })}
                {legendLineRows.length > 0 && (
                  <div style={{ marginTop: mmToPx(LEGEND_LINES_GAP_MM) }}>
                    <div style={{ fontSize: mmToPx(3), fontWeight: 700, height: mmToPx(LEGEND_LINES_TITLE_MM), borderTop: "0.5px solid #999", paddingTop: mmToPx(1.5) }}>
                      {page.legend.linesTitle ?? t(DEFAULT_LEGEND_LINES_TITLE)}
                    </div>
                    <div className="flex" style={{ fontSize: mmToPx(2.4), height: mmToPx(LEGEND_LINE_ROW_MM), fontWeight: 700, color: "#222", borderBottom: "0.3px solid #ccc" }}>
                      <span style={{ width: `${LEGEND_LINE_COLS[0] * 100}%` }}>{t("Line")}</span>
                      <span style={{ width: `${LEGEND_LINE_COLS[1] * 100}%` }}>{t("Amplifier · channel")}</span>
                      <span style={{ width: `${LEGEND_LINE_COLS[2] * 100}%`, textAlign: "right", paddingRight: mmToPx(1) }}>{t("Qty")}</span>
                      <span style={{ width: `${LEGEND_LINE_COLS[3] * 100}%` }}>{t("Load")}</span>
                    </div>
                    {legendLineRows.map((r) => (
                      <div key={r.lineNo} className="flex" style={{ fontSize: mmToPx(2.4), height: mmToPx(LEGEND_LINE_ROW_MM), color: "#222" }}>
                        <span className="truncate" style={{ width: `${LEGEND_LINE_COLS[0] * 100}%`, fontWeight: 700 }}>{r.lineNo}</span>
                        <span className="truncate" style={{ width: `${LEGEND_LINE_COLS[1] * 100}%` }}>{r.name ? `${r.feed} — ${r.name}` : r.feed}</span>
                        <span style={{ width: `${LEGEND_LINE_COLS[2] * 100}%`, textAlign: "right", paddingRight: mmToPx(1) }}>{r.count}</span>
                        <span className="truncate" style={{ width: `${LEGEND_LINE_COLS[3] * 100}%` }}>{r.load}</span>
                      </div>
                    ))}
                  </div>
                )}
                {legendKeys.map((legendKey) => (
                  <div key={legendKey.id} data-legend-key={legendKey.id} style={{ marginTop: mmToPx(LEGEND_RSSI_GAP_MM) }}>
                    <div style={{ fontSize: mmToPx(3), fontWeight: 700, height: mmToPx(LEGEND_RSSI_TITLE_MM), borderTop: "0.5px solid #999", paddingTop: mmToPx(1.5) }}>
                      {legendKey.title}
                    </div>
                    {legendKey.gradient && (
                      <>
                        <div style={{ height: mmToPx(LEGEND_RSSI_ROW_MM), display: "flex", alignItems: "center" }}>
                          <div style={{ width: "100%", height: mmToPx(LEGEND_RSSI_ROW_MM - 1.2), background: `linear-gradient(to right, ${legendKey.gradient.colors.join(", ")})` }} />
                        </div>
                        <div className="relative" style={{ height: mmToPx(LEGEND_RSSI_ROW_MM), fontSize: mmToPx(2.4), color: "#222" }}>
                          {legendKey.gradient.labels.map((l) => (
                            <span key={l.text} className="absolute whitespace-nowrap" style={{ left: `${l.at * 100}%`, top: 0, transform: `translateX(${l.at <= 0 ? 0 : l.at >= 1 ? -100 : -50}%)` }}>{l.text}</span>
                          ))}
                        </div>
                      </>
                    )}
                    {legendKey.scales && (
                      <>
                        {legendKey.scales.bars.map((bar) => (
                          <div key={bar.id} data-legend-contrast={bar.id}>
                            <div className="truncate" style={{ height: mmToPx(LEGEND_RSSI_ROW_MM), lineHeight: `${mmToPx(LEGEND_RSSI_ROW_MM)}px`, fontSize: mmToPx(2.4), color: "#222" }}>{bar.caption}</div>
                            <div className="relative" style={{ height: mmToPx(LEGEND_RSSI_ROW_MM) }}>
                              <div className="absolute flex" style={{ left: 0, right: 0, top: mmToPx(0.9), height: mmToPx(LEGEND_RSSI_ROW_MM - 1.8) }}>
                                {bar.colors.map((c) => <span key={c} style={{ flex: 1, background: c }} />)}
                              </div>
                              <span
                                className="absolute"
                                data-legend-contrast-mark={bar.markerAt.toFixed(3)}
                                style={{ left: `${Math.min(1, Math.max(0, bar.markerAt)) * 100}%`, top: mmToPx(0.2), height: mmToPx(LEGEND_RSSI_ROW_MM - 0.4), width: mmToPx(0.6), marginLeft: -mmToPx(0.3), background: "#111", outline: `${mmToPx(0.25)}px solid #fff` }}
                              />
                            </div>
                          </div>
                        ))}
                        <div className="flex justify-between" style={{ height: mmToPx(LEGEND_RSSI_ROW_MM), lineHeight: `${mmToPx(LEGEND_RSSI_ROW_MM)}px`, fontSize: mmToPx(2.4), color: "#222" }}>
                          <span>{legendKey.scales.ends[0]}</span>
                          <span>{legendKey.scales.ends[1]}</span>
                        </div>
                      </>
                    )}
                    {legendKey.steps.map((step) => (
                      <div key={step.label} className="flex items-center" style={{ fontSize: mmToPx(2.4), height: mmToPx(LEGEND_RSSI_ROW_MM), color: "#222", gap: mmToPx(2) }}>
                        <span style={{ width: `${LEGEND_RSSI_SWATCH_SHARE * 100}%`, height: mmToPx(LEGEND_RSSI_ROW_MM - 1.2), background: step.color, flexShrink: 0 }} />
                        <span className="truncate">{step.label}</span>
                      </div>
                    ))}
                  </div>
                ))}
                {legendNotes.length > 0 && (
                  <div style={{ marginTop: mmToPx(LEGEND_NOTES_GAP_MM) }}>
                    <div style={{ fontSize: mmToPx(3), fontWeight: 700, height: mmToPx(LEGEND_NOTES_TITLE_MM), borderTop: "0.5px solid #999", paddingTop: mmToPx(1.5) }}>
                      {legendNotesTitleOf(page)}
                    </div>
                    {legendNotes.map((lines, i) => (
                      // A long note breaks onto further lines at a tighter pitch, the same
                      // words as in the PDF; the gap to the next note stays the note pitch.
                      <div key={i} style={{ fontSize: mmToPx(LEGEND_SMALL_FONT_MM), height: mmToPx(LEGEND_NOTE_LINE_MM + Math.max(0, lines.length - 1) * LEGEND_NOTE_WRAP_MM), color: "#222" }} data-legend-note>
                        {lines.map((line, j) => (
                          <div key={j} style={{ height: mmToPx(j === 0 ? LEGEND_NOTE_LINE_MM : LEGEND_NOTE_WRAP_MM), lineHeight: `${mmToPx(j === 0 ? LEGEND_NOTE_LINE_MM : LEGEND_NOTE_WRAP_MM)}px`, whiteSpace: "nowrap" }}>{line}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {showCompany && (
                  <div className="flex items-center" style={{ marginTop: mmToPx(LEGEND_COMPANY_GAP_MM), gap: mmToPx(3), borderTop: "0.5px solid #999", paddingTop: mmToPx(1) }}>
                    {companyProfile.logo && (
                      <img src={companyProfile.logo} alt="" style={{ height: mmToPx(LEGEND_COMPANY_LOGO_MM), maxWidth: mmToPx(40), objectFit: "contain" }} />
                    )}
                    <div className="min-w-0">
                      {companyProfileLines(companyProfile).map((l, i) => (
                        <div key={i} className="truncate" style={{ fontSize: mmToPx(i === 0 ? 2.8 : 2.4), fontWeight: i === 0 ? 700 : 400, height: mmToPx(LEGEND_COMPANY_LINE_MM), color: "#222" }}>
                          {l}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {selection.kind === "legend" && (
                <>
                  <div className="absolute inset-0 border-2 border-blue-500 pointer-events-none" />
                  <div
                    className="absolute bg-blue-500"
                    style={{ right: -5, top: "50%", width: 10, height: 10, marginTop: -5, cursor: "ew-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "legend-resize", startClient: { x: e.clientX, y: e.clientY }, startWidth: page.legend.widthMm });
                    }}
                    title={t("Resize the legend box")}
                  />
                  <div
                    className="absolute bg-blue-500"
                    style={{ bottom: -5, left: "50%", width: 10, height: 10, marginLeft: -5, cursor: "ns-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "legend-height", startClient: { x: e.clientX, y: e.clientY }, startHeight: legendH });
                    }}
                    title={t("Stretch the legend box downwards (to cover what lies beneath)")}
                  />
                </>
              )}
            </div>
          )}

          {/* Free text notes */}
          {page.notes.map((note: FloorplanNote) => {
            const nl = layoutNote(note);
            const isSel = selection.kind === "note" && selection.id === note.id;
            const isEditing = editingNoteId === note.id;
            const pad = note.boxed ? mmToPx(1.5) : 0;
            return (
              <div
                key={note.id}
                className="absolute"
                style={{
                  left: mmToPx(note.positionMm.x),
                  top: mmToPx(note.positionMm.y),
                  width: mmToPx(note.widthMm),
                  minHeight: mmToPx(nl.heightMm),
                  background: note.boxed ? "white" : "transparent",
                  border: note.boxed ? "0.5px solid #333" : undefined,
                  padding: pad,
                  boxSizing: "border-box",
                  cursor: tool === "select" ? "move" : "inherit",
                  zIndex: isSel ? 24 : 18,
                }}
                onMouseDown={(e) => {
                  if (tool !== "select" || isEditing) return;
                  e.stopPropagation();
                  didMoveRef.current = false;
                  setSelection({ kind: "note", id: note.id });
                  setDragging({ kind: "note", noteId: note.id, startClient: { x: e.clientX, y: e.clientY }, start: { ...note.positionMm } });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setSelection({ kind: "note", id: note.id });
                  setEditingNoteId(note.id);
                  setNoteDraft(note.text);
                }}
                onContextMenu={(e) => {
                  if (tool !== "select" || isEditing) return;
                  setSelection({ kind: "note", id: note.id });
                  openObjectMenu(e, { kind: "note", id: note.id });
                }}
              >
                {isEditing ? (
                  <textarea
                    autoFocus
                    className="w-full outline-none border border-blue-400 rounded-sm bg-white resize-none"
                    style={{ fontSize: mmToPx(note.fontSizeMm), lineHeight: 1.4, color: note.color ?? "#111", minHeight: mmToPx(nl.heightMm + 6), padding: 0 }}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    onMouseDown={(e) => e.stopPropagation()}
                    onBlur={() => {
                      if (noteDraft.trim()) updateFloorplanNote(page.id, note.id, { text: noteDraft });
                      else removeFloorplanNote(page.id, note.id);
                      setEditingNoteId(null);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Escape") { setNoteDraft(note.text); e.currentTarget.blur(); }
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.blur();
                    }}
                    data-allow-scroll
                  />
                ) : (
                  nl.lines.map((l, i) => (
                    <div key={i} style={{ fontSize: mmToPx(note.fontSizeMm), lineHeight: `${mmToPx(nl.lineHeightMm)}px`, color: note.color ?? "#111", whiteSpace: "pre", height: mmToPx(nl.lineHeightMm) }}>
                      {l || " "}
                    </div>
                  ))
                )}
                {isSel && !isEditing && (
                  <>
                    <div className="absolute inset-0 border-2 border-blue-500 pointer-events-none" />
                    <div
                      className="absolute bg-blue-500"
                      style={{ right: -5, top: "50%", width: 10, height: 10, marginTop: -5, cursor: "ew-resize" }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        didMoveRef.current = false;
                        setDragging({ kind: "note-resize", noteId: note.id, startClient: { x: e.clientX, y: e.clientY }, startWidth: note.widthMm });
                      }}
                      title={t("Change the note's wrap width")}
                    />
                  </>
                )}
              </div>
            );
          })}

          {/* Drawing block (Plankopf) */}
          {page.drawingBlock.visible && (
            <div
              className="absolute"
              style={{
                left: mmToPx(page.drawingBlock.positionMm.x),
                top: mmToPx(page.drawingBlock.positionMm.y),
                width: mmToPx(page.drawingBlock.widthMm),
                zIndex: 25,
                cursor: tool === "select" ? "move" : "default",
              }}
              onMouseDown={(e) => {
                if (tool !== "select") return;
                e.stopPropagation();
                didMoveRef.current = false;
                setSelection({ kind: "drawing" });
                setDragging({ kind: "drawing", startClient: { x: e.clientX, y: e.clientY }, start: { ...page.drawingBlock.positionMm } });
              }}
              onContextMenu={(e) => { if (tool !== "select") return; setSelection({ kind: "drawing" }); openObjectMenu(e, { kind: "drawing" }); }}
            >
              <FloorplanDrawingBlockView block={page.drawingBlock} layout={drawingLayout} mmToPx={mmToPx} logoSrc={blockLogo} />
              {selection.kind === "drawing" && (
                <>
                  <div className="absolute inset-0 border-2 border-blue-500 pointer-events-none" />
                  <div
                    className="absolute bg-blue-500"
                    style={{ right: -5, top: "50%", width: 10, height: 10, marginTop: -5, cursor: "ew-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "drawing-resize", startClient: { x: e.clientX, y: e.clientY }, startWidth: page.drawingBlock.widthMm });
                    }}
                    title={t("Resize the drawing block")}
                  />
                  <div
                    className="absolute bg-blue-500"
                    style={{ bottom: -5, left: "50%", width: 10, height: 10, marginLeft: -5, cursor: "ns-resize" }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      didMoveRef.current = false;
                      setDragging({ kind: "drawing-height", startClient: { x: e.clientX, y: e.clientY }, startHeight: drawingLayout.heightMm });
                    }}
                    title={t("Stretch the drawing block downwards (the title band grows)")}
                  />
                </>
              )}
            </div>
          )}

          {/* Title block */}
          {page.showTitleBlock && titleBlockLayout && (
            <div className="absolute pointer-events-none" style={{ left: tbLeftPx, top: tbTopPx, width: tbWidthPx, height: tbHeightPx, zIndex: 26 }}>
              <TitleBlockSVG
                tb={titleBlock}
                layout={titleBlockLayout}
                pageNum={pageNum}
                totalPages={floorplanPages.length}
                widthPx={tbWidthPx}
                heightPx={tbHeightPx}
              />
            </div>
          )}

          {/* Empty state */}
          {!underlay && page.symbols.length === 0 && page.notes.length === 0 && page.masks.length === 0 && (page.coverages ?? []).length === 0 && (page.walls ?? []).length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-neutral-400 text-sm pointer-events-none">
              {t("Import the architect's drawing from the toolbar, then drag devices onto it.")}
            </div>
          )}
        </div>
      </div>

      {/* Label placement for the selected symbols */}
      {/* Right-click on a symbol */}
      {symbolMenu && (
        <FloorplanSymbolContextMenu
          page={page}
          x={symbolMenu.x}
          y={symbolMenu.y}
          ids={symbolMenu.ids}
          onSelectCoverage={selectCoverage}
          onSelectDuplicates={(ids) => setSelection({ kind: "symbols", ids })}
          onZeichen={setZeichenFuer}
          onClose={() => setSymbolMenu(null)}
        />
      )}
      {zeichenFuer && (
        <SymbolLibraryPicker
          selectedId={(() => {
            const sym = page.symbols.find((x) => x.id === zeichenFuer[0]);
            const g = sym && page.groups.find((x) => x.id === sym.groupId);
            return sym && g ? zeichenIdVon(sym, g) : undefined;
          })()}
          onPick={(id) => patchFloorplanSymbols(page.id, zeichenPatches(page, zeichenFuer, id))}
          onClose={() => setZeichenFuer(null)}
        />
      )}

      {/* Right-click on a cover */}
      {coverageMenu && (
        <FloorplanCoverageContextMenu
          page={page}
          x={coverageMenu.x}
          y={coverageMenu.y}
          coverageId={coverageMenu.id}
          onClose={() => setCoverageMenu(null)}
        />
      )}

      {objectMenu && (
        <FloorplanObjectContextMenu
          page={page}
          x={objectMenu.x}
          y={objectMenu.y}
          target={objectMenu.target}
          onSelect={(ref) => setSelection(selectionOfRef(ref))}
          onShowProperties={showProperties}
          onEditNote={(id, text) => {
            setSelection({ kind: "note", id });
            setEditingNoteId(id);
            setNoteDraft(text);
          }}
          onCalibrate={() => onToolChange("calibrate")}
          onClose={() => setObjectMenu(null)}
        />
      )}
      {maskMenu && (
        <FloorplanMaskContextMenu
          page={page}
          x={maskMenu.x}
          y={maskMenu.y}
          maskId={maskMenu.id}
          onClose={() => setMaskMenu(null)}
        />
      )}

      {/* Straighten prompt */}
      {tool === "straighten" && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white border border-sky-300 rounded shadow-lg px-3 py-2 text-xs flex items-center gap-2" data-print-hide>
          <span className="text-sky-800">
            {calibPicks.length === 0
              ? t("Click one end of a wall that should run straight across or straight down.")
              : t("Click the other end — the plan turns so this line is straight.")}
          </span>
          <button
            className="px-2 py-0.5 text-neutral-500 hover:text-neutral-800"
            onClick={() => { setCalibPicks([]); onToolChange("select"); }}
          >
            {t("Cancel")}
          </button>
        </div>
      )}

      {/* Calibration prompt */}
      {tool === "calibrate" && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white border border-amber-300 rounded shadow-lg px-3 py-2 text-xs flex items-center gap-2" data-print-hide>
          {calibPicks.length < 2 ? (
            <span className="text-amber-800">
              {calibPicks.length === 0
                ? t("Click the first end of a known dimension on the plan.")
                : t("Click the other end.")}
            </span>
          ) : (
            <>
              <span className="text-neutral-700">{t("That distance is")}</span>
              <input
                autoFocus
                className="w-20 border border-neutral-300 rounded px-1.5 py-0.5 outline-none focus:border-amber-400"
                value={calibInput}
                onChange={(e) => setCalibInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") applyCalibration(); }}
              />
              <span className="text-neutral-700">m</span>
              <button
                className="px-2 py-0.5 bg-amber-600 text-white rounded hover:bg-amber-700"
                onClick={applyCalibration}
              >
                {t("Apply")}
              </button>
            </>
          )}
          <button
            className="px-2 py-0.5 text-neutral-500 hover:text-neutral-800"
            onClick={() => { setCalibPicks([]); onToolChange("select"); }}
          >
            {t("Cancel")}
          </button>
        </div>
      )}

      {/* Measuring read-out */}
      {tool === "measure" && (() => {
        const a = measurePicks[0];
        const b = measurePicks[1] ?? measureCursor;
        const toM = (mm: number) => formatMetres(paperMmToRealMm(Math.abs(mm), page.scaleDenominator));
        return (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white border border-blue-300 rounded shadow-lg px-3 py-2 text-xs flex items-center gap-2" data-print-hide data-testid="floorplan-measure">
            {!a || !b ? (
              <span className="text-blue-800">
                {!a ? t("Click the first point to measure from.") : t("Click the second point.")}
                <span className="text-neutral-500 ml-2">{t("Catches walls and dimensions — hold Alt to place freely.")}</span>
              </span>
            ) : (
              <>
                <span className="text-neutral-700">{t("Distance")}</span>
                <span className="font-semibold text-blue-900" data-testid="floorplan-measure-value">{formatMetres(measureRealDistanceMm(a, b, page.scaleDenominator))}</span>
                <span className="text-neutral-500">
                  {t("{dx} across, {dy} up — at {scale}", { dx: toM(b.x - a.x), dy: toM(b.y - a.y), scale: formatScale(page.scaleDenominator) })}
                </span>
                {measurePicks.length === 2 && (
                  <button
                    className="px-2 py-0.5 bg-blue-600 text-white rounded hover:bg-blue-700"
                    title={t("Keep this measurement on the plan as a dimension line. Select it with the Select tool and press Delete to remove it.")}
                    data-testid="floorplan-measure-keep"
                    onClick={() => {
                      addFloorplanDimension(page.id, { fromMm: measurePicks[0], toMm: measurePicks[1] });
                      setMeasurePicks([]);
                      setMeasureCursor(null);
                    }}
                  >
                    {t("Draw dimension")}
                  </button>
                )}
              </>
            )}
            <button
              className="px-2 py-0.5 text-neutral-500 hover:text-neutral-800"
              onClick={() => { setMeasurePicks([]); onToolChange("select"); }}
            >
              {t("Close")}
            </button>
          </div>
        );
      })()}

      {/* Tool + zoom controls */}
      <div className="absolute bottom-4 right-4 flex items-center gap-1 bg-white/90 border border-neutral-300 rounded shadow px-2 py-1 text-xs select-none" data-print-hide>
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "select" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange("select")}
          title={t("Select and move (Esc)")}
        >
          ⬉ {t("Select")}
        </button>
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "place" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange(tool === "place" ? "select" : "place")}
          title={t("Click the plan to drop symbols of the active group")}
        >
          ✚ {t("Place")}
        </button>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "note" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange(tool === "note" ? "select" : "note")}
          title={t("Click the plan to add a text note (installation hint, remark)")}
        >
          ✎ {t("Note")}
        </button>
        )}
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "measure" ? "bg-blue-100 text-blue-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange(tool === "measure" ? "select" : "measure")}
          title={t("Click two points on the plan to read the distance between them at the plan's scale")}
          data-testid="floorplan-tool-measure"
        >
          📐 {t("Measure")}
        </button>
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "wall" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => { setWallDraft(null); onToolChange(tool === "wall" ? "select" : "wall"); }}
          title={t("Click the plan to trace a wall run — click the last point again or press Enter to finish, Esc to abandon. Set the build-up and thickness in the panel on the right.")}
        >
          ▨ {t("Wall")}
        </button>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "structure" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => { setWallDraft(null); onToolChange(tool === "structure" ? "select" : "structure"); }}
          title={t("Draw a beam or a truss: click along its run, click the last point again or press Enter to finish, Esc to abandon. Type, width and height are set under Properties.")}
          data-testid="floorplan-tool-structure"
        >
          ⧉ {t("Structure")}
        </button>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "room" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => { setWallDraft(null); onToolChange(tool === "room" ? "select" : "room"); }}
          title={t("Draw a room: click its corners one after the other, click the last one again or press Enter to close it, Esc to abandon. A double click inside walls fills the room they close in. On a PDF or DXF plan, Detect on the Rooms layer reads the rooms off the drawing.")}
          data-testid="floorplan-tool-room"
        >
          ▱ {t("Room")}
        </button>
        )}
        {tool === "structure" && (
          <span className="flex items-center rounded border border-emerald-300 overflow-hidden" data-testid="floorplan-structure-kind">
            {(["truss", "beam"] as const).map((k) => (
              <button
                key={k}
                className={`px-1.5 py-0.5 cursor-pointer ${structureKind === k ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
                onClick={() => setStructureKind(k)}
                aria-pressed={structureKind === k}
              >
                {t(STRUCTURE_KIND_LABELS[k])}
              </button>
            ))}
          </span>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "cable" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => { setWallDraft(null); onToolChange(tool === "cable" ? "select" : "cable"); }}
          title={t("Draw a cable (W): click along its way — it catches symbols, ducts and other cables, Shift keeps it square. Click the last point again or press Enter to finish, Esc to abandon.")}
          data-testid="floorplan-tool-cable"
        >
          ⌇ {t("Cable")}
        </button>
        )}
        {tool === "cable" && (
          <span className="flex items-center gap-1" data-testid="floorplan-cable-options">
            <span className="flex items-center rounded border border-emerald-300 overflow-hidden">
              {(["kabel", "kanal", "buehne", "steigepunkt"] as const).map((k) => (
                <button
                  key={k}
                  className={`px-1.5 py-0.5 cursor-pointer ${kabelArt === k ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
                  onClick={() => { setWallDraft(null); setKabelArt(k); }}
                  aria-pressed={kabelArt === k}
                  data-testid={`floorplan-cable-art-${k}`}
                >
                  {k === "kabel" ? t("Cable") : k === "steigepunkt" ? t("Riser point") : t(TRASSE_LABELS[k])}
                </button>
              ))}
            </span>
            {kabelArt === "kabel" && (
              <select
                className="border border-emerald-300 rounded px-1 py-0.5 bg-white text-neutral-700"
                value={kabelVerlegung}
                onChange={(e) => setKabelVerlegung(e.target.value as KabelVerlegung)}
                title={t("How the next cable is laid")}
                data-testid="floorplan-cable-verlegung"
              >
                {KABEL_VERLEGUNGEN.map((v) => <option key={v} value={v}>{t(VERLEGUNG_LABELS[v])}</option>)}
              </select>
            )}
          </span>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "coverage" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange(tool === "coverage" ? "select" : "coverage")}
          title={t("Click the plan to drop a detection area — what a camera sees, what a motion detector reaches. Drag its edge to aim it.")}
        >
          ◔ {t("Coverage")}
        </button>
        )}
        {!isSimulation && (
        <button
          className={`px-2 py-0.5 rounded cursor-pointer ${tool === "erase" ? "bg-emerald-100 text-emerald-800" : "text-neutral-600 hover:bg-neutral-100"}`}
          onClick={() => onToolChange(tool === "erase" ? "select" : "erase")}
          title={t("Drag a white cover over part of the architect's plan to take it out (legend, notes, title block)")}
        >
          ▭ {t("Erase")}
        </button>
        )}
        <div className="border-l border-neutral-200 h-3" />
        <span className="text-neutral-500 px-1" title={t("Drawing scale")}>{formatScale(page.scaleDenominator)}</span>
        <div className="border-l border-neutral-200 h-3" />
        <button className="px-2 py-0.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded cursor-pointer" onClick={fitView}>{t("Fit")}</button>
        <button
          className="w-6 h-6 flex items-center justify-center text-neutral-600 hover:bg-neutral-100 rounded cursor-pointer"
          onClick={() => setViewport(Math.max(0.05, vpRef.current.zoom / 1.25), vpRef.current.pan)}
        >
          −
        </button>
        <span className="w-10 text-center text-neutral-600">{Math.round(zoom * 100)}%</span>
        <button
          className="w-6 h-6 flex items-center justify-center text-neutral-600 hover:bg-neutral-100 rounded cursor-pointer"
          onClick={() => setViewport(Math.min(6, vpRef.current.zoom * 1.25), vpRef.current.pan)}
        >
          +
        </button>
      </div>
    </div>
  );
}
