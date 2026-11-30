import { useCallback, useMemo, useRef, useState } from "react";
import { useSchematicStore } from "../store";
import type { FloorplanKind, FloorplanPage, FloorplanUnderlay, WallMaterial } from "../types";
import { DEFAULT_WALL_MATERIAL, DEFAULT_WALL_THICKNESS_MM, WALL_MATERIALS, WALL_MATERIAL_LABELS } from "../types";
import {
  extractPdfGeometry, guessWallLayer, thicknessHistogram, toFloorplanWalls, wallsFromGeometry,
  type PdfPageGeometry, type WallCandidateSet,
} from "../pdfWalls";
import { PAPER_SIZES } from "../printConfig";
import { createDefaultLegend, drawingAreaMm, fillSheetPlacement, fitRectInArea, formatTurnDeg, layoutDrawingBlock, matchPaperToSize, normalizeTurnDeg, sheetSizeMm, FLOORPLAN_SCALES, formatScale } from "../floorplan";
import { UNDERLAY_ACCEPT, UNDERLAY_DPI_CHOICES, UNDERLAY_SIZE_WARN_BYTES, importUnderlayFile, openPdfPage, readPdfLayers } from "../floorplanUnderlay";
import { placeDxfOnSheet } from "../dxfImport/place";
import type { DxfUnit } from "../types";
import { MAX_STORED_SOURCE_BYTES, getUnderlaySource, nextUnderlaySourceKey, putUnderlaySource } from "../underlaySource";
import { runFloorplanExport } from "../floorplanExport";
import { useT } from "../i18n";
import type { FloorplanTool } from "./FloorplanPage";
import { FLOORPLAN_TOOLBAR_TABS, clickToolbarTab, loadToolbarPrefs, saveToolbarPrefs, type FloorplanToolbarPrefs, type FloorplanToolbarTab } from "../floorplanToolbarPrefs";

/** Source files kept per page for the session, so a PDF's page can be switched without
 *  asking the user to pick the file again. Not persisted — a reloaded project keeps the
 *  rasterized underlay but forgets the source file. */

interface Props {
  page: FloorplanPage;
  tool: FloorplanTool;
  onToolChange: (tool: FloorplanTool) => void;
  /** Walls read out of the PDF and offered on the sheet for picking (see pdfWalls.ts). */
  wallCandidates?: WallCandidateSet | null;
  onWallCandidatesChange?: (set: WallCandidateSet | null) => void;
}

