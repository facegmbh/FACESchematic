import { useEffect, useMemo, useState } from "react";
import { zeichenVon } from "../planZeichen";
import { useSchematicStore } from "../store";
import { fetchTemplates, getBundledTemplates } from "../templateApi";
import type { DeviceTemplate } from "../types";
import { resolveDeviceLabel } from "../displayName";
import { activeCoverageFocus, symbolsWithCoverage } from "../floorplan";
import type { DeviceData, FloorplanPage } from "../types";
import FloorplanSymbolSvg from "./FloorplanSymbolSvg";
import type { Selection } from "./FloorplanRenderer";
import { useT } from "../i18n";
import HelpTip from "./HelpTip";
import { PanelResizeHandle, usePanelWidth } from "./PanelResizeHandle";

/** MIME type carrying a device node id from this sidebar to the sheet. */
import { AbschnittKopf, FloorplanSymbolPalette, useKlappen } from "./FloorplanSymbolPalette";
import { KategorieKopf } from "./KategorieKopf";
import { inventarKategorien } from "../inventar";
import { inReihenfolge, useSymbolFavoriten } from "../symbolFavoriten";
import { loadSymbolLibrary, type SymbolLibraryCategory } from "../symbolLibrary";
export const FLOORPLAN_DEVICE_MIME = "application/x-floorplan-device-id";

/** MIME carrying a library template's id from this sidebar to the sheet, for a device the
 *  schematic does not have yet. */
export const FLOORPLAN_TEMPLATE_MIME = "application/x-floorplan-template-id";

interface Props {
  page: FloorplanPage;
  selection: Selection;
  onSelectionChange: (selection: Selection) => void;
  /** Symbols whose coverage areas alone are drawn right now. Empty = all areas as usual. */
  coverageFocus: readonly string[];
  onCoverageFocusChange: (ids: string[]) => void;
}

/** Left panel of a floorplan page — the library: what is already on the plan, and the
 *  schematic's devices still to place. Clicking a row selects that symbol on the sheet,
 *  which is what the options panel on the right then edits. Everything about how the plan
 *  reads (groups, numbering, legend, drawing block) lives on the right.
 *
 *  Same frame as the schematic's device library: theme surface, header with a collapse
 *  button, search on top, folding to a narrow rail. */
