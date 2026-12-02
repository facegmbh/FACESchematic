import { useT } from "../i18n";
import { useSchematicStore } from "../store";
import { runFloorplanExport } from "../floorplanExport";
import type { FloorplanPage } from "../types";

interface Props {
  /** The resolved Simulationsplan. */
  page: FloorplanPage;
  /** Its floorplan, or undefined when that is gone. */
  source: FloorplanPage | undefined;
}

/**
 * The bar over a Simulationsplan (SPEC-lautsprecher-pegel.md): which floorplan it belongs
 * to, the switch between top view and section, and the export.
 *
 * It stands where a floorplan has its sheet / underlay / symbols bar. None of that applies
 * here — the building is the floorplan's — and saying so in this place is what keeps
 * someone from looking for a way to move a wall on a simulation.
 */
export default function SimulationToolbar({ page, source }: Props) {
  const t = useT();
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const updateFloorplanSimulation = useSchematicStore((s) => s.updateFloorplanSimulation);
  const view = page.simulation?.view ?? "plan";
  const tab = (id: "plan" | "section", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === id}
      data-testid={`simulation-view-${id}`}
      className={`px-3 py-1 text-xs font-semibold cursor-pointer ${view === id ? "bg-emerald-500/15 text-emerald-700" : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)]"}`}
      onClick={() => { if (view !== id) updateFloorplanSimulation(page.id, { view: id }); }}
    >
      {label}
    </button>
  );
  return (
    <div className="flex items-center gap-3 px-3 py-1.5 border-b border-[var(--color-border)] bg-[var(--color-surface)]" data-testid="simulation-toolbar">
      <div role="tablist" className="flex rounded border border-[var(--color-border)] overflow-hidden">
        {tab("plan", t("Top view"))}
        {tab("section", t("Side section"))}
      </div>
      <p className="flex-1 min-w-0 truncate text-xs text-[var(--color-text-muted)]"
        title={source ? t("Simulation of “{name}” — the building comes from that floorplan. Moving, turning and mounting a loudspeaker here changes it on the floorplan too.", { name: source.label }) : undefined}>
        {source ? t("Simulation of “{name}”", { name: source.label }) : t("The floorplan this simulation belonged to no longer exists.")}
      </p>
      {source && (
        <button type="button" data-testid="simulation-open-source"
          className="px-2 py-1 text-xs rounded border border-[var(--color-border)] hover:border-emerald-500 cursor-pointer"
          onClick={() => setActivePage(source.id)}>
          {t("Open the floorplan")}
        </button>
      )}
      <button type="button" data-testid="simulation-report"
        className="px-3 py-1 text-xs font-semibold rounded border border-emerald-600 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
        title={t("This plan alone: top view, side section and the report with figures and loudspeakers.")}
        onClick={() => { void runFloorplanExport(page.id); }}>
        {t("Report (PDF)")}
      </button>
      <button type="button" className="px-3 py-1 text-xs font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        onClick={() => { void runFloorplanExport(); }}>
        {t("Export PDF")}
      </button>
    </div>
  );
}