export default function FloorplanToolbar({ page, tool, onToolChange, wallCandidates, onWallCandidatesChange }: Props) {
  const t = useT();
  const [prefs, setPrefsState] = useState<FloorplanToolbarPrefs>(loadToolbarPrefs);
  const setPrefs = useCallback((next: FloorplanToolbarPrefs) => {
    setPrefsState(next);
    saveToolbarPrefs(next);
  }, []);
  const setFloorplanPaper = useSchematicStore((s) => s.setFloorplanPaper);
  const setFloorplanScale = useSchematicStore((s) => s.setFloorplanScale);
  const setFloorplanUnderlay = useSchematicStore((s) => s.setFloorplanUnderlay);
  const updateFloorplanUnderlay = useSchematicStore((s) => s.updateFloorplanUnderlay);
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const setFloorplanKind = useSchematicStore((s) => s.setFloorplanKind);
  const updateFloorplanLegend = useSchematicStore((s) => s.updateFloorplanLegend);
  const updateFloorplanDrawingBlock = useSchematicStore((s) => s.updateFloorplanDrawingBlock);
  const addToast = useSchematicStore((s) => s.addToast);
  const addFloorplanWalls = useSchematicStore((s) => s.addFloorplanWalls);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [layerPanel, setLayerPanel] = useState(false);
  /** The "walls from the PDF" dialog: what was read, and what the user has chosen so far. */
  const [wallDialog, setWallDialog] = useState<null | {
    geometry: PdfPageGeometry;
    layerIds: Set<string>;
    allLayers: boolean;
    material: WallMaterial;
    minLengthMm: number;
  }>(null);
  const [extracting, setExtracting] = useState(false);

  const underlay = page.underlay;
  const isCustomPaper = page.paperId === "custom";

  const applyImport = useCallback(async (file: File, pageNumber: number, layers?: Record<string, boolean>, dpi?: number, dxfUnit?: DxfUnit) => {
    setImporting(true);
    let result: Awaited<ReturnType<typeof importUnderlayFile>> | undefined;
    try {
      const imported = await importUnderlayFile(file, { pageNumber, layers, dpi, dxfUnit });
      // Keep an existing underlay's placement when only the PDF page changes — the user
      // has usually calibrated it already and every sheet of a set shares one scale.
      const keepPlacement = underlay && underlay.sourceName === imported.sourceName;

      // The architect's sheet IS the plan format: a PDF page carries its physical size, so
      // the sheet adopts it and the drawing covers the sheet edge to edge. Our legend and
      // drawing block then sit over the architect's own — instead of the plan being parked
      // on a differently shaped sheet next to a second set of boxes. Images have no
      // physical size and are fitted into the existing sheet.
      let sheetPage = page;
      if (!keepPlacement && imported.naturalSizeMm) {
        const choice = matchPaperToSize(imported.naturalSizeMm.w, imported.naturalSizeMm.h);
        setFloorplanPaper(page.id, choice.paperId, choice.orientation, choice.customWidthIn, choice.customHeightIn);
        sheetPage = { ...page, ...choice };
        // Boxes parked for the old format may now hang off the sheet (A1 landscape → A1
        // portrait loses 247 mm of width). Re-park only those — a box the user already
        // placed inside the new sheet stays where it is.
        const sheet = sheetSizeMm(sheetPage);
        const offSheet = (pos: { x: number; y: number }, w: number) => pos.x + w > sheet.w || pos.y > sheet.h;
        if (offSheet(page.legend.positionMm, page.legend.widthMm)) {
          updateFloorplanLegend(page.id, { positionMm: createDefaultLegend(sheetPage).positionMm });
        }
        if (offSheet(page.drawingBlock.positionMm, page.drawingBlock.widthMm)) {
          // Flush to the bottom-right of the border, measured with the real content — that is
          // where the architect's own title block sits, and ours should cover it.
          const { titleBlock, schematicName } = useSchematicStore.getState();
          const h = layoutDrawingBlock(page.drawingBlock, { titleBlock, page: sheetPage, projectName: schematicName }, { hasLogo: Boolean(titleBlock.logo) }).heightMm;
          const area = drawingAreaMm(sheetPage);
          updateFloorplanDrawingBlock(page.id, {
            positionMm: { x: area.x + area.w - page.drawingBlock.widthMm, y: Math.max(area.y, area.y + area.h - h) },
          });
        }
      }
      // A DXF knows its own scale: it goes on at its real size, at the page's scale when it
      // fits and at the next standard one when it does not. Never under placed devices,
      // though — changing the scale there would move every symbol off its spot.
      const dxfPlacement = imported.kind === "dxf" && imported.mmPerPx
        ? placeDxfOnSheet(
          { widthPx: imported.naturalWidthPx, heightPx: imported.naturalHeightPx, mmPerPx: imported.mmPerPx },
          drawingAreaMm(sheetPage),
          sheetPage.scaleDenominator,
          !keepPlacement && page.symbols.length === 0,
        )
        : undefined;
      if (dxfPlacement && dxfPlacement.scaleDenominator !== page.scaleDenominator) {
        setFloorplanScale(page.id, dxfPlacement.scaleDenominator);
      }
      // The scale an architect's PDF states is the scale it is plotted at. One stated
      // scale is taken; several (a sheet with details) are left for the reader to pick.
      const stated = !keepPlacement && imported.kind === "pdf" ? imported.statedScales ?? [] : [];
      const adoptedScale = stated.length === 1 ? stated[0] : undefined;
      if (adoptedScale !== undefined && adoptedScale !== page.scaleDenominator) {
        setFloorplanScale(page.id, adoptedScale);
      }
      const fitted = dxfPlacement
        ? dxfPlacement
        : imported.naturalSizeMm
          ? fillSheetPlacement(sheetPage, imported)
          : fitRectInArea(imported.naturalWidthPx, imported.naturalHeightPx, drawingAreaMm(sheetPage));
      const next: FloorplanUnderlay = {
        src: imported.src,
        kind: imported.kind,
        sourceName: imported.sourceName,
        pageNumber: imported.pageNumber,
        pageCount: imported.pageCount,
        naturalWidthPx: imported.naturalWidthPx,
        naturalHeightPx: imported.naturalHeightPx,
        positionMm: keepPlacement ? underlay.positionMm : fitted.positionMm,
        // A redrawn DXF may be in another unit now, so its size is always worked out anew;
        // its corner stays put.
        sizeMm: keepPlacement && !dxfPlacement ? underlay.sizeMm : fitted.sizeMm,
        opacity: underlay?.opacity ?? 1,
        locked: underlay?.locked ?? false,
        pdfLayers: imported.layers,
        dpi: imported.dpi,
        dxfUnit: imported.dxf?.unit,
        dxfUnitAssumed: imported.dxf?.unitAssumed,
        // Re-rendering the same source — another page of the set, or a different layer
        // choice — must not throw away a calibration the user already did. The raster keeps
        // its resolution, so mm-per-pixel still holds.
        ...(keepPlacement && !dxfPlacement && underlay?.mmPerPx !== undefined ? { mmPerPx: underlay.mmPerPx } : {}),
        // The same drawing redrawn lies as it did — a straightened scan stays straight.
        ...(keepPlacement && underlay?.rotationDeg ? { rotationDeg: underlay.rotationDeg } : {}),
      };
      // Keep the source so the plan can be redrawn later — another page, other layers, a
      // different resolution — including after a reload. A re-render of the same source
      // reuses its key; a different file gets a new one and the old bytes are dropped.
      const sameSource = keepPlacement && underlay?.sourceKey;
      const sourceKey = sameSource || nextUnderlaySourceKey();
      const kept = await putUnderlaySource(sourceKey, file);
      setFloorplanUnderlay(page.id, { ...next, sourceKey: kept ? sourceKey : undefined });
      result = imported;
      if (!kept) {
        addToast(
          t("The plan is too large to keep in the browser (over {mb} MB). Changing its page, layers or resolution will need a re-import after a reload.", { mb: Math.round(MAX_STORED_SOURCE_BYTES / 1_000_000) }),
          "info",
          7000,
        );
      }
      if (dpi !== undefined && imported.dpi !== undefined && imported.dpi < dpi * 0.9) {
        addToast(
          t("Rasterized at {actual} dpi — {wanted} dpi would need a bigger image than the browser can build for this sheet size.", { actual: imported.dpi, wanted: dpi }),
          "info",
          6000,
        );
      }
      if (imported.approxBytes > UNDERLAY_SIZE_WARN_BYTES) {
        addToast(
          t("The plan is {mb} MB — autosave to browser storage may fail. Save the project to a file.", { mb: (imported.approxBytes / 1_000_000).toFixed(1) }),
          "info",
          6000,
        );
      } else if (dxfPlacement && !keepPlacement) {
        const scale = formatScale(dxfPlacement.scaleDenominator);
        addToast(
          [
            t("Plan imported to scale at {scale} — no calibration needed.", { scale }),
            imported.dxf?.unitAssumed ? t("The drawing does not state its unit, so millimetres were assumed. If the plan comes out the wrong size, change the unit in the toolbar.") : "",
            dxfPlacement.fits ? "" : t("At {scale} it is larger than the sheet — pick a larger sheet or a smaller scale.", { scale }),
            imported.dxf?.rasterized ? t("The drawing was too large to keep as lines and was turned into an image.") : "",
          ].filter(Boolean).join(" "),
          dxfPlacement.fits && !imported.dxf?.unitAssumed ? "success" : "info",
          imported.dxf?.unitAssumed || !dxfPlacement.fits ? 9000 : 5000,
        );
      } else if (!keepPlacement && adoptedScale !== undefined) {
        addToast(
          t("Plan imported at {scale}, as the plan states — the sheet now has the plan's format. Check a known dimension with the measuring tool.", { scale: formatScale(adoptedScale) }),
          "success",
          6000,
        );
      } else if (!keepPlacement && stated.length > 1) {
        addToast(
          t("Plan imported — it states several scales ({scales}). Pick the floor plan's one in the toolbar.", { scales: stated.map(formatScale).join(", ") }),
          "info",
          8000,
        );
      } else if (!keepPlacement) {
        addToast(
          imported.naturalSizeMm
            ? t("Plan imported — the sheet now has the plan's format. No scale was found on it: set it in the toolbar, or calibrate against a known dimension.")
            : t("Plan imported — calibrate it against a known dimension next."),
          "success",
          6000,
        );
      }
    } catch (e) {
      addToast(e instanceof Error ? e.message : t("Could not import that file."), "error", 6000);
    } finally {
      setImporting(false);
    }
    return result;
  }, [page, underlay, setFloorplanUnderlay, setFloorplanPaper, setFloorplanScale, updateFloorplanLegend, updateFloorplanDrawingBlock, addToast]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    void (async () => {
      // A layered plan is worth asking about before it is baked into a raster: an architect
      // ships furniture, electrical and dimensions as layers, and a loudspeaker sheet wants
      // a quieter background than a cable sheet.
      const isDxf = file.name.toLowerCase().endsWith(".dxf");
      const layers = isDxf ? [] : await readPdfLayers(file).catch(() => []);
      const imported = await applyImport(file, 1);
      // A DXF always has its layers — offering them is the point, when there is a choice.
      if (layers.length > 0 || (isDxf && (imported?.layers?.length ?? 0) > 1)) setLayerPanel(true);
    })();
  };

  const handleLayerToggle = (id: string, visible: boolean) => {
    const current = underlay?.pdfLayers;
    if (!current) return;
    const choice: Record<string, boolean> = {};
    for (const l of current) choice[l.id] = l.id === id ? visible : l.visible;
    void withSource((file) => { void applyImport(file, underlay?.pageNumber ?? 1, choice, underlay?.dpi, chosenDxfUnit(underlay)); });
  };

  /** The unit to redraw a DXF in: the one the planner picked, or none — so that a drawing
   *  that never stated its unit keeps saying so instead of the guess turning into a fact. */
  const chosenDxfUnit = (u: typeof underlay) => (u?.kind === "dxf" && !u.dxfUnitAssumed ? u.dxfUnit : undefined);

  const handleDxfUnitChange = (unit: DxfUnit) => {
    void withSource((file) => { void applyImport(file, 1, layerChoiceOf(underlay), undefined, unit); });
  };

  const layerChoiceOf = (u: typeof underlay) =>
    u?.pdfLayers ? Object.fromEntries(u.pdfLayers.map((l) => [l.id, l.visible])) : undefined;

  const handleDpiChange = (dpi: number) => {
    void withSource((file) => { void applyImport(file, underlay?.pageNumber ?? 1, layerChoiceOf(underlay), dpi); });
  };

  /** The source PDF, or a note saying why the plan cannot be redrawn. */
  const withSource = async (run: (file: File) => void) => {
    const file = await getUnderlaySource(underlay?.sourceKey);
    if (!file) {
      addToast(t("Re-import the plan to change this — its source file isn't available any more."), "info", 5000);
      return;
    }
    run(file);
  };

  /** Read the PDF's geometry and open the wall dialog on it. */
  const openWallImport = () => {
    void withSource(async (file) => {
      setExtracting(true);
      try {
        const handle = await openPdfPage(file, underlay?.pageNumber ?? 1);
        try {
          const geometry = await extractPdfGeometry(handle.page, handle.OPS, handle.layerNames);
          const guess = guessWallLayer(geometry.layers);
          setWallDialog({
            geometry,
            layerIds: new Set(guess ? [guess] : []),
            // No layers at all: the only offer is everything, picked by hand.
            allLayers: geometry.layers.length === 0,
            material: DEFAULT_WALL_MATERIAL,
            minLengthMm: 150,
          });
          setLayerPanel(false);
        } finally {
          await handle.close();
        }
      } catch {
        addToast(t("Could not read the geometry of this PDF."), "error", 5000);
      } finally {
        setExtracting(false);
      }
    });
  };

  // What the current choice would yield — recomputed as the user ticks layers, so the
  // count and the thickness histogram answer before anything lands on the plan.
  const wallPreview = useMemo(() => {
    if (!wallDialog || !underlay) return null;
    const result = wallsFromGeometry(wallDialog.geometry, {
      layerIds: wallDialog.allLayers ? undefined : wallDialog.layerIds,
      underlay,
      frame: wallDialog.geometry,
      scaleDenominator: page.scaleDenominator,
      minLengthMm: wallDialog.minLengthMm,
    });
    const histogram = thicknessHistogram(result.walls);
    return {
      ...result,
      histogram,
      // A face without a partner gets the plan's most common thickness, not a global guess.
      defaultThicknessMm: histogram[0]?.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM,
      sourceLabel: wallDialog.allLayers
        ? t("all layers")
        : wallDialog.geometry.layers.filter((l) => wallDialog.layerIds.has(l.id)).map((l) => l.name).join(", "),
    };
  }, [wallDialog, underlay, page.scaleDenominator, t]);

  const handlePdfPageChange = (pageNumber: number) => {
    void withSource((file) => { void applyImport(file, pageNumber, layerChoiceOf(underlay), underlay?.dpi); });
  };

  const tabLabel: Record<FloorplanToolbarTab, string> = {
    sheet: t("Sheet"),
    underlay: t("Underlay"),
    symbols: t("Symbols"),
  };
  const tabTitle: Record<FloorplanToolbarTab, string> = {
    sheet: t("Plan type, paper, scale and title block"),
    underlay: t("The architect's plan under the symbols: import, layers, walls, turn, calibrate"),
    symbols: t("Size of the symbols and their numbers on paper"),
  };
  const open = !prefs.collapsed;

  return (
    <div className="flex items-start gap-3 px-3 py-1.5 bg-[var(--color-surface)] border-b border-[var(--color-border)] text-xs text-[var(--color-text)]" data-print-hide data-testid="floorplan-toolbar">
      {/* The file picker stays mounted whichever tab is open — Import Plan… lives on one. */}
      <input
        ref={fileInputRef}
        type="file"
        accept={UNDERLAY_ACCEPT}
        className="hidden"
        onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
      />

      {/* Tabs. Clicking the open one folds the toolbar down to this row. */}
      <div role="tablist" aria-label={t("Plan toolbar")} className="flex items-center rounded border border-[var(--color-border)] overflow-hidden shrink-0">
        {FLOORPLAN_TOOLBAR_TABS.map((id) => {
          const active = open && prefs.tab === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              data-testid={`floorplan-toolbar-tab-${id}`}
              className={`px-2.5 py-0.5 text-xs transition-colors border-r last:border-r-0 border-[var(--color-border)] ${active ? "bg-emerald-500/15 text-emerald-800 font-medium" : "bg-[var(--color-bg)] text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"}`}
              onClick={() => setPrefs(clickToolbarTab(prefs, id))}
              title={tabTitle[id]}
            >
              {tabLabel[id]}
            </button>
          );
        })}
      </div>

      {/* The open tab's controls. Only this part wraps: tabs, export and the fold button stay
          on the first row, where the hand expects them. */}
      <div className="flex-1 min-w-0 flex items-center gap-x-3 gap-y-1.5 flex-wrap min-h-[22px]">
      {open && prefs.tab === "sheet" && (
        <>
        {/* Plan type */}
        <label className="text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Type")}</label>
        <select
          className="bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
          value={page.kind ?? "generic"}
          onChange={(e) => {
            const kind = e.target.value as FloorplanKind;
            if (kind === (page.kind ?? "generic")) return;
            const message = kind === "loudspeaker"
              ? t("Switch to a loudspeaker plan? Legend title, notes heading, revision headers and drawing block field labels are reset to that type's preset.")
              : kind === "wifi"
              ? t("Switch to a Wi-Fi coverage plan? Legend title, notes heading, revision headers and drawing block field labels are reset to that type's preset, symbols are numbered AP1, AP2 … and the heatmap is switched on.")
              : t("Switch to a generic plan? Legend title, notes heading, revision headers and drawing block field labels are reset to that type's preset.");
            if (confirm(message)) {
              setFloorplanKind(page.id, kind);
            }
          }}
          title={t("Loudspeaker plans number symbols per amplifier line (4.1, 4.2 …) and carry the Beschallungsplan presets. A Wi-Fi coverage plan numbers access points AP1, AP2 …, switches the heatmap on and prints the signal colour key in the legend.")}
        >
          <option value="generic">{t("Generic plan")}</option>
          <option value="loudspeaker">{t("Loudspeaker plan")}</option>
          <option value="wifi">{t("Wi-Fi coverage plan")}</option>
        </select>

        <div className="border-l border-[var(--color-border)] h-4" />

        {/* Paper size */}
        <label className="text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Paper")}</label>
        <select
          className="bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
          value={page.paperId}
          onChange={(e) => setFloorplanPaper(page.id, e.target.value, page.orientation, page.customWidthIn, page.customHeightIn)}
        >
          {PAPER_SIZES.map((ps) => <option key={ps.id} value={ps.id}>{ps.label}</option>)}
          <option value="custom">{t("Custom")}</option>
        </select>

        {isCustomPaper && (
          <>
            <input
              type="number"
              min={1}
              max={200}
              step={0.01}
              value={page.customWidthIn ?? 24}
              onChange={(e) => setFloorplanPaper(page.id, "custom", page.orientation, Number(e.target.value), page.customHeightIn ?? 36)}
              className="w-16 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
              title={t("Width (in)")}
            />
            <span className="text-[var(--color-text-muted)]">×</span>
            <input
              type="number"
              min={1}
              max={200}
              step={0.01}
              value={page.customHeightIn ?? 36}
              onChange={(e) => setFloorplanPaper(page.id, "custom", page.orientation, page.customWidthIn ?? 24, Number(e.target.value))}
              className="w-16 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
              title={t("Height (in)")}
            />
            <span className="text-[var(--color-text-muted)]" style={{ fontSize: 9 }}>in</span>
          </>
        )}

        <button
          className={`px-2 py-0.5 rounded border text-xs transition-colors ${page.orientation === "landscape" ? "bg-emerald-500/10 border-emerald-400 text-emerald-700" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-border)]"}`}
          onClick={() => setFloorplanPaper(page.id, page.paperId, page.orientation === "landscape" ? "portrait" : "landscape", page.customWidthIn, page.customHeightIn)}
        >
          {page.orientation === "landscape" ? `↔ ${t("Landscape")}` : `↕ ${t("Portrait")}`}
        </button>

        <div className="border-l border-[var(--color-border)] h-4" />

        {/* Drawing scale */}
        <label className="text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Scale")}</label>
        <select
          className="bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
          value={FLOORPLAN_SCALES.includes(page.scaleDenominator) ? String(page.scaleDenominator) : "custom"}
          onChange={(e) => {
            if (e.target.value === "custom") return;
            setFloorplanScale(page.id, Number(e.target.value));
          }}
          title={t("Drawing scale — 1:50 means 1 mm on paper is 50 mm on site")}
        >
          {FLOORPLAN_SCALES.map((s) => <option key={s} value={s}>{formatScale(s)}</option>)}
          {!FLOORPLAN_SCALES.includes(page.scaleDenominator) && (
            <option value="custom">{formatScale(page.scaleDenominator)}</option>
          )}
        </select>
        <input
          type="number"
          min={1}
          max={5000}
          step={1}
          value={page.scaleDenominator}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (v > 0) setFloorplanScale(page.id, v);
          }}
          className="w-16 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-emerald-400"
          title={t("Custom scale denominator")}
        />

        <div className="border-l border-[var(--color-border)] h-4" />

        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={page.showTitleBlock}
            onChange={(e) => updateFloorplanPage(page.id, { showTitleBlock: e.target.checked })}
          />
          <span className="text-[var(--color-text)]">{t("Title Block")}</span>
        </label>

        </>
      )}

      {open && prefs.tab === "underlay" && (
        <>
        <button
          className="px-2 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700 transition-colors disabled:opacity-50"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
          title={t("Import an architect's drawing (PDF or image) as the underlay")}
        >
          {importing ? t("Importing…") : underlay ? t("Replace Plan…") : t("Import Plan…")}
        </button>

        {underlay && (
          <>
            <span className="text-[var(--color-text-muted)] truncate max-w-[160px]" title={underlay.sourceName}>
              {underlay.sourceName}
            </span>
            {underlay.kind === "dxf" && (
              <label
                className={`flex items-center gap-1 ${underlay.dxfUnitAssumed ? "text-amber-700" : "text-[var(--color-text)]"}`}
                title={underlay.dxfUnitAssumed
                  ? t("The drawing does not say what it is measured in, so millimetres were assumed. If the plan is the wrong size, it is in another unit.")
                  : t("Unit the drawing is measured in. It sets the plan's size on the sheet — no calibration needed.")}
              >
                <span style={{ fontSize: 9 }}>{t("UNIT")}</span>
                <select
                  value={underlay.dxfUnit ?? "mm"}
                  disabled={importing}
                  onChange={(e) => handleDxfUnitChange(e.target.value as DxfUnit)}
                  className="bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400"
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                  <option value="m">m</option>
                  <option value="in">{t("inch")}</option>
                  <option value="ft">{t("feet")}</option>
                </select>
                {underlay.dxfUnitAssumed && <span style={{ fontSize: 10 }}>{t("(assumed)")}</span>}
              </label>
            )}
            {underlay.kind === "pdf" && (underlay.pageCount ?? 1) > 1 && (
              <label className="flex items-center gap-1 text-[var(--color-text)]">
                {t("Page")}
                <input
                  type="number"
                  min={1}
                  max={underlay.pageCount}
                  value={underlay.pageNumber ?? 1}
                  onChange={(e) => handlePdfPageChange(Number(e.target.value))}
                  className="w-12 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400"
                />
                <span className="text-[var(--color-text-muted)]">/ {underlay.pageCount}</span>
              </label>
            )}
            {underlay.kind === "pdf" && (
              <label className="flex items-center gap-1 text-[var(--color-text)]" title={t("How finely the PDF is rasterized, in dots per inch of the real sheet. Higher keeps room labels and dimension text readable when zoomed, at the cost of project size. Above roughly 300 dpi an A1 plan outgrows the browser autosave, so save the project to a file. The value shown is what was actually achieved — a big sheet caps it.")}>
                <span style={{ fontSize: 9 }}>{t("QUALITY")}</span>
                <select
                  className="bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400"
                  value={underlay.dpi ?? ""}
                  disabled={importing}
                  onChange={(e) => { if (e.target.value) handleDpiChange(Number(e.target.value)); }}
                >
                  {/* A plan imported before the resolution was recorded has no dpi to show. */}
                  {underlay.dpi === undefined && <option value="">—</option>}
                  {underlay.dpi !== undefined && !UNDERLAY_DPI_CHOICES.includes(underlay.dpi as (typeof UNDERLAY_DPI_CHOICES)[number]) && (
                    <option value={underlay.dpi}>{underlay.dpi} dpi</option>
                  )}
                  {UNDERLAY_DPI_CHOICES.map((d) => <option key={d} value={d}>{d} dpi</option>)}
                </select>
              </label>
            )}
            {underlay.kind === "pdf" && (
              <div className="relative">
                <button
                  className={`px-2 py-0.5 rounded border text-xs transition-colors ${wallDialog ? "bg-sky-500/10 border-sky-400 text-sky-700" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-sky-400"}`}
                  onClick={() => (wallDialog ? setWallDialog(null) : openWallImport())}
                  disabled={extracting || importing}
                  title={t("Read the walls out of the PDF's own geometry — pick the layer they are drawn on, and their thickness comes from the drawing.")}
                >
                  ▨ {extracting ? t("Reading…") : t("Walls from PDF")}
                </button>
                {wallCandidates && onWallCandidatesChange && (
                  <button
                    className="ml-1 px-2 py-0.5 rounded border text-xs bg-sky-500/10 border-sky-400 text-sky-700 hover:bg-sky-500/20"
                    onClick={() => onWallCandidatesChange(null)}
                    title={t("Stop offering the remaining candidates on the sheet (Esc does the same).")}
                  >
                    {t("{n} candidates on the sheet — hide", { n: wallCandidates.candidates.length })}
                  </button>
                )}
                {wallDialog && wallPreview && (
                  <div className="absolute z-40 mt-1 left-0 w-80 max-h-[70vh] overflow-y-auto rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg p-2 flex flex-col gap-1.5 text-xs" data-allow-scroll data-wall-import-dialog>
                    <div className="flex items-center justify-between pb-1 border-b border-[var(--color-border)]">
                      <span className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>
                        {t("Walls from the PDF")}
                      </span>
                      <button className="px-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => setWallDialog(null)} title={t("Close")}>✕</button>
                    </div>

                    {/* The stated scale beats a guessed one: a mismatch here halves or doubles every thickness. */}
                    {wallDialog.geometry.scaleDenominator && wallDialog.geometry.scaleDenominator !== page.scaleDenominator && (
                      <div className="rounded border border-amber-300 bg-amber-500/10 px-1.5 py-1 text-amber-800 flex items-center gap-2">
                        <span className="flex-1">
                          {t("The plan states {plan}, the page is set to {page}. Thicknesses are read at the page's scale.", { plan: formatScale(wallDialog.geometry.scaleDenominator), page: formatScale(page.scaleDenominator) })}
                        </span>
                        <button
                          className="shrink-0 px-1.5 py-0.5 rounded border border-amber-400 hover:bg-amber-500/20"
                          onClick={() => setFloorplanScale(page.id, wallDialog.geometry.scaleDenominator!)}
                        >
                          {t("Use {scale}", { scale: formatScale(wallDialog.geometry.scaleDenominator) })}
                        </button>
                      </div>
                    )}

                    {wallDialog.geometry.layers.length > 0 ? (
                      <>
                        <div className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>{t("Layers to take walls from")}</div>
                        <label className="flex items-center gap-1.5 cursor-pointer hover:bg-[var(--color-surface-hover)] rounded px-1 py-0.5">
                          <input
                            type="checkbox"
                            checked={wallDialog.allLayers}
                            onChange={(e) => setWallDialog({ ...wallDialog, allLayers: e.target.checked })}
                          />
                          <span className="italic">{t("all layers (pick by hand)")}</span>
                        </label>
                        {wallDialog.geometry.layers.filter((l) => l.count > 0).map((layer) => (
                          <label key={layer.id} className={`flex items-center gap-1.5 cursor-pointer hover:bg-[var(--color-surface-hover)] rounded px-1 py-0.5 ${wallDialog.allLayers ? "opacity-50" : ""}`}>
                            <input
                              type="checkbox"
                              disabled={wallDialog.allLayers}
                              checked={wallDialog.layerIds.has(layer.id)}
                              onChange={(e) => {
                                const next = new Set(wallDialog.layerIds);
                                if (e.target.checked) next.add(layer.id); else next.delete(layer.id);
                                setWallDialog({ ...wallDialog, layerIds: next });
                              }}
                            />
                            <span className="truncate flex-1" title={layer.name}>{layer.name}</span>
                            <span className="text-[var(--color-text-muted)] tabular-nums" style={{ fontSize: 10 }}>{layer.count}</span>
                          </label>
                        ))}
                      </>
                    ) : (
                      <p className="text-[var(--color-text-muted)] leading-snug">
                        {t("This PDF has no layers, so every line is offered. Put the candidates on the sheet and pick the walls by hand.")}
                      </p>
                    )}

                    <label className="flex items-center gap-2 text-[var(--color-text-muted)] pt-1">
                      <span className="shrink-0 w-14">{t("Build-up")}</span>
                      <select
                        className="flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={wallDialog.material}
                        onChange={(e) => setWallDialog({ ...wallDialog, material: e.target.value as WallMaterial })}
                      >
                        {WALL_MATERIALS.map((m) => <option key={m} value={m}>{t(WALL_MATERIAL_LABELS[m])}</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Shorter pieces — door jambs, ticks — are left out. Real millimetres.")}>
                      <span className="shrink-0 w-14">{t("Min. length")}</span>
                      <input
                        type="number"
                        step={50}
                        min={0}
                        className="w-20 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                        value={wallDialog.minLengthMm}
                        onChange={(e) => setWallDialog({ ...wallDialog, minLengthMm: Math.max(0, Number(e.target.value) || 0) })}
                      />
                      <span style={{ fontSize: 10 }}>mm</span>
                    </label>

                    {/* What would land: count, how many carry a read thickness, and the families. */}
                    <div className="rounded border border-sky-300 bg-sky-500/5 px-1.5 py-1 text-[var(--color-text)]">
                      <div>
                        <strong>{wallPreview.walls.length}</strong> {t("walls")} · {t("{n} with thickness read from the drawing", { n: wallPreview.paired })}
                        {wallPreview.unpaired > 0 && <> · {t("{n} at {mm} mm", { n: wallPreview.unpaired, mm: wallPreview.defaultThicknessMm })}</>}
                      </div>
                      {wallPreview.histogram.length > 0 && (
                        <div className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                          {wallPreview.histogram.slice(0, 5).map((h) => `${h.thicknessMm} mm ×${h.count}`).join(" · ")}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 pt-1">
                      <button
                        className="px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                        disabled={wallPreview.walls.length === 0}
                        onClick={() => {
                          addFloorplanWalls(page.id, toFloorplanWalls(wallPreview.walls, wallDialog.material, wallPreview.defaultThicknessMm));
                          addToast(t("{n} walls taken from the PDF ({source}).", { n: wallPreview.walls.length, source: wallPreview.sourceLabel }), "success", 4000);
                          setWallDialog(null);
                        }}
                        title={t("Put every listed wall on the plan, as one undo step.")}
                      >
                        {t("Take all")}
                      </button>
                      {onWallCandidatesChange && (
                        <button
                          className="px-2 py-1 rounded border border-sky-400 text-sky-700 hover:bg-sky-500/10 disabled:opacity-50"
                          disabled={wallPreview.walls.length === 0}
                          onClick={() => {
                            onWallCandidatesChange({
                              candidates: wallPreview.walls,
                              material: wallDialog.material,
                              defaultThicknessMm: wallPreview.defaultThicknessMm,
                              sourceLabel: wallPreview.sourceLabel,
                            });
                            setWallDialog(null);
                          }}
                          title={t("Lay the candidates over the plan and take them one by one with a click.")}
                        >
                          {t("Pick on the sheet")}
                        </button>
                      )}
                      <button className="ml-auto px-2 py-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => setWallDialog(null)}>
                        {t("Cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {(underlay.pdfLayers?.length ?? 0) > 0 && (
              <div className="relative">
                <button
                  className={`px-2 py-0.5 rounded border text-xs transition-colors ${layerPanel ? "bg-emerald-500/10 border-emerald-400 text-emerald-700" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-emerald-400"}`}
                  onClick={() => setLayerPanel((v) => !v)}
                  title={underlay.kind === "dxf"
                    ? t("Layers of the drawing — pick what is drawn on the plan")
                    : t("Layers of the source PDF — pick what gets drawn into the plan")}
                >
                  ▤ {t("Layers")} ({underlay.pdfLayers!.filter((l) => l.visible).length}/{underlay.pdfLayers!.length})
                </button>
                {layerPanel && (
                  <div className="absolute z-40 mt-1 left-0 w-64 max-h-80 overflow-y-auto rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg p-2 flex flex-col gap-1" data-allow-scroll>
                    <div className="flex items-center justify-between pb-1 border-b border-[var(--color-border)]">
                      <span className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>
                        {underlay.kind === "dxf" ? t("DXF layers") : t("PDF layers")}
                      </span>
                      <button className="px-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => setLayerPanel(false)} title={t("Close")}>✕</button>
                    </div>
                    {underlay.pdfLayers!.map((layer) => (
                      <label key={layer.id} className="flex items-center gap-1.5 text-[var(--color-text)] cursor-pointer hover:bg-[var(--color-surface-hover)] rounded px-1 py-0.5">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          disabled={importing}
                          onChange={(e) => handleLayerToggle(layer.id, e.target.checked)}
                        />
                        <span className="truncate" title={layer.name}>{layer.name}</span>
                      </label>
                    ))}
                    <p className="text-[var(--color-text-muted)] leading-snug pt-1" style={{ fontSize: 10 }}>
                      {underlay.kind === "dxf"
                        ? t("Ticking redraws the plan from the DXF. Its position and scale stay as they are.")
                        : t("Ticking redraws the plan from the PDF, so the source file has to still be open in this session. The placement and the calibration stay as they are.")}
                    </p>
                  </div>
                )}
              </div>
            )}
            <label className="flex items-center gap-1 text-[var(--color-text)]" title={t("Underlay opacity")}>
              <span style={{ fontSize: 9 }}>{t("OPACITY")}</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={underlay.opacity ?? 1}
                onChange={(e) => updateFloorplanUnderlay(page.id, { opacity: Number(e.target.value) })}
                className="w-20"
              />
            </label>
            <TurnControls
              rotationDeg={underlay.rotationDeg ?? 0}
              onTurn={(deg) => updateFloorplanUnderlay(page.id, { rotationDeg: normalizeTurnDeg(deg) })}
              straightening={tool === "straighten"}
              onStraighten={() => onToolChange(tool === "straighten" ? "select" : "straighten")}
            />
            <button
              className={`px-2 py-0.5 rounded border text-xs transition-colors ${underlay.locked ? "bg-emerald-500/10 border-emerald-400 text-emerald-700" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-border)]"}`}
              onClick={() => updateFloorplanUnderlay(page.id, { locked: !underlay.locked })}
              title={underlay.locked ? t("Underlay is locked — click to unlock") : t("Lock the underlay so it can't be dragged while placing symbols")}
            >
              {underlay.locked ? `🔒 ${t("Locked")}` : `🔓 ${t("Unlocked")}`}
            </button>
            <button
              className="px-2 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-emerald-400 hover:text-emerald-700 transition-colors"
              onClick={() => updateFloorplanUnderlay(page.id, fillSheetPlacement(page, underlay))}
              title={t("Lay the plan over the whole sheet again (edge to edge, aspect kept)")}
            >
              ⤢ {t("Fill Sheet")}
            </button>
            <button
              className={`px-2 py-0.5 rounded border text-xs transition-colors ${tool === "calibrate" ? "bg-amber-100 border-amber-400 text-amber-800" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-amber-400"}`}
              onClick={() => onToolChange(tool === "calibrate" ? "select" : "calibrate")}
              title={t("Click two points a known distance apart, then enter that distance")}
            >
              📏 {t("Calibrate")}
            </button>
            <span className="text-[var(--color-text-muted)]" style={{ fontSize: 10 }} title={t("Real-world size of one pixel of the imported drawing")}>
              {underlay.mmPerPx ? `${underlay.mmPerPx.toFixed(1)} mm/px` : t("not calibrated")}
            </span>
            <button
              className="px-2 py-0.5 text-red-500 hover:text-red-700 hover:bg-red-500/10 rounded border border-transparent hover:border-red-200 transition-colors"
              onClick={() => {
                if (confirm(t("Remove the underlay? Symbols stay where they are."))) {
                  setFloorplanUnderlay(page.id, undefined);

                }
              }}
            >
              {t("Remove")}
            </button>
          </>
        )}

        </>
      )}

      {open && prefs.tab === "symbols" && (
        <>
        {/* Symbol size */}
        <label className="flex items-center gap-1 text-[var(--color-text)]" title={t("Symbol diameter on paper (mm)")}>
          <span style={{ fontSize: 9 }}>{t("SYMBOL")}</span>
          <input
            type="number"
            min={1}
            max={30}
            step={0.5}
            value={page.symbolSizeMm}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (!Number.isFinite(next) || next <= 0) return;
              // The number beside a symbol grows with it: a 20 mm symbol labelled at 3.5 mm
              // reads as a mistake on a plan. It stays adjustable on its own below.
              const ratio = page.symbolSizeMm > 0 ? next / page.symbolSizeMm : 1;
              updateFloorplanPage(page.id, {
                symbolSizeMm: next,
                labelSizeMm: Math.round(page.labelSizeMm * ratio * 100) / 100,
              });
            }}
            className="w-14 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400"
          />
          <span style={{ fontSize: 9 }}>MM</span>
        </label>

        {/* Label size — follows the symbol, and can be set on its own afterwards */}
        <label className="flex items-center gap-1 text-[var(--color-text)]" title={t("Height of the number next to a symbol on paper (mm)")}>
          <span style={{ fontSize: 9 }}>{t("LABEL")}</span>
          <input
            type="number"
            min={0.5}
            max={20}
            step={0.5}
            value={page.labelSizeMm}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isFinite(next) && next > 0) updateFloorplanPage(page.id, { labelSizeMm: next });
            }}
            className="w-14 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400"
          />
          <span style={{ fontSize: 9 }}>MM</span>
        </label>

        </>
      )}

      </div>

      <button
        className="shrink-0 px-3 py-1 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700 transition-colors"
        onClick={() => { void runFloorplanExport(); }}
      >
        {t("Export PDF")}
      </button>
      <button
        className="shrink-0 px-2 py-0 text-sm leading-5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
        onClick={() => setPrefs({ ...prefs, collapsed: open })}
        title={open ? t("Fold the toolbar away") : t("Show the toolbar")}
        aria-label={open ? t("Fold the toolbar away") : t("Show the toolbar")}
        aria-expanded={open}
        data-testid="floorplan-toolbar-fold"
      >
        {open ? "▴" : "▾"}
      </button>
    </div>
  );
}

function TurnControls({ rotationDeg, onTurn, straightening, onStraighten }: {
  rotationDeg: number;
  onTurn: (deg: number) => void;
  straightening: boolean;
  onStraighten: () => void;
}) {
  const t = useT();
  // Typed text is kept until Enter or leaving the field, so "-" or "1," on the way to a
  // number is not thrown back at the user half-typed.
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const value = Number(draft.replace(",", ".").trim());
    setDraft(null);
    if (draft.trim() === "") onTurn(0);
    else if (Number.isFinite(value) && normalizeTurnDeg(value) !== normalizeTurnDeg(rotationDeg)) onTurn(value);
  };
  const quarter = "px-1.5 py-0 text-sm leading-5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-emerald-400 transition-colors";
  return (
    <span className="flex items-center gap-1" data-testid="floorplan-underlay-turn">
      <span className="text-[var(--color-text)]" style={{ fontSize: 9 }}>{t("TURN")}</span>
      <button className={quarter} onClick={() => onTurn(rotationDeg - 90)} title={t("Turn the plan a quarter turn to the left")} aria-label={t("Turn the plan a quarter turn to the left")}>⟲</button>
      <input
        className="w-14 bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-border)] rounded px-1 py-0.5 text-xs outline-none focus:border-emerald-400 text-right"
        inputMode="decimal"
        value={draft ?? formatTurnDeg(rotationDeg)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
        title={t("Turn of the plan in degrees, clockwise")}
        aria-label={t("Turn of the plan in degrees, clockwise")}
        data-testid="floorplan-underlay-turn-input"
      />
      <span className="text-[var(--color-text-muted)]">°</span>
      <button className={quarter} onClick={() => onTurn(rotationDeg + 90)} title={t("Turn the plan a quarter turn to the right")} aria-label={t("Turn the plan a quarter turn to the right")}>⟳</button>
      <button
        className={`px-2 py-0.5 rounded border text-xs transition-colors ${straightening ? "bg-sky-100 border-sky-400 text-sky-800" : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-sky-400"}`}
        onClick={onStraighten}
        title={t("Click two points along a wall — the plan turns so that wall runs straight")}
      >
        📐 {t("Straighten")}
      </button>
    </span>
  );
}
