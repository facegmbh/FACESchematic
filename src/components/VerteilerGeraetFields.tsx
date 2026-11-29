import { useEffect, useMemo, useRef, useState } from "react";
import type { VerteilerGeraetKlemme, VerteilerGeraetSpec, VerteilerPage } from "../types";
import { useT } from "../i18n";
import { FUNKTIONEN, klemmenbildAusDxf, standardAktor } from "../verteiler/klemmenDxf";
import { layoutVerteiler } from "../verteiler/layout";
import { createVerteilerPage, EINSPEISUNG, elementeHinzufuegen } from "../verteiler/model";
import { verteilerBandSvg } from "../verteiler/svg";

interface Props {
  spec: VerteilerGeraetSpec | undefined;
  onChange: (spec: VerteilerGeraetSpec | undefined) => void;
  /** Model number and name of the template, to fill from the CAD file when still empty. */
  onModel?: (typ: string | undefined, bezeichnung: string | undefined) => void;
}

const inp = "border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] min-w-0";

/** How the device looks in the Verteilerplan: an MCB feeding it, the device's front view with
 *  the conductors at its terminals. */
function vorschauSvg(spec: VerteilerGeraetSpec): { svg: string; w: number; h: number; x: number; y: number } {
  let page: VerteilerPage = createVerteilerPage("vorschau", "Vorschau");
  let r = elementeHinzufuegen(page, EINSPEISUNG, [{ art: "ls", pole: "1P", kennwerte: { charakteristik: "B", nennstromA: 16 } }]);
  page = r.page;
  const kanaele = (spec.kanaele ?? []).map((k) => ({ nr: k.nr, abgaenge: [] }));
  r = elementeHinzufuegen(page, r.ids[0], [{ art: "aktor", pole: "1P", kennwerte: {}, templateId: "vorschau", kanaele }]);
  const band = layoutVerteiler(r.page, { vorlage: () => ({ label: "", deviceType: "knx-actuator", ports: [], verteiler: spec }) });
  const a = band.ansichten.find((k) => k.elementId === r.ids[0]);
  const x = (a?.x ?? 40) - 24;
  const w = Math.max(60, (a ? a.ansicht.w * a.m : 20) + 30);
  const h = a ? a.y + a.ansicht.h * a.m + 8 - 38 : 46;
  return { svg: verteilerBandSvg(band), x, y: 38, w, h };
}

/**
 * The template's terminal layout for the Verteilerplan (SPEC-verteilerplan.md, „REG-Geräte“):
 * read from the manufacturer's CAD front view (MDT publishes one DXF per device), or a
 * standard actuator to start from, then corrected terminal by terminal.
 */
