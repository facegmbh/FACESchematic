import { Klappdreieck } from "./KategorieKopf";
import { DREH_SCHRITT, drehe, istGeraetesymbol, WEISSER_GRUND, zeichenGesperrt, zeichenIdVon, zeichenPatches, zeichenText, zeichenVon, zeichenDerEbene } from "../planZeichen";
import { useEffect, useMemo, useRef, useState } from "react";
import { micCoverageSpecFor } from "../micCoverageData";
import { useSchematicStore, loadSpecLookup } from "../store";
import { clampMicSideM, coverageBoxWidthM, COVERAGE_ASPECT_PRESETS, COVERAGE_MAX_RANGE_M, COVERAGE_MIN_RANGE_M, COVERAGE_MP_PRESETS, DEFAULT_COVERAGE_ASPECT_RATIO, DEFAULT_COVERAGE_OPACITY, coverageApertureDeg,
  coverageLabelOf, coverageColor, coverageOffersOptics, coveragePixelDensityAt, defaultCameraOptics, defaultCoverageForDevice, effectiveRangeM, formatCoverageSpec, isOwnLegendHeading, legendNotesTitleOf, legendShowsCompany, legendTitleOf, legendLinesTitleOf, DEFAULT_SYMBOL_OUTLINE, DEFAULT_SYMBOL_OUTLINE_RATIO, FLOORPLAN_GROUP_COLORS, FLOORPLAN_SYMBOL_SHAPE_LABELS, LABEL_POSITIONS, drawingAreaMm, effectiveLabelTemplate, formatPlanDate, labelPlacementFor, nextDrawingFieldId, nextRevisionIndex, type LabelPosition,
  defaultSymbolShapeFor,
  footprintSidesMm,
  clampRotateStep,
  rotateStepOf,
  MAX_ROTATE_STEP_DEG,
  MIN_ROTATE_STEP_DEG,
} from "../floorplan";
import { bridgePartnerSuffix, channelShortLabel, computeLineLoads, legendShowsLines, type LineLoadRow } from "../speakerLines";
import { LINE_MODE_LABELS, LOAD_LIMITER_LABELS, LOAD_STATUS_LABELS, defaultTapW, formatHeadroom, formatOhm, formatWatt, type LoadStatus } from "../speakerLoad";
import { COVERAGE_SHAPES, DORI_LEVELS, DORI_PX_PER_M, FLOORPLAN_SYMBOL_SHAPES, SPEAKER_LINE_MODES,
  DEFAULT_HEATMAP, RSSI_STEPS, WALL_MATERIALS, WALL_MATERIAL_COLORS, WALL_MATERIAL_DEFAULTS,
  WALL_MATERIAL_LABELS, WALL_THICKNESS_PRESETS_MM, WIFI_BANDS, WIFI_BAND_LABELS } from "../types";
import { collectAccessPoints, coveredFraction, computeHeatmap, planningRadiusM, rangeForRssiM, wallAttenuationDb } from "../wifiCoverage";
import { getTemplateById as lookupTemplate } from "../templateApi";
import { symbolLibraryName } from "../symbolLibrary";
import SymbolLibraryPicker from "./SymbolLibraryPicker";
import FloorplanProjectionPanel from "./FloorplanProjectionPanel";
import FloorplanDisplayPanel from "./FloorplanDisplayPanel";
import { FLOORPLAN_PANEL_TABS, tabForSelection, useFloorplanPanelTab, type FloorplanPanelTab } from "../floorplanPanelTab";
import MicCoverageRows from "./MicCoverageRows";
import FloorplanSplRows from "./FloorplanSplRows";
import type { CoverageShape, DoriLevel, DeviceData, WallMaterial, FloorplanCoverage, FloorplanDrawingBlock, FloorplanPage, FloorplanRevision, FloorplanSymbol, FloorplanSymbolGroup, SpeakerLineMode } from "../types";
import { importLegendImage, importSymbolImage } from "../floorplanUnderlay";
import { getTemplateById } from "../templateApi";
import { useSpeakerLookup } from "../useSplKey";
import { fixedCoverageFields, fixedDetectionOf, fixesRange, matchesDetection } from "../coverageLock";
import FloorplanStromkreisField from "./FloorplanStromkreisField";
import FloorplanDatenField from "./FloorplanDatenField";
import { SteigepunktProperties } from "./FloorplanSteigepunkte";
import { RaumEbene, RaumProperties } from "./FloorplanRaeume";
import { raumAn, raumTitel } from "../raeume";
import { CableProperties, KabelEbene, MontagehoeheField, TrasseProperties } from "./FloorplanCableProperties";
import { toteVerweise } from "../verteiler/verbraucher";
import FloorplanSymbolSvg from "./FloorplanSymbolSvg";
import type { Selection } from "./FloorplanRenderer";
import { FLOORPLAN_TOKENS } from "../types";
import { useT } from "../i18n";
import HelpTip from "./HelpTip";
import { PanelResizeHandle, PanelSplitHandle, usePanelHeight, usePanelWidth } from "./PanelResizeHandle";
import { STRUCTURE_KIND_LABELS } from "./FloorplanStructureLayer";
import { structureLengthM, structureStyle, structureTitle, structureWidthMm, trussTypeOf } from "../floorplanStructures";
import { DEFAULT_TRUSS_TYPE, FLOORPLAN_STRUCTURE_KINDS, STRUCTURE_STYLE_KEYS, TRUSS_TYPES, type FloorplanStructure } from "../types";

interface Props {
  page: FloorplanPage;
  /** Amplifier line the next symbols are numbered on — a line card can make itself active. */
  activeLine: string;
  onActiveLineChange: (line: string) => void;
  /** Group new symbols are placed into. */
  activeGroupId: string | null;
  onActiveGroupChange: (groupId: string | null) => void;
  /** What is selected on the sheet — the panel edits it at the top. */
  selection: Selection;
  onSelectionChange: (selection: Selection) => void;
}

const STATUS_CLASS: Record<LoadStatus, string> = {
  ok: "bg-emerald-100 text-emerald-800 border-emerald-200",
  nearing: "bg-amber-100 text-amber-800 border-amber-200",
  exceeds: "bg-red-100 text-red-800 border-red-200",
  unsupported: "bg-red-100 text-red-800 border-red-200",
  "no-data": "bg-[var(--color-bg)] text-[var(--color-text-muted)] border-[var(--color-border)]",
  empty: "bg-[var(--color-bg)] text-[var(--color-text-muted)] border-[var(--color-border)]",
};

function StatusBadge({ status, title }: { status: LoadStatus; title?: string }) {
  const t = useT();
  return (
    <span className={`shrink-0 px-1 rounded border ${STATUS_CLASS[status]}`} style={{ fontSize: 9 }} title={title}>
      {t(LOAD_STATUS_LABELS[status])}
    </span>
  );
}

/** Right panel of a floorplan page, laid out like a CAD program's: the layers (symbol
 *  groups) pinned at the top, and below them three tabs — Properties (the selection, or the
 *  active layer when nothing is selected), Planning (execution plan, walls, Wi-Fi,
 *  materials, coverage areas) and Sheet (numbering, amplifier lines, legend box, drawing
 *  block, erased areas, notes). Selecting something on the sheet turns to its tab. Folds
 *  to a rail. */
/** Does this symbol have a picture to plan — and is it a projector's or a display's? A
 *  projection that already exists decides; otherwise the device type and the symbol's shape. */
function plansPicture(
  page: FloorplanPage,
  symbol: FloorplanSymbol,
  group: FloorplanSymbolGroup | undefined,
  device: DeviceData | undefined,
): "projector" | "display" | null {
  const existing = (page.projections ?? []).find((pr) => pr.symbolId === symbol.id);
  if (existing) return existing.kind === "display" ? "display" : "projector";
  if (device?.deviceType === "projector") return "projector";
  if (group?.shape === "display" || defaultSymbolShapeFor(device?.deviceType) === "display") return "display";
  return null;
}

