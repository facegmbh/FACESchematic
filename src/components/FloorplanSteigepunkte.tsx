import { useMemo, useRef } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import type { FloorplanPage } from "../types";
import { DEFAULT_KABEL_EINSTELLUNGEN } from "../types";
import { STEIGEPUNKT_RADIUS_MM } from "../floorplanCables";
import { alleSteigepunkte, geschossAusName, geschossName, steigepunktBereich } from "../steigepunkte";

type Vec2 = { x: number; y: number };

/** ↑ when the point goes on above this plan, ↓ below, ⇅ both, • on this plan alone. */
function pfeil(geschoss: number | undefined, andere: (number | undefined)[]): string {
  const hoch = andere.some((g) => g !== undefined && geschoss !== undefined && g > geschoss);
  const runter = andere.some((g) => g !== undefined && geschoss !== undefined && g < geschoss);
  return hoch && runter ? "⇅" : hoch ? "↑" : runter ? "↓" : "•";
}

interface LayerProps {
  page: FloorplanPage;
  mmToPx: (mm: number) => number;
  interactive: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  clientDeltaToMm: (dx: number, dy: number) => Vec2;
  snap: (p: Vec2, free: boolean) => Vec2;
}

/** Riser points on the sheet: a circle with the way it goes and its name. One that still
 *  stands where it was put by itself is dashed until it is moved into place. */
export function SteigepunktLayer({ page, mmToPx, interactive, selectedId, onSelect, clientDeltaToMm, snap }: LayerProps) {
  const t = useT();
  const pages = useSchematicStore((s) => s.pages);
  const update = useSchematicStore((s) => s.updateSteigepunkt);
  const alle = useMemo(() => new Map(alleSteigepunkte(pages).map((s) => [s.id, s])), [pages]);
  const moved = useRef(false);
  const punkte = page.steigepunkte ?? [];
  if (punkte.length === 0 || page.hideCables) return null;
  const d = mmToPx(STEIGEPUNKT_RADIUS_MM * 2);

  const startDrag = (e: React.MouseEvent, id: string, start: Vec2) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    onSelect(id);
    moved.current = false;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const move = (ev: MouseEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      const delta = clientDeltaToMm(ev.clientX - x0, ev.clientY - y0);
      update(page.id, id, { positionMm: snap({ x: start.x + delta.x, y: start.y + delta.y }, ev.altKey) }, moved.current);
      moved.current = true;
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  return (
    <>
      {punkte.map((s) => {
        const andere = (alle.get(s.id)?.orte ?? []).filter((o) => o.plan.id !== page.id).map((o) => o.plan.geschoss);
        const offen = s.ausgerichtet === false;
        return (
          <div
            key={s.id}
            className="absolute flex items-center justify-center rounded-full bg-white select-none"
            data-testid="floorplan-steigepunkt"
            data-steigepunkt-id={s.id}
            data-ausgerichtet={offen ? "0" : "1"}
            title={offen ? t("{name}: put here by itself — move it to where it really is", { name: s.name }) : s.name}
            style={{
              left: mmToPx(s.positionMm.x) - d / 2, top: mmToPx(s.positionMm.y) - d / 2, width: d, height: d, zIndex: 31,
              border: `${Math.max(1.25, mmToPx(0.35))}px ${offen ? "dashed" : "solid"} ${offen ? "#d97706" : "#0f172a"}`,
              boxShadow: selectedId === s.id ? "0 0 0 3px rgba(59,130,246,0.45)" : undefined,
              fontSize: d * 0.6, lineHeight: 1, color: offen ? "#d97706" : "#0f172a",
              cursor: interactive ? "move" : "default", pointerEvents: interactive ? "auto" : "none",
            }}
            onMouseDown={(e) => startDrag(e, s.id, s.positionMm)}
            onClick={(e) => e.stopPropagation()}
          >
            {pfeil(page.geschoss, andere)}
            <span className="absolute whitespace-nowrap pointer-events-none" style={{ left: "100%", marginLeft: mmToPx(0.6), fontSize: mmToPx(Math.max(1.8, page.labelSizeMm * 0.7)), color: offen ? "#d97706" : "#0f172a" }}>
              {s.name}
            </span>
          </div>
        );
      })}
    </>
  );
}

const ROW = "flex items-center gap-2 text-[var(--color-text-muted)]";
const LABEL = "shrink-0 w-[5.25rem] leading-tight";
const FIELD = "flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";
const GESCHOSSE = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8];
const zahl = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));

