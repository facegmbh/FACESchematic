import { useState } from "react";
import { useSchematicStore } from "../store";
import type { VerteilerPage as VerteilerPageType } from "../types";
import { useT } from "../i18n";
import VerteilerSidebar from "./VerteilerSidebar";
import VerteilerRenderer, { useAlleVorlagen, useBlattInfo, useVorlagen, type VerteilerAuswahl, type VerteilerWerkzeug } from "./VerteilerRenderer";
import { exportVerteilerPdf } from "../verteilerPdf";
import { verbraucherTexte } from "../verteiler/verbraucher";
import { mitGrundrissLaengen } from "../floorplanCables";
import { kabelKontextJetzt } from "../floorplanCableContext";
import VerteilerProperties from "./VerteilerProperties";
import VerteilerAufbau from "./VerteilerAufbau";
import VerteilerListen from "./VerteilerListen";
import VerteilerContextMenu, { type VerteilerMenuTarget } from "./VerteilerContextMenu";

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
  const [auswahl, setAuswahl] = useState<VerteilerAuswahl>({ elementId: null, notizId: null });
  const [werkzeug, setWerkzeug] = useState<VerteilerWerkzeug>("auswahl");
  const [zoom, setZoom] = useState(3);
  const [mitKlaerung, setMitKlaerung] = useState(false);
  const [exportiert, setExportiert] = useState(false);
  /** Circuit diagram, the enclosure's layout (Task 70) or the lists (Task 82); the data is the same. */
  const [plan, setPlan] = useState<"stromlauf" | "aufbau" | "listen">("stromlauf");
  const [menu, setMenu] = useState<{ x: number; y: number; target: VerteilerMenuTarget } | null>(null);
  const openMenu = (e: React.MouseEvent, target: VerteilerMenuTarget) => setMenu({ x: e.clientX, y: e.clientY, target });
  const info = useBlattInfo();
  const vorlage = useVorlagen();
  const vorlagen = useAlleVorlagen();
  const libraryMeta = useSchematicStore((s) => s.libraryMeta);
  const addToast = useSchematicStore((s) => s.addToast);
  const setSelected = (id: string | null) => setAuswahl({ elementId: id, notizId: null });

  const page = pages.find((p): p is VerteilerPageType => p.id === activePage && p.type === "verteiler");
  if (!page) return null;
  const sel = auswahl.elementId && page.elemente.some((e) => e.id === auswahl.elementId) ? auswahl.elementId : null;
  const notiz = auswahl.notizId && page.notizen.some((n) => n.id === auswahl.notizId) ? auswahl.notizId : null;

  return (
    <div className="flex flex-1 overflow-hidden flex-col" data-testid="verteiler-page">
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] text-xs">
        <span className="font-semibold text-[var(--color-text-heading)]">{page.label}</span>
        <div className="flex rounded border border-[var(--color-border)] overflow-hidden" role="group" aria-label={t("Plan")}>
          {(["stromlauf", "aufbau", "listen"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={plan === p}
              className={`px-2 py-0.5 ${plan === p ? "bg-amber-500/15 text-[var(--color-text)]" : "text-[var(--color-text-muted)]"}`}
              onClick={() => setPlan(p)}
            >
              {p === "stromlauf" ? t("Circuit diagram") : p === "aufbau" ? t("Aufbauplan") : t("Lists")}
            </button>
          ))}
        </div>
        {plan === "stromlauf" && (<>
        <div className="flex rounded border border-[var(--color-border)] overflow-hidden" role="group" aria-label={t("Representation")}>
          {(["allpolig", "einpolig"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={page.darstellung === d}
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
        <button
          type="button"
          aria-pressed={werkzeug === "notiz"}
          className={`px-2 py-0.5 rounded border ${werkzeug === "notiz" ? "border-amber-500 bg-amber-500/15" : "border-[var(--color-border)]"}`}
          onClick={() => setWerkzeug(werkzeug === "notiz" ? "auswahl" : "notiz")}
          title={t("Click on a sheet to put a note there")}
        >
          {t("+ Note")}
        </button>
        </>)}
        <button
          type="button"
          disabled={exportiert}
          className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500 disabled:opacity-50"
          onClick={async () => {
            setExportiert(true);
            try {
              await exportVerteilerPdf(mitGrundrissLaengen(page, kabelKontextJetzt()), { info: { ...info, verbraucher: verbraucherTexte(page, pages) }, vorlage, klaerpunkte: mitKlaerung, vorlagen, odooArtikel: (id) => libraryMeta[id]?.productName ?? undefined });
            } catch (e) {
              addToast(`${t("PDF export failed:")} ${e instanceof Error ? e.message : String(e)}`, "error");
            } finally {
              setExportiert(false);
            }
          }}
        >
          {t("PDF")}
        </button>
        <label className="flex items-center gap-1" title={t("Draw the open points ([P], [?]) into the PDF too")}>
          <input type="checkbox" checked={mitKlaerung} onChange={(e) => setMitKlaerung(e.target.checked)} />
          {t("with open points")}
        </label>
        <div className="flex items-center gap-1 ml-auto">
          <button type="button" className="px-1.5 rounded hover:bg-[var(--color-surface-hover)]" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label={t("Zoom out")}>−</button>
          <span className="w-10 text-center text-[var(--color-text-muted)]">{Math.round((zoom / 3) * 100)}%</span>
          <button type="button" className="px-1.5 rounded hover:bg-[var(--color-surface-hover)]" onClick={() => setZoom((z) => Math.min(8, z + 0.5))} aria-label={t("Zoom in")}>+</button>
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <VerteilerSidebar page={page} selected={sel} onSelect={setSelected} onMenu={(e, id) => openMenu(e, { kind: "element", id })} />
        {plan === "listen" ? (
          <VerteilerListen
            page={page}
            auswahl={{ elementId: sel, notizId: null }}
            onAuswahl={setAuswahl}
            onImPlanZeigen={(id) => {
              setSelected(id);
              setPlan("stromlauf");
            }}
          />
        ) : plan === "aufbau" ? (
          <VerteilerAufbau page={page} auswahl={{ elementId: sel, notizId: null }} onAuswahl={setAuswahl} zoom={zoom} onMenu={(e, id) => openMenu(e, { kind: "element", id })} />
        ) : (
          <VerteilerRenderer page={page} auswahl={{ elementId: sel, notizId: notiz }} onAuswahl={setAuswahl} werkzeug={werkzeug} onWerkzeug={setWerkzeug} zoom={zoom} onMenu={openMenu} />
        )}
        <VerteilerProperties page={page} selected={sel} onSelect={setSelected} notizId={notiz} onNotizClose={() => setAuswahl({ elementId: null, notizId: null })} />
      </div>
      {menu && (
        <VerteilerContextMenu
          page={page}
          x={menu.x}
          y={menu.y}
          target={menu.target}
          onSelect={(s) => setAuswahl(s ? (s.kind === "element" ? { elementId: s.id, notizId: null } : { elementId: null, notizId: s.id }) : { elementId: null, notizId: null })}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
