import { useState } from "react";
import { useSchematicStore } from "../store";
import type { VerteilerPage as VerteilerPageType } from "../types";
import { useT } from "../i18n";
import VerteilerSidebar from "./VerteilerSidebar";
import VerteilerRenderer from "./VerteilerRenderer";
import VerteilerProperties from "./VerteilerProperties";

/**
 * A Verteiler page (SPEC-verteilerplan.md): the tree of the distribution board on the left,
 * the generated plan in the middle, the selected element's properties on the right. With
 * nothing selected the right panel holds the supply, the title block and the checks.
 */
export default function VerteilerPage() {
  const t = useT();
  const activePage = useSchematicStore((s) => s.activePage);
  const pages = useSchematicStore((s) => s.pages);
  const updateVerteilerPage = useSchematicStore((s) => s.updateVerteilerPage);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(3);

  const page = pages.find((p): p is VerteilerPageType => p.id === activePage && p.type === "verteiler");
  if (!page) return null;
  const sel = selected && page.elemente.some((e) => e.id === selected) ? selected : null;

  return (
    <div className="flex flex-1 overflow-hidden flex-col" data-testid="verteiler-page">
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] text-xs">
        <span className="font-semibold text-[var(--color-text-heading)]">{page.label}</span>
        <div className="flex rounded border border-[var(--color-border)] overflow-hidden" role="group" aria-label={t("Representation")}>
          {(["allpolig", "einpolig"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={page.darstellung === d}
              disabled={d === "einpolig"}
              title={d === "einpolig" ? t("Single-line representation follows in a later step.") : undefined}
              className={`px-2 py-0.5 ${page.darstellung === d ? "bg-amber-500/15 text-[var(--color-text)]" : "text-[var(--color-text-muted)]"} disabled:opacity-40`}
              onClick={() => updateVerteilerPage(page.id, { darstellung: d })}
            >
              {d === "allpolig" ? t("All-pole") : t("Single-line")}
            </button>
          ))}
        </div>
        <select
          className="border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)]"
          value={page.paperId}
          onChange={(e) => updateVerteilerPage(page.id, { paperId: e.target.value })}
          aria-label={t("Paper")}
        >
          <option value="iso-a4">A4</option>
          <option value="iso-a3">A3</option>
        </select>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={page.deckblatt} onChange={(e) => updateVerteilerPage(page.id, { deckblatt: e.target.checked })} />
          {t("Cover sheet")}
        </label>
        <div className="flex items-center gap-1 ml-auto">
          <button type="button" className="px-1.5 rounded hover:bg-[var(--color-surface-hover)]" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label={t("Zoom out")}>−</button>
          <span className="w-10 text-center text-[var(--color-text-muted)]">{Math.round((zoom / 3) * 100)}%</span>
          <button type="button" className="px-1.5 rounded hover:bg-[var(--color-surface-hover)]" onClick={() => setZoom((z) => Math.min(8, z + 0.5))} aria-label={t("Zoom in")}>+</button>
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <VerteilerSidebar page={page} selected={sel} onSelect={setSelected} />
        <VerteilerRenderer page={page} selected={sel} onSelect={setSelected} zoom={zoom} />
        <VerteilerProperties page={page} selected={sel} onSelect={setSelected} />
      </div>
    </div>
  );
}