/** Storey and room height of a plan, and the slab between storeys — what a climb is made of. */
export function GeschossFelder({ page }: { page: FloorplanPage }) {
  const t = useT();
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const einst = useSchematicStore((s) => s.kabelEinstellungen) ?? DEFAULT_KABEL_EINSTELLUNGEN;
  const setEinst = useSchematicStore((s) => s.setKabelEinstellungen);
  const vorschlag = geschossAusName(page.label);
  return (
    <>
      <label className={ROW} title={t("The storey this plan shows. Riser points connect plans of different storeys.")}>
        <span className={LABEL}>{t("Storey")}</span>
        <select className={FIELD} data-testid="floorplan-geschoss" value={page.geschoss ?? ""} onChange={(e) => updateFloorplanPage(page.id, { geschoss: e.target.value === "" ? undefined : Number(e.target.value) })}>
          <option value="">{vorschlag === undefined ? t("— none —") : `(${geschossName(vorschlag)})`}</option>
          {GESCHOSSE.map((g) => <option key={g} value={g}>{geschossName(g)}</option>)}
        </select>
      </label>
      <label className={ROW} title={t("Clear room height of this plan. The share of a cable that runs up or down is measured from it.")}>
        <span className={LABEL}>{t("Room height")}</span>
        <input
          key={page.deckenhoeheM ?? ""}
          className={`${FIELD} ${page.deckenhoeheM === undefined ? "border-amber-500" : ""}`}
          defaultValue={page.deckenhoeheM?.toString().replace(".", ",") ?? ""}
          placeholder="m"
          data-testid="steigepunkt-raumhoehe"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          onBlur={(e) => { const v = zahl(e.target.value); if (v !== page.deckenhoeheM && !(v !== undefined && Number.isNaN(v))) updateFloorplanPage(page.id, { deckenhoeheM: v }); }}
        />
        <span className="shrink-0">m</span>
      </label>
      <label className={ROW} title={t("Thickness of a floor slab: what a cable climbs between two storeys on top of the room height. Applies to the whole project.")}>
        <span className={LABEL}>{t("Slab")}</span>
        <input
          key={einst.deckeM ?? ""}
          className={FIELD}
          defaultValue={(einst.deckeM ?? DEFAULT_KABEL_EINSTELLUNGEN.deckeM!).toString().replace(".", ",")}
          data-testid="floorplan-decke"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          onBlur={(e) => { const v = zahl(e.target.value); if (v !== undefined && !Number.isNaN(v)) setEinst({ deckeM: v }); }}
        />
        <span className="shrink-0">m</span>
      </label>
    </>
  );
}

/** Properties of the selected riser point: name, the storeys it reaches, its other plans. */
export function SteigepunktProperties({ page, id, onGone }: { page: FloorplanPage; id: string; onGone: () => void }) {
  const t = useT();
  const pages = useSchematicStore((s) => s.pages);
  const update = useSchematicStore((s) => s.updateSteigepunkt);
  const remove = useSchematicStore((s) => s.removeSteigepunkt);
  const setBereich = useSchematicStore((s) => s.setSteigepunktBereich);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const punkt = page.steigepunkte?.find((s) => s.id === id);
  const alle = useMemo(() => alleSteigepunkte(pages).find((s) => s.id === id), [pages, id]);
  if (!punkt || !alle) return null;
  const bereich = steigepunktBereich(alle);
  const andere = alle.orte.filter((o) => o.plan.id !== page.id);
  const haengt = pages.some((p) => p.type === "floorplan" && ((p as FloorplanPage).cables ?? []).some((c) => [c.von, c.nach].some((e) => e?.art === "steigepunkt" && e.id === id)));
  return (
    <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-slate-400/60 bg-slate-500/5" data-testid="steigepunkt-properties">
      <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Riser point")}</div>
      <label className={ROW}>
        <span className={LABEL}>{t("Name")}</span>
        <input
          key={punkt.name}
          className={FIELD}
          defaultValue={punkt.name}
          data-testid="steigepunkt-name"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== punkt.name) update(page.id, id, { name: v }); }}
        />
      </label>
      {page.geschoss !== undefined && bereich && (
        <label className={ROW} title={t("The storeys this point reaches. It is put on every plan of them by itself.")}>
          <span className={LABEL}>{t("Reaches")}</span>
          <select className={FIELD} data-testid="steigepunkt-von" value={bereich.von} onChange={(e) => setBereich(page.id, id, { von: Number(e.target.value), bis: bereich.bis })}>
            {GESCHOSSE.filter((g) => g <= page.geschoss!).map((g) => <option key={g} value={g}>{geschossName(g)}</option>)}
          </select>
          <span className="shrink-0">–</span>
          <select className={FIELD} data-testid="steigepunkt-bis" value={bereich.bis} onChange={(e) => setBereich(page.id, id, { von: bereich.von, bis: Number(e.target.value) })}>
            {GESCHOSSE.filter((g) => g >= page.geschoss!).map((g) => <option key={g} value={g}>{geschossName(g)}</option>)}
          </select>
        </label>
      )}
      {andere.length > 0 && (
        <div className={ROW}>
          <span className={LABEL}>{t("Also on")}</span>
          <span className="flex flex-wrap gap-1">
            {andere.map((o) => (
              <button
                key={o.plan.id}
                type="button"
                className={`px-1.5 rounded border ${o.punkt.ausgerichtet === false ? "border-amber-500 text-amber-700" : "border-[var(--color-border)] text-[var(--color-text)]"} hover:border-emerald-400`}
                data-testid="steigepunkt-plan"
                title={o.punkt.ausgerichtet === false ? t("Not moved into place on this plan yet") : t("Open this plan")}
                onClick={() => setActivePage(o.plan.id)}
              >
                {o.plan.label}
              </button>
            ))}
          </span>
        </div>
      )}
      {punkt.ausgerichtet === false && <div className="text-amber-700" data-testid="steigepunkt-ausrichten">{t("Move it into place")}</div>}
      <GeschossFelder page={page} />
      <div className="flex gap-1.5">
        <button type="button" className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-red-400 hover:text-red-700" data-testid="steigepunkt-entfernen" onClick={() => { remove(id, page.id); onGone(); }}>
          {t("Off this plan")}
        </button>
        <button
          type="button"
          className="px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-red-400 hover:text-red-700"
          data-testid="steigepunkt-loeschen"
          title={haengt ? t("Cables end at this point — they keep their course and lose the link") : undefined}
          onClick={() => { remove(id); onGone(); }}
        >
          {t("Delete everywhere")}{haengt ? " ⚠" : ""}
        </button>
      </div>
    </div>
  );
}
