import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import type { FloorplanPage, FloorplanSymbol } from "../types";
import { belegen, besetzt, CAT_MAX_M, dosenSchild, sortiert, type Reihenfolge } from "../catVerkabelung";
import { dosenPorts, symbolArt } from "../planZeichen";
import { useDatenLaengen, usePanels } from "../catContext";

const FIELD = "min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";

/**
 * Data outlets of the selection on a patch panel (SPEC-cat-verkabelung.md, Task 98): pick
 * the panel, the outlets take its next free numbers in order. Draws nothing without a
 * patch panel in the schematic or without a data outlet in the selection.
 */
export default function FloorplanDatenField({ page, symbols }: { page: FloorplanPage; symbols: FloorplanSymbol[] }) {
  const t = useT();
  const pages = useSchematicStore((s) => s.pages);
  const patchFloorplanSymbols = useSchematicStore((s) => s.patchFloorplanSymbols);
  const addToast = useSchematicStore((s) => s.addToast);
  const panels = usePanels();
  const laengen = useDatenLaengen();
  const gruppen = useMemo(() => new Map(page.groups.map((g) => [g.id, g])), [page.groups]);
  const dosen = symbols.filter((s) => s.daten || symbolArt(s, gruppen.get(s.groupId)) === "datendose");
  const [panelId, setPanelId] = useState("");
  const [ports, setPorts] = useState("");
  const [reihenfolge, setReihenfolge] = useState<Reihenfolge>("plan");

  if (panels.length === 0 || dosen.length === 0) return null;
  const start = Math.max(0, panels.findIndex((p) => p.id === panelId));
  const jeDose = (s: FloorplanSymbol) => Number(ports) || s.daten?.ports.length || dosenPorts(s, gruppen.get(s.groupId));
  const panelVon = (id: string) => panels.find((p) => p.id === id);
  const belegt = dosen.filter((s) => s.daten?.ports.length);
  const lang = dosen.map((s) => ({ s, l: laengen.get(s.id) })).filter((x) => x.l && x.l.m > CAT_MAX_M);

  const legen = () => {
    const ids = new Set(dosen.map((s) => s.id));
    // From the chosen panel on, then the ones after it; the selection's own numbers are free again.
    const r = belegen(sortiert(dosen, reihenfolge, page).map((s) => ({ symbolId: s.id, ports: jeDose(s) })), panels.slice(start), besetzt(pages, ids));
    if (r.ports.size === 0) {
      addToast(t("No free port on the panel."), "error");
      return;
    }
    patchFloorplanSymbols(page.id, Object.fromEntries([...r.ports].map(([id, p]) => [id, { daten: { ports: p } }])));
    if (r.ohnePlatz.length > 0) addToast(t("{n} outlets found no free port.", { n: r.ohnePlatz.length }), "error");
  };
  const loesen = () => patchFloorplanSymbols(page.id, Object.fromEntries(belegt.map((s) => [s.id, { daten: undefined }])));

  return (
    <div className="flex flex-col gap-1" data-testid="floorplan-daten">
      <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("Lay the data outlets of the selection on a patch panel: each takes the next free numbers, counted through per panel.")}>
        <span className="shrink-0 w-[5.25rem] leading-tight">{t("Patch panel")}</span>
        <select className={`${FIELD} flex-1`} data-testid="floorplan-daten-panel" value={panels[start].id} onChange={(e) => setPanelId(e.target.value)}>
          {panels.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <input
          className={`${FIELD} w-9`}
          type="number"
          min={1}
          max={8}
          value={ports}
          placeholder={String(jeDose(dosen[0]))}
          onChange={(e) => setPorts(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          data-testid="floorplan-daten-ports"
          aria-label={t("Ports per outlet")}
          title={t("Ports per outlet")}
        />
      </label>
      <div className="ml-[5.75rem] flex items-center gap-1.5">
        <select className={`${FIELD} flex-1`} value={reihenfolge} onChange={(e) => setReihenfolge(e.target.value as Reihenfolge)} aria-label={t("Order")} title={t("Order of the numbers: as the plan reads (line by line, left to right) or as selected")}>
          <option value="plan">{t("as the plan reads")}</option>
          {(page.rooms?.length ?? 0) > 0 && <option value="raum">{t("room by room")}</option>}
          <option value="auswahl">{t("as selected")}</option>
        </select>
        <button type="button" className="px-2 py-0.5 rounded border border-emerald-400 text-emerald-700 hover:bg-emerald-500/10" onClick={legen} data-testid="floorplan-daten-legen">
          {t("Assign")}
        </button>
        {belegt.length > 0 && (
          <button type="button" className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-red-400 hover:text-red-700" onClick={loesen} data-testid="floorplan-daten-loesen" title={t("Take the selection off its panel")}>
            ×
          </button>
        )}
      </div>
      {belegt.length > 0 && (
        <div className="ml-[5.75rem] truncate text-[var(--color-text)]" data-testid="floorplan-daten-nummern" title={belegt.map((s) => dosenSchild(s.daten!.ports, panelVon)).join(", ")}>
          {belegt.length === 1 ? dosenSchild(belegt[0].daten!.ports, panelVon) : t("{n} outlets assigned", { n: belegt.length })}
          {belegt.length === 1 && laengen.get(belegt[0].id) && (
            <span
              className={laengen.get(belegt[0].id)!.m > CAT_MAX_M ? "text-red-700" : "text-[var(--color-text-muted)]"}
              data-testid="floorplan-daten-laenge"
              title={laengen.get(belegt[0].id)!.m > CAT_MAX_M ? t("The permanent link may be {m} m long (EN 50173).", { m: CAT_MAX_M }) : undefined}
            >
              {" · "}{laengen.get(belegt[0].id)!.m > CAT_MAX_M ? "⚠ " : ""}{laengen.get(belegt[0].id)!.geschaetzt ? "≈ " : ""}{laengen.get(belegt[0].id)!.m.toFixed(1).replace(".", ",")} m
            </span>
          )}
        </div>
      )}
      {lang.length > 0 && belegt.length > 1 && (
        <div className="ml-[5.75rem] text-red-700" data-testid="floorplan-daten-zu-lang" title={t("The permanent link may be {m} m long (EN 50173).", { m: CAT_MAX_M })}>
          ⚠ {t("{n} runs over {m} m", { n: lang.length, m: CAT_MAX_M })}
        </div>
      )}
    </div>
  );
}
