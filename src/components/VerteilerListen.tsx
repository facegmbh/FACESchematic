import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import type { VerteilerPage } from "../types";
import { useT } from "../i18n";
import { downloadBlob, safeFilePart } from "../exportFile";
import { layoutVerteiler } from "../verteiler/layout";
import { alleListen, listeCsv, listeGewaehlt, type ListenId } from "../verteiler/listen";
import { exportStromkreislistePdf } from "../verteilerPdf";
import { verbraucherTexte } from "../verteiler/verbraucher";
import { mitGrundrissLaengen } from "../floorplanCables";
import { useKabelKontext } from "../floorplanCableContext";
import { spannungsfallTexte } from "../verteiler/hinweise";
import { useHinweisKontext } from "../verteilerHinweisContext";
import { useBlattInfo, useVorlagen, type VerteilerAuswahl } from "./VerteilerRenderer";

interface Props {
  page: VerteilerPage;
  auswahl: VerteilerAuswahl;
  onAuswahl: (a: VerteilerAuswahl) => void;
  /** Double-click on a row: show that element in the circuit diagram. */
  onImPlanZeigen: (elementId: string) => void;
}

/**
 * The Verteiler's lists on screen (SPEC-verteiler-listen.md, Task 82): the rows of listen.ts
 * as tables, a tab per list. Read-only — the data is changed in the plan or the form. A
 * click selects the row's element, a double-click shows it in the plan.
 */
export default function VerteilerListen({ page, auswahl, onAuswahl, onImPlanZeigen }: Props) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const addToast = useSchematicStore((s) => s.addToast);
  const info = useBlattInfo();
  const vorlage = useVorlagen();
  const pages = useSchematicStore((s) => s.pages);
  const kabelCtx = useKabelKontext();
  const hinweisCtx = useHinweisKontext(page);
  const listen = useMemo(() => {
    // Cable lengths not typed in come from the cables drawn on the floor plans.
    const gemessen = mitGrundrissLaengen(page, kabelCtx);
    return alleListen(gemessen, layoutVerteiler(gemessen, { vorlage }), verbraucherTexte(page, pages), spannungsfallTexte(page, hinweisCtx));
  }, [page, vorlage, pages, kabelCtx, hinweisCtx]);
  const [gewaehlt, setGewaehlt] = useState<ListenId>("stromkreise");
  const liste = listen.find((l) => l.id === gewaehlt) ?? listen[0];

  if (!liste) {
    return <div className="flex-1 flex items-center justify-center text-sm text-[var(--color-text-muted)]" data-testid="verteiler-listen">{t("No circuits yet.")}</div>;
  }

  const csv = () => downloadBlob(new Blob([listeCsv(liste)], { type: "text/csv;charset=utf-8" }), `${safeFilePart(`${page.label} - ${liste.titel}`)}.csv`);
  const tuer = async () => {
    try {
      await exportStromkreislistePdf(page, { info, vorlage });
    } catch (e) {
      addToast(`${t("PDF export failed:")} ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[var(--color-bg)]" data-testid="verteiler-listen">
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-[var(--color-border)] text-xs">
        <div className="flex rounded border border-[var(--color-border)] overflow-hidden" role="tablist">
          {listen.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={l.id === liste.id}
              className={`px-2 py-0.5 ${l.id === liste.id ? "bg-amber-500/15 text-[var(--color-text)]" : "text-[var(--color-text-muted)]"}`}
              onClick={() => setGewaehlt(l.id)}
            >
              {l.titel}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1" title={t("This list follows the plan's sheets in the PDF")}>
          <input
            type="checkbox"
            checked={listeGewaehlt(page, liste.id)}
            onChange={(e) => updatePage(page.id, { listen: { ...page.listen, [liste.id]: e.target.checked } })}
          />
          {t("In the PDF")}
        </label>
        <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500" onClick={csv}>
          CSV
        </button>
        {liste.id === "stromkreise" && (
          <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500" onClick={tuer} title={t("The circuit list alone, A4 portrait, for the enclosure's door")}>
            {t("PDF for the door")}
          </button>
        )}
      </div>
      <div className="flex-1 overflow-auto p-3">
        <table className="text-xs border-collapse w-full">
          <thead className="sticky top-0 bg-[var(--color-surface)]">
            <tr>
              {liste.spalten.map((s) => (
                <th key={s.titel} className={`border border-[var(--color-border)] px-2 py-1 font-semibold ${s.rechts ? "text-right" : "text-left"}`}>
                  {s.titel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {liste.zeilen.map((z, i) =>
              z.gruppe !== undefined ? (
                <tr key={i} className="bg-[var(--color-surface)]">
                  <td colSpan={liste.spalten.length} className="border border-[var(--color-border)] px-2 py-1 font-semibold text-[var(--color-text-heading)]">
                    {z.gruppe}
                  </td>
                </tr>
              ) : (
                <tr
                  key={i}
                  className={`cursor-pointer hover:bg-[var(--color-surface-hover)] ${z.elementId && z.elementId === auswahl.elementId ? "bg-amber-500/15" : ""}`}
                  onClick={() => z.elementId && onAuswahl({ elementId: z.elementId, notizId: null })}
                  onDoubleClick={() => z.elementId && onImPlanZeigen(z.elementId)}
                >
                  {z.zellen.map((v, j) => (
                    <td key={j} className={`border border-[var(--color-border)] px-2 py-0.5 whitespace-nowrap ${liste.spalten[j].rechts ? "text-right" : ""}`}>
                      {v}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
