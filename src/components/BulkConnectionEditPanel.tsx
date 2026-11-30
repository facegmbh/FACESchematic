import { useState, useMemo } from "react";

import { useSchematicStore } from "../store";
import { selectedConnectionEdges, stubbedLinkIdsOf } from "../stubSelection";
import { LINE_STYLE_LABELS, LINE_STYLE_DASHARRAY, type LineStyle } from "../types";
import { useT } from "../i18n";
import { DEFAULT_LINE_WIDTH, LINE_WIDTHS, effectiveLineWidth, lineWidthPatchValue } from "../lineWidth";

const LINE_STYLES: LineStyle[] = ["solid", "dashed", "dotted", "dash-dot"];

interface Props {
  onClose: () => void;
}

export default function BulkConnectionEditPanel({ onClose }: Props) {
  const t = useT();
  // Serialize to a stable string — avoids the "new array ref every tick" infinite-loop
  // trap. Include relevant data fields so the panel reflects applied patches.
  // Selected stub tags are part of the key: they can be the only thing selected (#349),
  // and the panel has to reflect the connections they stand for.
  const selectionKey = useSchematicStore((s) =>
    s.edges
      .filter((e) => e.selected)
      .map(
        (e) =>
          `${e.id}:${e.data?.lineStyle ?? ""}:${String(e.data?.strokeWidth ?? "")}:${e.data?.directAttach ? "1" : "0"}:${e.data?.hideCableId ? "1" : "0"}:${String(e.data?.sourceLabel ?? "")}:${String(e.data?.label ?? "")}:${String(e.data?.targetLabel ?? "")}:${String(e.data?.color ?? "")}:${e.data?.bundleId ?? ""}:${e.data?.signalType ?? ""}:${String(e.data?.cableIdLabelMode ?? "")}:${e.data?.linkedConnectionId ?? ""}:${e.data?.manualWaypoints?.length ?? 0}`,
      )
      .join("|")
      + "#"
      + s.nodes.filter((n) => n.selected && n.type === "stub-label").map((n) => n.id).join(","),
  );
  const bundles = useSchematicStore((s) => s.bundles);
  const globalCableIdMode = useSchematicStore((s) => s.cableIdLabelMode);

  // selectionKey is the invalidation signal for this getState() snapshot
  const selectedEdges = useMemo(
    () => selectedConnectionEdges(useSchematicStore.getState().nodes, useSchematicStore.getState().edges),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectionKey],
  );

  const [srcLabelInput, setSrcLabelInput] = useState("");
  const [midLabelInput, setMidLabelInput] = useState("");
  const [tgtLabelInput, setTgtLabelInput] = useState("");

  const hasEdges = selectedEdges.length >= 2;

  // --- Bundle state ---
  const selectedBundleIds = [...new Set(selectedEdges.map((e) => e.data?.bundleId).filter(Boolean) as string[])];
  // The selection IS a single bundle when every selected connection shares one bundleId.
  const isOneBundle =
    selectedBundleIds.length === 1 && selectedEdges.every((e) => e.data?.bundleId === selectedBundleIds[0]);
  const bundleId = isOneBundle ? selectedBundleIds[0] : null;
  const bundleLabel = bundleId ? (bundles[bundleId]?.label ?? "") : "";
  const signalTypes = new Set(selectedEdges.map((e) => e.data?.signalType ?? ""));
  const mixedSignals = signalTypes.size > 1;

  const doBundle = () => useSchematicStore.getState().createBundle(selectedEdges.map((e) => e.id));
  const doUnbundle = () => useSchematicStore.getState().removeFromBundle(selectedEdges.map((e) => e.id));
  const commitBundleLabel = (value: string) => {
    if (bundleId) useSchematicStore.getState().setBundleMeta(bundleId, { label: value.trim() || undefined });
  };

  // --- Stub state (#349) ---
  // A stubbed connection is two selected legs, so it is counted by its linked id, not by edge.
  const unstubbedEdges = selectedEdges.filter((e) => !e.data?.linkedConnectionId);
  const stubbedLinkIds = stubbedLinkIdsOf(selectedEdges);
  const doStub = () => useSchematicStore.getState().convertEdgesToStubs(unstubbedEdges.map((e) => e.id));
  const doCollapse = () =>
    useSchematicStore.getState().collapseStubsForEdges(selectedEdges.map((e) => e.id));

  const lineStyles = selectedEdges.map((e) => (e.data?.lineStyle as LineStyle | undefined) ?? "solid");
  const allSameStyle = lineStyles.every((s) => s === lineStyles[0]);
  const consensusStyle: LineStyle | null = allSameStyle ? lineStyles[0] : null;

  const lineWidths = selectedEdges.map((e) => effectiveLineWidth(e.data));
  const allSameWidth = lineWidths.every((w) => w === lineWidths[0]);
  const consensusWidth: number | null = allSameWidth ? lineWidths[0] : null;

  function boolState(field: "directAttach" | "hideCableId") {
    const vals = selectedEdges.map((e) => e.data?.[field] === true);
    const allOn = vals.every(Boolean);
    const anyOn = vals.some(Boolean);
    return { allOn, mixed: anyOn && !allOn };
  }
  const directAttach = boolState("directAttach");
  const hideCableId = boolState("hideCableId");

  // Stub state is structural, not a data flag: a stubbed connection is a pair of legs
  // sharing linkedConnectionId.
  const stubVals = selectedEdges.map((e) => !!e.data?.linkedConnectionId);
  const stubbed = {
    allOn: stubVals.every(Boolean),
    mixed: stubVals.some(Boolean) && !stubVals.every(Boolean),
  };

  // Cable ID placement — per-edge override, falling back to the document default.
  const cableIdModes = new Set(
    selectedEdges.map((e) => (e.data?.cableIdLabelMode as string | undefined) ?? globalCableIdMode),
  );
  const sharedCableIdMode = cableIdModes.size === 1 ? [...cableIdModes][0] : null;

  const anyManualRoute = selectedEdges.some((e) => e.data?.manualWaypoints?.length);

  // --- Actions ---
  const applyLineStyle = (ls: LineStyle) => {
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { lineStyle: ls === "solid" ? undefined : ls } })),
    );
  };

  const applyLineWidth = (w: number) => {
    const value = lineWidthPatchValue(w);
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { strokeWidth: value } })),
    );
  };

  const applyToggle = (
    field: "directAttach" | "hideCableId",
    allOn: boolean,
    mixed: boolean,
  ) => {
    const newValue = allOn && !mixed ? undefined : (true as const);
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { [field]: newValue } })),
    );
  };

  const applyLabels = () => {
    const src = srcLabelInput.trim();
    const mid = midLabelInput.trim();
    const tgt = tgtLabelInput.trim();
    if (!src && !mid && !tgt) return;
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({
        edgeId: e.id,
        patch: {
          ...(src ? { sourceLabel: src } : {}),
          ...(mid ? { label: mid } : {}),
          ...(tgt ? { targetLabel: tgt } : {}),
        },
      })),
    );
    setSrcLabelInput("");
    setMidLabelInput("");
    setTgtLabelInput("");
  };

  const clearAllLabels = () => {
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({
        edgeId: e.id,
        patch: { sourceLabel: undefined, label: undefined, targetLabel: undefined },
      })),
    );
    setSrcLabelInput("");
    setMidLabelInput("");
    setTgtLabelInput("");
  };

  const anyLabelSet = selectedEdges.some(
    (e) => (e.data?.sourceLabel as string | undefined)
      || (e.data?.label as string | undefined)
      || (e.data?.targetLabel as string | undefined),
  );

  // Color override — true when every selected edge has the same color set.
  const colorValues = selectedEdges.map((e) => (e.data?.color as string | undefined) ?? "");
  const allSameColor = colorValues.every((c) => c === colorValues[0]);
  const sharedColor = allSameColor ? colorValues[0] : "";
  // Hide the picker entirely if any selection is direct-attach (override would no-op).
  const anyDirectAttach = selectedEdges.some((e) => e.data?.directAttach === true);

  const applyColor = (hex: string) => {
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { color: hex } })),
    );
  };

  const clearColor = () => {
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { color: undefined } })),
    );
  };

  const applyCableIdMode = (mode: string) => {
    useSchematicStore.getState().batchPatchEdgeData(
      selectedEdges.map((e) => ({ edgeId: e.id, patch: { cableIdLabelMode: mode as "endpoint" | "midpoint" } })),
    );
  };

  // Stub conversion and route resets are per-edge store actions that each push their own
  // undo entry, so wrap the loop to keep one click = one undo step.
  const applyStubbed = () => {
    const store = useSchematicStore.getState();
    const collapse = stubbed.allOn && !stubbed.mixed;
    const ids = selectedEdges.map((e) => e.id);
    store.runAsSingleUndoStep(() => {
      for (const id of ids) {
        // Re-read: collapsing one leg removes its partner, converting replaces the edge.
        const live = useSchematicStore.getState().edges.find((e) => e.id === id);
        if (!live) continue;
        if (collapse) useSchematicStore.getState().collapseStubsForEdge(id);
        else if (!live.data?.linkedConnectionId) useSchematicStore.getState().convertEdgeToStubs(id);
      }
    });
  };

  const resetRoutes = () => {
    const store = useSchematicStore.getState();
    const ids = selectedEdges.map((e) => e.id);
    store.runAsSingleUndoStep(() => {
      for (const id of ids) useSchematicStore.getState().clearManualWaypoints(id);
    });
  };

  return (
    <div
      className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[40] bg-white border border-[var(--color-border)] rounded-lg shadow-lg p-3 w-72"
      data-print-hide
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-[var(--color-text)]">
          {hasEdges ? t("Edit {n} connections", { n: selectedEdges.length }) : t("Edit connections")}
        </span>
        <button
          onClick={onClose}
          className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-xs leading-none cursor-pointer"
        >
          ✕
        </button>
      </div>

      {!hasEdges && (
        <p className="text-xs text-[var(--color-text-muted)] text-center py-3">
          {t("Select 2 or more connections to edit them.")}
        </p>
      )}

      {hasEdges && <>{/* Bundle */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Bundle")}
        </div>
        {isOneBundle ? (
          <>
            <input
              key={bundleId}
              className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500 mb-1.5"
              defaultValue={bundleLabel}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") commitBundleLabel((e.target as HTMLInputElement).value); }}
              onBlur={(e) => commitBundleLabel(e.target.value)}
              placeholder={t("Bundle label…")}
            />
            <button
              onClick={doUnbundle}
              className="w-full px-2 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:text-red-600 border border-[var(--color-border)] rounded hover:border-red-300 cursor-pointer"
            >
              {t("Unbundle these connections")}
            </button>
          </>
        ) : (
          <button
            onClick={doBundle}
            className="w-full px-2 py-1 text-[11px] bg-blue-600 text-white rounded hover:bg-blue-500 cursor-pointer"
          >
            {t("Bundle onto one trunk")}
          </button>
        )}
        {mixedSignals && (
          <p className="text-[10px] text-[var(--color-text-muted)] leading-tight mt-1.5">
            {t(
              "Mixed signal types — trunk drawn neutral; each connection keeps its own color and cable.",
            )}
          </p>
        )}
      </section>

      {/* Stubs */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Stubs")}
        </div>
        <div className="space-y-1">
          {unstubbedEdges.length > 0 && (
            <button
              onClick={doStub}
              className="w-full px-2 py-1 text-[11px] bg-blue-600 text-white rounded hover:bg-blue-500 cursor-pointer"
            >
              {unstubbedEdges.length === 1
                ? t("Stub 1 connection")
                : t("Stub {n} connections", { n: unstubbedEdges.length })}
            </button>
          )}
          {stubbedLinkIds.length > 0 && (
            <button
              onClick={doCollapse}
              className="w-full px-2 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:text-blue-600 border border-[var(--color-border)] rounded hover:border-blue-300 cursor-pointer"
            >
              {stubbedLinkIds.length === 1
                ? t("Show 1 connection in full")
                : t("Show {n} connections in full", { n: stubbedLinkIds.length })}
            </button>
          )}
        </div>
      </section>

      {/* Labels */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Labels")}
        </div>
        <p className="text-[10px] text-[var(--color-text-muted)] leading-tight mb-1.5">
          {t("Each slot is visible when it has text. Leave blank to hide.")}
        </p>
        <div className="space-y-1">
          <input
            className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500"
            value={srcLabelInput}
            onChange={(e) => setSrcLabelInput(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") applyLabels(); }}
            placeholder={t("Source-end label…")}
          />
          <input
            className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500"
            value={midLabelInput}
            onChange={(e) => setMidLabelInput(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") applyLabels(); }}
            placeholder={t("Midpoint label…")}
          />
          <input
            className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500"
            value={tgtLabelInput}
            onChange={(e) => setTgtLabelInput(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") applyLabels(); }}
            placeholder={t("Target-end label…")}
          />
        </div>
        <div className="flex gap-1 mt-1.5">
          <button
            onClick={applyLabels}
            disabled={!srcLabelInput.trim() && !midLabelInput.trim() && !tgtLabelInput.trim()}
            className="flex-1 px-2 py-0.5 text-[10px] bg-blue-600 text-white rounded hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
          >
            {t("Apply")}
          </button>
          <button
            onClick={clearAllLabels}
            disabled={!anyLabelSet}
            className="flex-1 px-2 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:text-red-600 border border-[var(--color-border)] rounded hover:border-red-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t("Clear all")}
          </button>
        </div>
      </section>

      {/* Line style */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Line Style")}
          {!allSameStyle && (
            <span className="ml-1 normal-case text-[var(--color-text-muted)]">{t("(mixed)")}</span>
          )}
        </div>
        <div className="flex gap-1">
          {LINE_STYLES.map((ls) => (
            <button
              key={ls}
              title={t(LINE_STYLE_LABELS[ls])}
              onClick={() => applyLineStyle(ls)}
              className={`flex-1 py-1.5 rounded border flex items-center justify-center transition-colors cursor-pointer ${
                consensusStyle === ls
                  ? "border-blue-500 bg-blue-50 text-blue-600"
                  : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600"
              }`}
            >
              <svg width="24" height="8" className="block">
                <line
                  x1="2"
                  y1="4"
                  x2="22"
                  y2="4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray={LINE_STYLE_DASHARRAY[ls] ?? "none"}
                />
              </svg>
            </button>
          ))}
        </div>
      </section>

      {/* Line width (#415) — hidden like Color when any selection is direct-attach (fixed hairline) */}
      {!anyDirectAttach && (
        <section className="mb-3">
          <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
            {t("Line Width")}{!allSameWidth && <span className="ml-1 normal-case text-[var(--color-text-muted)]">{t("(mixed)")}</span>}
          </div>
          <div className="flex gap-1">
            {LINE_WIDTHS.map((w) => (
              <button
                key={w}
                title={`${w} px${w === DEFAULT_LINE_WIDTH ? ` ${t("(default)")}` : ""}`}
                onClick={() => applyLineWidth(w)}
                className={`flex-1 py-1 rounded border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  consensusWidth === w
                    ? "border-blue-500 bg-blue-50 text-blue-600"
                    : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600"
                }`}
              >
                <svg width="16" height="10" className="block">
                  <line x1="1" y1="5" x2="15" y2="5" stroke="currentColor" strokeWidth={w} />
                </svg>
                <span className="text-[9px] leading-none">{w}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Color override */}
      {!anyDirectAttach && (
        <section className="mb-3">
          <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
            {t("Color")}
            {!allSameColor && <span className="ml-1 normal-case">{t("(mixed)")}</span>}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={sharedColor || "#9ca3af"}
              onChange={(e) => applyColor(e.target.value)}
              className="w-8 h-7 cursor-pointer border border-[var(--color-border)] rounded p-0.5 bg-white"
              title={
                sharedColor
                  ? t("Override: {color}", { color: sharedColor })
                  : t("Pick a custom cable color")
              }
            />
            <span className="flex-1 text-[11px] text-[var(--color-text-muted)] truncate">
              {sharedColor ? sharedColor : t("Signal-type default")}
            </span>
            <button
              onClick={clearColor}
              disabled={selectedEdges.every((e) => !e.data?.color)}
              className="px-2 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:text-red-600 border border-[var(--color-border)] rounded hover:border-red-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              title={t("Reset to signal-type color")}
            >
              {t("Reset")}
            </button>
          </div>
        </section>
      )}

      {/* Cable ID placement */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Cable ID Position")}
          {sharedCableIdMode === null && (
            <span className="ml-1 normal-case">{t("(mixed)")}</span>
          )}
        </div>
        <select
          className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500 cursor-pointer"
          value={sharedCableIdMode ?? "__mixed__"}
          onChange={(e) => {
            if (e.target.value === "__mixed__") return;
            applyCableIdMode(e.target.value);
          }}
        >
          {sharedCableIdMode === null && <option value="__mixed__">{t("— mixed —")}</option>}
          <option value="endpoint">{t("At endpoints")}</option>
          <option value="midpoint">{t("At midpoint")}</option>
        </select>
      </section>

      {/* Route */}
      <section className="mb-3">
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Route")}
        </div>
        <button
          onClick={resetRoutes}
          disabled={!anyManualRoute}
          className="w-full px-2 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:text-blue-700 border border-[var(--color-border)] rounded hover:border-blue-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          title={t("Drop manual waypoints so these connections re-route automatically")}
        >
          {t("Reset routes")}
        </button>
      </section>

      {/* Options / toggles */}
      <section>
        <div className="text-[10px] uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">
          {t("Options")}
        </div>
        <div className="space-y-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={stubbed.allOn}
              ref={(el) => {
                if (el) el.indeterminate = stubbed.mixed;
              }}
              onChange={applyStubbed}
              className="cursor-pointer"
            />
            <span className="text-xs text-[var(--color-text)]">
              {t("Stub Connection")}
              {stubbed.mixed && (
                <span className="ml-1 text-[10px] text-[var(--color-text-muted)]">{t("(mixed)")}</span>
              )}
            </span>
          </label>
          {(
            [
              { field: "directAttach" as const, label: t("Direct Attach"), state: directAttach },
              { field: "hideCableId" as const, label: t("Hide Cable ID"), state: hideCableId },
            ] as const
          ).map(({ field, label, state }) => (
            <label key={field} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={state.allOn}
                ref={(el) => {
                  if (el) el.indeterminate = state.mixed;
                }}
                onChange={() => applyToggle(field, state.allOn, state.mixed)}
                className="cursor-pointer"
              />
              <span className="text-xs text-[var(--color-text)]">
                {label}
                {state.mixed && (
                  <span className="ml-1 text-[10px] text-[var(--color-text-muted)]">{t("(mixed)")}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      </section>
      </>}
    </div>
  );
}
