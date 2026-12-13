import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import { downloadBlob, exportFileName, notifyExported, savePdf } from "../exportFile";
import { useKabelKontext } from "../floorplanCableContext";
import { kabelzugliste, kabelzuglisteCsv, summeText, zeichneKabelzugliste, type ZugGruppierung } from "../kabelzugliste";
import { loadInterFont } from "../reportPdf";
import type { FloorplanPage } from "../types";
import { computePatchPanelSchedule } from "../patchPanelSchedule";
import { streckenAus } from "../catPanels";
import { beschriftungsCsv } from "../catVerkabelung";

/** The cable pulling list over all floor plans: grouped, filtered, as PDF with tick boxes or CSV. */
export default function KabelzuglisteDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const ctx = useKabelKontext();
  const pages = useSchematicStore((s) => s.pages);
  const schematicName = useSchematicStore((s) => s.schematicName);
  const firma = useSchematicStore((s) => s.companyProfile?.name);
  const [gruppierung, setGruppierung] = useState<ZugGruppierung>("start");
  const [planId, setPlanId] = useState("");
  const [typ, setTyp] = useState<string | null>(null);
  const plaene = pages.filter((p): p is FloorplanPage => p.type === "floorplan" && !p.simulationOf && (p.cables?.length ?? 0) > 0);
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const daten = useMemo(() => streckenAus(computePatchPanelSchedule(nodes, edges), ctx), [nodes, edges, ctx]);
  const alle = useMemo(() => kabelzugliste(ctx, t, { daten }), [ctx, t, daten]);
  const liste = useMemo(() => kabelzugliste(ctx, t, { gruppierung, planId: planId || undefined, typ: typ ?? undefined, daten }), [ctx, t, gruppierung, planId, typ, daten]);
  const etiketten = () => downloadBlob(new Blob([beschriftungsCsv(daten.strecken)], { type: "text/csv;charset=utf-8" }), exportFileName("Etiketten", "csv"));

  const csv = () => {
    const name = exportFileName(t("Cable pulling list"), "csv");
    downloadBlob(new Blob([kabelzuglisteCsv(liste, t)], { type: "text/csv;charset=utf-8" }), name);
    notifyExported(name);
  };
  const pdf = async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    await loadInterFont(doc);
    zeichneKabelzugliste(doc, liste, { projekt: schematicName, datum: new Date().toLocaleDateString("de-DE"), firma: firma || undefined }, t);
    savePdf(doc, exportFileName(t("Cable pulling list"), "pdf"));
  };

  const FELD = "border border-[var(--color-border)] rounded px-1.5 py-1 bg-white text-sm";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="kabelzugliste-dialog">
      <div className="bg-white border border-[var(--color-border)] rounded-lg shadow-2xl w-[960px] max-w-[95vw] max-h-[85vh] flex flex-col">
        <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center gap-3">
          <h2 className="font-semibold flex-1">{t("Cable pulling list")}</h2>
          <select className={FELD} value={gruppierung} onChange={(e) => setGruppierung(e.target.value as ZugGruppierung)} data-testid="kabelzugliste-gruppierung" title={t("Group by")}>
            <option value="start">{t("By start (board, rack)")}</option>
            <option value="raum">{t("By plan and room")}</option>
          </select>
          <select className={FELD} value={planId} onChange={(e) => setPlanId(e.target.value)} data-testid="kabelzugliste-plan">
            <option value="">{t("All plans")}</option>
            {plaene.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <select className={FELD} value={typ ?? "\u0000"} onChange={(e) => setTyp(e.target.value === "\u0000" ? null : e.target.value)} data-testid="kabelzugliste-typ">
            <option value={"\u0000"}>{t("All cable types")}</option>
            {alle.summen.map((s) => <option key={s.typ} value={s.typ}>{s.typ || "—"}</option>)}
          </select>
          <button className="px-3 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40" disabled={liste.kabel === 0} onClick={() => void pdf()} data-testid="kabelzugliste-pdf">PDF</button>
          <button className="px-3 py-1 rounded border border-[var(--color-border)] hover:bg-neutral-50 disabled:opacity-40" disabled={liste.kabel === 0} onClick={csv} data-testid="kabelzugliste-csv">CSV</button>
          {daten.strecken.length > 0 && (
            <button className="px-3 py-1 rounded border border-[var(--color-border)] hover:bg-neutral-50" onClick={etiketten} data-testid="kabelzugliste-etiketten" title={t("Labels for outlets and panel ports as CSV: one row per connector")}>
              {t("Labels")}
            </button>
          )}
          <button className="px-2 text-neutral-500 hover:text-neutral-800" onClick={onClose} aria-label={t("Close")}>✕</button>
        </div>
        <div className="overflow-auto p-4 text-xs">
          {liste.kabel === 0 ? (
            <p className="text-neutral-500" data-testid="kabelzugliste-leer">{t("No cables yet — draw them on a floor plan with the Cable tool (W).")}</p>
          ) : (
            <table className="w-full border-collapse" data-testid="kabelzugliste-tabelle">
              <thead>
                <tr className="text-left bg-neutral-100">
                  {["No.", "Type", "From", "To", "Laying", "Length (m)", "Remark"].map((s, i) => <th key={s} className={`px-1.5 py-1 font-semibold ${i === 5 ? "text-right" : ""}`}>{t(s)}</th>)}
                </tr>
              </thead>
              {liste.gruppen.map((g) => (
                <tbody key={g.titel}>
                  <tr className="bg-neutral-50"><td colSpan={7} className="px-1.5 py-1 font-semibold">{g.titel}</td></tr>
                  {g.zeilen.map((z, i) => (
                    <tr key={i} className={`border-b border-neutral-200 ${z.bemerkung ? "text-neutral-500" : ""}`}>
                      <td className="px-1.5 py-0.5 whitespace-nowrap">{z.nr}</td>
                      <td className="px-1.5 py-0.5">{z.typ}</td>
                      <td className="px-1.5 py-0.5">{z.von}</td>
                      <td className="px-1.5 py-0.5">{z.nach}</td>
                      <td className="px-1.5 py-0.5">{z.verlegung ? t(z.verlegung) : ""}</td>
                      <td className="px-1.5 py-0.5 text-right tabular-nums">{z.laengeM !== undefined ? z.laengeM.toFixed(1).replace(".", ",") : z.laengeText ?? ""}</td>
                      <td className="px-1.5 py-0.5">{z.bemerkung}</td>
                    </tr>
                  ))}
                  {summeText(g.summen) && <tr><td colSpan={7} className="px-1.5 py-1 text-neutral-600 font-semibold">{t("Sum")} — {summeText(g.summen)}</td></tr>}
                </tbody>
              ))}
              <tfoot>
                <tr><td colSpan={7} className="px-1.5 pt-3 font-semibold" data-testid="kabelzugliste-gesamt">{t("Total per cable type (order quantity)")}: {summeText(liste.summen) || "—"}</td></tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
