import { useCallback, useEffect, useRef, useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";

interface ContextMenuState {
  pageId: string;
  x: number;
  y: number;
}

export default function PageTabs() {
  const pages = useSchematicStore((s) => s.pages);
  const activePage = useSchematicStore((s) => s.activePage);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const addRackPage = useSchematicStore((s) => s.addRackPage);
  const removeRackPage = useSchematicStore((s) => s.removeRackPage);
  const renameRackPage = useSchematicStore((s) => s.renameRackPage);
  const addPrintSheetPage = useSchematicStore((s) => s.addPrintSheetPage);
  const removePrintSheetPage = useSchematicStore((s) => s.removePrintSheetPage);
  const renamePrintSheetPage = useSchematicStore((s) => s.renamePrintSheetPage);
  const duplicateRackPage = useSchematicStore((s) => s.duplicateRackPage);
  const duplicatePrintSheetPage = useSchematicStore((s) => s.duplicatePrintSheetPage);
  const addPatchPanelPage = useSchematicStore((s) => s.addPatchPanelPage);
  const addFloorplanPage = useSchematicStore((s) => s.addFloorplanPage);
  const removeFloorplanPage = useSchematicStore((s) => s.removeFloorplanPage);
  const renameFloorplanPage = useSchematicStore((s) => s.renameFloorplanPage);
  const duplicateFloorplanPage = useSchematicStore((s) => s.duplicateFloorplanPage);
  const addVerteilerPage = useSchematicStore((s) => s.addVerteilerPage);
  const removeVerteilerPage = useSchematicStore((s) => s.removeVerteilerPage);
  const renameVerteilerPage = useSchematicStore((s) => s.renameVerteilerPage);
  const duplicateVerteilerPage = useSchematicStore((s) => s.duplicateVerteilerPage);
  const removePatchPanelPage = useSchematicStore((s) => s.removePatchPanelPage);
  const renamePatchPanelPage = useSchematicStore((s) => s.renamePatchPanelPage);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const t = useT();

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", close);
      document.addEventListener("keydown", onKey);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  const startRename = useCallback((pageId: string, currentLabel: string) => {
    setContextMenu(null);
    setEditingId(pageId);
    setEditValue(currentLabel);
    setTimeout(() => inputRef.current?.select(), 0);
  }, []);

  const commitRename = useCallback(() => {
    if (!editingId || !editValue.trim()) { setEditingId(null); return; }
    const page = pages.find((p) => p.id === editingId);
    if (!page) { setEditingId(null); return; }
    if (page.type === "print-sheet") renamePrintSheetPage(editingId, editValue.trim());
    else if (page.type === "patch-panel") renamePatchPanelPage(editingId, editValue.trim());
    else if (page.type === "floorplan") renameFloorplanPage(editingId, editValue.trim());
    else if (page.type === "verteiler") renameVerteilerPage(editingId, editValue.trim());
    else renameRackPage(editingId, editValue.trim());
    setEditingId(null);
  }, [editingId, editValue, pages, renameRackPage, renamePrintSheetPage, renamePatchPanelPage, renameFloorplanPage, renameVerteilerPage]);

  const handleContextMenu = useCallback((e: React.MouseEvent, pageId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ pageId, x: e.clientX, y: e.clientY });
  }, []);

  const menuPage = contextMenu ? pages.find((p) => p.id === contextMenu.pageId) : null;
  const isPrintSheet = menuPage?.type === "print-sheet";
  const isPatchBay = menuPage?.type === "patch-panel";
  const isFloorplan = menuPage?.type === "floorplan";
  const isVerteiler = menuPage?.type === "verteiler";

  const handleRename = () => {
    if (!menuPage) return;
    startRename(menuPage.id, menuPage.label);
  };

  const handleDuplicate = () => {
    if (!menuPage || menuPage.type === "patch-panel") return;
    setContextMenu(null);
    if (menuPage.type === "print-sheet") duplicatePrintSheetPage(menuPage.id);
    else if (menuPage.type === "floorplan") duplicateFloorplanPage(menuPage.id);
    else if (menuPage.type === "verteiler") duplicateVerteilerPage(menuPage.id);
    else duplicateRackPage(menuPage.id);
  };

  const handleDelete = () => {
    if (!menuPage) return;
    setContextMenu(null);
    if (menuPage.type === "print-sheet") {
      if (confirm(t('Delete print sheet "{name}"?', { name: menuPage.label }))) removePrintSheetPage(menuPage.id);
    } else if (menuPage.type === "floorplan") {
      if (confirm(t('Delete floorplan "{name}"? The underlay and every symbol on it are removed; devices stay on the schematic.', { name: menuPage.label }))) {
        removeFloorplanPage(menuPage.id);
      }
    } else if (menuPage.type === "verteiler") {
      if (confirm(t('Delete distribution board "{name}"? Its plan and every circuit on it are removed.', { name: menuPage.label }))) {
        removeVerteilerPage(menuPage.id);
      }
    } else if (menuPage.type === "patch-panel") {
      if (confirm(t('Delete patch bay page "{name}"? Panels and patch assignments are kept — only the tab is removed.', { name: menuPage.label }))) {
        removePatchPanelPage(menuPage.id);
      }
    } else {
      if (confirm(t('Delete rack page "{name}"? This will remove all racks and placements on this page.', { name: menuPage.label }))) {
        removeRackPage(menuPage.id);
      }
    }
  };

  type TabVariant = "rack" | "print" | "patch" | "floorplan" | "verteiler";
  const tabClass = (isActive: boolean, variant: TabVariant = "rack") =>
    `px-3 py-1 rounded-t border border-b-0 whitespace-nowrap transition-colors ${
      isActive
        ? variant === "print"
          ? "bg-white border-violet-400 font-semibold text-violet-900"
          : variant === "patch"
            ? "bg-white border-sky-400 font-semibold text-sky-900"
            : variant === "floorplan"
              ? "bg-white border-emerald-400 font-semibold text-emerald-900"
              : variant === "verteiler"
                ? "bg-white border-amber-400 font-semibold text-amber-900"
                : "bg-white border-neutral-300 font-semibold text-neutral-900"
        : variant === "print"
          ? "bg-violet-50 border-transparent text-violet-600 hover:bg-violet-100"
          : variant === "patch"
            ? "bg-sky-50 border-transparent text-sky-600 hover:bg-sky-100"
            : variant === "floorplan"
              ? "bg-emerald-50 border-transparent text-emerald-600 hover:bg-emerald-100"
              : variant === "verteiler"
                ? "bg-amber-50 border-transparent text-amber-700 hover:bg-amber-100"
                : "bg-neutral-200 border-transparent text-neutral-600 hover:bg-neutral-50"
    }`;

  return (
    <>
      <div
        data-print-hide
        className="flex items-center gap-0.5 bg-neutral-100 border-b border-neutral-300 px-2 py-0 text-xs select-none overflow-x-auto"
        style={{ minHeight: 28 }}
      >
        {/* Schematic tab */}
        <button className={tabClass(activePage === "schematic")} onClick={() => setActivePage("schematic")}>
          {t("Schematic")}
        </button>

        {/* Page tabs */}
        {pages.map((page) => {
          const variant: TabVariant =
            page.type === "print-sheet" ? "print"
              : page.type === "patch-panel" ? "patch"
                : page.type === "floorplan" ? "floorplan"
                  : page.type === "verteiler" ? "verteiler"
                    : "rack";
          const isPrint = page.type === "print-sheet";
          return (
            <button
              key={page.id}
              className={tabClass(activePage === page.id, variant)}
              onClick={() => setActivePage(page.id)}
              onDoubleClick={() => startRename(page.id, page.label)}
              onContextMenu={(e) => handleContextMenu(e, page.id)}
              title={t("Double-click to rename, right-click for options")}
            >
              {editingId === page.id ? (
                <input
                  ref={inputRef}
                  className="bg-white border border-blue-400 rounded px-1 py-0 text-xs w-24 outline-none"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <>{isPrint ? "📄 " : page.type === "patch-panel" ? "🔌 " : page.type === "floorplan" ? "🗺 " : page.type === "verteiler" ? "⚡ " : ""}{page.label}</>
              )}
            </button>
          );
        })}

        {/* Add rack page */}
        <button
          className="px-2 py-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200 rounded"
          onClick={() =>
            addRackPage(
              t("Rack Page {n}", { n: pages.filter((p) => p.type === "rack-elevation").length + 1 }),
            )
          }
          title={t("Add rack elevation page")}
        >
          +
        </button>

        {/* Add print sheet */}
        <button
          className="px-2 py-1 text-violet-400 hover:text-violet-700 hover:bg-violet-100 rounded"
          onClick={() => addPrintSheetPage()}
          title={t("Add print sheet")}
        >
          📄+
        </button>

        {/* Add floorplan page */}
        <button
          className="px-2 py-1 text-emerald-500 hover:text-emerald-700 hover:bg-emerald-100 rounded"
          onClick={() => addFloorplanPage()}
          title={t("Add floorplan page — an architect's drawing with device symbols")}
        >
          🗺+
        </button>

        {/* FACE: add distribution board (SPEC-verteilerplan.md) */}
        <button
          className="px-2 py-1 text-amber-500 hover:text-amber-700 hover:bg-amber-100 rounded"
          onClick={() => addVerteilerPage()}
          title={t("Add distribution board — the circuit diagram of a sub-distribution")}
        >
          ⚡+
        </button>

        {/* Add patch bay page (single instance — hidden once it exists) */}
        {!pages.some((p) => p.type === "patch-panel") && (
          <button
            className="px-2 py-1 text-sky-400 hover:text-sky-700 hover:bg-sky-100 rounded"
            onClick={() => addPatchPanelPage()}
            title={t("Add patch bay page")}
          >
            🔌+
          </button>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && menuPage && (
        <div
          ref={menuRef}
          className="fixed z-50 bg-white border border-gray-300 rounded shadow-lg py-1 min-w-[140px] text-xs"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-neutral-400 border-b border-neutral-100 mb-1 truncate">
            {isPrintSheet ? "📄 " : isPatchBay ? "🔌 " : isFloorplan ? "🗺 " : isVerteiler ? "⚡ " : ""}{menuPage.label}
          </div>
          <button
            className="w-full text-left px-3 py-1.5 text-gray-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
            onClick={handleRename}
          >
            {t("Rename")}
          </button>
          {!isPatchBay && (
            <button
              className="w-full text-left px-3 py-1.5 text-gray-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
              onClick={handleDuplicate}
            >
              {t("Duplicate")}
            </button>
          )}
          <div className="border-t border-gray-100 my-1" />
          <button
            className="w-full text-left px-3 py-1.5 text-red-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
            onClick={handleDelete}
          >
            {t("Delete")}
          </button>
        </div>
      )}
    </>
  );
}
