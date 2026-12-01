import { useState } from "react";
import { useT } from "../i18n";
import { arrangementMatches } from "../simulationPlan";
import { useSchematicStore } from "../store";
import type { FloorplanPage, FloorplanSymbol } from "../types";
import FloorplanSplRows from "./FloorplanSplRows";
import HelpTip from "./HelpTip";
import { FIELD, NumberField, ROW } from "./ProjectionViewingRows";

interface Props {
  /** The resolved Simulationsplan. */
  page: FloorplanPage;
  /** The loudspeakers selected on the top view. */
  selectedSymbols: readonly FloorplanSymbol[];
}

/**
 * The right-hand panel of a Simulationsplan (SPEC-lautsprecher-pegel.md).
 *
 * A floorplan's panel is about the building and its layers: walls, underlay, sheet format,
 * numbering, symbol shapes. None of that can be changed from a simulation — it is read from
 * the floorplan — and controls that do nothing are worse than none. So a simulation gets a
 * panel of its own with only what it owns: the map, the listening areas, the section, and
 * how the loudspeakers are aimed and mounted.
 */
export default function SimulationOptionsPanel({ page, selectedSymbols }: Props) {
  const t = useT();
  const updateFloorplanSymbols = useSchematicStore((s) => s.updateFloorplanSymbols);
  const saveSimulationSnapshot = useSchematicStore((s) => s.saveSimulationSnapshot);
  const applySimulationSnapshot = useSchematicStore((s) => s.applySimulationSnapshot);
  const renameSimulationSnapshot = useSchematicStore((s) => s.renameSimulationSnapshot);
  const removeSimulationSnapshot = useSchematicStore((s) => s.removeSimulationSnapshot);
  const [renaming, setRenaming] = useState<string | null>(null);
  const snapshots = page.simulation?.snapshots ?? [];
  const turn = selectedSymbols.length > 0 && selectedSymbols.every((s) => (s.rotationDeg ?? 0) === (selectedSymbols[0].rotationDeg ?? 0))
    ? selectedSymbols[0].rotationDeg ?? 0
    : undefined;
  return (
    <div className="relative shrink-0 w-72 bg-[var(--color-surface)] border-l border-[var(--color-border)] flex flex-col h-full overflow-y-auto text-xs" data-print-hide data-testid="simulation-panel">
      <div className="px-2 pt-2 pb-2 border-b border-[var(--color-border)] flex flex-col gap-1.5">
        <p className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Loudspeakers")}</p>
        {selectedSymbols.length === 0 ? (
          <p className="text-[var(--color-text-muted)] leading-snug">
            {t("Drag a loudspeaker on the top view to move it; click it to aim it. R turns it, Shift+R the other way.")}
          </p>
        ) : (
          <>
            <p className="text-[var(--color-text)] leading-snug" data-testid="simulation-selected">
              {selectedSymbols.map((s) => s.label).filter(Boolean).join(", ") || t("{n} selected", { n: selectedSymbols.length })}
            </p>
            <label className={ROW} title={t("Which way the loudspeaker points on the plan: 0° is to the right, 90° down the sheet.")}>
              <span className="shrink-0 w-[5.25rem] leading-tight">{t("Direction")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={0} min={-360} value={turn} testId="simulation-rotation"
                onCommit={(v) => { if (v !== undefined && v <= 360) updateFloorplanSymbols(page.id, selectedSymbols.map((s) => s.id), { rotationDeg: ((v % 360) + 360) % 360 }); }} />
              <span style={{ fontSize: 10 }}>°</span>
            </label>
          </>
        )}
      </div>
      {/* Snapshots: saved arrangements to jump between. */}
      <div className="px-2 pt-2 pb-2 border-b border-[var(--color-border)] flex flex-col gap-1" data-testid="simulation-snapshots">
        <p className="flex items-center gap-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>
          {t("Snapshots")}
          <HelpTip>{t("A snapshot keeps where every loudspeaker stands, which way it points and how it is mounted. Click one to put the loudspeakers back like that — on the floorplan too. Double-click to rename.")}</HelpTip>
          <button type="button" data-testid="snapshot-save" className="ml-auto text-emerald-600 font-semibold cursor-pointer normal-case tracking-normal disabled:opacity-40 disabled:cursor-default" style={{ fontSize: 10 }}
            disabled={page.symbols.length === 0}
            onClick={() => saveSimulationSnapshot(page.id, page.symbols.map((s) => s.id))}>
            + {t("Save")}
          </button>
        </p>
        {snapshots.length === 0 && (
          <p className="text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
            {t("Save the arrangement as it is now, move and turn the loudspeakers, save again — and jump between the two.")}
          </p>
        )}
        {snapshots.map((snap) => {
          const active = arrangementMatches(snap.speakers, page.symbols);
          return (
            <div key={snap.id} className={`flex items-center gap-1 rounded border ${active ? "border-emerald-500 bg-emerald-500/10" : "border-[var(--color-border)]"}`} data-testid={`snapshot-${snap.id}`} data-active={active}>
              {renaming === snap.id ? (
                <input autoFocus className={`flex-1 min-w-0 ${FIELD}`} defaultValue={snap.name} aria-label={t("Name of the snapshot")}
                  onBlur={(e) => { renameSimulationSnapshot(page.id, snap.id, e.target.value); setRenaming(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); e.stopPropagation(); }} />
              ) : (
                <button type="button" className="flex-1 min-w-0 truncate text-left px-1.5 py-1 cursor-pointer text-[var(--color-text)]"
                  title={active ? t("The loudspeakers stand as this snapshot has them") : t("Put the loudspeakers back as this snapshot has them")}
                  onClick={() => applySimulationSnapshot(page.id, snap.id)}
                  onDoubleClick={() => setRenaming(snap.id)}>
                  {active ? "● " : "○ "}{snap.name}
                </button>
              )}
              <button type="button" className="shrink-0 px-1 text-[var(--color-text-muted)] hover:text-red-600 cursor-pointer" title={t("Delete this snapshot")}
                data-testid={`snapshot-remove-${snap.id}`} onClick={() => removeSimulationSnapshot(page.id, snap.id)}>×</button>
            </div>
          );
        })}
      </div>
      <FloorplanSplRows page={page} selectedSymbols={selectedSymbols} />
    </div>
  );
}
