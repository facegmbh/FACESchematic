import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import type { VerteilerPage } from "../types";
import { useT } from "../i18n";
import { kennwerteText } from "../verteiler/layout";
import { findElement, kennzeichen, kinder, planOrdnung, pruefen, vorfahren, VerteilerFehler, type NeuesElement } from "../verteiler/model";
import { VORLAGEN, zielFuer } from "../verteiler/formular";

interface Props {
  page: VerteilerPage;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Right-click on a row of the tree. */
  onMenu?: (e: React.MouseEvent, elementId: string) => void;
}

/**
 * The distribution board as a tree, in plan order: what feeds what. The buttons add behind
 * or next to the selection (formular.ts, zielFuer); a refused edit says why.
 */
export default function VerteilerSidebar({ page, selected, onSelect, onMenu }: Props) {
  const t = useT();
  const addVerteilerElemente = useSchematicStore((s) => s.addVerteilerElemente);
  const moveVerteilerElement = useSchematicStore((s) => s.moveVerteilerElement);
  const removeVerteilerElement = useSchematicStore((s) => s.removeVerteilerElement);
  const addToast = useSchematicStore((s) => s.addToast);
  const [anzahl, setAnzahl] = useState(8);
  const [nurKlaerung, setNurKlaerung] = useState(false);

  const kz = useMemo(() => kennzeichen(page), [page]);
  const offen = (e: VerteilerPage["elemente"][number]) =>
    (e.stufe && e.stufe !== "A") ||
    [...e.abgaenge, ...(e.kanaele ?? []).flatMap((k) => k.abgaenge)].some((a) => a.stufe && a.stufe !== "A");
  const rows = useMemo(
    () => planOrdnung(page).filter((e) => !nurKlaerung || offen(e)).map((e) => ({ e, depth: vorfahren(page, e.id).length })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, nurKlaerung],
  );
  const klaerZahl = useMemo(() => page.elemente.filter(offen).length, [page]);
  const befunde = useMemo(() => new Set(pruefen(page).map((b) => b.elementId).filter(Boolean)), [page]);

  const tryEdit = (fn: () => void) => {
    try {
      fn();
    } catch (err) {
      if (err instanceof VerteilerFehler) addToast(err.message, "error");
      else throw err;
    }
  };

  const add = (vorlage: NeuesElement, n = 1) =>
    tryEdit(() => {
      const ziel = zielFuer(page, selected, vorlage.art);
      const ids = addVerteilerElemente(page.id, ziel.parentId, Array.from({ length: n }, () => structuredClone(vorlage)), ziel.index);
      if (ids.length) onSelect(ids[0]);
    });

  const move = (dir: -1 | 1) => {
    const sel = selected ? findElement(page, selected) : undefined;
    if (!sel) return;
    const siblings = kinder(page, sel.parentId);
    const i = siblings.indexOf(sel);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    // The index counts the siblings without the moved one: j in both directions.
    tryEdit(() => moveVerteilerElement(page.id, sel.id, sel.parentId, j));
  };

  const remove = () => {
    const sel = selected ? findElement(page, selected) : undefined;
    if (!sel) return;
    const behind = planOrdnung(page).filter((e) => vorfahren(page, e.id).some((v) => v.id === sel.id)).length;
    const name = `${kz.get(sel.id) ?? ""} ${sel.bezeichnung ?? ""}`.trim();
    const msg = behind
      ? t('Remove "{name}" and the {n} elements behind it?', { name, n: behind })
      : t('Remove "{name}"?', { name });
    if (!confirm(msg)) return;
    removeVerteilerElement(page.id, sel.id);
    onSelect(null);
  };

  const btn = "px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500 hover:bg-amber-500/10 disabled:opacity-40 disabled:hover:border-[var(--color-border)] disabled:hover:bg-transparent";
  const gruppe = "flex flex-wrap gap-1 items-center";
  const titel = "w-full text-[10px] uppercase tracking-wide text-[var(--color-text-muted)]";

  return (
    <div className="w-[260px] shrink-0 flex flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)] text-xs" data-testid="verteiler-sidebar">
      <div className="p-2 border-b border-[var(--color-border)] flex flex-col gap-1.5">
        <div className={gruppe}>
          <span className={titel}>{t("Supply and groups")}</span>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.hauptschalter)}>{t("+ Main switch")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.sls)} title={t("Selective main circuit breaker")}>{t("+ SLS")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.zaehler)}>{t("+ Meter")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.spd)} title={t("Surge protection")}>{t("+ SPD")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.vorsicherung)} title={t("A fuse with its own busbar behind it")}>{t("+ Fuse")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.fi)}>{t("+ RCD")}</button>
        </div>
        <div className={gruppe}>
          <span className={titel}>{t("Circuits")}</span>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.ls)}>{t("+ MCB")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.ls3)}>{t("+ MCB 3P")}</button>
          <button type="button" className={btn} onClick={() => add(VORLAGEN.fils)} title={t("Combined RCD and MCB")}>{t("+ RCBO")}</button>
          <span className="flex items-center gap-0.5">
            <input
              type="number"
              min={1}
              max={48}
              value={anzahl}
              onChange={(e) => setAnzahl(Math.max(1, Math.min(48, Number(e.target.value) || 1)))}
              className="w-10 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)]"
              aria-label={t("How many")}
            />
            <button type="button" className={btn} onClick={() => add(VORLAGEN.ls, anzahl)}>{t("× MCB B16")}</button>
          </span>
        </div>
        <div className={gruppe}>
          <span className={titel}>{t("Behind the selection")}</span>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.schuetz)}>{t("+ Contactor")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.stromstoss)}>{t("+ Impulse relay")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.zeitschalter)}>{t("+ Time switch")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.schalter)}>{t("+ Switch")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.shelly)}>{t("+ Shelly")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.knx)}>{t("+ KNX actuator")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.netzteil)}>{t("+ Power supply")}</button>
          <button type="button" className={btn} disabled={!selected} onClick={() => add(VORLAGEN.sonstiges)}>{t("+ Other")}</button>
        </div>
      </div>
      <div className="px-2 py-1 border-b border-[var(--color-border)] flex gap-1">
        <button type="button" className={btn} disabled={!selected} onClick={() => move(-1)} aria-label={t("Move up")}>↑</button>
        <button type="button" className={btn} disabled={!selected} onClick={() => move(1)} aria-label={t("Move down")}>↓</button>
        <button type="button" className={`${btn} ml-auto text-red-700`} disabled={!selected} onClick={remove}>{t("Remove")}</button>
      </div>
      {klaerZahl > 0 && (
        <label className="px-2 py-1 border-b border-[var(--color-border)] flex items-center gap-1 text-amber-700">
          <input type="checkbox" checked={nurKlaerung} onChange={(ev) => setNurKlaerung(ev.target.checked)} />
          {t("Only open points ({n})", { n: klaerZahl })}
        </label>
      )}
      <div className="flex-1 overflow-y-auto py-1" role="tree">
        <button
          type="button"
          role="treeitem"
          aria-selected={selected === null}
          className={`w-full text-left px-2 py-1 ${selected === null ? "bg-amber-500/15" : "hover:bg-[var(--color-surface-hover)]"}`}
          onClick={() => onSelect(null)}
        >
          <span className="font-semibold">{t("Supply")}</span>{" "}
          <span className="text-[var(--color-text-muted)]">{page.einspeisung.netzform}</span>
        </button>
        {rows.map(({ e, depth }) => (
          <button
            key={e.id}
            type="button"
            role="treeitem"
            aria-selected={selected === e.id}
            data-element={e.id}
            className={`w-full text-left py-0.5 pr-2 truncate ${selected === e.id ? "bg-amber-500/15" : "hover:bg-[var(--color-surface-hover)]"}`}
            style={{ paddingLeft: 8 + (depth + 1) * 12 }}
            onClick={() => onSelect(e.id)}
            onContextMenu={(ev) => {
              if (!onMenu) return;
              ev.preventDefault();
              onSelect(e.id);
              onMenu(ev, e.id);
            }}
            title={[kz.get(e.id), kennwerteText(e), e.pole, e.bezeichnung].filter(Boolean).join(" · ")}
          >
            {befunde.has(e.id) && <span className="text-red-600 mr-1" aria-label={t("Check")}>!</span>}
            {e.stufe && e.stufe !== "A" && <span className="text-amber-700 mr-1">[{e.stufe}]</span>}
            <span className="font-mono">{kz.get(e.id)}</span>{" "}
            <span className="text-[var(--color-text-muted)]">{[kennwerteText(e), e.pole !== "1P" ? e.pole : ""].filter(Boolean).join(" ")}</span>{" "}
            {e.bezeichnung}
          </button>
        ))}
      </div>
    </div>
  );
}