export default function FloorplanOptionsPanel({ page, activeLine, onActiveLineChange, activeGroupId, onActiveGroupChange, selection, onSelectionChange }: Props) {
  const t = useT();
  const [width, setWidth, resetWidth] = usePanelWidth("faceschematic.floorplanPanelWidth", 256);
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const syncFloorplanLines = useSchematicStore((s) => s.syncFloorplanLines);
  const updateFloorplanLine = useSchematicStore((s) => s.updateFloorplanLine);
  const removeFloorplanLine = useSchematicStore((s) => s.removeFloorplanLine);
  const renumberFloorplanLine = useSchematicStore((s) => s.renumberFloorplanLine);
  const updateFloorplanLegend = useSchematicStore((s) => s.updateFloorplanLegend);
  const updateFloorplanDrawingBlock = useSchematicStore((s) => s.updateFloorplanDrawingBlock);
  const addFloorplanNote = useSchematicStore((s) => s.addFloorplanNote);
  const updateFloorplanNote = useSchematicStore((s) => s.updateFloorplanNote);
  const removeFloorplanNote = useSchematicStore((s) => s.removeFloorplanNote);
  const removeFloorplanMask = useSchematicStore((s) => s.removeFloorplanMask);
  const updateFloorplanMask = useSchematicStore((s) => s.updateFloorplanMask);
  const addFloorplanCoverage = useSchematicStore((s) => s.addFloorplanCoverage);
  const updateFloorplanCoverage = useSchematicStore((s) => s.updateFloorplanCoverage);
  const removeFloorplanCoverage = useSchematicStore((s) => s.removeFloorplanCoverage);
  const addFloorplanWall = useSchematicStore((s) => s.addFloorplanWall);
  const updateFloorplanWall = useSchematicStore((s) => s.updateFloorplanWall);
  const removeFloorplanWall = useSchematicStore((s) => s.removeFloorplanWall);
  const addFloorplanStructures = useSchematicStore((s) => s.addFloorplanStructures);
  const updateFloorplanStructure = useSchematicStore((s) => s.updateFloorplanStructure);
  const removeFloorplanStructure = useSchematicStore((s) => s.removeFloorplanStructure);
  const updateFloorplanHeatmap = useSchematicStore((s) => s.updateFloorplanHeatmap);
  const wallMaterials = useSchematicStore((s) => s.wallMaterials);
  const setWallMaterial = useSchematicStore((s) => s.setWallMaterial);
  const addFloorplanGroup = useSchematicStore((s) => s.addFloorplanGroup);
  const updateFloorplanGroup = useSchematicStore((s) => s.updateFloorplanGroup);
  const removeFloorplanGroup = useSchematicStore((s) => s.removeFloorplanGroup);
  const renumberFloorplanGroup = useSchematicStore((s) => s.renumberFloorplanGroup);
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const rotateStep = rotateStepOf(page);
  const updateFloorplanSymbol = useSchematicStore((s) => s.updateFloorplanSymbol);
  const updateFloorplanSymbols = useSchematicStore((s) => s.updateFloorplanSymbols);
  const removeFloorplanSymbol = useSchematicStore((s) => s.removeFloorplanSymbol);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const speakerLookup = useSpeakerLookup(page);
  const addToast = useSchematicStore((s) => s.addToast);
  const lineReport = useMemo(() => computeLineLoads(page, nodes, edges, loadSpecLookup({ customTemplates })), [page, nodes, edges, customTemplates]);
  const lines = lineReport.rows;
  const channelOptions = useMemo(
    () => lineReport.schematicAmps.flatMap((amp) => amp.channels.map((ch) => ({ key: `${ch.ampNodeId}::${ch.portId}`, ch, label: `${amp.label} · ${channelShortLabel(ch)} (${ch.speakerNodeIds.length})` }))),
    [lineReport.schematicAmps],
  );
  const specLookup = useMemo(() => loadSpecLookup({ customTemplates }), [customTemplates]);
  const handleSyncLines = () => {
    const res = syncFloorplanLines(page.id);
    if (lineReport.schematicAmps.length === 0) addToast(t("No amplifier with speaker-level outputs on the schematic."), "info");
    else if (res.addedLineNos.length === 0 && res.relabeledCount === 0) addToast(t("Lines already match the schematic."), "info");
    else {
      const added = res.addedLineNos.length === 1 ? t("1 line added") : t("{n} lines added", { n: res.addedLineNos.length });
      const renumbered = res.relabeledCount === 1 ? t("1 symbol renumbered") : t("{n} symbols renumbered", { n: res.relabeledCount });
      addToast(`${added}, ${renumbered}.`, "success");
    }
  };

  const allPages = useSchematicStore((s) => s.pages);
  const stromkreisZahl = page.symbols.filter((s) => s.stromkreis).length;
  const toteStromkreise = useMemo(
    () => (stromkreisZahl ? toteVerweise(allPages).filter((v) => v.planId === page.id).length : 0),
    [allPages, page.id, stromkreisZahl],
  );

  const block = page.drawingBlock;
  const patchBlock = (patch: Partial<FloorplanDrawingBlock>) => updateFloorplanDrawingBlock(page.id, patch);
  const patchRevision = (i: number, patch: Partial<FloorplanRevision>) =>
    patchBlock({ revisions: block.revisions.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const notesText = (page.legend.notes ?? []).join("\n");

  const [collapsed, setCollapsed] = useState(false);
  const tab = useFloorplanPanelTab((s) => s.tab);
  const setTab = useFloorplanPanelTab((s) => s.setTab);
  // Selecting something on the sheet turns the panel to where it is set: its properties,
  // or the sheet tab for the legend box and the drawing block. Each new selection turns it
  // once; a tab the planner picks afterwards stays.
  const selectionKey = selection.kind === "symbols" ? `symbols:${selection.ids.join(",")}` : "id" in selection ? `${selection.kind}:${selection.id}` : selection.kind;
  const selectionTab = tabForSelection(selection.kind);
  useEffect(() => {
    if (selectionTab) setTab(selectionTab);
  }, [selectionKey, selectionTab, setTab]);
  // "Edit symbol…" opens the layer's settings under a selected symbol; a new selection closes them.
  const [groupEditorOpen, setGroupEditorOpen] = useState(false);
  useEffect(() => setGroupEditorOpen(false), [selectionKey]);
  // How much of the panel the pinned layers may take before they scroll on their own.
  const [layersHeight, setLayersHeight, resetLayersHeight] = usePanelHeight("faceschematic.floorplanLayersHeight", 180);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageTargetGroupRef = useRef<string | null>(null);
  const symbolImageInputRef = useRef<HTMLInputElement>(null);
  const symbolImageTargetRef = useRef<string | null>(null);
  // Lines belong to the groups that number per line (the speakers) — and to any symbol
  // that already carries one. Other trades on the same plan never see the field.
  const anyLineGroup = page.groups.some((g) => g.numbering === "line");
  const numbersPerLine = (sym: FloorplanSymbol) =>
    Boolean(sym.lineNo) || page.groups.find((g) => g.id === sym.groupId)?.numbering === "line";

  const symbolCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const sym of page.symbols) m.set(sym.groupId, (m.get(sym.groupId) ?? 0) + 1);
    return m;
  }, [page.symbols]);

  /** A click on a layer: place on it from now on, and show its settings — which means
   *  letting go of whatever was selected, since Properties shows the selection first. */
  const pickLayer = (groupId: string) => {
    onActiveGroupChange(groupId);
    if (selection.kind !== "none") onSelectionChange({ kind: "none" });
    setTab("properties");
  };

  const handleAddGroup = () => {
    const id = addFloorplanGroup(page.id, {});
    pickLayer(id);
  };

  const handleImagePicked = async (file: File | undefined) => {
    const groupId = imageTargetGroupRef.current;
    if (!file || !groupId) return;
    try {
      updateFloorplanGroup(page.id, groupId, { imageSrc: await importLegendImage(file) });
    } catch (e) {
      addToast(e instanceof Error ? e.message : t("Could not load that image."), "error");
    }
  };

  /** Group whose BHE symbol is being picked, or null while the dialog is closed. */
  const [libraryPickerGroupId, setLibraryPickerGroupId] = useState<string | null>(null);
  /** The symbols "Zeichen…" is choosing a picture for. */
  const [zeichenFuer, setZeichenFuer] = useState<string[] | null>(null);
  const patchFloorplanSymbols = useSchematicStore((s) => s.patchFloorplanSymbols);

  const handleSymbolImagePicked = async (file: File | undefined) => {
    const groupId = symbolImageTargetRef.current;
    if (!file || !groupId) return;
    try {
      updateFloorplanGroup(page.id, groupId, { symbolImageSrc: await importSymbolImage(file) });
    } catch (e) {
      addToast(e instanceof Error ? e.message : t("Could not load that symbol image."), "error");
    }
  };

  // The selected symbols, in the order they sit on the plan.
  const selectedSymbols = useMemo(
    () => (selection.kind === "symbols" ? page.symbols.filter((sym) => selection.ids.includes(sym.id)) : []),
    [selection, page.symbols],
  );

  if (collapsed) {
    return (
      <div className="w-8 bg-[var(--color-surface)] border-l border-[var(--color-border)] flex flex-col items-center h-full" data-print-hide>
        <button
          onClick={() => setCollapsed(false)}
          className="py-3 cursor-pointer hover:bg-[var(--color-surface-hover)] w-full flex justify-center transition-colors"
          title={t("Layers and properties")}
        >
          <svg viewBox="0 0 16 16" className="w-4 h-4 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M10 3l-5 5 5 5" />
          </svg>
        </button>
        <div
          className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-2 select-none"
          style={{ writingMode: "vertical-rl" }}
        >
          {t("Layers and properties")}
        </div>
      </div>
    );
  }

  /** The settings of one coverage area. Shown with its device when the area hangs on one —
   *  clicking an area selects the camera it belongs to, and what it sees is set right
   *  there (asked for 30.11.2026: "die hängt ja immer an der Kamera") — and on the
   *  Planning tab for a free-standing area. */
  const renderCoverageEditor = (coverage: FloorplanCoverage, embedded = false) => {
    const patch = (p: Parameters<typeof updateFloorplanCoverage>[2]) => updateFloorplanCoverage(page.id, coverage.id, p);
    const anchoredTo = coverage.symbolId ? page.symbols.find((sym) => sym.id === coverage.symbolId) : undefined;
    // What the area hangs on decides which controls make sense: an access point has
    // no lens, so nothing about computing a reach from one belongs on its panel.
    const anchoredDevice = anchoredTo?.deviceNodeId ? nodes.find((n) => n.id === anchoredTo.deviceNodeId) : undefined;
    const anchoredType = (anchoredDevice?.data as DeviceData | undefined)?.deviceType;
    const offersOptics = coverageOffersOptics(coverage, anchoredType);
    const shapeLabels: Record<CoverageShape, string> = {
      sector: t("Sector"),
      circle: t("Circle"),
      rect: t("Corridor"),
      box: t("Rectangle"),
    };
    const isMic = coverage.shape === "box" && Boolean(coverage.mic);
    const sizeLocked = isMic && Boolean(coverage.mic?.fixed);
    // A detector's lens has no zoom: shape, angle and width are the maker's, not a field.
    const fixed = fixedDetectionOf(coverage, page, nodes, customTemplates, speakerLookup);
    const fixedTitle = fixed ? t("Fixed by the device") : undefined;
    const rangeFixed = fixesRange(fixed);
    const lensFixed = Boolean(fixed?.lens);
    return (
      <details className="border-b-2 border-sky-400/60 bg-sky-500/5" open>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {embedded ? t("Coverage") : t("Selected coverage")}
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="shrink-0 rounded-sm border border-[var(--color-border)]"
              style={{ width: 18, height: 18, background: coverageColor(coverage, page.groups), opacity: coverage.opacity ?? DEFAULT_COVERAGE_OPACITY }}
            />
            <div className="min-w-0">
              <div className="font-semibold text-[var(--color-text)] truncate">{coverageLabelOf(coverage, page.symbols) || t("Coverage")}</div>
              <div className="text-[var(--color-text-muted)] truncate" style={{ fontSize: 10 }}>
                {formatCoverageSpec(coverage)}
                {anchoredTo ? ` · ${t("follows")} ${anchoredTo.label}` : ` · ${t("free-standing")}`}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <span className="shrink-0 w-[5.25rem] leading-tight">{t("Caption")}</span>
            <input
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
              value={coverage.ownLabel ? coverage.label ?? "" : ""}
              placeholder={anchoredTo ? anchoredTo.label : t("e.g. BM 1")}
              onChange={(e) => patch(e.target.value
                ? { label: e.target.value, ownLabel: true }
                : { label: undefined, ownLabel: undefined })}
              title={anchoredTo
                ? t("Printed just past the area's far edge. Empty means it takes the device's number and keeps taking it — renumber the device and this follows.")
                : t("Printed just past the area's far edge. Leave empty for an unlabelled area.")}
            />
          </label>

          {!isMic && <label className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <span className="shrink-0 w-[5.25rem] leading-tight">{t("Shape")}</span>
            <select
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 disabled:opacity-60"
              disabled={Boolean(fixed)}
              title={fixedTitle}
              data-testid="coverage-shape"
              value={coverage.shape}
              onChange={(e) => {
                const shape = e.target.value as CoverageShape;
                // A shape needs its own field filled, or it would draw nothing.
                patch({
                  shape,
                  apertureDeg: shape === "sector" ? coverageApertureDeg(coverage) : coverage.apertureDeg,
                  widthM: shape === "rect" ? (coverage.widthM ?? 2) : coverage.widthM,
                  mic: shape === "box" ? coverage.mic : undefined,
                });
              }}
            >
              {COVERAGE_SHAPES.map((sh) => <option key={sh} value={sh}>{shapeLabels[sh]}</option>)}
            </select>
          </label>}

          {/* A camera is set by its lens; everything else by a measured reach. */}
          {offersOptics && !isMic && (
            <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={t("A camera has no range of its own — it has pixels spread over an angle. Switch this on and the reach is computed from the megapixels, the opening angle and the DORI level you need.")}>
              <input
                type="checkbox"
                checked={Boolean(coverage.optics)}
                disabled={lensFixed}
                onChange={(e) => patch({ optics: e.target.checked ? defaultCameraOptics() : undefined })}
              />
              <span>{t("Camera — compute the reach from the lens")}</span>
            </label>
          )}

          {coverage.optics ? (() => {
            const optics = coverage.optics;
            const hfov = coverageApertureDeg(coverage);
            const reach = effectiveRangeM(coverage);
            const doriLabels: Record<DoriLevel, string> = {
              detect: t("Detect"),
              observe: t("Observe"),
              recognise: t("Recognise"),
              identify: t("Identify"),
            };
            return (
              <>
                <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Sensor resolution as the datasheet states it. More megapixels spread over the same angle reach further.")}>
                  <span className="shrink-0 w-[5.25rem] leading-tight">{t("Sensor")}</span>
                  <input
                    type="number"
                    step={1}
                    min={0.3}
                    max={64}
                    disabled={lensFixed}
                    title={fixedTitle}
                    data-testid="coverage-megapixels"
                    className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 disabled:opacity-60"
                    value={optics.megapixels}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > 0) patch({ optics: { ...optics, megapixels: v } });
                    }}
                  />
                  <span style={{ fontSize: 10 }}>MP</span>
                  <select
                    className="min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 disabled:opacity-60"
                    disabled={lensFixed}
                    value={optics.aspectRatio ?? DEFAULT_COVERAGE_ASPECT_RATIO}
                    onChange={(e) => patch({ optics: { ...optics, aspectRatio: Number(e.target.value) } })}
                    title={t("Sensor aspect ratio — it decides how the megapixels split into width and height.")}
                  >
                    {COVERAGE_ASPECT_PRESETS.map((a) => <option key={a.label} value={a.value}>{a.label}</option>)}
                  </select>
                </label>

                {!lensFixed && <div className="flex items-center gap-1 pl-14">
                  {COVERAGE_MP_PRESETS.map((mp) => (
                    <button
                      key={mp}
                      className={`px-1.5 py-0.5 rounded border ${Math.abs(optics.megapixels - mp) < 0.05 ? "border-sky-400 text-sky-700 bg-sky-500/10" : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-sky-300"}`}
                      onClick={() => patch({ optics: { ...optics, megapixels: mp } })}
                      style={{ fontSize: 10 }}
                    >
                      {mp}
                    </button>
                  ))}
                </div>}

                <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("How much of the picture a person has to fill. Identify needs four times the pixel density of Observe, so it reaches half as far.")}>
                  <span className="shrink-0 w-[5.25rem] leading-tight">{t("Purpose")}</span>
                  <select
                    className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={optics.dori}
                    onChange={(e) => patch({ optics: { ...optics, dori: e.target.value as DoriLevel } })}
                  >
                    {DORI_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>{doriLabels[lvl]} — {DORI_PX_PER_M[lvl]} px/m</option>
                    ))}
                  </select>
                </label>

                {/* The computed reach, read-only on purpose: it is a result, not a field. */}
                <div className="rounded border border-sky-300 bg-sky-500/5 px-1.5 py-1 text-[var(--color-text)]">
                  <div className="flex items-baseline gap-1">
                    <span className="font-semibold tabular-nums" style={{ fontSize: 13 }}>{reach.toFixed(1)} m</span>
                    <span className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                      {t("at")} {Math.round(hfov)}° · {doriLabels[optics.dori]}
                    </span>
                  </div>
                  <div className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                    {t("{n} px/m at 5 m", { n: Math.round(coveragePixelDensityAt(optics, hfov, 5)) })}
                    {" · "}
                    {t("{n} px/m at 10 m", { n: Math.round(coveragePixelDensityAt(optics, hfov, 10)) })}
                  </div>
                </div>
              </>
            );
          })() : (
            <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Reach on site, in metres — the number off the datasheet. It is converted through the drawing scale, so it stays true when the plan is re-scaled.")}>
              <span className="shrink-0 w-[5.25rem] leading-tight">{coverage.shape === "box" ? t("Length") : t("Range")}</span>
              <input
                type="number"
                step={0.5}
                min={COVERAGE_MIN_RANGE_M}
                max={COVERAGE_MAX_RANGE_M}
                disabled={sizeLocked || rangeFixed}
                title={rangeFixed ? fixedTitle : undefined}
                data-testid="coverage-length"
                className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 disabled:opacity-60"
                value={coverage.rangeM}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) patch({ rangeM: isMic ? clampMicSideM(coverage.mic, v) : Math.min(COVERAGE_MAX_RANGE_M, Math.max(COVERAGE_MIN_RANGE_M, v)) });
                }}
              />
              <span style={{ fontSize: 10 }}>m</span>
            </label>
          )}

          {coverage.shape === "sector" && (
            <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={fixedTitle ?? t("Opening angle — a wide-angle PIR's 90°, a lens's horizontal field of view. 360° covers the full circle.")}>
              <span className="shrink-0 w-[5.25rem] leading-tight">{coverage.optics ? t("Lens") : t("Angle")}</span>
              <input
                type="range"
                min={5}
                max={360}
                step={5}
                disabled={Boolean(fixed)}
                data-testid="coverage-angle"
                value={coverageApertureDeg(coverage)}
                onChange={(e) => patch({ apertureDeg: Number(e.target.value) })}
                className="flex-1 min-w-0 disabled:opacity-60"
              />
              <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{Math.round(coverageApertureDeg(coverage))}°</span>
            </label>
          )}

          {/* A drawing from before the lock may carry a typed angle: one click puts the maker's back. */}
          {fixed && !matchesDetection(coverage, fixed) && (
            <button
              type="button"
              data-testid="coverage-reset-fixed"
              className="self-start rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
              onClick={() => patch(fixedCoverageFields(fixed, coverage))}
            >
              {t("Manufacturer's value")}
            </button>
          )}

          {(coverage.shape === "rect" || coverage.shape === "box") && (
            <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={coverage.shape === "box" ? t("How wide the area is, in metres on site.") : t("How wide the corridor is, in metres on site.")}>
              <span className="shrink-0 w-[5.25rem] leading-tight">{t("Width")}</span>
              <input
                type="number"
                step={0.5}
                min={0.1}
                disabled={sizeLocked || (Boolean(fixed) && coverage.shape === "rect")}
                data-testid="coverage-width"
                className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 disabled:opacity-60"
                value={coverage.shape === "box" ? coverageBoxWidthM(coverage) : coverage.widthM ?? 2}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v > 0) patch({ widthM: isMic ? clampMicSideM(coverage.mic, v) : v });
                }}
              />
              <span style={{ fontSize: 10 }}>m</span>
            </label>
          )}

          {coverage.shape !== "circle" && (
            <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={anchoredTo
              ? t("Offset on top of the device's own rotation — 0° means the area faces exactly where the device faces.")
              : t("Direction the area faces, in degrees clockwise. 0° points to the right of the sheet.")}>
              <span className="shrink-0 w-[5.25rem] leading-tight">{anchoredTo ? t("Offset") : t("Facing")}</span>
              <input
                type="number"
                step={5}
                className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                value={Math.round(coverage.rotationDeg ?? 0)}
                onChange={(e) => patch({ rotationDeg: Number(e.target.value) || 0 })}
              />
              <span style={{ fontSize: 10 }}>°</span>
            </label>
          )}

          {isMic && <MicCoverageRows page={page} coverage={coverage} patch={patch} />}

          <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Areas overlap constantly — two detectors on one room is normal. A light fill keeps the overlap readable.")}>
            <span className="shrink-0 w-[5.25rem] leading-tight">{t("Opacity")}</span>
            <input
              type="range"
              min={0.05}
              max={0.8}
              step={0.05}
              value={coverage.opacity ?? DEFAULT_COVERAGE_OPACITY}
              onChange={(e) => patch({ opacity: Number(e.target.value) })}
              className="flex-1 min-w-0"
            />
            <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{Math.round((coverage.opacity ?? DEFAULT_COVERAGE_OPACITY) * 100)}%</span>
          </label>

          <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Its own color, or the group's when left on automatic — that keeps the detector plan and the camera plan telling themselves apart.")}>
            <span className="shrink-0 w-[5.25rem] leading-tight">{t("Color")}</span>
            <input
              type="color"
              className="w-8 h-6 bg-transparent border border-[var(--color-border)] rounded cursor-pointer"
              value={coverageColor(coverage, page.groups)}
              onChange={(e) => patch({ color: e.target.value })}
            />
            {coverage.color && (
              <button
                className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                onClick={() => patch({ color: undefined })}
                title={t("Back to the group's color")}
              >
                {t("Auto")}
              </button>
            )}
          </label>

          <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
            <input
              type="checkbox"
              checked={coverage.showOutline !== false}
              onChange={(e) => patch({ showOutline: e.target.checked ? undefined : false })}
            />
            <span>{t("Draw the boundary line")}</span>
          </label>

          <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Filing the area under a group makes it switch off with that group's layer, so one drawing yields a detector sheet and a camera sheet.")}>
            <span className="shrink-0 w-[5.25rem] leading-tight">{t("Layer")}</span>
            <select
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
              value={coverage.groupId ?? ""}
              onChange={(e) => patch({ groupId: e.target.value || undefined })}
            >
              <option value="">{t("— always shown —")}</option>
              {page.groups.map((g) => <option key={g.id} value={g.id}>{g.label || t("(unnamed)")}</option>)}
            </select>
          </label>

          <div className="flex items-center gap-1 pt-0.5">
            <button
              className={`px-1.5 py-0.5 rounded border ${coverage.locked ? "border-emerald-300 text-emerald-700" : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-emerald-400"}`}
              onClick={() => patch({ locked: coverage.locked ? undefined : true })}
              title={coverage.locked ? t("Locked — click to let it be dragged and aimed again") : t("Lock it so placing symbols inside it cannot nudge it")}
            >
              {coverage.locked ? "🔒" : "🔓"}
            </button>
            {anchoredTo && (
              <button
                className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-emerald-400 hover:text-emerald-700"
                onClick={() => patch({ symbolId: undefined, positionMm: { ...anchoredTo.positionMm } })}
                title={t("The area stays where it is but stops following the device.")}
              >
                {t("Detach")}
              </button>
            )}
            <button
              className="ml-auto px-1.5 py-0.5 rounded border border-transparent text-red-600 hover:bg-red-500/10 hover:border-red-200"
              onClick={() => {
                removeFloorplanCoverage(page.id, coverage.id);
                // On the device's panel the device stays selected; only the area goes.
                if (!embedded) onSelectionChange({ kind: "none" });
              }}
              title={t("Remove coverage")}
            >
              {t("Delete")}
            </button>
          </div>
        </div>
      </details>
    );
  };


  /** One cover over the underlay: lock, turn, fade. In the sheet tab's list, and on its own
   *  under Properties while it is selected. */
  const renderMaskCard = (m: FloorplanPage["masks"][number], i: number) => (
            <div key={m.id} className="border border-[var(--color-border)] rounded px-1.5 py-1 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[var(--color-text)]">
                <span>{t("Cover {n}", { n: i + 1 })} · {Math.round(m.sizeMm.w)} × {Math.round(m.sizeMm.h)} mm</span>
                <button
                  className={`px-1 shrink-0 ${m.locked ? "text-emerald-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
                  onClick={() => updateFloorplanMask(page.id, m.id, { locked: m.locked ? undefined : true })}
                  title={m.locked ? t("Locked — click to let it be dragged again") : t("Lock it so placing symbols cannot nudge it")}
                >
                  {m.locked ? "🔒" : "🔓"}
                </button>
                <button className="px-1 text-[var(--color-text-muted)] hover:text-red-600" onClick={() => removeFloorplanMask(page.id, m.id)} title={t("Remove cover")}>✕</button>
              </div>
              <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                <span className="shrink-0" style={{ fontSize: 10 }}>{t("Turn")}</span>
                <button
                  className="px-1 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                  onClick={() => updateFloorplanMask(page.id, m.id, { rotationDeg: (m.rotationDeg ?? 0) - rotateStep })}
                  title={t("Turn {deg}° counter-clockwise (Shift+R)", { deg: rotateStep })}
                >
                  ⟲
                </button>
                <input
                  type="number"
                  step={5}
                  className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={m.rotationDeg ?? 0}
                  onChange={(e) => updateFloorplanMask(page.id, m.id, { rotationDeg: Number(e.target.value) || 0 })}
                  title={t("Rotation in degrees clockwise — an architect's title block is not always square to the sheet. Resize the cover before turning it: the corner handle measures in the cover's unturned frame.")}
                />
                <button
                  className="px-1 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                  onClick={() => updateFloorplanMask(page.id, m.id, { rotationDeg: (m.rotationDeg ?? 0) + rotateStep })}
                  title={t("Turn {deg}° clockwise (R)", { deg: rotateStep })}
                >
                  ⟳
                </button>
                <span style={{ fontSize: 10 }}>°</span>
              </div>
              <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={t("Below 1 the cover fades what is underneath instead of erasing it — a way to quiet the architect's linework without losing it.")}>
                <span className="shrink-0" style={{ fontSize: 10 }}>{t("Opacity")}</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={m.opacity ?? 1}
                  onChange={(e) => updateFloorplanMask(page.id, m.id, { opacity: Number(e.target.value) })}
                  className="flex-1 min-w-0"
                />
                <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{Math.round((m.opacity ?? 1) * 100)}%</span>
              </label>
            </div>
  );

  /** One note on the sheet: text, size, colour, box. */
  const renderNoteCard = (n: FloorplanPage["notes"][number]) => (
            <div key={n.id} className="border border-[var(--color-border)] rounded p-1.5 flex flex-col gap-1">
              <textarea
                className="w-full border border-[var(--color-border)] rounded px-1.5 py-1 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-y"
                rows={2}
                value={n.text}
                onChange={(e) => updateFloorplanNote(page.id, n.id, { text: e.target.value })}
                data-allow-scroll
              />
              <div className="flex items-center gap-2 text-[var(--color-text)]">
                <label className="flex items-center gap-1" title={t("Font size (mm)")}>
                  <input type="number" className="w-12 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400" min={1} max={20} step={0.2} value={n.fontSizeMm} onChange={(e) => updateFloorplanNote(page.id, n.id, { fontSizeMm: Number(e.target.value) || 2.8 })} />
                  mm
                </label>
                <input type="color" className="w-6 h-5 border border-[var(--color-border)] rounded cursor-pointer" value={n.color ?? "#111111"} onChange={(e) => updateFloorplanNote(page.id, n.id, { color: e.target.value })} title={t("Text color")} />
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={Boolean(n.boxed)} onChange={(e) => updateFloorplanNote(page.id, n.id, { boxed: e.target.checked })} />
                  {t("Box")}
                </label>
                <div className="flex-1" />
                <button className="px-1 text-[var(--color-text-muted)] hover:text-red-600" onClick={() => removeFloorplanNote(page.id, n.id)} title={t("Delete note")}>✕</button>
              </div>
            </div>
  );

  /** A selected beam or truss: kind, truss system, width, underside height, label, layer. */
  const renderStructureEditor = (st: NonNullable<FloorplanPage["structures"]>[number]) => {
    const patch = (p: Partial<Omit<FloorplanStructure, "id">>) => updateFloorplanStructure(page.id, st.id, p);
    const lengthM = structureLengthM(st, page.scaleDenominator);
    const style = structureStyle(st);
    const sameKind = (page.structures ?? []).filter((o) => o.kind === st.kind);
    const row = "flex items-center gap-1.5 text-[var(--color-text-muted)]";
    const label = "shrink-0 w-[5.25rem] leading-tight";
    const input = "border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";
    return (
      <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-slate-400/60 bg-slate-500/5" data-testid="structure-properties">
        <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Structure")}</div>
        <div className="text-[var(--color-text)] font-semibold truncate">
          {structureTitle(st, page.scaleDenominator, t(STRUCTURE_KIND_LABELS[st.kind]))}
        </div>
        <div className="flex items-center gap-0.5" role="radiogroup">
          {FLOORPLAN_STRUCTURE_KINDS.map((k) => (
            <button
              key={k}
              role="radio"
              aria-checked={st.kind === k}
              className={`px-1.5 py-0.5 rounded border ${st.kind === k ? "border-slate-500 bg-slate-500/15 text-[var(--color-text)]" : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-slate-400"}`}
              onClick={() => patch(k === "truss" ? { kind: k, trussType: st.trussType ?? DEFAULT_TRUSS_TYPE, widthMm: undefined } : { kind: k, widthMm: st.widthMm })}
            >
              {t(STRUCTURE_KIND_LABELS[k])}
            </button>
          ))}
        </div>
        {st.kind === "truss" && (
          <label className={row}>
            <span className={label}>{t("Truss type")}</span>
            <select
              className={`flex-1 min-w-0 ${input}`}
              value={trussTypeOf(st).id}
              onChange={(e) => patch({ trussType: e.target.value, widthMm: undefined })}
              data-testid="structure-truss-type"
            >
              {TRUSS_TYPES.map((tt) => <option key={tt.id} value={tt.id}>{tt.label} · {tt.widthMm} mm</option>)}
            </select>
          </label>
        )}
        <label className={row} title={t("Real width in millimetres; drawn to the plan's scale.")}>
          <span className={label}>{t("Width")}</span>
          <input
            type="number"
            min={20}
            max={3000}
            step={10}
            className={`w-20 ${input}`}
            value={structureWidthMm(st)}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v > 0) patch({ widthMm: v });
            }}
            data-testid="structure-width"
          />
          <span style={{ fontSize: 10 }}>mm</span>
        </label>
        <label className={row} title={t("Height of the underside above the floor, written next to it as UK.")}>
          <span className={label}>{t("Underside")}</span>
          <input
            type="number"
            min={0}
            max={100}
            step={0.05}
            className={`w-20 ${input}`}
            value={st.heightM ?? ""}
            placeholder="—"
            onChange={(e) => patch({ heightM: e.target.value === "" ? undefined : Number(e.target.value) })}
            data-testid="structure-height"
          />
          <span style={{ fontSize: 10 }}>m</span>
        </label>
        <label className={row}>
          <span className={label}>{t("Label")}</span>
          <input
            className={`flex-1 min-w-0 ${input}`}
            value={st.label ?? ""}
            placeholder={st.kind === "truss" ? t("e.g. Truss front") : t("e.g. HEB 300")}
            onChange={(e) => patch({ label: e.target.value || undefined })}
          />
        </label>
        <label className={row} title={t("Filed under a layer, it switches off with it — on the sheet and in the PDF.")}>
          <span className={label}>{t("Layer")}</span>
          <select
            className={`flex-1 min-w-0 ${input}`}
            value={st.groupId ?? ""}
            onChange={(e) => patch({ groupId: e.target.value || undefined })}
          >
            <option value="">{t("— always shown —")}</option>
            {page.groups.map((g) => <option key={g.id} value={g.id}>{g.label || t("(unnamed)")}</option>)}
          </select>
        </label>
        <div className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
          {t("Length")}: {lengthM.toFixed(2).replace(".", ",")} m · {t("Drag it or its corner points; arrows move it, R turns it.")}
        </div>

        {/* ── How it is drawn ── */}
        <details className="border-t border-[var(--color-border)] pt-1" open data-testid="structure-style">
          <summary className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>{t("Appearance")}</summary>
          <div className="flex flex-col gap-1.5 pt-1.5">
            <label className={row}>
              <span className={label}>{t("Colour")}</span>
              <input type="color" className="w-7 h-5 border border-[var(--color-border)] rounded cursor-pointer" value={style.color} onChange={(e) => patch({ color: e.target.value })} data-testid="structure-color" />
              {st.color && <button className="px-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => patch({ color: undefined })} title={t("Back to the default")}>↺</button>}
            </label>
            <div className={row}>
              <span className={label}>{t("Line")}</span>
              {(["solid", "dashed"] as const).map((ls) => (
                <button
                  key={ls}
                  className={`px-1.5 py-0.5 rounded border ${(style.dashed ? "dashed" : "solid") === ls ? "border-slate-500 bg-slate-500/15 text-[var(--color-text)]" : "border-[var(--color-border)] hover:border-slate-400"}`}
                  onClick={() => patch({ lineStyle: ls })}
                  aria-pressed={(style.dashed ? "dashed" : "solid") === ls}
                  data-testid={`structure-line-${ls}`}
                >
                  {ls === "solid" ? t("solid") : t("dashed")}
                </button>
              ))}
            </div>
            <label className={row} title={t("Line weight on paper, in millimetres.")}>
              <span className={label}>{t("Line weight")}</span>
              <input type="number" min={0.1} max={2} step={0.05} className={`w-16 ${input}`} value={style.edgeMm}
                onChange={(e) => { const v = Number(e.target.value); if (v > 0) patch({ lineWidthMm: v }); }} data-testid="structure-line-width" />
              <span style={{ fontSize: 10 }}>mm</span>
            </label>
            <label className={row}>
              <span className={label}>{t("Fill")}</span>
              <input type="checkbox" checked={Boolean(st.fillColor)} onChange={(e) => patch({ fillColor: e.target.checked ? (st.color || "#94a3b8") : undefined })} data-testid="structure-fill" />
              {st.fillColor && (
                <>
                  <input type="color" className="w-7 h-5 border border-[var(--color-border)] rounded cursor-pointer" value={st.fillColor} onChange={(e) => patch({ fillColor: e.target.value })} />
                  <input type="range" min={0.05} max={1} step={0.05} className="flex-1 min-w-0" value={style.fill?.opacity ?? 0.25} onChange={(e) => patch({ fillOpacity: Number(e.target.value) })} title={t("Opacity")} />
                </>
              )}
            </label>
            <label className={row}>
              <span className={label}>{t("Caption")}</span>
              <input type="checkbox" checked={style.caption.show} onChange={(e) => patch({ showCaption: e.target.checked ? undefined : false })} data-testid="structure-caption" />
              <span>{t("show")}</span>
            </label>
            {style.caption.show && (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-[5.6rem] text-[var(--color-text-muted)]">
                  {([["captionType", st.kind === "truss" ? t("Type") : t("Kind")], ["captionLength", t("Length")], ["captionHeight", t("UK height")]] as const).map(([key, name]) => (
                    <label key={key} className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={st[key] !== false} onChange={(e) => patch({ [key]: e.target.checked ? undefined : false })} data-testid={`structure-${key}`} />
                      {name}
                    </label>
                  ))}
                </div>
                <div className={row}>
                  <span className={label}>{t("Side")}</span>
                  {(["above", "below"] as const).map((side) => (
                    <button
                      key={side}
                      className={`px-1.5 py-0.5 rounded border ${style.caption.side === side ? "border-slate-500 bg-slate-500/15 text-[var(--color-text)]" : "border-[var(--color-border)] hover:border-slate-400"}`}
                      onClick={() => patch({ captionSide: side })}
                      aria-pressed={style.caption.side === side}
                    >
                      {side === "above" ? t("above") : t("below")}
                    </button>
                  ))}
                </div>
                <label className={row}>
                  <span className={label}>{t("Text size")}</span>
                  <input type="number" min={1} max={10} step={0.25} className={`w-16 ${input}`} value={style.caption.sizeMm}
                    onChange={(e) => { const v = Number(e.target.value); if (v > 0) patch({ captionSizeMm: v }); }} />
                  <span style={{ fontSize: 10 }}>mm</span>
                </label>
              </>
            )}
            {sameKind.length > 1 && (
              <button
                className="self-start px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-slate-400"
                onClick={() => {
                  const copy = Object.fromEntries(STRUCTURE_STYLE_KEYS.map((k) => [k, st[k]])) as Partial<FloorplanStructure>;
                  // One undo step for all of them.
                  sameKind.filter((o) => o.id !== st.id).forEach((other, i) => updateFloorplanStructure(page.id, other.id, copy, i > 0));
                }}
                data-testid="structure-style-to-all"
              >
                {st.kind === "truss" ? t("Apply to all {n} trusses", { n: sameKind.length }) : t("Apply to all {n} beams", { n: sameKind.length })}
              </button>
            )}
          </div>
        </details>
        <div className="flex items-center gap-1 pt-0.5">
          <button
            className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-slate-400"
            onClick={() => {
              const [id] = addFloorplanStructures(page.id, [{ ...st, pointsMm: st.pointsMm.map((p) => ({ x: p.x + 5, y: p.y + 5 })), label: undefined }]);
              onSelectionChange({ kind: "structure", id });
            }}
            title={t("Copy it, offset slightly")}
          >
            {t("Duplicate")}
          </button>
          <div className="flex-1" />
          <button
            className="px-1.5 py-0.5 rounded text-red-500 hover:bg-red-500/10 hover:text-red-700"
            onClick={() => { removeFloorplanStructure(page.id, st.id); onSelectionChange({ kind: "none" }); }}
          >
            {t("Delete")}
          </button>
        </div>
      </div>
    );
  };

  /** A selected wall: build-up, thickness, label, duplicate. */
  const renderWallEditor = (w: NonNullable<FloorplanPage["walls"]>[number]) => (
                  <>
                    <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" onClick={(e) => e.stopPropagation()}>
                      <span className="shrink-0 w-[5.25rem] leading-tight">{t("Build-up")}</span>
                      <select
                        className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={w.material}
                        onChange={(e) => updateFloorplanWall(page.id, w.id, { material: e.target.value as WallMaterial })}
                      >
                        {WALL_MATERIALS.map((m) => <option key={m} value={m}>{t(WALL_MATERIAL_LABELS[m])}</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" onClick={(e) => e.stopPropagation()}>
                      <span className="shrink-0 w-[5.25rem] leading-tight">{t("Thickness")}</span>
                      <input
                        type="number"
                        step={5}
                        min={5}
                        max={1000}
                        className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={w.thicknessMm}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) updateFloorplanWall(page.id, w.id, { thicknessMm: v });
                        }}
                      />
                      <span style={{ fontSize: 10 }}>mm</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {WALL_THICKNESS_PRESETS_MM.map((mm) => (
                        <button
                          key={mm}
                          className={`px-1.5 py-0.5 rounded border ${w.thicknessMm === mm ? "border-sky-400 text-sky-700 bg-sky-500/10" : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-sky-300"}`}
                          onClick={() => updateFloorplanWall(page.id, w.id, { thicknessMm: mm })}
                          style={{ fontSize: 10 }}
                        >
                          {mm}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" onClick={(e) => e.stopPropagation()}>
                      <span className="shrink-0 w-[5.25rem] leading-tight">{t("Label")}</span>
                      <input
                        className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={w.label ?? ""}
                        placeholder={t("e.g. Brandwand")}
                        onChange={(e) => updateFloorplanWall(page.id, w.id, { label: e.target.value || undefined })}
                      />
                    </label>
                    <button
                      className="self-start px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-sky-400 hover:text-sky-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Same run, offset a little, so a parallel wall is two clicks
                        // rather than a re-trace.
                        const id = addFloorplanWall(page.id, {
                          ...w,
                          pointsMm: w.pointsMm.map((pt) => ({ x: pt.x + 5, y: pt.y + 5 })),
                          label: undefined,
                        });
                        onSelectionChange({ kind: "wall", id });
                      }}
                      title={t("Copy this run, offset slightly — for the parallel wall of a corridor.")}
                    >
                      {t("Duplicate")}
                    </button>
                  </>
  );

  /** A layer's settings — how its symbols look, how they are numbered, its legend row.
   *  Shown under Properties when nothing is selected (for the active layer), and below a
   *  selected symbol on "Edit symbol…". */
  const renderGroupEditor = (group: FloorplanSymbolGroup) => (
                <div className="px-1.5 pb-2 flex flex-col gap-1.5 border-t border-[var(--color-border)] pt-1.5">
                  <input
                    className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={group.label}
                    placeholder={t("Legend title, e.g. Ceiling speakers")}
                    onFocus={(e) => { if (/^Group \d+$|^Gruppe \d+$/.test(group.label)) e.currentTarget.select(); }}
                    onChange={(e) => updateFloorplanGroup(page.id, group.id, { label: e.target.value })}
                  />
                  <input
                    className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={group.description ?? ""}
                    placeholder={t("Model | cable spec")}
                    onChange={(e) => updateFloorplanGroup(page.id, group.id, { description: e.target.value })}
                  />
                  {/* Printed under this group's legend row and wrapped to the box. */}
                  <textarea
                    className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-y"
                    rows={2}
                    value={group.installNote ?? ""}
                    placeholder={t("Mounting note under this row in the legend")}
                    title={t("Mounting note under this row in the legend")}
                    onChange={(e) => updateFloorplanGroup(page.id, group.id, { installNote: e.target.value || undefined })}
                  />
                  {/* Several pictures in the layer: one legend row each, its text editable here. */}
                  {(() => {
                    const zeichen = zeichenDerEbene(group, page.symbols)
                      .map(({ key, count }) => ({ id: key || (group.symbolImageSrc ? undefined : group.symbolLibraryId), count }))
                      .filter((z): z is { id: string; count: number } => Boolean(z.id));
                    if (zeichenDerEbene(group, page.symbols).length < 2) return null;
                    return zeichen.map(({ id, count }) => (
                      <div key={id} className="flex items-center gap-1.5" data-zeichen-text={id}>
                        <FloorplanSymbolSvg group={zeichenVon({ symbolLibraryId: id }, group)} sizePx={18} paddingPx={1} symbolSizeMm={page.symbolSizeMm} className="shrink-0" />
                        <input
                          className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                          value={group.zeichenTexte?.[id] ?? ""}
                          placeholder={zeichenText({}, id)}
                          title={t("Legend text for this symbol")}
                          onChange={(e) => {
                            const texte = { ...group.zeichenTexte };
                            if (e.target.value) texte[id] = e.target.value; else delete texte[id];
                            updateFloorplanGroup(page.id, group.id, { zeichenTexte: Object.keys(texte).length > 0 ? texte : undefined });
                          }}
                        />
                        <span className="shrink-0 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>{count}</span>
                      </div>
                    ));
                  })()}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={group.color}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { color: e.target.value })}
                      className="w-7 h-6 shrink-0 border border-[var(--color-border)] rounded cursor-pointer"
                      title={zeichenGesperrt(group) ? t("Layer colour — display bar and coverage, never the symbol") : t("Symbol color")}
                      data-testid="group-color"
                    />
                    {!zeichenGesperrt(group) && (<>
                    <select
                      className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                      value={group.shape}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { shape: e.target.value as FloorplanSymbolGroup["shape"] })}
                      title={t("Symbol shape — abstract or a top-view pictogram")}
                    >
                      {FLOORPLAN_SYMBOL_SHAPES.map((s) => <option key={s} value={s}>{t(FLOORPLAN_SYMBOL_SHAPE_LABELS[s])}</option>)}
                    </select>
                    <input
                      className="w-10 shrink-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 text-center"
                      value={group.glyph ?? ""}
                      maxLength={2}
                      placeholder="S"
                      disabled={Boolean(group.symbolImageSrc)}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { glyph: e.target.value.trim() || undefined })}
                      title={group.symbolImageSrc ? t("An uploaded symbol carries no glyph — the picture is the symbol") : t("Up to two characters drawn inside the symbol")}
                    />
                    </>)}
                  </div>
                  {!zeichenGesperrt(group) && (
                  <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]" data-testid="group-outline">
                    <span className="shrink-0" style={{ fontSize: 10 }}>{t("Outline")}</span>
                    <input
                      type="color"
                      value={group.outlineColor || DEFAULT_SYMBOL_OUTLINE}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { outlineColor: e.target.value })}
                      className="w-7 h-6 shrink-0 border border-[var(--color-border)] rounded cursor-pointer disabled:opacity-40"
                      disabled={(group.outlineWidthMm ?? 1) <= 0}
                      title={t("Outline color around the symbol body")}
                    />
                    <input
                      type="number"
                      min={0}
                      max={2}
                      step={0.05}
                      className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                      value={group.outlineWidthMm ?? Math.round(page.symbolSizeMm * DEFAULT_SYMBOL_OUTLINE_RATIO * 100) / 100}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { outlineWidthMm: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)) })}
                      title={t("Outline thickness on paper in mm. 0 draws no outline.")}
                    />
                    <span style={{ fontSize: 10 }}>mm</span>
                    {(group.outlineColor !== undefined || group.outlineWidthMm !== undefined) && (
                      <button
                        className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-emerald-700"
                        onClick={() => updateFloorplanGroup(page.id, group.id, { outlineColor: undefined, outlineWidthMm: undefined })}
                        title={t("Back to the default outline")}
                      >
                        ↺
                      </button>
                    )}
                  </div>
                  )}
                  <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                    <label className="flex items-center gap-1.5 min-w-0" title={t("Draws each symbol as the device's own outline at the plan's scale instead of a pictogram. A device without dimensions keeps the pictogram — enter them in the device editor.")}>
                      <input type="checkbox" checked={Boolean(group.trueSize)} data-testid="group-true-size"
                        onChange={(e) => updateFloorplanGroup(page.id, group.id, { trueSize: e.target.checked || undefined })} />
                      <span className="truncate">{t("True size")}</span>
                    </label>
                    {group.trueSize && (
                      <select
                        className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={group.footprint ?? "depth"}
                        data-testid="group-footprint"
                        onChange={(e) => updateFloorplanGroup(page.id, group.id, { footprint: e.target.value === "height" ? "height" : undefined })}
                        title={t("Which two sides of the device are seen from above")}
                      >
                        <option value="depth">{t("Width × depth (standing, hanging, on a wall)")}</option>
                        <option value="height">{t("Width × height (flat in the ceiling)")}</option>
                      </select>
                    )}
                  </div>
                  {/* Wraps: with a library symbol, "in colour", "filled" and its colour need
                      a second line in a narrow panel, which never scrolls sideways. */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                      onClick={() => { symbolImageTargetRef.current = group.id; symbolImageInputRef.current?.click(); }}
                      title={t("Upload your own symbol (PNG, JPG, WebP or SVG). It replaces the shape, the color and the glyph, and prints on the plan and in the legend.")}
                    >
                      {group.symbolImageSrc ? t("Replace symbol…") : t("Upload symbol…")}
                    </button>
                    {group.symbolImageSrc && (
                      <button
                        className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-red-600"
                        onClick={() => updateFloorplanGroup(page.id, group.id, { symbolImageSrc: undefined })}
                        title={t("Back to the drawn shape")}
                      >
                        ✕
                      </button>
                    )}
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                      onClick={() => setLibraryPickerGroupId(group.id)}
                      title={t("Pick the plan symbol for this group — BHE for security engineering, EN 60617-11 for electrical and telecom installation. An uploaded picture wins over it.")}
                    >
                      {group.symbolLibraryId ? symbolLibraryName(group.symbolLibraryId) : t("Plan symbol…")}
                    </button>
                    {group.symbolLibraryId && (
                      <>
                        {/* A norm symbol stays black; white inside is all it may get. */}
                        <label className="flex items-center gap-1 text-[var(--color-text-muted)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={group.symbolFill?.toLowerCase() === WEISSER_GRUND}
                            onChange={(e) => updateFloorplanGroup(page.id, group.id, { symbolFill: e.target.checked ? WEISSER_GRUND : undefined, tintSymbol: undefined })}
                            data-symbol-fill-toggle={group.id}
                          />
                          <span style={{ fontSize: 10 }}>{t("White background")}</span>
                        </label>
                        <button
                          className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-red-600"
                          onClick={() => updateFloorplanGroup(page.id, group.id, { symbolLibraryId: undefined, tintSymbol: undefined, symbolFill: undefined })}
                          title={t("Back to the drawn shape")}
                        >
                          ✕
                        </button>
                      </>
                    )}
                    <div className="flex-1" />
                    <label className="flex items-center gap-1 text-[var(--color-text-muted)]" title={t("Direction new symbols of this group start at, in degrees clockwise. Turn a placed symbol with the Symbol control on the sheet.")}>
                      <span style={{ fontSize: 10 }}>{t("Turn")}</span>
                      <input
                        type="number"
                        step={15}
                        className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={group.rotationDeg ?? 0}
                        onChange={(e) => updateFloorplanGroup(page.id, group.id, { rotationDeg: Number(e.target.value) || undefined })}
                      />
                      °
                    </label>
                  </div>
                  <label className="flex items-center gap-1 text-[var(--color-text-muted)]">
                    <span className="shrink-0">{t("Numbering")}</span>
                    <select
                      className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                      value={group.numbering ?? "sequence"}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { numbering: e.target.value === "line" ? "line" : undefined })}
                      data-testid="floorplan-group-numbering"
                    >
                      <option value="sequence">{t("Consecutive")}</option>
                      <option value="line">{t("Per amplifier line")}</option>
                    </select>
                    <HelpTip>{t("Consecutive: 1, 2, 3 … or with the prefix below (AP1, AP2 …). Per amplifier line: 4.1, 4.2 … — a speaker wired to an amplifier channel takes that channel's line by itself. Symbols already placed keep their numbers.")}</HelpTip>
                  </label>
                  <input
                    className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={group.labelPrefix ?? ""}
                    placeholder={t("No. prefix")}
                    onChange={(e) => updateFloorplanGroup(page.id, group.id, { labelPrefix: e.target.value || undefined })}
                    title={t("Seed for auto-numbering, e.g. “SB.” or “4.1”")}
                  />
                  <div className="flex flex-wrap gap-1">
                    {FLOORPLAN_GROUP_COLORS.map((c) => (
                      <button
                        key={c}
                        className={`w-4 h-4 rounded-sm border ${group.color.toLowerCase() === c ? "border-[var(--color-text)]" : "border-[var(--color-border)]"}`}
                        style={{ background: c }}
                        onClick={() => updateFloorplanGroup(page.id, group.id, { color: c })}
                        title={c}
                      />
                    ))}
                  </div>
                  {(() => {
                    const shown = group.imageSrc || group.imageUrl;
                    const templateImage = group.templateId ? getTemplateById(group.templateId, customTemplates)?.imageUrl : undefined;
                    return (
                      <>
                        <div className="flex items-center gap-1.5">
                          {shown && (
                            <img src={shown} alt="" className="w-8 h-8 object-contain border border-[var(--color-border)] rounded bg-[var(--color-surface)]__KEEP" />
                          )}
                          <button
                            className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                            onClick={() => { imageTargetGroupRef.current = group.id; imageInputRef.current?.click(); }}
                            title={t("Upload a product shot (stored in the project, always printed)")}
                          >
                            {group.imageSrc ? t("Replace image") : t("Upload image…")}
                          </button>
                          {templateImage && !group.imageSrc && group.imageUrl !== templateImage && (
                            <button
                              className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                              onClick={() => updateFloorplanGroup(page.id, group.id, { imageUrl: templateImage })}
                              title={t("Use the device template's image")}
                            >
                              {t("Template image")}
                            </button>
                          )}
                          {shown && (
                            <button
                              className="px-1 py-0.5 text-[var(--color-text-muted)] hover:text-red-600"
                              onClick={() => updateFloorplanGroup(page.id, group.id, { imageSrc: undefined, imageUrl: undefined, imageCaption: undefined })}
                              title={t("Remove image")}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        <input
                          className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                          value={group.imageUrl ?? ""}
                          placeholder={t("Image URL (template today, Odoo product later)")}
                          onChange={(e) => updateFloorplanGroup(page.id, group.id, { imageUrl: e.target.value || undefined })}
                          title={t("A remote image reference. Shown on screen; the PDF embeds it when the host allows — an uploaded image always wins.")}
                        />
                      </>
                    );
                  })()}
                  {(group.imageSrc || group.imageUrl) && (
                    <input
                      className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                      value={group.imageCaption ?? ""}
                      placeholder={t("Image caption, e.g. DM6SE")}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { imageCaption: e.target.value })}
                    />
                  )}
                  <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!group.hiddenInLegend}
                      onChange={(e) => updateFloorplanGroup(page.id, group.id, { hiddenInLegend: e.target.checked ? undefined : true })}
                    />
                    {t("Show in legend")}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                      onClick={() => {
                        const start = prompt(t("Renumber this group starting at:"), group.labelPrefix ?? "1.1");
                        if (start?.trim()) renumberFloorplanGroup(page.id, group.id, start.trim());
                      }}
                      title={t("Renumber every symbol of this group in placement order")}
                    >
                      {t("Renumber")}
                    </button>
                    <div className="flex-1" />
                    <button
                      className="px-1.5 py-0.5 rounded text-red-500 hover:bg-red-500/10 hover:text-red-700"
                      onClick={() => {
                        const count = symbolCounts.get(group.id) ?? 0;
                        const question = count === 1
                          ? t("Delete “{group}” and its 1 symbol on this plan?", { group: group.label })
                          : t("Delete “{group}” and its {n} symbols on this plan?", { group: group.label, n: count });
                        if (count > 0 && !confirm(question)) return;
                        removeFloorplanGroup(page.id, group.id);
                        if (group.id === activeGroupId) onActiveGroupChange(null);
                      }}
                    >
                      {t("Delete")}
                    </button>
                  </div>
                </div>
  );

  /** The layers, pinned above the tabs: one row each — symbol, name, count, eye. A click
   *  makes the layer active (the next symbols are placed on it) and shows its settings
   *  under Properties; a double-click renames it. */
  const renderLayers = () => (
    <div className="shrink-0 flex flex-col min-h-0 border-b border-[var(--color-border)]" style={{ maxHeight: layersHeight }} data-testid="floorplan-layers">
      <div className="px-2 pt-2 pb-1 flex items-center justify-between font-semibold text-[var(--color-text-muted)] uppercase tracking-wider select-none" style={{ fontSize: 9 }}>
        <span className="flex items-center gap-1">
          {t("Layers")}
          <HelpTip>{t("A layer is one legend row — a color, a shape and the model it stands for. The eye takes it off the sheet, out of the legend and out of the PDF; nothing is deleted. Click a layer to place on it and to set it under Properties.")}</HelpTip>
        </span>
        <span className="flex items-center gap-0.5">
          <button
            className="px-1.5 py-0.5 rounded text-emerald-700 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-200"
            onClick={handleAddGroup}
            title={t("Add a symbol group")}
          >
            + {t("Add")}
          </button>
          <button
            onClick={() => setCollapsed(true)}
            className="cursor-pointer hover:bg-[var(--color-surface-hover)] rounded p-0.5 transition-colors"
            title={t("Collapse")}
          >
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M6 3l5 5-5 5" />
            </svg>
          </button>
        </span>
      </div>
      {page.groups.length === 0 && (
        <p className="px-2 pb-2 text-[var(--color-text-muted)] leading-relaxed">{t("No groups yet.")}</p>
      )}
      <div className="px-1 pb-1 overflow-y-auto overflow-x-hidden min-h-0" data-allow-scroll>
        {page.groups.map((group) => {
          const isActive = group.id === activeGroupId;
          return (
            <div
              key={group.id}
              data-testid="floorplan-layer"
              data-active={isActive || undefined}
              className={`mb-0.5 rounded border flex items-center gap-1.5 px-1.5 py-0.5 ${isActive ? "border-emerald-400 bg-emerald-500/10" : "border-transparent hover:border-[var(--color-border)]"}`}
            >
              {renamingGroupId === group.id ? (
                <input
                  autoFocus
                  className="flex-1 min-w-0 border border-emerald-400 rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none"
                  defaultValue={group.label}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => {
                    const next = e.currentTarget.value.trim();
                    if (next && next !== group.label) updateFloorplanGroup(page.id, group.id, { label: next });
                    setRenamingGroupId(null);
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") { e.currentTarget.value = group.label; e.currentTarget.blur(); }
                  }}
                />
              ) : (
                <button
                  className="flex items-center gap-1.5 flex-1 min-w-0 text-left py-0.5"
                  onClick={() => pickLayer(group.id)}
                  onDoubleClick={() => setRenamingGroupId(group.id)}
                  title={t("Click makes this the active group for placing symbols; double-click renames it")}
                >
                  <FloorplanSymbolSvg group={group} sizePx={12} paddingPx={1} symbolSizeMm={page.symbolSizeMm} className={group.hidden ? "shrink-0 opacity-40" : "shrink-0"} />
                  <span className={`truncate ${group.hidden ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text)]"}`}>{group.label}</span>
                </button>
              )}
              <span className="text-[var(--color-text-muted)] shrink-0 tabular-nums" title={t("Symbols on this plan")}>
                {symbolCounts.get(group.id) ?? 0}
              </span>
              {/* The group is the layer: switching it off takes its symbols off the sheet,
                  out of the export and out of the legend, without deleting anything. */}
              <button
                className={`px-1 shrink-0 ${group.hidden ? "text-[var(--color-text-muted)]" : "text-emerald-600 hover:text-emerald-700"}`}
                data-testid="floorplan-layer-eye"
                aria-pressed={!group.hidden}
                onClick={() => updateFloorplanGroup(page.id, group.id, { hidden: group.hidden ? undefined : true })}
                title={group.hidden ? t("Switched off — not on the sheet, not in the PDF; click to draw it again") : t("On the sheet and in the PDF — click to switch this layer off")}
              >
                {group.hidden ? "🚫" : "👁"}
              </button>
            </div>
          );
        })}
        {/* Circuits are a layer of their own once a symbol carries one: the eye takes the
            tags off sheet and PDF, the dot colours the plan by circuit. */}
        {stromkreisZahl > 0 && (
          <div className="mb-0.5 rounded border border-transparent hover:border-[var(--color-border)] flex items-center gap-1.5 px-1.5 py-0.5" data-testid="floorplan-layer-stromkreise">
            <span className={`flex-1 min-w-0 truncate py-0.5 ${page.hideStromkreise ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text)]"}`}>{t("Circuits")}</span>
            {toteStromkreise > 0 && (
              <span className="shrink-0 text-red-700" title={t("{n} symbols point at a circuit that is no longer there — marked with a red ? on the plan", { n: toteStromkreise })}>⚠ {toteStromkreise}</span>
            )}
            <span className="text-[var(--color-text-muted)] shrink-0 tabular-nums" title={t("Symbols with a circuit, of all symbols on this plan")}>
              {stromkreisZahl}/{page.symbols.length}
            </span>
            <button
              className={`px-1 shrink-0 ${page.stromkreisFarben ? "text-emerald-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
              data-testid="floorplan-stromkreis-farben"
              aria-pressed={Boolean(page.stromkreisFarben)}
              onClick={() => updateFloorplanPage(page.id, { stromkreisFarben: page.stromkreisFarben ? undefined : true })}
              title={t("Colour by circuit: a ring per symbol in its circuit's colour, grey and dashed without one — on the sheet and in the PDF")}
            >
              ◉
            </button>
            <button
              className={`px-1 shrink-0 ${page.hideStromkreise ? "text-[var(--color-text-muted)]" : "text-emerald-600 hover:text-emerald-700"}`}
              aria-pressed={!page.hideStromkreise}
              onClick={() => updateFloorplanPage(page.id, { hideStromkreise: page.hideStromkreise ? undefined : true })}
              title={page.hideStromkreise ? t("Circuit tags are off — not on the sheet, not in the PDF; click to draw them again") : t("Circuit tags are on the sheet and in the PDF — click to switch them off")}
            >
              {page.hideStromkreise ? "🚫" : "👁"}
            </button>
          </div>
        )}
        <KabelEbene page={page} selectedId={selection.kind === "cable" ? selection.id : null} onSelect={(id) => onSelectionChange({ kind: "cable", id })} />
        <RaumEbene page={page} selectedId={selection.kind === "room" ? selection.id : null} onSelect={(id) => onSelectionChange({ kind: "room", id })} />
      </div>
    </div>
  );

  /** What the Properties tab shows: the selection, or the active layer. */
  const renderProperties = () => {
    if (selectedSymbols.length > 0) {
      const symGroup = page.groups.find((g) => g.id === selectedSymbols[0].groupId);
      return (
        <>
      {selectedSymbols.length > 0 && (() => {
        const first = selectedSymbols[0];
        const ids = selectedSymbols.map((sym) => sym.id);
        const group = page.groups.find((g) => g.id === first.groupId);
        const many = selectedSymbols.length > 1;
        const lineIds = first.lineNo ? page.symbols.filter((s) => (s.lineNo ?? "") === (first.lineNo ?? "")).map((s) => s.id) : [];
        const groupIds = page.symbols.filter((s) => s.groupId === first.groupId).map((s) => s.id);
        const device = first.deviceNodeId ? nodes.find((n) => n.id === first.deviceNodeId) : undefined;
        const patchAll = (patch: Parameters<typeof updateFloorplanSymbols>[2]) => updateFloorplanSymbols(page.id, ids, patch);
        const turn = first.rotationDeg ?? 0;
        const labelTurn = first.labelRotationDeg ?? 0;
        const arrows: Record<LabelPosition, string> = { nw: "\u2196", n: "\u2191", ne: "\u2197", w: "\u2190", e: "\u2192", sw: "\u2199", s: "\u2193", se: "\u2198" };
        return (
          <details className="border-b-2 border-emerald-400/60 bg-emerald-500/5" open>
            <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
              {many ? t("{n} symbols selected", { n: selectedSymbols.length }) : t("Selected symbol")}
            </summary>
            <div className="px-2 pb-3 flex flex-col gap-1.5">
              {/* What it is */}
              <div className="flex items-center gap-2">
                {group && <FloorplanSymbolSvg group={zeichenVon(first, group)} sizePx={24} paddingPx={2} rotationDeg={first.rotationDeg} symbolSizeMm={page.symbolSizeMm} className="shrink-0" />}
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-text)] truncate">{many ? `${first.label} \u2026` : first.label}</div>
                  <div className="text-[var(--color-text-muted)] truncate" style={{ fontSize: 10 }}>
                    {device ? (device.data as DeviceData).label : group?.symbolLibraryId?.startsWith("qet:") || first.stromkreis || first.daten ? (group?.label ?? "") : t("no device linked")}
                  </div>
                  {!many && raumAn(page, first.positionMm) && (
                    <div className="text-sky-700 truncate" style={{ fontSize: 10 }} data-testid="floorplan-symbol-raum" title={t("Room")}>{raumTitel(raumAn(page, first.positionMm)!)}</div>
                  )}
                </div>
              </div>

              {!many && (
                <label className="flex items-center gap-2 text-[var(--color-text-muted)]">
                  <span className="shrink-0 w-[5.25rem] leading-tight">{t("Number")}</span>
                  <input
                    className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={first.label}
                    onChange={(e) => updateFloorplanSymbol(page.id, first.id, { label: e.target.value })}
                    title={t("The number printed next to the symbol")}
                  />
                </label>
              )}

              {/* Which group it belongs to — this is what changes the symbol */}
              <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("The group decides how the symbol is drawn and which legend row it belongs to. Moving it here changes the symbol.")}>
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Group")}</span>
                <select
                  className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={many && new Set(selectedSymbols.map((s) => s.groupId)).size > 1 ? "" : first.groupId}
                  onChange={(e) => { if (e.target.value) patchAll({ groupId: e.target.value }); }}
                >
                  {many && new Set(selectedSymbols.map((s) => s.groupId)).size > 1 && <option value="">{t("— mixed —")}</option>}
                  {page.groups.map((g) => <option key={g.id} value={g.id}>{g.label || t("(unnamed)")}</option>)}
                </select>
              </label>

              {/* Its own picture inside the layer — not for a device, whose picture is the model's. */}
              {selectedSymbols.every((s) => !istGeraetesymbol(s, page.groups.find((g) => g.id === s.groupId))) && (
                <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
                  <span className="shrink-0 w-[5.25rem] leading-tight">{t("Symbol sign")}</span>
                  <button
                    className="flex-1 min-w-0 truncate text-left px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                    data-testid="floorplan-symbol-zeichen"
                    onClick={() => setZeichenFuer(ids)}
                  >
                    {(group && symbolLibraryName(zeichenIdVon(first, group))) || t("Plan symbol…")}
                  </button>
                </div>
              )}

              <FloorplanStromkreisField page={page} symbols={selectedSymbols} />
              <FloorplanDatenField page={page} symbols={selectedSymbols} />
              <MontagehoeheField page={page} symbols={selectedSymbols} />

              {selectedSymbols.some(numbersPerLine) && (
                <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Amplifier line this speaker hangs on. Renumbering happens from the Lines section.")}>
                  <span className="shrink-0 w-[5.25rem] leading-tight">{t("Line")}</span>
                  <input
                    className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={first.lineNo ?? ""}
                    placeholder={t("e.g. 4")}
                    onChange={(e) => patchAll({ lineNo: e.target.value || undefined })}
                  />
                </label>
              )}

              {/* Which way it faces */}
              <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Turn the symbol; the number beside it stays upright.")}>
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Turn")}</span>
                <button className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700" onClick={() => patchFloorplanSymbols(page.id, drehe(selectedSymbols, -DREH_SCHRITT))} title={t("Turn {deg}° counter-clockwise", { deg: DREH_SCHRITT })} data-testid="symbol-turn-ccw">⟲</button>
                <input
                  type="number"
                  step={rotateStep}
                  className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={turn}
                  onChange={(e) => patchAll({ rotationDeg: Number(e.target.value) || 0 })}
                  title={t("Symbol rotation in degrees clockwise")}
                />
                <button className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700" onClick={() => patchFloorplanSymbols(page.id, drehe(selectedSymbols, DREH_SCHRITT))} title={t("Turn {deg}° clockwise", { deg: DREH_SCHRITT })} data-testid="symbol-turn-cw">⟳</button>
              </label>
              {/* The step R, Shift+R and the field above turn by — per plan. */}
              <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("R turns clockwise by this step, Shift+R counter-clockwise, Alt+R by 1°. Arrow keys move the selection by 1 mm, with Shift by 10 mm.")}>
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Turn step")}</span>
                <input
                  type="number"
                  min={MIN_ROTATE_STEP_DEG}
                  max={MAX_ROTATE_STEP_DEG}
                  step={1}
                  className="w-16 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={rotateStep}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value !== "" && Number.isFinite(v)) updateFloorplanPage(page.id, { rotateStepDeg: clampRotateStep(v) });
                  }}
                  data-rotate-step
                />
                <span>°</span>
              </label>

              {/* Where the number sits */}
              <div className="flex items-start gap-2 text-[var(--color-text-muted)]">
                <span className="shrink-0 w-[5.25rem] leading-tight pt-1">{t("Label")}</span>
                <div className="grid grid-cols-3 gap-0.5">
                  {LABEL_POSITIONS.map((pos, i) => (
                    <button
                      key={pos}
                      className="w-6 h-5 rounded text-[var(--color-text)] hover:bg-emerald-500/20 hover:text-emerald-700 cursor-pointer"
                      style={i === 4 ? { gridColumnStart: 3 } : undefined}
                      onClick={() => patchAll(labelPlacementFor(pos, page.symbolSizeMm, page.labelSizeMm))}
                      title={t("Put the number {dir} of the symbol", { dir: pos.toUpperCase() })}
                    >
                      {arrows[pos]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-1">
                  <input
                    type="number"
                    step={5}
                    className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={labelTurn}
                    onChange={(e) => patchAll({ labelRotationDeg: Number(e.target.value) || 0 })}
                    title={t("Number rotation in degrees (clockwise)")}
                  />
                  <button
                    className="px-1 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                    onClick={() => patchAll({ labelRotationDeg: 0, rotationDeg: 0, labelOffsetMm: undefined, labelAlign: undefined })}
                    title={t("Reset the turn and the number placement")}
                  >
                    ↺
                  </button>
                </div>
              </div>

              {(lineIds.length > 1 || groupIds.length > 1) && (
                <div className="flex items-center gap-1 text-[var(--color-text-muted)]">
                  <span className="shrink-0">{t("Apply to")}</span>
                  {lineIds.length > 1 && (
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                      onClick={() => updateFloorplanSymbols(page.id, lineIds, { labelOffsetMm: first.labelOffsetMm, labelAlign: first.labelAlign, labelRotationDeg: first.labelRotationDeg, rotationDeg: first.rotationDeg })}
                      title={t("Copy this turn and number placement to every symbol on line {line}", { line: first.lineNo ?? "" })}
                    >
                      {t("line")} {first.lineNo}
                    </button>
                  )}
                  {groupIds.length > 1 && (
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
                      onClick={() => updateFloorplanSymbols(page.id, groupIds, { labelOffsetMm: first.labelOffsetMm, labelAlign: first.labelAlign, labelRotationDeg: first.labelRotationDeg, rotationDeg: first.rotationDeg })}
                      title={t("Copy this turn and number placement to every symbol of the group")}
                    >
                      {t("group")}
                    </button>
                  )}
                </div>
              )}

              {!many && (
                <textarea
                  className="w-full border border-[var(--color-border)] rounded px-1.5 py-1 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-y"
                  rows={2}
                  value={first.notes ?? ""}
                  placeholder={t("Note for this symbol (appears in the plan schedule)")}
                  onChange={(e) => updateFloorplanSymbol(page.id, first.id, { notes: e.target.value || undefined })}
                  data-allow-scroll
                />
              )}

              {group?.hidden && (
                <div className="flex items-center gap-1.5 rounded border border-amber-400 bg-amber-500/10 px-1.5 py-1 text-amber-700">
                  <span className="flex-1">{t("Its layer is switched off.")}</span>
                  <button
                    className="px-1 rounded border border-amber-400 hover:bg-amber-500/20"
                    onClick={() => updateFloorplanGroup(page.id, group.id, { hidden: undefined })}
                    title={t("Draw this group again")}
                  >
                    {t("Show")}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1">
                {group && (
                  <button
                    className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
                    onClick={() => setGroupEditorOpen((v) => !v)}
                    aria-expanded={groupEditorOpen}
                    data-testid="symbol-edit-layer"
                    title={t("Shape, color and picture of this symbol's layer — they apply to every symbol on it")}
                  >
                    {t("Edit symbol…")}
                  </button>
                )}
                {(() => {
                  // Pressing this a second time has to open the area that is already there,
                  // not stack another one on top of it — two wedges on one device look like
                  // a rotation that did not take, because the one underneath keeps its own
                  // angle. Adding a second area stays possible from the right-click menu.
                  const existing = selectedSymbols
                    .map((sym) => (page.coverages ?? []).find((c) => c.symbolId === sym.id))
                    .filter((c): c is NonNullable<typeof c> => Boolean(c));
                  const allCovered = existing.length === selectedSymbols.length;
                  // A device that has its area shows it right below — nothing to open.
                  if (allCovered) return null;
                  return (
                    <button
                      className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-sky-400 hover:text-sky-700"
                      onClick={() => {
                        // One area per device that has none yet, anchored to it and filed
                        // under its own group so it switches with that layer. Aimed by the
                        // device from the start — the offset is 0.
                        for (const sym of selectedSymbols) {
                          if ((page.coverages ?? []).some((c) => c.symbolId === sym.id)) continue;
                          // A camera arrives with a lens that computes its own reach, an
                          // access point with a circle at its own radio's reach, and a
                          // detector with metres to type.
                          const dev = sym.deviceNodeId ? nodes.find((n) => n.id === sym.deviceNodeId) : undefined;
                          const devData = dev?.data as DeviceData | undefined;
                          const tpl = devData?.templateId ? lookupTemplate(devData.templateId, customTemplates) : undefined;
                          const cfgHm = { ...DEFAULT_HEATMAP, ...(page.heatmap ?? {}) };
                          addFloorplanCoverage(page.id, {
                            ...defaultCoverageForDevice(devData?.deviceType, {
                              rangeM: tpl?.wifi ? planningRadiusM(tpl.wifi, cfgHm.band, cfgHm.pathLossExponent) : undefined,
                              mount: tpl?.wifi?.mount,
                              mic: micCoverageSpecFor(tpl ?? devData),
                              detection: tpl?.detection,
                              lens: tpl?.cameraLens,
                            }),
                            symbolId: sym.id,
                            groupId: sym.groupId,
                            positionMm: { ...sym.positionMm },
                          });
                        }
                        // The device stays selected: its new area appears below, set right there.
                      }}
                      title={t("Draw what this device covers — a camera's field of view, a detector's reach. It follows the device and turns with it.")}
                    >
                      ◔ {t("Coverage")}
                    </button>
                  );
                })()}
                <div className="flex-1" />
                <button
                  className="px-1.5 py-0.5 rounded text-red-500 hover:bg-red-500/10 hover:text-red-700"
                  onClick={() => {
                    for (const id of ids) removeFloorplanSymbol(page.id, id);
                    onSelectionChange({ kind: "none" });
                  }}
                  title={t("Remove from the plan")}
                >
                  {t("Delete")}
                </button>
              </div>

              {/* True size was asked for, but this device cannot be drawn that way. */}
              {!many && group?.trueSize && !footprintSidesMm(group, device?.data as DeviceData | undefined)
                && !(page.projections ?? []).some((pr) => pr.symbolId === first.id && pr.kind === "display") && (
                <div className="px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800" data-testid="symbol-footprint-missing">
                  {device
                    ? (group.footprint === "height"
                      ? t("Not in true size: the device has no width and height. Enter them in the device editor.")
                      : t("Not in true size: the device has no width and depth. Enter them in the device editor."))
                    : t("Not in true size: no device is linked to this symbol.")}
                </div>
              )}
              {/* What the device sees, set on the device it belongs to. */}
              {!many && (page.coverages ?? []).filter((c) => c.symbolId === first.id).map((c) => (
                <div key={c.id} className="-mx-2" data-testid="symbol-coverage">{renderCoverageEditor(c, true)}</div>
              ))}
            </div>
          </details>
        );
      })()}
          {groupEditorOpen && symGroup && (
            <div className="border-b border-[var(--color-border)]" data-testid="symbol-layer-editor">
              <div className="px-2 pt-2 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Layer")} · {symGroup.label}</div>
              {renderGroupEditor(symGroup)}
            </div>
          )}
      {selectedSymbols.length === 1 && (() => {
        const first = selectedSymbols[0];
        const group = page.groups.find((g) => g.id === first.groupId);
        const device = first.deviceNodeId ? nodes.find((n) => n.id === first.deviceNodeId) : undefined;
        const kind = plansPicture(page, first, group, device?.data as DeviceData | undefined);
        if (!kind) return null;
        return (
          <div className="px-2 pb-2 border-b-2 border-cyan-500/60 bg-cyan-500/5" data-testid="planning-selected">
            <div className="pt-2 text-[var(--color-text)] font-semibold truncate">{first.label} · {group?.label}</div>
            {kind === "projector"
              ? <FloorplanProjectionPanel page={page} symbol={first} device={device?.data as DeviceData | undefined} />
              : <FloorplanDisplayPanel page={page} symbol={first} />}
          </div>
        );
      })()}
        </>
      );
    }
    if (selection.kind === "coverage") {
      const coverage = (page.coverages ?? []).find((c) => c.id === selection.id);
      return coverage ? renderCoverageEditor(coverage) : null;
    }
    if (selection.kind === "wall") {
      const walls = page.walls ?? [];
      const i = walls.findIndex((w) => w.id === selection.id);
      if (i < 0) return null;
      const w = walls[i];
      return (
        <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-sky-400/60 bg-sky-500/5" data-testid="wall-properties">
          <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Wall")}</div>
          <div className="text-[var(--color-text)] font-semibold truncate">{w.label || t("Wall {n}", { n: i + 1 })}</div>
          {renderWallEditor(w)}
        </div>
      );
    }
    if (selection.kind === "structure") {
      const st = (page.structures ?? []).find((s) => s.id === selection.id);
      return st ? renderStructureEditor(st) : null;
    }
    if (selection.kind === "cable") {
      const c = (page.cables ?? []).find((x) => x.id === selection.id);
      return c ? <CableProperties page={page} cable={c} /> : null;
    }
    if (selection.kind === "room") {
      return <RaumProperties page={page} id={selection.id} onGone={() => onSelectionChange({ kind: "none" })} />;
    }
    if (selection.kind === "steigepunkt") {
      return <SteigepunktProperties page={page} id={selection.id} onGone={() => onSelectionChange({ kind: "none" })} />;
    }
    if (selection.kind === "trasse") {
      const tr = (page.trassen ?? []).find((x) => x.id === selection.id);
      return tr ? <TrasseProperties page={page} trasse={tr} /> : null;
    }
    if (selection.kind === "mask") {
      const i = page.masks.findIndex((m) => m.id === selection.id);
      return i < 0 ? null : <div className="px-2 py-2">{renderMaskCard(page.masks[i], i)}</div>;
    }
    if (selection.kind === "note") {
      const n = page.notes.find((x) => x.id === selection.id);
      return n ? <div className="px-2 py-2">{renderNoteCard(n)}</div> : null;
    }
    const layer = page.groups.find((g) => g.id === activeGroupId);
    if (!layer) {
      return (
        <p className="px-2 py-2 text-[var(--color-text-muted)] leading-snug" data-testid="properties-empty">
          {t("Select something on the plan to set it here — or add a layer above.")}
        </p>
      );
    }
    return (
      <div data-testid="layer-properties">
        <div className="px-2 pt-2 flex items-center gap-1.5 text-[var(--color-text)] font-semibold">
          <FloorplanSymbolSvg group={layer} sizePx={14} paddingPx={1} symbolSizeMm={page.symbolSizeMm} className="shrink-0" />
          <span className="truncate">{t("Layer")} · {layer.label}</span>
        </div>
        <p className="px-2 pt-0.5 text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
          {t("Nothing selected — these settings apply to every symbol on the active layer.")}
        </p>
        {renderGroupEditor(layer)}
      </div>
    );
  };

  const tabLabels: Record<FloorplanPanelTab, string> = {
    properties: t("Properties"),
    planning: t("Planning"),
    sheet: t("Sheet"),
  };

  return (
    // overflow-clip, not -hidden: a hidden overflow still scrolls sideways when a control
    // half outside it takes the focus — the whole panel slid left on a click.
    <div className="relative shrink-0 bg-[var(--color-surface)] border-l border-[var(--color-border)] flex flex-col h-full overflow-clip text-xs" style={{ width }} data-print-hide>
      <PanelResizeHandle side="right" width={width} onWidth={setWidth} onReset={resetWidth} />
      {/* Layers, pinned: they stay in reach whatever the tabs below show. */}
      {renderLayers()}
      <PanelSplitHandle height={layersHeight} onHeight={setLayersHeight} onReset={resetLayersHeight} />

      <div className="px-2 py-1.5 border-b border-[var(--color-border)] flex items-center gap-0.5 min-w-0 overflow-clip" role="tablist">
        {FLOORPLAN_PANEL_TABS.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            data-testid={`panel-tab-${id}`}
            onClick={() => setTab(id)}
            className={`min-w-0 truncate px-1.5 py-0.5 rounded text-xs font-semibold cursor-pointer transition-colors ${tab === id ? "bg-emerald-500/15 text-[var(--color-text-heading)]" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
          >
            {tabLabels[id]}
          </button>
        ))}
      </div>

      {/* Up and down only: nothing in the panel may push it sideways (reported 30.11.2026). */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 break-words" data-allow-scroll>
      <div data-panel-section="properties" style={{ display: tab === "properties" ? undefined : "none" }}>
        {renderProperties()}
      </div>

      <div data-panel-section="planning" style={{ display: tab === "planning" ? undefined : "none" }}>
      {/* One plan, two prints: the planning plan shows how the positions were found, the
          execution plan only what gets built. */}
      <div className="px-2 py-2 border-b border-[var(--color-border)]">
        <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer"
          title={t("Takes everything that only serves planning off the sheet and the export: cones, audience areas and heatmaps, the Wi-Fi heatmap, coverage areas and their colour keys. Symbols, pictures and walls stay. Nothing is deleted — untick to get the planning plan back.")}>
          <input
            type="checkbox"
            data-testid="plan-execution"
            checked={Boolean(page.hidePlanning)}
            onChange={(e) => updateFloorplanPage(page.id, { hidePlanning: e.target.checked || undefined })}
          />
          {t("Execution plan — hide the planning")}
        </label>
      </div>
      {/* ── Walls ─────────────────────────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={(page.walls ?? []).length > 0}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          <span className="inline-flex items-center gap-1">
            {t("Walls ({n})", { n: (page.walls ?? []).length })}
            <HelpTip>
              {t("Trace the building with")} <strong>▨ {t("Wall")}</strong>{" "}
              {t("on the sheet: click along a run, click the last point again or press Enter to finish. Thickness is real millimetres — it is what the Wi-Fi heatmap attenuates through.")}
            </HelpTip>
          </span>
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1">
          {(page.walls ?? []).map((w, i) => {
            const isSel = selection.kind === "wall" && selection.id === w.id;
            const band = (page.heatmap ?? DEFAULT_HEATMAP).band;
            return (
              <div
                key={w.id}
                className={`border rounded px-1.5 py-1 flex flex-col gap-1 cursor-pointer ${isSel ? "border-sky-400 bg-sky-500/10" : "border-[var(--color-border)] hover:border-sky-300"}`}
                onClick={() => { onSelectionChange({ kind: "wall", id: w.id }); setTab("properties"); }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 rounded-sm" style={{ width: 12, height: 12, background: WALL_MATERIAL_COLORS[w.material] }} />
                  <span className="min-w-0 flex-1 truncate text-[var(--color-text)]">
                    {w.label || t("Wall {n}", { n: i + 1 })}
                    <span className="text-[var(--color-text-muted)]">
                      {" · "}{w.thicknessMm} mm · {wallAttenuationDb(w, band, wallMaterials).toFixed(1)} dB
                    </span>
                  </span>
                  <button
                    className={`px-1 shrink-0 ${w.hidden ? "text-amber-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
                    onClick={(e) => { e.stopPropagation(); updateFloorplanWall(page.id, w.id, { hidden: w.hidden ? undefined : true }); }}
                    title={w.hidden ? t("Hidden — and not counted in the heatmap") : t("Hide it, and take it out of the heatmap")}
                  >
                    {w.hidden ? "🚫" : "👁"}
                  </button>
                  <button
                    className="px-1 shrink-0 text-[var(--color-text-muted)] hover:text-red-600"
                    onClick={(e) => { e.stopPropagation(); removeFloorplanWall(page.id, w.id); if (isSel) onSelectionChange({ kind: "none" }); }}
                    title={t("Remove wall")}
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </details>
      {/* ── Beams and trusses ─────────────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={(page.structures ?? []).length > 0} data-testid="structures-section">
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          <span className="inline-flex items-center gap-1">
            {t("Structures ({n})", { n: (page.structures ?? []).length })}
            <HelpTip>
              {t("Beams and trusses: draw them with")} <strong>⧉ {t("Structure")}</strong>{" "}
              {t("on the sheet like a wall run. They are drawn at their real width, a beam dashed (it is overhead), a truss with its lacing, and labelled with type, length and underside height.")}
            </HelpTip>
          </span>
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1">
          {(page.structures ?? []).map((st) => {
            const isSel = selection.kind === "structure" && selection.id === st.id;
            return (
              <div
                key={st.id}
                className={`border rounded px-1.5 py-1 flex items-center gap-1.5 cursor-pointer ${isSel ? "border-slate-500 bg-slate-500/10" : "border-[var(--color-border)] hover:border-slate-400"}`}
                onClick={() => { onSelectionChange({ kind: "structure", id: st.id }); setTab("properties"); }}
              >
                <span className="min-w-0 flex-1 truncate text-[var(--color-text)]">
                  {structureTitle(st, page.scaleDenominator, t(STRUCTURE_KIND_LABELS[st.kind]))}
                </span>
                <button
                  className={`px-1 shrink-0 ${st.hidden ? "text-amber-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
                  onClick={(e) => { e.stopPropagation(); updateFloorplanStructure(page.id, st.id, { hidden: st.hidden ? undefined : true }); }}
                  title={st.hidden ? t("Hidden — click to draw it again") : t("Hide it on this sheet")}
                >
                  {st.hidden ? "🚫" : "👁"}
                </button>
                <button
                  className="px-1 shrink-0 text-[var(--color-text-muted)] hover:text-red-600"
                  onClick={(e) => { e.stopPropagation(); removeFloorplanStructure(page.id, st.id); if (isSel) onSelectionChange({ kind: "none" }); }}
                  title={t("Delete")}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      </details>

      {/* ── Wi-Fi heatmap ─────────────────────────────────────────── */}
      {(() => {
        const cfg = { ...DEFAULT_HEATMAP, ...(page.heatmap ?? {}) };
        const patchMap = (p: Parameters<typeof updateFloorplanHeatmap>[1]) => updateFloorplanHeatmap(page.id, p);
        const aps = collectAccessPoints(page, cfg.band, (nodeId) => {
          const node = nodes.find((n) => n.id === nodeId);
          const templateId = (node?.data as DeviceData | undefined)?.templateId;
          return templateId ? lookupTemplate(templateId, customTemplates)?.wifi : undefined;
        });
        // The covered share is the number a hand-over is argued with, so it is computed
        // on a coarse grid here rather than reusing the drawn one — it has to be cheap
        // enough to sit in a panel that re-renders on every edit.
        const share = cfg.visible && aps.length > 0
          ? coveredFraction(
              computeHeatmap(aps, drawingAreaMm(page), {
                band: cfg.band,
                scaleDenominator: page.scaleDenominator,
                pathLossExponent: cfg.pathLossExponent,
                walls: page.walls ?? [],
                materialOverrides: wallMaterials,
                pitchMm: Math.max(6, cfg.gridMm * 3),
              }),
              -67,
            )
          : null;
        return (
          <details className="border-t border-[var(--color-border)]" open={cfg.visible}>
            <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
              {t("Wi-Fi heatmap")}
            </summary>
            <div className="px-2 pb-3 flex flex-col gap-1.5">
              <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                <input type="checkbox" checked={cfg.visible} onChange={(e) => patchMap({ visible: e.target.checked })} />
                <span>{t("Show the heatmap")}</span>
              </label>

              {aps.length === 0 ? (
                <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
                  {t("No access points on this plan yet.")}
                  <HelpTip>{t("Drop a UniFi AP from the device library onto the sheet — a symbol linked to a model with a radio counts as one.")}</HelpTip>
                </p>
              ) : (
                <p className="text-[var(--color-text-muted)] leading-snug">
                  {t("{n} access point(s) on this band", { n: aps.length })}
                  {share !== null && <> · <strong>{Math.round(share * 100)}%</strong> {t("at -67 dBm or better")}</>}
                </p>
              )}

              <label className="flex items-center gap-2 text-[var(--color-text-muted)]">
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Band")}</span>
                <select
                  className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={cfg.band}
                  onChange={(e) => patchMap({ band: e.target.value as typeof cfg.band })}
                >
                  {WIFI_BANDS.map((b) => <option key={b} value={b}>{WIFI_BAND_LABELS[b]}</option>)}
                </select>
              </label>

              <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("2.0 is free space, 2.6 a normal office, 3.2 a subdivided or cluttered building. After the walls this is the biggest lever on the result.")}>
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Building")}</span>
                <input
                  type="range"
                  min={2}
                  max={4}
                  step={0.1}
                  value={cfg.pathLossExponent}
                  onChange={(e) => patchMap({ pathLossExponent: Number(e.target.value) })}
                  className="flex-1 min-w-0"
                />
                <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>n = {cfg.pathLossExponent.toFixed(1)}</span>
              </label>

              <label className="flex items-center gap-2 text-[var(--color-text-muted)]">
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Opacity")}</span>
                <input
                  type="range"
                  min={0.15}
                  max={0.9}
                  step={0.05}
                  value={cfg.opacity}
                  onChange={(e) => patchMap({ opacity: Number(e.target.value) })}
                  className="flex-1 min-w-0"
                />
                <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{Math.round(cfg.opacity * 100)}%</span>
              </label>

              <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Sample spacing on paper. Finer is smoother and slower — the cost is samples × access points × walls.")}>
                <span className="shrink-0 w-[5.25rem] leading-tight">{t("Detail")}</span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={cfg.gridMm}
                  onChange={(e) => patchMap({ gridMm: Number(e.target.value) })}
                  className="flex-1 min-w-0"
                />
                <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{cfg.gridMm} mm</span>
              </label>

              {/* Legend: the -67 dBm step is the one installations are signed off against. */}
              <div className="flex flex-col gap-0.5 pt-0.5">
                {RSSI_STEPS.map((step) => (
                  <div key={step.label} className="flex items-center gap-1.5 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                    <span className="shrink-0 rounded-sm" style={{ width: 14, height: 10, background: step.color }} />
                    <span>{step.label}</span>
                  </div>
                ))}
              </div>

              {aps.length > 0 && (
                <p className="text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
                  {t("Free-run reach to -67 dBm, no walls:")}{" "}
                  {rangeForRssiM(aps[0], -67, cfg.band, cfg.pathLossExponent).toFixed(0)} m
                </p>
              )}
            </div>
          </details>
        );
      })()}
      {/* ── Loudspeaker level map ─────────────────────────────────── */}
      <FloorplanSplRows page={page} selectedSymbols={selectedSymbols} />
      {/* ── Measured wall attenuation ─────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]">
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          <span className="inline-flex items-center gap-1">
            {t("Calibrate materials")}
            <HelpTip>{t("The starting values are calibrated to typical measurements. Once you have measured on site, correct them here — a wall costs a fixed amount plus a share per centimetre, and the figures travel in the project file.")}</HelpTip>
          </span>
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1">
          {WALL_MATERIALS.map((m) => {
            const spec = wallMaterials?.[m] ?? WALL_MATERIAL_DEFAULTS[m];
            const overridden = Boolean(wallMaterials?.[m]);
            return (
              <div key={m} className={`border rounded px-1.5 py-1 flex flex-col gap-1 ${overridden ? "border-sky-400 bg-sky-500/5" : "border-[var(--color-border)]"}`}>
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 rounded-sm" style={{ width: 10, height: 10, background: WALL_MATERIAL_COLORS[m] }} />
                  <span className="min-w-0 flex-1 truncate text-[var(--color-text)]">{t(WALL_MATERIAL_LABELS[m])}</span>
                  {overridden && (
                    <button
                      className="px-1 shrink-0 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                      onClick={() => setWallMaterial(m, undefined)}
                      title={t("Back to the calibrated default")}
                      style={{ fontSize: 10 }}
                    >
                      {t("Reset")}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                  <span className="shrink-0">{t("fixed")}</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={spec.baseDb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0) setWallMaterial(m, { ...spec, baseDb: v });
                    }}
                  />
                  <span className="shrink-0">dB +</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                    value={spec.perCmDb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0) setWallMaterial(m, { ...spec, perCmDb: v });
                    }}
                  />
                  <span className="shrink-0">{t("dB/cm")}</span>
                </div>
              </div>
            );
          })}
        </div>
      </details>
      {/* ── Coverage areas ────────────────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={(page.coverages ?? []).length > 0}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          <span className="inline-flex items-center gap-1">
            {t("Coverage areas ({n})", { n: (page.coverages ?? []).length })}
            <HelpTip>
              {t("What the cameras see and the detectors reach. Select a device above and hit")} <strong>◔ {t("Coverage")}</strong>{" "}
              {t("to give it an area that follows and turns with it, or use")} <strong>◔ {t("Coverage")}</strong>{" "}
              {t("on the sheet for a free-standing one. Drag the dot on its far edge to aim it and set the reach; ranges are metres on site.")}
            </HelpTip>
          </span>
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1">
          {/* One plan, two readings: the customer wants to see what is covered, the
              electrician wants the mounting points without the wedges over them. */}
          {(page.coverages ?? []).length > 0 && (
            <>
              <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(page.hideCoverages)}
                  onChange={(e) => updateFloorplanPage(page.id, { hideCoverages: e.target.checked || undefined })}
                />
                {t("Hide every coverage area on this plan")}
                <HelpTip>{t("Takes them off the sheet and the export in one go — the areas stay in the project. A single group's areas switch off with that group's layer, and one area alone from its right-click menu.")}</HelpTip>
              </label>
            </>
          )}
          {(page.coverages ?? []).map((c) => {
            const anchoredTo = c.symbolId ? page.symbols.find((sym) => sym.id === c.symbolId) : undefined;
            const isSel = (selection.kind === "coverage" && selection.id === c.id)
              || (anchoredTo !== undefined && selection.kind === "symbols" && selection.ids.includes(anchoredTo.id));
            return (
              <div
                key={c.id}
                className={`border rounded px-1.5 py-1 flex items-center gap-1.5 cursor-pointer ${isSel ? "border-sky-400 bg-sky-500/10" : "border-[var(--color-border)] hover:border-sky-300"}`}
                onClick={() => {
                  // An area on a device is set on the device; a free-standing one on its own.
                  if (anchoredTo) { onSelectionChange({ kind: "symbols", ids: [anchoredTo.id] }); setTab("properties"); }
                  else onSelectionChange({ kind: "coverage", id: c.id });
                }}
              >
                <span
                  className="shrink-0 rounded-sm border border-[var(--color-border)]"
                  style={{ width: 12, height: 12, background: coverageColor(c, page.groups), opacity: c.opacity ?? DEFAULT_COVERAGE_OPACITY }}
                />
                <span className="min-w-0 flex-1 truncate text-[var(--color-text)]">
                  {coverageLabelOf(c, page.symbols) || t("Coverage")}
                  <span className="text-[var(--color-text-muted)]"> · {formatCoverageSpec(c)}</span>
                  {anchoredTo && <span className="text-[var(--color-text-muted)]"> · {anchoredTo.label}</span>}
                </span>
                <button
                  className={`px-1 shrink-0 ${c.hidden ? "text-amber-600" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}
                  onClick={(e) => { e.stopPropagation(); updateFloorplanCoverage(page.id, c.id, { hidden: c.hidden ? undefined : true }); }}
                  title={c.hidden ? t("Hidden — click to draw it again") : t("Hide it on this sheet")}
                >
                  {c.hidden ? "🚫" : "👁"}
                </button>
                <button
                  className="px-1 shrink-0 text-[var(--color-text-muted)] hover:text-red-600"
                  onClick={(e) => { e.stopPropagation(); removeFloorplanCoverage(page.id, c.id); if (isSel) onSelectionChange({ kind: "none" }); }}
                  title={t("Remove coverage")}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      </details>
      </div>

      <div data-panel-section="sheet" style={{ display: tab === "sheet" ? undefined : "none" }}>
      {/* ── Numbering (line.speaker) ─────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]">
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {t("Numbering")}
        </summary>
      <div className="px-2 pb-2 flex flex-col gap-1.5">
        <label className="flex items-center gap-2 text-[var(--color-text)]" title={t("Amplifier line / circuit the next symbols hang on. Speakers are numbered per line: 4.1, 4.2 …")}>
          <span className="shrink-0">{t("Line")}</span>
          <input
            className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
            value={activeLine}
            placeholder={anyLineGroup ? t("e.g. 4 or SB") : t("optional")}
            onChange={(e) => onActiveLineChange(e.target.value)}
            list="floorplan-lines"
          />
          <datalist id="floorplan-lines">
            {lines.map((l) => <option key={l.line.lineNo} value={l.line.lineNo} />)}
          </datalist>
        </label>
        <label className="flex items-center gap-2 text-[var(--color-text)]" title={t("How labels are composed: {{line}}, {{n}}, {{group}}, {{device}}")}>
          <span className="shrink-0">{t("Label")}</span>
          <input
            className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 font-mono"
            value={page.labelTemplate ?? ""}
            placeholder={effectiveLabelTemplate(page)}
            onChange={(e) => updateFloorplanPage(page.id, { labelTemplate: e.target.value || undefined })}
          />
          <HelpTip>
            {t("How labels are composed: {{line}}, {{n}}, {{group}}, {{device}}")}
            <br /><br />{t("Leave the line empty to continue each group's own numbering (1.1 → 1.2). Set a line to number per amplifier line instead.")}
          </HelpTip>
        </label>
      </div>
      </details>
      {/* ── Lines ↔ amplifier channels ────────────────────────────── */}
      <details>
        <summary className="px-2 pt-2 pb-1 flex items-center justify-between font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
        <span>{t("Lines & load")}</span>
        <button
          className="normal-case tracking-normal font-normal px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700"
          onClick={(e) => { e.preventDefault(); handleSyncLines(); }}
          title={t("Read the amplifier channels off the schematic: one line per channel with speakers, placed symbols moved onto their channel's line")}
        >
          {t("Sync from schematic")}
        </button>
        </summary>
      <div className="px-2 pb-2 flex flex-col gap-1.5">
        {lines.length === 0 && (
          <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
            {t("No lines yet.")}
            <HelpTip>{t("Drop speakers that are wired to an amplifier on the schematic — they take their channel's line automatically on a loudspeaker plan — or press Sync.")}</HelpTip>
          </p>
        )}
        {lines.map((row) => (
          <LineCard
            key={row.line.lineNo}
            row={row}
            channelOptions={channelOptions}
            active={activeLine.trim() === row.line.lineNo}
            onActivate={() => onActiveLineChange(row.line.lineNo)}
            onRenumber={() => renumberFloorplanLine(page.id, row.line.lineNo)}
            onChange={(patch) => updateFloorplanLine(page.id, row.line.lineNo, patch)}
            onForget={() => removeFloorplanLine(page.id, row.line.lineNo)}
            speakerTaps={row.channel ? row.channel.speakerNodeIds.map((id) => { const n = nodes.find((x) => x.id === id); return n ? defaultTapW(specLookup.speakerSpecFor(n)) : undefined; }) : []}
          />
        ))}
        {[...lineReport.amps.values()].filter((a) => a.result.channels.some((c) => c.speakerCount > 0)).map(({ amplifier, result }) => (
          <div key={amplifier.nodeId} className="flex items-center justify-between gap-1 text-[var(--color-text)] border border-dashed border-[var(--color-border)] rounded px-1.5 py-0.5" title={result.hasSpec ? t("Burst pool {burst} of {maxBurst} · average {avg} of {maxAvg}", { burst: formatWatt(result.totalRequestedW), maxBurst: formatWatt(result.limits?.maxBurstTotalW), avg: formatWatt(result.totalAverageW), maxAvg: formatWatt(result.limits?.maxAvgTotalW) }) : t("No amplifier load data on the template — open the device and fill in its ratings")}>
            <span className="truncate"><strong>{amplifier.label}</strong> · Σ {formatWatt(result.totalRequestedW)}{result.hasSpec ? ` / ${formatWatt(result.limits?.maxBurstTotalW)} · ${formatHeadroom(result.poolBurstHeadroomDb)}` : ""}</span>
            <StatusBadge status={result.hasSpec ? result.status : "no-data"} />
          </div>
        ))}
      </div>
      </details>
      {/* ── Legend box ────────────────────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={selection.kind === "legend"}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {t("Legend Box")}
        </summary>
      <div className="px-2 pb-4 flex flex-col gap-1.5">
        <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={page.legend.visible}
            onChange={(e) => updateFloorplanLegend(page.id, { visible: e.target.checked })}
          />
          {t("Show legend on the sheet")}
        </label>
        <input
          className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
          value={isOwnLegendHeading(page.legend.title) ? "" : page.legend.title ?? ""}
          placeholder={legendTitleOf(page)}
          onChange={(e) => updateFloorplanLegend(page.id, { title: e.target.value || undefined })}
        />
        <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={page.legend.showImages}
            onChange={(e) => updateFloorplanLegend(page.id, { showImages: e.target.checked })}
          />
          {t("Product images")}
        </label>
        <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={page.legend.onlyUsedGroups}
            onChange={(e) => updateFloorplanLegend(page.id, { onlyUsedGroups: e.target.checked })}
          />
          {t("Only groups used on this plan")}
        </label>
        <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer" title={t("Logo, name, address and contact from Preferences → Company. Off by default — the drawing block already names who drew the sheet.")}>
          <input
            type="checkbox"
            checked={legendShowsCompany(page.legend)}
            onChange={(e) => updateFloorplanLegend(page.id, { showCompany: e.target.checked })}
          />
          {t("Company block (logo, address)")}
        </label>
        <label className="flex items-center gap-2 text-[var(--color-text)]" title={t("One row per truss type and for the beams, with the total length — only when the plan has some.")}>
          <input
            type="checkbox"
            data-testid="legend-show-structures"
            checked={page.legend.showStructures !== false}
            onChange={(e) => updateFloorplanLegend(page.id, { showStructures: e.target.checked })}
          />
          {t("Beams and trusses in the legend")}
        </label>
        <label className="flex items-center gap-2 text-[var(--color-text)]" title={t("Print the line table (line → amplifier channel, quantity, load) under the legend rows")}>
          <input type="checkbox" checked={legendShowsLines(page)} onChange={(e) => updateFloorplanLegend(page.id, { showLines: e.target.checked })} />
          {t("Show line table")}
        </label>
        {legendShowsLines(page) && (
          <input
            className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
            value={isOwnLegendHeading(page.legend.linesTitle) ? "" : page.legend.linesTitle ?? ""}
            placeholder={legendLinesTitleOf(page)}
            onChange={(e) => updateFloorplanLegend(page.id, { linesTitle: e.target.value || undefined })}
            title={t("Heading of the line table")}
          />
        )}
        <input
          className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
          value={isOwnLegendHeading(page.legend.notesTitle) ? "" : page.legend.notesTitle ?? ""}
          placeholder={legendNotesTitleOf(page)}
          onChange={(e) => updateFloorplanLegend(page.id, { notesTitle: e.target.value || undefined })}
        />
        <textarea
          className="w-full border border-[var(--color-border)] rounded px-1.5 py-1 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-y"
          rows={5}
          value={notesText}
          placeholder={t("One installation note per line")}
          onChange={(e) => updateFloorplanLegend(page.id, { notes: e.target.value.split("\n") })}
          data-allow-scroll
        />
      </div>
      </details>
      {/* ── Drawing block (Plankopf) ──────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={selection.kind === "drawing"}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {t("Drawing Block")}
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1.5">
          <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
            <input type="checkbox" checked={block.visible} onChange={(e) => patchBlock({ visible: e.target.checked })} />
            {t("Show drawing block on the sheet")}
          </label>
          <input
            className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 font-semibold"
            value={block.title}
            placeholder={t("Drawing title, e.g. Ground floor")}
            onChange={(e) => patchBlock({ title: e.target.value })}
            title={t("Tokens: {{pageLabel}}, {{showName}}, {{scale}} …")}
          />
          <input
            className="w-full border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
            value={block.subtitle ?? ""}
            placeholder={t("Subtitle, e.g. Loudspeaker layout")}
            onChange={(e) => patchBlock({ subtitle: e.target.value })}
          />

          <div className="flex items-center justify-between pt-1">
            <span className="text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Fields")}</span>
            <button
              className="px-1.5 py-0.5 rounded text-emerald-700 hover:bg-emerald-500/100/10 border border-transparent hover:border-emerald-200"
              onClick={() => patchBlock({ fields: [...block.fields, { id: nextDrawingFieldId(), label: t("Field"), value: "" }] })}
            >
              + {t("Field")}
            </button>
          </div>
          {block.fields.map((f, i) => (
            <div key={f.id} className="flex items-center gap-1">
              <input
                className="w-[38%] border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 uppercase"
                style={{ fontSize: 10 }}
                value={f.label}
                placeholder={t("Label")}
                onChange={(e) => patchBlock({ fields: block.fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
              />
              <textarea
                className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-none leading-tight"
                rows={Math.max(1, Math.min(4, f.value.split("\n").length))}
                value={f.value}
                placeholder={t("Value or {{token}}")}
                title={t("Multi-line values (addresses) wrap onto several lines in the block")}
                onChange={(e) => patchBlock({ fields: block.fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                data-allow-scroll
              />
              <button
                className={`px-1 rounded border ${f.wide ? "border-emerald-400 text-emerald-700 bg-emerald-500/10" : "border-[var(--color-border)] text-[var(--color-text-muted)]"}`}
                title={t("Span both columns")}
                onClick={() => patchBlock({ fields: block.fields.map((x, j) => (j === i ? { ...x, wide: !x.wide } : x)) })}
              >
                ⟷
              </button>
              <button
                className="px-1 text-[var(--color-text-muted)] hover:text-red-600"
                title={t("Remove field")}
                onClick={() => patchBlock({ fields: block.fields.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            </div>
          ))}
          <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1" style={{ fontSize: 10 }}>
            {t("Placeholders")}
            <HelpTip>{t("Tokens: {tokens} — resolved from the project title block and the page.", { tokens: FLOORPLAN_TOKENS.map((tok) => `{{${tok}}}`).join(" ") })}</HelpTip>
          </p>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Revisions")}</span>
            <button
              className="px-1.5 py-0.5 rounded text-emerald-700 hover:bg-emerald-500/100/10 border border-transparent hover:border-emerald-200"
              onClick={() => patchBlock({
                revisions: [...block.revisions, { index: nextRevisionIndex(block.revisions), date: formatPlanDate(), description: "", author: "", checkedBy: "" }],
              })}
            >
              + {t("Revision")}
            </button>
          </div>
          <div className="flex gap-1 text-[var(--color-text-muted)] uppercase" style={{ fontSize: 9 }}>
            {block.revisionHeaders.map((h, i) => (
              <input
                key={i}
                className="border border-transparent hover:border-[var(--color-border)] rounded px-1 text-[var(--color-text)] outline-none focus:border-emerald-400 bg-transparent min-w-0"
                style={{ width: i === 2 ? "38%" : "15%", fontSize: 9 }}
                value={h}
                onChange={(e) => {
                  const headers = [...block.revisionHeaders] as FloorplanDrawingBlock["revisionHeaders"];
                  headers[i] = e.target.value;
                  patchBlock({ revisionHeaders: headers });
                }}
                title={t("Column header")}
              />
            ))}
          </div>
          {block.revisions.map((r, i) => (
            <div key={i} className="flex gap-1 items-center">
              <input className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 min-w-0" style={{ width: "15%" }} value={r.index} onChange={(e) => patchRevision(i, { index: e.target.value })} title={t("Index")} />
              <input className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 min-w-0" style={{ width: "15%" }} value={r.date} onChange={(e) => patchRevision(i, { date: e.target.value })} title={t("Date")} />
              <input className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 min-w-0 flex-1" value={r.description} placeholder={t("Change")} onChange={(e) => patchRevision(i, { description: e.target.value })} title={t("Change")} />
              <input className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 min-w-0" style={{ width: "11%" }} value={r.author ?? ""} placeholder={t("By")} onChange={(e) => patchRevision(i, { author: e.target.value })} title={t("Drawn by")} />
              <input className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 min-w-0" style={{ width: "11%" }} value={r.checkedBy ?? ""} placeholder={t("Chk")} onChange={(e) => patchRevision(i, { checkedBy: e.target.value })} title={t("Checked by")} />
              <button className="px-1 text-[var(--color-text-muted)] hover:text-red-600" title={t("Remove revision")} onClick={() => patchBlock({ revisions: block.revisions.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}

          <textarea
            className="w-full border border-[var(--color-border)] rounded px-1.5 py-1 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 resize-y mt-1"
            rows={3}
            value={block.disclaimer ?? ""}
            placeholder={t("Small print above the title, e.g. “All dimensions to be verified on site …”")}
            onChange={(e) => patchBlock({ disclaimer: e.target.value })}
            data-allow-scroll
          />
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
              <input type="checkbox" checked={block.showLogo} onChange={(e) => patchBlock({ showLogo: e.target.checked })} />
              {t("Logo")}
            </label>
            <label className="flex items-center gap-1 text-[var(--color-text)] cursor-pointer">
              <input type="checkbox" checked={block.showNorthArrow} onChange={(e) => patchBlock({ showNorthArrow: e.target.checked })} />
              {t("North arrow")}
            </label>
            {block.showNorthArrow && (
              <label className="flex items-center gap-1 text-[var(--color-text)]" title={t("North arrow rotation (° clockwise)")}>
                <input
                  type="number"
                  className="w-14 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                  value={block.northRotationDeg}
                  step={5}
                  onChange={(e) => patchBlock({ northRotationDeg: Number(e.target.value) || 0 })}
                />
                °
              </label>
            )}
          </div>
        </div>
      </details>
      {/* ── Covers (erased parts of the underlay) ─────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={selection.kind === "mask"}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          <span className="inline-flex items-center gap-1">
            {t("Erased areas ({n})", { n: page.masks.length })}
            <HelpTip>
              {t("White covers over the architect's plan — use")} <strong>▭ {t("Erase")}</strong>{" "}
              {t("on the sheet to drag one out over a legend, a note or a title block you want gone. Drag to move, corner to resize,")}{" "}
              <kbd>{t("Delete::key")}</kbd>{" "}
              {t("to remove. Turn one when the block underneath is not square to the sheet, and fade it to quiet the linework instead of erasing it.")}
            </HelpTip>
          </span>
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1">
          {page.masks.map((m, i) => renderMaskCard(m, i))}
        </div>
      </details>
      {/* ── Notes on the plan ─────────────────────────────────────── */}
      <details className="border-t border-[var(--color-border)]" open={selection.kind === "note"}>
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {t("Notes on the plan ({n})", { n: page.notes.length })}
        </summary>
        <div className="px-2 pb-4 flex flex-col gap-1.5">
          <button
            className="self-start px-1.5 py-0.5 rounded text-emerald-700 hover:bg-emerald-500/100/10 border border-transparent hover:border-emerald-200"
            onClick={() => {
              const area = drawingAreaMm(page);
              addFloorplanNote(page.id, { positionMm: { x: area.x + area.w / 2 - 30, y: area.y + area.h / 2 }, text: t("Note"), boxed: true });
            }}
            title={t("Adds a note at the sheet center — or use the ✎ Note tool to click it into place")}
          >
            + {t("Note")}
          </button>
          {page.notes.map((n) => renderNoteCard(n))}
        </div>
      </details>
      </div>
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => { void handleImagePicked(e.target.files?.[0]); e.target.value = ""; }}
      />
      <input
        ref={symbolImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => { void handleSymbolImagePicked(e.target.files?.[0]); e.target.value = ""; }}
      />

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
      {libraryPickerGroupId && (
        <SymbolLibraryPicker
          selectedId={page.groups.find((g) => g.id === libraryPickerGroupId)?.symbolLibraryId}
          onPick={(id) => updateFloorplanGroup(page.id, libraryPickerGroupId, { symbolLibraryId: id })}
          onClose={() => setLibraryPickerGroupId(null)}
        />
      )}
    </div>
  );
}


interface LineCardProps {
  row: LineLoadRow;
  channelOptions: { key: string; label: string; ch: NonNullable<LineLoadRow["channel"]> }[];
  active: boolean;
  onActivate: () => void;
  onRenumber: () => void;
  onChange: (patch: { ampNodeId?: string; ampPortId?: string; mode?: SpeakerLineMode; tapW?: number; bridged?: boolean; name?: string; newLineNo?: string }) => void;
  onForget: () => void;
  /** Default taps of the speakers on the line, for the tap picker. */
  speakerTaps: (number | undefined)[];
}

/** One amplifier line: number, channel binding, mode / tap and the load verdict. */
function LineCard({ row, channelOptions, active, onActivate, onRenumber, onChange, onForget, speakerTaps }: LineCardProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [lineNoDraft, setLineNoDraft] = useState<string | null>(null);
  const { line, channel, load, amp } = row;
  const mode: SpeakerLineMode = line.mode ?? load?.mode ?? "lo-z";
  const limits = amp?.limits;
  const modeSupported = (m: SpeakerLineMode) => !limits || (m === "lo-z" ? limits.supportsLoZ : m === "70v" ? limits.supports70V : limits.supports100V);
  const status: LoadStatus = load ? load.status : channel ? "no-data" : "empty";
  const tapChoices = [...new Set(speakerTaps.filter((w): w is number => typeof w === "number"))].sort((a, b) => b - a);
  const detail = load && load.speakerCount > 0
    ? [
        load.impedanceOhm !== undefined ? `Z ${formatOhm(load.impedanceOhm)}` : null,
        `P ${formatWatt(load.requestedW)}`,
        load.peakVoltageV !== undefined ? `Vpk ${Math.round(load.peakVoltageV)} V` : null,
        load.peakCurrentA !== undefined ? `Ipk ${Math.round(load.peakCurrentA * 10) / 10} A` : null,
        load.headroomDb !== undefined ? `${formatHeadroom(load.headroomDb)}${load.limitedBy ? ` (${t(LOAD_LIMITER_LABELS[load.limitedBy])})` : ""}` : null,
        load.speakersWithoutData > 0 ? t("{n} without load data", { n: load.speakersWithoutData }) : null,
      ].filter(Boolean).join(" · ")
    : null;

  return (
    <div className={`border rounded ${active ? "border-emerald-400 bg-emerald-500/100/10" : "border-[var(--color-border)]"}`}>
      <div className="flex items-center gap-1 px-1.5 py-0.5 text-[var(--color-text)]">
        <button className="text-left flex-1 min-w-0 hover:text-emerald-700" onClick={onActivate} title={t("Make this the active line for the next symbols")}>
          {t("Line")} <strong>{line.lineNo}</strong>
          {line.name ? <span className="text-[var(--color-text-muted)]"> · {line.name}</span> : null}
          <span className="text-[var(--color-text-muted)]"> · {t("{n} placed", { n: row.placedCount })}{channel ? ` / ${t("{n} wired", { n: row.wiredCount })}` : ""}</span>
        </button>
        <StatusBadge status={status} title={detail ?? undefined} />
        <button className="px-1 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-emerald-400 hover:text-emerald-700" onClick={() => setOpen((v) => !v)} title={open ? t("Collapse") : t("Wiring, mode and load")}>
          <Klappdreieck offen={open} />
        </button>
      </div>
      <div className="px-1.5 pb-1 text-[var(--color-text)] truncate" style={{ fontSize: 10 }} title={detail ?? undefined}>
        {channel ? `${channel.ampLabel} · ${channelShortLabel(channel)}${line.bridged && mode === "lo-z" ? bridgePartnerSuffix(channel.channelIndex) : ""} · ${LINE_MODE_LABELS[mode]}` : t("not wired to an amplifier channel")}
        {detail ? ` — ${detail}` : ""}
      </div>
      {open && (
        <div className="px-1.5 pb-1.5 flex flex-col gap-1 border-t border-[var(--color-border)] pt-1">
          <label className="flex items-center gap-2 text-[var(--color-text)]">
            <span className="shrink-0 w-14">{t("Number")}</span>
            <input
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
              value={lineNoDraft ?? line.lineNo}
              onChange={(e) => setLineNoDraft(e.target.value)}
              onBlur={() => { if (lineNoDraft !== null && lineNoDraft.trim() && lineNoDraft.trim() !== line.lineNo) onChange({ newLineNo: lineNoDraft.trim() }); setLineNoDraft(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              title={t("Renaming the line relabels its symbols")}
            />
          </label>
          <label className="flex items-center gap-2 text-[var(--color-text)]">
            <span className="shrink-0 w-14">{t("Channel")}</span>
            <select
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 bg-[var(--color-surface)]"
              value={line.ampNodeId && line.ampPortId ? `${line.ampNodeId}::${line.ampPortId}` : ""}
              onChange={(e) => {
                const opt = channelOptions.find((o) => o.key === e.target.value);
                onChange(opt ? { ampNodeId: opt.ch.ampNodeId, ampPortId: opt.ch.portId } : { ampNodeId: undefined, ampPortId: undefined });
              }}
              title={t("Amplifier channel feeding this line (speaker-level output on the schematic)")}
            >
              <option value="">{t("— not wired —")}</option>
              {channelOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[var(--color-text)]">
            <span className="shrink-0 w-14">{t("Mode")}</span>
            <select
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400 bg-[var(--color-surface)]"
              value={mode}
              onChange={(e) => {
                const m = e.target.value as SpeakerLineMode;
                // Only Lo-Z is bridged: leaving it undoes the pair's bridge.
                onChange(m === "lo-z" ? { mode: m } : { mode: m, bridged: undefined });
              }}
              title={t("Low impedance or 70 V / 100 V constant-voltage line")}
            >
              {SPEAKER_LINE_MODES.map((m) => (
                <option key={m} value={m} disabled={!modeSupported(m)}>{LINE_MODE_LABELS[m]}{modeSupported(m) ? "" : ` ${t("(amp: n/a)")}`}</option>
              ))}
            </select>
          </label>
          {mode === "lo-z" && channel && (
            <label className="flex items-center gap-2 text-[var(--color-text)]" title={t("The channel is bridged with the other one of its pair into one output: twice the voltage and power, and the minimum load doubles. The other channel feeds nothing.")}>
              <span className="shrink-0 w-14" />
              <input type="checkbox" data-testid={`line-bridged-${line.lineNo}`} checked={Boolean(line.bridged)} onChange={(e) => onChange({ bridged: e.target.checked ? true : undefined })} />
              <span>{t("Bridged with CH {n}", { n: bridgePartnerSuffix(channel.channelIndex).slice(1) })}</span>
            </label>
          )}
          {mode !== "lo-z" && (
            <label className="flex items-center gap-2 text-[var(--color-text)]">
              <span className="shrink-0 w-14">{t("Tap")}</span>
              <input
                type="number"
                min={0}
                step="any"
                className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                value={line.tapW ?? ""}
                placeholder={tapChoices.length ? t("max ({w} W)", { w: tapChoices[0] }) : t("W per speaker")}
                list={`taps-${line.lineNo}`}
                onChange={(e) => onChange({ tapW: e.target.value === "" ? undefined : Number(e.target.value) })}
                title={t("Transformer tap per speaker in watts; empty = each speaker's highest tap")}
              />
              <datalist id={`taps-${line.lineNo}`}>
                {tapChoices.map((w) => <option key={w} value={w} />)}
              </datalist>
            </label>
          )}
          <label className="flex items-center gap-2 text-[var(--color-text)]">
            <span className="shrink-0 w-14">{t("Name")}</span>
            <input
              className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
              value={line.name ?? ""}
              placeholder={t("e.g. Terrasse")}
              onChange={(e) => onChange({ name: e.target.value || undefined })}
              title={t("Printed in the legend's line table")}
            />
          </label>
          {limits && (
            <p className="text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
              {t("Amp limits: {perCh}/ch · Σ {total} burst · {v} V / {a} A peak · min {z}", { perCh: formatWatt(limits.maxBurstPerChannelW), total: formatWatt(limits.maxBurstTotalW), v: Math.round(limits.peakVoltageV), a: Math.round(limits.peakCurrentA), z: formatOhm(limits.minImpedanceOhm) })}
            </p>
          )}
          {channel && !amp?.hasSpec && (
            <p className="text-amber-600 leading-snug" style={{ fontSize: 10 }}>{t("The amplifier has no load data — fill in its ratings on the device (Load section) to get a verdict.")}</p>
          )}
          <div className="flex items-center gap-1">
            <button className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700" onClick={onRenumber} title={t("Renumber this line 1…n in placement order")}>
              {t("Renumber")}
            </button>
            {(line.ampNodeId || line.mode || line.name || line.tapW !== undefined) && (
              <button className="px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-red-400 hover:text-red-700" onClick={onForget} title={t("Drop the wiring / mode of this line; its symbols keep their numbers")}>
                {t("Forget wiring")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
