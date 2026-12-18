import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import type { FloorplanPage, FloorplanSymbol, VerteilerPage } from "../types";
import { ebenenMitMehrerenZeichen, symbolArt, symbolBenennung } from "../planZeichen";
import { VerteilerFehler } from "../verteiler/model";
import {
  STROMKREIS_VORLAGEN, stromkreisKey, stromkreisName, stromkreisPlaetze, stromkreiseVon, vorlageFuer, type StromkreisVorlage,
} from "../verteiler/verbraucher";

const FIELD = "flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";

/**
 * The circuit of the selected symbols (SPEC-verteiler-grundriss.md, Task 86): pick an
 * outgoing cable of a Verteiler for the whole selection, or make a new breaker with its
 * cable from it. Draws nothing in a project without a Verteiler.
 */
export default function FloorplanStromkreisField({ page, symbols }: { page: FloorplanPage; symbols: FloorplanSymbol[] }) {
  const t = useT();
  const pages = useSchematicStore((s) => s.pages);
  const updateFloorplanSymbols = useSchematicStore((s) => s.updateFloorplanSymbols);
  const newStromkreisForSymbols = useSchematicStore((s) => s.newStromkreisForSymbols);
  const addToast = useSchematicStore((s) => s.addToast);
  const verteiler = useMemo(() => pages.filter((p): p is VerteilerPage => p.type === "verteiler"), [pages]);
  const kreise = useMemo(() => verteiler.map((v) => ({ v, kreise: stromkreiseVon(v) })), [verteiler]);
  const [neu, setNeu] = useState(false);
  const [verteilerId, setVerteilerId] = useState("");
  const [platz, setPlatz] = useState("");
  const [vorlage, setVorlage] = useState<StromkreisVorlage | "">("");
  const [ziel, setZiel] = useState("");

  if (verteiler.length === 0 || symbols.length === 0) return null;
  const ids = symbols.map((s) => s.id);
  const keys = new Set(symbols.map((s) => (s.stromkreis ? stromkreisKey(s.stromkreis) : "")));
  const gueltig = new Set(kreise.flatMap((k) => k.kreise.map((s) => stromkreisKey(s.ref))));
  const eins = keys.size === 1 ? [...keys][0] : null;
  const tot = eins !== null && eins !== "" && !gueltig.has(eins);
  const value = eins === null ? "mixed" : tot ? "dead" : eins;

  const ebene = page.groups.find((g) => g.id === symbols[0].groupId);
  const gruppe = ebene ? symbolBenennung(symbols[0], ebene, ebenenMitMehrerenZeichen(page).has(ebene.id)) : "";
  const v = verteiler.find((x) => x.id === verteilerId) ?? verteiler[0];
  const plaetze = stromkreisPlaetze(v);
  const hinter = plaetze.some((p) => p.id === platz) ? platz : (plaetze.at(-1)?.id ?? "einspeisung");
  const art = vorlage || vorlageFuer(symbolArt(symbols[0], ebene));

  const anlegen = () => {
    try {
      newStromkreisForSymbols(page.id, ids, v.id, hinter, art, ziel.trim() || gruppe);
      setNeu(false);
      setZiel("");
    } catch (err) {
      if (err instanceof VerteilerFehler) addToast(err.message, "error");
      else throw err;
    }
  };

  return (
    <div className="flex flex-col gap-1" data-testid="floorplan-stromkreis">
      <label className="flex items-center gap-2 text-[var(--color-text-muted)]" title={t("The breaker and cable this symbol hangs on. Applies to the whole selection; the tag next to the symbol shows the breaker.")}>
        <span className="shrink-0 w-[5.25rem] leading-tight">{t("Circuit")}</span>
        <select
          className={FIELD}
          data-testid="floorplan-stromkreis-select"
          value={value}
          onChange={(e) => {
            const [pageId, abgangId] = e.target.value.split(":");
            if (e.target.value === "") updateFloorplanSymbols(page.id, ids, { stromkreis: undefined });
            else if (abgangId) updateFloorplanSymbols(page.id, ids, { stromkreis: { pageId, abgangId } });
          }}
        >
          <option value="">{t("— none —")}</option>
          {value === "mixed" && <option value="mixed">{t("— mixed —")}</option>}
          {value === "dead" && <option value="dead">{t("— no longer there —")}</option>}
          {kreise.map(({ v: seite, kreise: list }) => (
            <optgroup key={seite.id} label={seite.label}>
              {list.map((s) => <option key={s.abgang.id} value={stromkreisKey(s.ref)}>{stromkreisName(s)}</option>)}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 hover:text-emerald-700"
          data-testid="floorplan-stromkreis-neu"
          aria-expanded={neu}
          onClick={() => setNeu(!neu)}
          title={t("New circuit from the selection: a breaker with its cable in the distribution board, and the selection on it")}
        >
          +
        </button>
      </label>
      {neu && (
        <div className="ml-[5.75rem] flex flex-col gap-1 p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)]">
          {verteiler.length > 1 && (
            <select className={FIELD} value={v.id} onChange={(e) => setVerteilerId(e.target.value)} title={t("Distribution board")}>
              {verteiler.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          )}
          <select className={FIELD} value={hinter} onChange={(e) => setPlatz(e.target.value)} title={t("Behind which RCD or fuse the breaker goes")}>
            {plaetze.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="einspeisung">{t("Supply")}</option>
          </select>
          <select className={FIELD} value={art} onChange={(e) => setVorlage(e.target.value as StromkreisVorlage)} data-testid="floorplan-stromkreis-vorlage" title={t("Breaker and cable")}>
            {(Object.keys(STROMKREIS_VORLAGEN) as StromkreisVorlage[]).map((k) => <option key={k} value={k}>{STROMKREIS_VORLAGEN[k].titel}</option>)}
          </select>
          <input
            className={FIELD}
            value={ziel}
            placeholder={gruppe || t("Goes to")}
            onChange={(e) => setZiel(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") anlegen(); }}
            data-testid="floorplan-stromkreis-ziel"
            title={t("Where the cable goes, e.g. Steckdosen Küche")}
          />
          <button type="button" className="self-start px-2 py-0.5 rounded border border-emerald-400 text-emerald-700 hover:bg-emerald-500/10" onClick={anlegen} data-testid="floorplan-stromkreis-anlegen">
            {t("Create")}
          </button>
        </div>
      )}
    </div>
  );
}
