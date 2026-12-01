import { useT } from "../i18n";
import { useSchematicStore } from "../store";
import type { FloorplanPage, FloorplanSymbol } from "../types";
import FloorplanSplRows from "./FloorplanSplRows";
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
  const turn = selectedSymbols.length > 0 && selectedSymbols.every((s) => (s.rotationDeg ?? 0) === (selectedSymbols[0].rotationDeg ?? 0))
    ? selectedSymbols[0].rotationDeg ?? 0
    : undefined;
  return (
    <div className="relative shrink-0 w-72 bg-[var(--color-surface)] border-l border-[var(--color-border)] flex flex-col h-full overflow-y-auto text-xs" data-print-hide data-testid="simulation-panel">
      <div className="px-2 pt-2 pb-2 border-b border-[var(--color-border)] flex flex-col gap-1.5">
        <p className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Loudspeakers")}</p>
        {selectedSymbols.length === 0 ? (
          <p className="text-[var(--color-text-muted)] leading-snug">
            {t("Click a loudspeaker on the top view to aim it. R turns it, Shift+R the other way.")}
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
      <FloorplanSplRows page={page} selectedSymbols={selectedSymbols} />
    </div>
  );
}