export default function FloorplanSidebar({ page, selection, onSelectionChange, coverageFocus, onCoverageFocusChange }: Props) {
  const t = useT();
  const [width, setWidth, resetWidth] = usePanelWidth("faceschematic.floorplanSidebarWidth", 224);
  const nodes = useSchematicStore((s) => s.nodes);
  const useShortNames = useSchematicStore((s) => s.useShortNames);

  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  // Every section of the panel folds away; which ones are folded is kept.
  const [istZu, klappe] = useKlappen("faceschematic.floorplanSidebarZu");

  const groupById = useMemo(() => new Map(page.groups.map((g) => [g.id, g])), [page.groups]);
  const deviceLabelFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of nodes) {
      if (n.type !== "device") continue;
      m.set(n.id, resolveDeviceLabel(n.data as DeviceData, { useShortNames, wrapDeviceLabels: false }).text);
    }
    return m;
  }, [nodes, useShortNames]);

  const placedByNodeId = useMemo(() => {
    const m = new Map<string, string>(); // device node id → symbol label
    for (const sym of page.symbols) if (sym.deviceNodeId) m.set(sym.deviceNodeId, sym.label);
    return m;
  }, [page.symbols]);

  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const [apiTemplates, setApiTemplates] = useState<DeviceTemplate[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchTemplates()
      .then((list) => { if (!cancelled) setApiTemplates(list); })
      .catch(() => { if (!cancelled) setApiTemplates(getBundledTemplates()); });
    return () => { cancelled = true; };
  }, []);

  const query = search.trim().toLowerCase();

  // What is already on this plan, newest last — the plan's own contents.
  const placed = useMemo(() => {
    return page.symbols.filter((sym) => {
      if (!query) return true;
      const device = sym.deviceNodeId ? deviceLabelFor.get(sym.deviceNodeId) ?? "" : "";
      const group = groupById.get(sym.groupId)?.label ?? "";
      return sym.label.toLowerCase().includes(query)
        || device.toLowerCase().includes(query)
        || group.toLowerCase().includes(query)
        || (sym.lineNo ?? "").toLowerCase().includes(query);
    });
  }, [page.symbols, query, deviceLabelFor, groupById]);

  // Schematic devices still to place. A device already on the plan stays listed — dragging
  // it again places a second symbol for the same device.
  const devices = useMemo(() => {
    return nodes
      .filter((n) => n.type === "device" && (n.data as DeviceData).deviceType !== "adapter")
      .filter((n) => {
        if (!query) return true;
        const d = n.data as DeviceData;
        return d.label.toLowerCase().includes(query)
          || (d.manufacturer?.toLowerCase().includes(query) ?? false)
          || (d.modelNumber?.toLowerCase().includes(query) ?? false)
          || d.deviceType.toLowerCase().includes(query);
      });
  }, [nodes, query]);

  // The library holds thousands of models, so it answers a search rather than listing
  // itself — the plan's own contents stay the first thing in this panel.
  const libraryHits = useMemo(() => {
    if (query.length < 2) return [];
    const all = [...customTemplates, ...(apiTemplates ?? getBundledTemplates())];
    const hits: DeviceTemplate[] = [];
    for (const tpl of all) {
      const hay = `${tpl.label} ${tpl.manufacturer ?? ""} ${tpl.modelNumber ?? ""} ${tpl.deviceType}`.toLowerCase();
      if (hay.includes(query)) hits.push(tpl);
      if (hits.length >= 40) break;
    }
    return hits;
  }, [query, customTemplates, apiTemplates]);

  // The inventory by category, in the user's own order.
  const [bibliothek, setBibliothek] = useState<SymbolLibraryCategory[]>([]);
  useEffect(() => {
    let alive = true;
    void loadSymbolLibrary().then((c) => { if (alive) setBibliothek(c); });
    return () => { alive = false; };
  }, []);
  const reihenfolge = useSymbolFavoriten((s) => s.reihenfolge);
  const inventar = useMemo(
    () => inReihenfolge(inventarKategorien(placed, page.groups, bibliothek), reihenfolge, (k) => k.id),
    [placed, page.groups, bibliothek, reihenfolge],
  );
  const inventarIds = inventar.map((k) => k.id);

  const selectedIds = selection.kind === "symbols" ? selection.ids : [];

  // Which rows can spotlight their area, and which do right now. A focus on a symbol that
  // was deleted meanwhile is simply not active any more.
  const withCoverage = useMemo(() => symbolsWithCoverage(page), [page]);
  const focus = useMemo(() => activeCoverageFocus(page, coverageFocus), [page, coverageFocus]);
  const focusLabels = page.symbols.filter((s) => focus.includes(s.id)).map((s) => s.label).join(", ");

  // Escape lets go of the spotlight, the way it lets go of a selection — but not while
  // typing, where it belongs to the field.
  useEffect(() => {
    if (focus.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      onCoverageFocusChange([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus.length, onCoverageFocusChange]);

  if (collapsed) {
    return (
      <div className="w-8 bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col items-center h-full" data-print-hide>
        <button
          onClick={() => setCollapsed(false)}
          className="py-3 cursor-pointer hover:bg-[var(--color-surface-hover)] w-full flex justify-center transition-colors"
          title={t("Show what is on the plan and the devices to place")}
        >
          <svg viewBox="0 0 16 16" className="w-4 h-4 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M6 3l5 5-5 5" />
          </svg>
        </button>
        <div
          className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-2 select-none"
          style={{ writingMode: "vertical-rl" }}
        >
          {t("Plan")}
        </div>
      </div>
    );
  }

  return (
    <div className="relative shrink-0 bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col h-full overflow-clip text-xs" style={{ width }} data-print-hide>
      <PanelResizeHandle side="left" width={width} onWidth={setWidth} onReset={resetWidth} />
      {/* Header */}
      <div className="px-3 py-2 border-b border-[var(--color-border)] flex items-center justify-between">
        <h2 className="text-xs font-semibold text-[var(--color-text-heading)] uppercase tracking-wider">
          {t("Plan")}
        </h2>
        <button
          onClick={() => setCollapsed(true)}
          className="cursor-pointer hover:bg-[var(--color-surface-hover)] rounded p-0.5 transition-colors"
          title={t("Collapse")}
        >
          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--color-text-muted)]" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M10 3l-5 5 5 5" />
          </svg>
        </button>
      </div>

      {/* Search — filters both lists below */}
      <div className="px-2 pt-2 pb-1.5">
        <div className="relative">
          <svg
            className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-muted)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            className="w-full pl-7 pr-2 py-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
            placeholder={t("Search plan, symbols and devices…")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Up and down only: nothing in the list may push it sideways (reported 30.11.2026). */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 break-words" data-allow-scroll>
        {/* ── On the plan ────────────────────────────────────────────── */}
        <AbschnittKopf first offen={!istZu("plan")} onToggle={() => klappe("plan")} testId="floorplan-sidebar-plan-toggle">
          {t("Inventory ({n})", { n: page.symbols.length })}
          <HelpTip>{t("Drag a device from the list below onto the sheet, or use the Place tool.")}</HelpTip>
        </AbschnittKopf>
        {!istZu("plan") && (<>
        {focus.length > 0 && (
          <div className="mx-1 mb-1.5 px-2 py-1.5 rounded border border-amber-400 bg-amber-500/10 flex items-center gap-1.5" data-coverage-focus-banner>
            <span className="flex-1 leading-snug text-[var(--color-text)]">
              {t("Only the area of {labels}", { labels: focusLabels })}
            </span>
            <button
              className="shrink-0 px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
              onClick={() => onCoverageFocusChange([])}
              title={t("Show every coverage area again (Esc)")}
            >
              {t("Show all")}
            </button>
          </div>
        )}
        <div className="px-1 pb-2">
          {page.symbols.length === 0 ? (
            <p className="px-1 text-[var(--color-text-muted)] leading-snug">{t("Nothing placed yet.")}</p>
          ) : placed.length === 0 ? (
            <p className="px-1 text-[var(--color-text-muted)]">{t("No symbol matches the search.")}</p>
          ) : inventar.map((kat) => (
            <div key={kat.id} data-testid="floorplan-inventar-kategorie">
            <KategorieKopf offen={!!query || !istZu(kat.id)} onToggle={() => klappe(kat.id)} count={kat.symbols.length} testId="floorplan-inventar-kopf" sortieren={query ? undefined : { liste: "inventar", id: kat.id, geschwister: inventarIds }}>
              {kat.label}
            </KategorieKopf>
            {(!!query || !istZu(kat.id)) && kat.symbols.map((sym) => {
            const group = groupById.get(sym.groupId);
            const device = sym.deviceNodeId ? deviceLabelFor.get(sym.deviceNodeId) : undefined;
            const isSelected = selectedIds.includes(sym.id);
            const hasArea = withCoverage.has(sym.id);
            const isFocused = focus.includes(sym.id);
            const icon = group && <FloorplanSymbolSvg group={zeichenVon(sym, group)} sizePx={12} paddingPx={1} className={group.hidden ? "shrink-0 opacity-40" : "shrink-0"} rotationDeg={sym.rotationDeg} symbolSizeMm={page.symbolSizeMm} />;
            return (
              <div
                key={sym.id}
                className={`w-full flex items-center mb-0.5 rounded border ${
                  isSelected
                    ? "border-emerald-400 bg-emerald-500/10"
                    : "border-transparent hover:bg-[var(--color-surface-hover)]"
                }`}
              >
              {hasArea && (
                // The symbol itself is the switch: pick it and every other area goes dark.
                <button
                  className={`shrink-0 ml-1 p-0.5 rounded border cursor-pointer ${
                    isFocused
                      ? "border-amber-400 bg-amber-400/30"
                      : "border-transparent hover:border-amber-400"
                  }`}
                  onClick={(e) => {
                    // Shift or ⌘/Ctrl adds a second camera, to see where two overlap.
                    const extend = e.shiftKey || e.metaKey || e.ctrlKey;
                    const next = extend
                      ? (isFocused ? focus.filter((id) => id !== sym.id) : [...focus, sym.id])
                      : (isFocused && focus.length === 1 ? [] : [sym.id]);
                    onCoverageFocusChange(next);
                  }}
                  aria-pressed={isFocused}
                  data-coverage-focus={sym.id}
                  title={isFocused
                    ? t("Showing only this area — click to show all again")
                    : t("Show only this device's coverage area (Shift adds another)")}
                >
                  {icon ?? <span className="block w-3 h-3" />}
                </button>
              )}
              <button
                className={`flex-1 min-w-0 flex items-center gap-1.5 py-1 text-left ${hasArea ? "pl-1 pr-1.5" : "px-1.5"}`}
                onClick={(e) => {
                  // Shift or ⌘/Ctrl extends the selection, exactly like on the sheet.
                  const extend = e.shiftKey || e.metaKey || e.ctrlKey;
                  const next = extend
                    ? (isSelected ? selectedIds.filter((id) => id !== sym.id) : [...selectedIds, sym.id])
                    : [sym.id];
                  onSelectionChange(next.length > 0 ? { kind: "symbols", ids: next } : { kind: "none" });
                }}
                title={[sym.label, device, group?.hidden ? t("group switched off") : undefined].filter(Boolean).join(" · ")}
              >
                {!hasArea && icon}
                <span className={`shrink-0 font-semibold ${group?.hidden ? "text-[var(--color-text-muted)]" : "text-[var(--color-text)]"}`}>{sym.label}</span>
                <span className="truncate text-[var(--color-text-muted)]">{device ?? group?.label ?? ""}</span>
                {group?.hidden && <span className="ml-auto shrink-0 text-[var(--color-text-muted)]" style={{ fontSize: 9 }} title={t("Its group is switched off — not on the sheet, not in the export")}>{t("hidden")}</span>}
              </button>
              </div>
            );
          })}
            </div>
          ))}
        </div>

        </>)}

        {/* ── Symbols to drag in ─────────────────────────────────────── */}
        <FloorplanSymbolPalette query={query} offen={!istZu("symbole")} onToggle={() => klappe("symbole")} />

        {/* ── Devices to place ───────────────────────────────────────── */}
        <AbschnittKopf offen={!istZu("geraete")} onToggle={() => klappe("geraete")} testId="floorplan-sidebar-geraete-toggle">
          {t("Devices — drag onto the plan")}
        </AbschnittKopf>
        {!istZu("geraete") && (
        <div className="px-1 pb-4">
          {devices.length === 0 ? (
            <p className="px-1 text-[var(--color-text-muted)]">{t("No devices on the schematic yet.")}</p>
          ) : devices.map((node) => {
            const data = node.data as DeviceData;
            const resolved = resolveDeviceLabel(data, { useShortNames, wrapDeviceLabels: false });
            const placedLabel = placedByNodeId.get(node.id);
            return (
              <div
                key={node.id}
                className={`flex items-center justify-between gap-1 px-2 py-1 mb-0.5 rounded border cursor-grab ${
                  placedLabel
                    ? "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text-muted)]"
                    : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] hover:border-emerald-400"
                }`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(FLOORPLAN_DEVICE_MIME, node.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                title={placedLabel ? t("Already on this plan as {label} — drag to place a second symbol", { label: placedLabel }) : data.label}
              >
                <span className="truncate">{resolved.text}</span>
                {placedLabel && <span className="shrink-0 text-emerald-600" style={{ fontSize: 10 }}>{placedLabel}</span>}
              </div>
            );
          })}
        </div>

        )}

        {/* ── Library: models the schematic does not have yet ─────────── */}
        <AbschnittKopf offen={!istZu("bibliothek")} onToggle={() => klappe("bibliothek")} testId="floorplan-sidebar-bibliothek-toggle">
          {t("Library — search to place a new device")}
          <HelpTip>{t("Type at least two letters above to search the device library. Dropping a model on the plan creates the device on the schematic too, in a room named after this plan.")}</HelpTip>
        </AbschnittKopf>
        {!istZu("bibliothek") && (
        <div className="px-1 pb-4">
          {query.length < 2 ? (
            <p className="px-1 text-[var(--color-text-muted)] leading-snug">{t("Type at least two letters above.")}</p>
          ) : libraryHits.length === 0 ? (
            <p className="px-1 text-[var(--color-text-muted)]">{t("No model matches the search.")}</p>
          ) : libraryHits.map((tpl) => (
            <div
              key={tpl.id ?? `${tpl.manufacturer}-${tpl.modelNumber}-${tpl.label}`}
              className="flex items-center justify-between gap-1 px-2 py-1 mb-0.5 rounded border cursor-grab bg-[var(--color-surface)] border-dashed border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] hover:border-emerald-400"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(FLOORPLAN_TEMPLATE_MIME, tpl.id ?? "");
                e.dataTransfer.effectAllowed = "copy";
              }}
              title={t("{label} — not on the schematic yet. Dropping it here creates it there too.", { label: [tpl.manufacturer, tpl.modelNumber].filter(Boolean).join(" ") || tpl.label })}
            >
              <span className="truncate">{tpl.label}</span>
              <span className="shrink-0 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>{tpl.manufacturer ?? ""}</span>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