export default function VerteilerGeraetFields({ spec, onChange, onModel }: Props) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [hinweise, setHinweise] = useState<string[]>([]);
  const [fehler, setFehler] = useState("");
  const [n, setN] = useState(4);
  const vorschau = useMemo(() => {
    if (!spec) return null;
    try {
      return vorschauSvg(spec);
    } catch {
      return null;
    }
  }, [spec]);

  const ausDatei = async (file: File | undefined) => {
    if (!file) return;
    setFehler("");
    try {
      const r = klemmenbildAusDxf(await file.text(), { datei: file.name });
      onChange(r.spec);
      onModel?.(r.typ, r.bezeichnung);
      setHinweise(r.hinweise);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    }
  };

  const setKlemme = (i: number, patch: Partial<VerteilerGeraetKlemme>) => {
    if (!spec) return;
    onChange({ ...spec, klemmen: spec.klemmen.map((k, j) => (j === i ? { ...k, ...patch } : k)) });
  };
  const kanalNr = spec?.kanaele?.map((k) => k.nr) ?? [];
  // The channel list is typed as text ("A, B, C") and taken over on Enter or leaving the
  // field — parsed per keystroke, the separator just typed would vanish.
  const kanalText = kanalNr.join(", ");
  const [kanaeleRoh, setKanaeleRoh] = useState(kanalText);
  useEffect(() => setKanaeleRoh(kanalText), [kanalText]);
  const kanaeleUebernehmen = () => {
    if (!spec) return;
    const nrs = [...new Set(kanaeleRoh.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean))];
    if (nrs.join(", ") === kanalText) return setKanaeleRoh(kanalText);
    onChange({
      ...spec,
      kanaele: nrs.map((nr) => spec.kanaele?.find((k) => k.nr === nr) ?? { nr, art: "schliesser" }),
      // A terminal of a channel that is gone belongs to no channel.
      klemmen: spec.klemmen.map((k) => (k.kanal && !nrs.includes(k.kanal) ? { ...k, kanal: undefined } : k)),
    });
  };

  return (
    <div className="mt-3 text-xs" data-testid="verteiler-geraet">
      <div className="font-semibold text-[var(--color-text-heading)] mb-1">{t("Distribution board (DIN rail)")}</div>
      <p className="text-[var(--color-text-muted)] mb-1">
        {t("Width and terminals as on the device. The Verteilerplan then draws it with its real terminals.")}
      </p>
      <div className="flex flex-wrap gap-1 items-center">
        <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500" onClick={() => fileRef.current?.click()}>
          {t("From CAD file (DXF)…")}
        </button>
        <input ref={fileRef} type="file" accept=".dxf" className="hidden" onChange={(e) => { void ausDatei(e.target.files?.[0]); e.target.value = ""; }} />
        <span className="text-[var(--color-text-muted)]">{t("or")}</span>
        <input type="number" min={1} max={24} value={n} onChange={(e) => setN(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} className={`${inp} w-10`} aria-label={t("Channels")} />
        <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500" onClick={() => { onChange(standardAktor(n)); setHinweise([]); }}>
          {t("Standard actuator")}
        </button>
        {spec && (
          <button type="button" className="ml-auto px-2 py-0.5 text-red-700" onClick={() => { onChange(undefined); setHinweise([]); }}>
            {t("Remove")}
          </button>
        )}
      </div>
      {fehler && <p className="mt-1 text-red-700">{fehler}</p>}
      {hinweise.length > 0 && (
        <ul className="mt-1 list-disc pl-4 text-amber-700">{hinweise.map((h, i) => <li key={i}>{h}</li>)}</ul>
      )}

      {spec && (
        <>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-[var(--color-text-muted)]">{t("Width (TE)")}</span>
            <input type="number" min={0.5} max={48} step={0.5} value={spec.teBreite} onChange={(e) => onChange({ ...spec, teBreite: Number(e.target.value) || 1 })} className={`${inp} w-14`} aria-label={t("Width (TE)")} />
            <span className="text-[var(--color-text-muted)] ml-2">{t("Channels")}</span>
            <input
              className={`${inp} flex-1`}
              value={kanaeleRoh}
              onChange={(e) => setKanaeleRoh(e.target.value)}
              onBlur={kanaeleUebernehmen}
              onKeyDown={(e) => {
                if (e.key === "Enter") kanaeleUebernehmen();
              }}
              aria-label={t("Channels, e.g. A, B, C, D")}
              placeholder="A, B, C, D"
            />
          </div>
          <table className="w-full mt-1 border-collapse">
            <thead>
              <tr className="text-left text-[var(--color-text-muted)]">
                <th className="font-normal">{t("Terminal")}</th>
                <th className="font-normal">{t("Side")}</th>
                <th className="font-normal">{t("Place")}</th>
                <th className="font-normal">{t("Function")}</th>
                <th className="font-normal">{t("Channel")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {spec.klemmen.map((k, i) => (
                <tr key={i}>
                  <td><input className={`${inp} w-16`} value={k.name} onChange={(e) => setKlemme(i, { name: e.target.value })} aria-label={t("Terminal")} /></td>
                  <td>
                    <select className={inp} value={k.seite} onChange={(e) => setKlemme(i, { seite: e.target.value as VerteilerGeraetKlemme["seite"] })} aria-label={t("Side")}>
                      <option value="oben">{t("top")}</option>
                      <option value="unten">{t("bottom")}</option>
                    </select>
                  </td>
                  <td><input type="number" min={1} max={96} className={`${inp} w-10`} value={k.pos} onChange={(e) => setKlemme(i, { pos: Math.max(1, Number(e.target.value) || 1) })} aria-label={t("Place")} /></td>
                  <td>
                    <select className={inp} value={k.funktion} onChange={(e) => setKlemme(i, { funktion: e.target.value as VerteilerGeraetKlemme["funktion"] })} aria-label={t("Function")}>
                      {FUNKTIONEN.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className={inp} value={k.kanal ?? ""} onChange={(e) => setKlemme(i, { kanal: e.target.value || undefined })} aria-label={t("Channel")}>
                      <option value="">–</option>
                      {kanalNr.map((nr) => <option key={nr} value={nr}>{nr}</option>)}
                    </select>
                  </td>
                  <td>
                    <button type="button" className="text-red-700 px-1" aria-label={t("Remove terminal")} onClick={() => onChange({ ...spec, klemmen: spec.klemmen.filter((_, j) => j !== i) })}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            className="mt-1 px-2 py-0.5 rounded border border-[var(--color-border)]"
            onClick={() => {
              const pos = Math.max(0, ...spec.klemmen.filter((k) => k.seite === "unten").map((k) => k.pos)) + 1;
              onChange({ ...spec, klemmen: [...spec.klemmen, { name: `T${spec.klemmen.length + 1}`, seite: "unten", pos, funktion: "sonstiges" }] });
            }}
          >
            {t("+ Terminal")}
          </button>
          {vorschau && (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox={`${vorschau.x} ${vorschau.y} ${vorschau.w} ${vorschau.h}`}
              className="block w-full mt-2 bg-white rounded border border-[var(--color-border)]"
              style={{ maxHeight: 260 }}
              aria-label={t("Preview in the Verteilerplan")}
              dangerouslySetInnerHTML={{ __html: vorschau.svg }}
            />
          )}
        </>
      )}
    </div>
  );
}
