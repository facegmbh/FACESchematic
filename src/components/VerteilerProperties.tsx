import { useEffect, useMemo, useState } from "react";
import { useAlleVorlagen, useBibliothekStand, useBlattInfo, useVorlagen } from "./VerteilerRenderer";
import { getKnownLibraryTemplates } from "../templateApi";
import { useSchematicStore } from "../store";
import type {
  DeviceTemplate,
  VerteilerAbgang,
  VerteilerAufbau,
  VerteilerElement,
  VerteilerElementArt,
  VerteilerEinspeisung,
  VerteilerHinweisWerte,
  VerteilerPage,
  VerteilerPole,
  Verlegeart,
} from "../types";
import { VERLEGEARTEN } from "../types";
import {
  alleHinweise, HINWEIS_REGEL_LABELS, HINWEIS_REGELN, HINWEIS_STANDARD, hinweisAbgehakt, hinweisAbhaken, hinweisWerte, spannungsfaelle, strombelastbarkeit,
  type HinweisRegel,
} from "../verteiler/hinweise";
import { useHinweisKontext } from "../verteilerHinweisContext";
import { useT } from "../i18n";
import {
  artWechsel,
  aufSchiene,
  findElement,
  kanaeleUebernehmen,
  kennzeichen,
  nextId,
  phasen,
  phasenSummen,
  phasenZahl,
  pruefen,
  REG_ARTEN,
  VerteilerFehler,
} from "../verteiler/model";
import { klemmenAusText, klemmenText, neuerAbgang } from "../verteiler/formular";
import { stromkreisKey, verbraucherJeAbgang, verbraucherText, verbraucherVorschlag, verknuepfungsBefunde } from "../verteiler/verbraucher";
import { REVISIONEN_DECKBLATT } from "../verteiler/blaetter";
import { abgangLaengen, kabelMitBezug, meterText } from "../floorplanCables";
import { useKabelKontext } from "../floorplanCableContext";
import { nextRevisionIndex } from "../floorplan";
import { aufbauBerechnen, reiheEntfernen, STANDARD_AUFBAU, TE_MM, teAusTabelle } from "../verteiler/aufbau";
import { klemmenAusAbgaengen, type KlemmenErgebnis } from "../verteiler/klemmenAusAbgaengen";


interface Props {
  page: VerteilerPage;
  selected: string | null;
  onSelect: (id: string | null) => void;
  notizId?: string | null;
  onNotizClose?: () => void;
}

/** A text field that writes on Enter or when it loses focus — one undo step per change,
 *  not one per keystroke. */
function Feld({ value, onCommit, placeholder, className = "", type = "text", label }: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
  type?: "text" | "number";
  label: string;
}) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    if (v !== value) onCommit(v);
  };
  return (
    <input
      type={type}
      aria-label={label}
      title={label}
      className={`border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] min-w-0 ${className}`}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setV(value);
      }}
    />
  );
}

function Zeile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2 py-0.5">
      <span className="w-24 shrink-0 text-[var(--color-text-muted)]">{label}</span>
      <span className="flex flex-1 gap-1 min-w-0">{children}</span>
    </label>
  );
}

const sel = "border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)]";
const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));

const ARTEN: VerteilerElementArt[] = ["ls", "fi", "fils", "sicherung", "sls", "hauptschalter", "spd", "zaehler", "schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges"];
const POLE: VerteilerPole[] = ["1P", "1P+N", "2P", "3P", "3P+N", "4P"];

/** The kinds of element as the editor names them. */
export function artName(t: (k: string) => string, art: VerteilerElementArt): string {
  switch (art) {
    case "ls": return t("MCB");
    case "fi": return t("RCD");
    case "fils": return t("RCBO");
    case "sicherung": return t("Fuse");
    case "sls": return t("Selective main circuit breaker (SLS)");
    case "hauptschalter": return t("Main switch");
    case "spd": return t("Surge protection");
    case "zaehler": return t("Meter");
    case "schuetz": return t("Contactor");
    case "aktor": return t("Actuator (KNX, Shelly)");
    case "schalter": return t("Switch");
    case "stromstoss": return t("Impulse relay");
    case "zeitschalter": return t("Time switch");
    case "netzteil": return t("Power supply");
    case "sonstiges": return t("Other");
  }
}

export default function VerteilerProperties({ page, selected, onSelect, notizId, onNotizClose }: Props) {
  const t = useT();
  const update = useSchematicStore((s) => s.updateVerteilerElement);
  const addToast = useSchematicStore((s) => s.addToast);
  const e = selected ? findElement(page, selected) : undefined;

  const apply = (patch: Partial<Omit<VerteilerElement, "id" | "parentId">>) => {
    if (!e) return;
    try {
      update(page.id, e.id, patch);
    } catch (err) {
      if (err instanceof VerteilerFehler) addToast(err.message, "error");
      else throw err;
    }
  };

  return (
    <div className="w-[320px] shrink-0 overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs" data-testid="verteiler-properties">
      {notizId ? (
        <NotizForm page={page} id={notizId} onClose={onNotizClose} />
      ) : e ? (
        <>
          <ElementForm page={page} e={e} apply={apply} onSelect={onSelect} />
          <Darstellung page={page} e={e} />
        </>
      ) : (
        <SeitenForm page={page} onSelect={onSelect} />
      )}
      <p className="mt-4 text-[10px] text-[var(--color-text-muted)]">
        {t("Schaltzeichen: EN 60617 from the QElectroTech collection (CC-BY 3.0) and FACE's own drawings.")}
      </p>
    </div>
  );
}

function ElementForm({ page, e, apply, onSelect }: {
  page: VerteilerPage;
  e: VerteilerElement;
  apply: (patch: Partial<Omit<VerteilerElement, "id" | "parentId">>) => void;
  onSelect: (id: string | null) => void;
}) {
  const t = useT();
  const kz = useMemo(() => kennzeichen(page), [page]);
  const ph = useMemo(() => phasen(page), [page]);
  const k = e.kennwerte;
  const kw = (patch: Partial<VerteilerElement["kennwerte"]>) => apply({ kennwerte: { ...k, ...patch } });
  const parent = e.parentId === "einspeisung" ? null : findElement(page, e.parentId);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2 mb-1">
        <span className="font-mono font-semibold text-sm text-[var(--color-text-heading)]">{kz.get(e.id)}</span>
        <span className="text-[var(--color-text-muted)] truncate">
          {t("behind")} {parent ? <button type="button" className="underline" onClick={() => onSelect(parent.id)}>{kz.get(parent.id)}</button> : t("the supply")}
        </span>
      </div>
      <Zeile label={t("Kind")}>
        <select className={sel} value={e.art} onChange={(ev) => apply(artWechsel(e, ev.target.value as VerteilerElementArt))}>
          {ARTEN.map((a) => <option key={a} value={a}>{artName(t, a)}</option>)}
        </select>
        <select className={sel} value={e.pole} onChange={(ev) => apply({ pole: ev.target.value as VerteilerPole })} aria-label={t("Poles")}>
          {POLE.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </Zeile>
      <Zeile label={t("Kennzeichen")}>
        <Feld label={t("Kennzeichen")} value={e.kennzeichen ?? ""} placeholder={`${kz.get(e.id)} (${t("automatic")})`} onCommit={(v) => apply({ kennzeichen: v.trim() || undefined })} className="flex-1" />
      </Zeile>
      <Zeile label={t("Designation")}>
        <Feld label={t("Designation")} value={e.bezeichnung ?? ""} onCommit={(v) => apply({ bezeichnung: v })} className="flex-1" />
      </Zeile>
      {phasenZahl(e.pole) === 1 && (
        <Zeile label={t("Phase")}>
          <select className={sel} value={e.phase ?? ""} onChange={(ev) => apply({ phase: (ev.target.value || undefined) as VerteilerElement["phase"] })}>
            <option value="">{t("automatic")} ({ph.get(e.id)})</option>
            {(["L1", "L2", "L3"] as const).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Zeile>
      )}
      {(e.art === "ls" || e.art === "fils" || e.art === "sicherung" || e.art === "sls") && (
        <Zeile label={t("Rating")}>
          <select className={sel} value={k.charakteristik ?? ""} onChange={(ev) => kw({ charakteristik: (ev.target.value || undefined) as typeof k.charakteristik })} aria-label={t("Characteristic")}>
            <option value="">–</option>
            {(["B", "C", "D", "K", "Z", "E", "gL", "gG"] as const).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <Feld label={t("Rated current (A)")} type="number" value={k.nennstromA?.toString() ?? ""} onCommit={(v) => kw({ nennstromA: num(v) })} className="w-14" />
          <span className="self-center">A</span>
        </Zeile>
      )}
      {(e.art === "fi" || e.art === "fils") && (
        <Zeile label={t("RCD")}>
          {e.art === "fi" && <Feld label={t("Rated current (A)")} type="number" value={k.nennstromA?.toString() ?? ""} onCommit={(v) => kw({ nennstromA: num(v) })} className="w-12" />}
          <Feld label={t("Residual current (mA)")} type="number" value={k.differenzstromMa?.toString() ?? ""} onCommit={(v) => kw({ differenzstromMa: num(v) })} className="w-12" />
          <span className="self-center">mA</span>
          <select className={sel} value={k.fiTyp ?? ""} onChange={(ev) => kw({ fiTyp: (ev.target.value || undefined) as typeof k.fiTyp })} aria-label={t("RCD type")}>
            <option value="">{t("Type")}</option>
            {(["A", "F", "B", "B+", "AC"] as const).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Zeile>
      )}
      {!["ls", "fils", "fi", "sicherung", "sls"].includes(e.art) && (
        <Zeile label={t("Rated current")}>
          <Feld label={t("Rated current (A)")} type="number" value={k.nennstromA?.toString() ?? ""} onCommit={(v) => kw({ nennstromA: num(v) })} className="w-14" />
          <span className="self-center">A</span>
        </Zeile>
      )}
      <Zeile label={t("Remark")}>
        <Feld label={t("Remark")} value={k.text ?? ""} onCommit={(v) => kw({ text: v || undefined })} className="flex-1" />
      </Zeile>
      <BreiteTe e={e} apply={apply} />
      <HandPlatz page={page} e={e} />
      {e.art === "aktor" && (
        <Zeile label={t("System")}>
          <select className={sel} value={e.system ?? ""} onChange={(ev) => apply({ system: (ev.target.value || undefined) as VerteilerElement["system"] })}>
            <option value="">–</option>
            <option value="knx">KNX</option>
            <option value="shelly">Shelly</option>
            <option value="sonstiges">{t("other")}</option>
          </select>
        </Zeile>
      )}
      <Zeile label={t("Certainty")}>
        <select className={sel} value={e.stufe ?? "A"} onChange={(ev) => apply({ stufe: ev.target.value === "A" ? undefined : (ev.target.value as "P" | "?") })}>
          <option value="A">{t("read off / known")}</option>
          <option value="P">{t("[P] plausibly derived")}</option>
          <option value="?">{t("[?] open, to be checked")}</option>
        </select>
      </Zeile>

      {REG_ARTEN.has(e.art) && <GeraetAusBibliothek e={e} apply={apply} />}

      {e.art === "aktor" ? (
        <Kanaele page={page} e={e} apply={apply} />
      ) : (
        <Abgaenge page={page} e={e} abgaenge={e.abgaenge} onChange={(abgaenge) => apply({ abgaenge })} />
      )}
    </div>
  );
}

function Kanaele({ page, e, apply }: { page: VerteilerPage; e: VerteilerElement; apply: (patch: Partial<VerteilerElement>) => void }) {
  const t = useT();
  const kanaele = e.kanaele ?? [];
  const setKanaele = (next: NonNullable<VerteilerElement["kanaele"]>) => apply({ kanaele: next });
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2 font-semibold text-[var(--color-text-heading)]">
        {t("Channels")}
        <button
          type="button"
          className="ml-auto px-1.5 rounded border border-[var(--color-border)]"
          onClick={() => setKanaele([...kanaele, { nr: String(kanaele.length + 1), abgaenge: [] }])}
        >
          {t("+ Channel")}
        </button>
      </div>
      {kanaele.map((k, i) => (
        <div key={i} className="mt-1 pl-2 border-l-2 border-amber-500/40">
          <Zeile label={t("Channel")}>
            <Feld label={t("Channel")} value={k.nr} onCommit={(v) => setKanaele(kanaele.map((x, j) => (j === i ? { ...x, nr: v } : x)))} className="w-12" />
            <Feld label={t("Designation")} value={k.bezeichnung ?? ""} onCommit={(v) => setKanaele(kanaele.map((x, j) => (j === i ? { ...x, bezeichnung: v || undefined } : x)))} className="flex-1" />
            <button type="button" className="text-red-700 px-1" aria-label={t("Remove channel")} onClick={() => setKanaele(kanaele.filter((_, j) => j !== i))}>×</button>
          </Zeile>
          <Abgaenge page={page} e={e} abgaenge={k.abgaenge} onChange={(abgaenge) => setKanaele(kanaele.map((x, j) => (j === i ? { ...x, abgaenge } : x)))} />
        </div>
      ))}
    </div>
  );
}

function Abgaenge({ page, e, abgaenge, onChange }: {
  page: VerteilerPage;
  e: VerteilerElement;
  abgaenge: VerteilerAbgang[];
  onChange: (next: VerteilerAbgang[]) => void;
}) {
  const t = useT();
  const drei = phasenZahl(e.pole) === 3;
  const set = (i: number, patch: Partial<VerteilerAbgang>) => onChange(abgaenge.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const vorlagen = useAlleVorlagen();
  const klemmen = useMemo(() => klemmenAusAbgaengen(page, vorlagen, { reserveProzent: page.aufbau?.reserveProzent }), [page, vorlagen]);
  // What hangs on each cable on the floor plans — derived, never kept here.
  const pages = useSchematicStore((s) => s.pages);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const setStromkreisFokus = useSchematicStore((s) => s.setStromkreisFokus);
  const verbraucher = useMemo(() => verbraucherJeAbgang(pages), [pages]);
  const kabelCtx = useKabelKontext();
  const gemessen = useMemo(() => abgangLaengen(page, kabelCtx), [page, kabelCtx]);
  const setKabelFokus = useSchematicStore((s) => s.setKabelFokus);
  const hinweisCtx = useHinweisKontext(page);
  const faelle = useMemo(() => spannungsfaelle(page, hinweisCtx), [page, hinweisCtx]);
  const werte = hinweisWerte(page);
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2 font-semibold text-[var(--color-text-heading)]">
        {t("Outgoing cables")}
        <button
          type="button"
          className="ml-auto px-1.5 rounded border border-[var(--color-border)]"
          onClick={() => onChange([...abgaenge, neuerAbgang(page, e) as VerteilerAbgang])}
        >
          {t("+ Cable")}
        </button>
      </div>
      {abgaenge.map((a, i) => {
        const hatN = a.klemmen.some((k) => k.leiter === "N");
        const hatPE = a.klemmen.some((k) => k.leiter === "PE");
        const dran = verbraucher.get(stromkreisKey({ pageId: page.id, abgangId: a.id })) ?? [];
        const lang = gemessen.get(a.id);
        const fall = faelle.get(a.id);
        const art = a.leitung?.verlegeart ?? werte.verlegeart;
        const iz = a.leitung?.querschnittMm2 ? strombelastbarkeit(art, a.leitung.querschnittMm2, phasenZahl(e.pole) === 3 ? 3 : 2) : undefined;
        return (
          <div key={a.id || i} className="mt-1 p-1.5 rounded bg-[var(--color-bg)] border border-[var(--color-border)]">
            <Zeile label={t("Goes to")}>
              <Feld label={t("Goes to")} value={a.ziel} placeholder={dran.length ? verbraucherVorschlag(dran) : undefined} onCommit={(v) => set(i, { ziel: v })} className="flex-1" />
              {!a.ziel && dran.length > 0 && (
                <button type="button" className="px-1 rounded border border-[var(--color-border)]" onClick={() => set(i, { ziel: verbraucherVorschlag(dran) })} title={t("Take the name from what hangs on it on the floor plan")}>↵</button>
              )}
              <button type="button" className="text-red-700 px-1" aria-label={t("Remove cable")} onClick={() => onChange(abgaenge.filter((_, j) => j !== i))}>×</button>
            </Zeile>
            <Zeile label={t("Terminals")}>
              <Feld label={t("Terminal strip")} value={a.klemmleiste ?? ""} placeholder="-X1" onCommit={(v) => set(i, { klemmleiste: v.trim() || undefined })} className="w-12" />
              <Feld
                label={t("Terminal numbers, e.g. 6, 8, 11")}
                value={klemmenText(a)}
                placeholder="6, 8, 11"
                onCommit={(v) => set(i, { klemmen: klemmenAusText(v, drei, { n: hatN, pe: hatPE }) })}
                className="flex-1"
              />
            </Zeile>
            <Zeile label={t("Wiring")}>
              <Feld label={t("Cable type")} value={a.leitung?.typ ?? ""} placeholder="NYM-J" onCommit={(v) => set(i, { leitung: { ...a.leitung, typ: v || undefined } })} className="w-16" />
              <Feld label={t("Cores")} type="number" value={a.leitung?.adern?.toString() ?? ""} onCommit={(v) => set(i, { leitung: { ...a.leitung, adern: num(v) } })} className="w-10" />
              <span className="self-center">×</span>
              <Feld label={t("Cross-section (mm²)")} value={a.leitung?.querschnittMm2?.toString().replace(".", ",") ?? ""} onCommit={(v) => set(i, { leitung: { ...a.leitung, querschnittMm2: num(v) } })} className="w-12" />
              <span className="self-center">mm²</span>
            </Zeile>
            <Zeile label={t("Length")}>
              <Feld
                label={t("Cable length in metres. Empty takes the length of the cables drawn on the floor plans.")}
                value={a.leitung?.laengeM?.toString().replace(".", ",") ?? ""}
                placeholder={lang ? lang.summeM.toFixed(1).replace(".", ",") : undefined}
                onCommit={(v) => set(i, { leitung: { ...a.leitung, laengeM: num(v) } })}
                className="w-12"
              />
              <span className="self-center">m</span>
              {lang && (
                <button
                  type="button"
                  className="flex-1 min-w-0 text-left truncate underline decoration-dotted hover:text-emerald-700"
                  data-testid="abgang-grundriss-laenge"
                  title={t("Measured on the floor plan: {n} cables, longest way {weg}. Click to show them there.", { n: lang.kabel, weg: meterText(lang.laengsterWegM) })}
                  onClick={() => {
                    const ort = kabelMitBezug(pages, { art: "abgang", pageId: page.id, abgangId: a.id })[0];
                    if (!ort) return;
                    setKabelFokus({ pageId: ort.page.id, ids: ort.ids });
                    setActivePage(ort.page.id);
                  }}
                >
                  {t("Floor plan: {m}", { m: meterText(lang.summeM) })}{lang.ohneHoehe ? " ⚠" : ""}
                </button>
              )}
              {lang && a.leitung?.laengeM !== undefined && (
                <button type="button" className="px-1 rounded border border-[var(--color-border)]" data-testid="abgang-laenge-uebernehmen" onClick={() => set(i, { leitung: { ...a.leitung, laengeM: undefined } })} title={t("Drop the length typed by hand and take the one from the floor plan")}>
                  {t("take over")}
                </button>
              )}
            </Zeile>
            <Zeile label={t("Load")}>
              <select
                className={sel}
                aria-label={t("Laying method")}
                title={`${t(VERLEGEART_LABELS[art])}${iz !== undefined ? ` · Iz ${iz.toString().replace(".", ",")} A` : ""}`}
                data-testid="abgang-verlegeart"
                value={a.leitung?.verlegeart ?? ""}
                onChange={(ev) => set(i, { leitung: { ...a.leitung, verlegeart: (ev.target.value || undefined) as Verlegeart | undefined } })}
              >
                <option value="">{`(${werte.verlegeart})`}</option>
                {VERLEGEARTEN.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
              <Feld
                label={t("Load current in A for the voltage drop. Empty takes the breaker's rated current, or the devices of the schematic that hang on it.")}
                value={a.betriebsstromA?.toString().replace(".", ",") ?? ""}
                placeholder={fall && fall.quelle !== "hand" ? fall.stromA.toFixed(1).replace(".", ",") : undefined}
                onCommit={(v) => set(i, { betriebsstromA: num(v) || undefined })}
                className="w-12"
              />
              <span className="self-center">A</span>
              {fall && (
                <span
                  className={`self-center ml-auto ${fall.prozent > werte.spannungsfallProzent ? "text-amber-700" : "text-[var(--color-text-muted)]"}`}
                  data-testid="abgang-spannungsfall"
                  title={t("Voltage drop over {m} m at {a} A", { m: fall.laengeM.toFixed(1).replace(".", ","), a: fall.stromA.toFixed(1).replace(".", ",") })}
                >
                  ΔU {fall.prozent.toFixed(2).replace(".", ",")} %
                </span>
              )}
            </Zeile>
            {dran.length > 0 && (
              <Zeile label={t("Consumers")}>
                <button
                  type="button"
                  className="flex-1 min-w-0 text-left truncate underline decoration-dotted hover:text-emerald-700"
                  data-testid="abgang-verbraucher"
                  title={t("Show in the floor plan")}
                  onClick={() => {
                    setStromkreisFokus({ pageId: page.id, abgangId: a.id });
                    setActivePage(dran[0].plan.id);
                  }}
                >
                  {verbraucherText(dran)}
                </button>
              </Zeile>
            )}
            {a.klemmleiste && <KlemmenWahl a={a} vorlagen={vorlagen} klemmen={klemmen} onChange={(klemmenWahl) => set(i, { klemmenWahl })} />}
          </div>
        );
      })}
    </div>
  );
}

/** English keys for the i18n dictionary; the letters are those of DIN VDE 0298-4. */
const VERLEGEART_LABELS: Record<Verlegeart, string> = {
  A1: "A1 – cores in conduit in an insulated wall",
  A2: "A2 – cable in conduit in an insulated wall",
  B1: "B1 – cores in conduit or trunking",
  B2: "B2 – cable in conduit or trunking",
  C: "C – cable in or on the wall",
  E: "E – in free air, on a cable tray",
};

/** Planning hints of the board: open ones, those ticked off, and the limits behind them. */
function Hinweise({ page, onSelect }: { page: VerteilerPage; onSelect: (id: string | null) => void }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const ctx = useHinweisKontext(page);
  const alle = useMemo(() => alleHinweise(page, ctx), [page, ctx]);
  const kz = useMemo(() => kennzeichen(page), [page]);
  const w = hinweisWerte(page);
  const offen = alle.filter((b) => !hinweisAbgehakt(page, b));
  const setWerte = (patch: Partial<VerteilerHinweisWerte>) => {
    const next = { ...page.hinweisWerte, ...patch };
    for (const k of Object.keys(next) as (keyof VerteilerHinweisWerte)[]) if (next[k] === undefined || (k === "aus" && next.aus?.length === 0)) delete next[k];
    updatePage(page.id, { hinweisWerte: Object.keys(next).length ? next : undefined });
  };
  const regelAn = (r: HinweisRegel, an: boolean) => setWerte({ aus: an ? w.aus.filter((x) => x !== r) : [...w.aus, r] });
  return (
    <details className="mt-3" open={offen.length > 0} data-testid="verteiler-hinweise">
      <summary
        className="font-semibold text-sm text-[var(--color-text-heading)] cursor-pointer"
        title={t("Hints help while planning. They are no proof after DIN VDE 0100 and never block an export.")}
      >
        {t("Hints ({n})", { n: offen.length })}
      </summary>
      {HINWEIS_REGELN.filter((r) => alle.some((b) => b.regel === r)).map((r) => (
        <div key={r} className="mt-1.5">
          <div className="text-[var(--color-text-muted)]">{t(HINWEIS_REGEL_LABELS[r])}</div>
          <ul>
            {/* Open ones first, those ticked off after them. */}
            {[...alle.filter((b) => b.regel === r && !hinweisAbgehakt(page, b)), ...alle.filter((b) => b.regel === r && hinweisAbgehakt(page, b))].map((b, i) => {
              const ab = hinweisAbgehakt(page, b);
              return (
                <li key={i} className={`flex items-center gap-1.5 ${ab ? "text-[var(--color-text-muted)] line-through" : ""}`} data-testid="verteiler-hinweis" data-regel={b.regel} data-abgehakt={ab ? "1" : "0"}>
                  <input
                    type="checkbox"
                    checked={ab}
                    aria-label={t("Checked, meant this way")}
                    title={t("Checked, meant this way")}
                    onChange={(e) => updatePage(page.id, { hinweiseAus: hinweisAbhaken(page, b, e.target.checked) })}
                  />
                  <button type="button" className="flex-1 min-w-0 flex gap-1.5 text-left hover:underline" title={b.detail} disabled={!b.elementId} onClick={() => b.elementId && onSelect(b.elementId)}>
                    {b.elementId && <span className="shrink-0 font-mono text-[var(--color-text-muted)]">{kz.get(b.elementId) ?? ""}</span>}
                    <span className="truncate">{b.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <details className="mt-1.5" data-testid="verteiler-hinweis-werte">
        <summary className="cursor-pointer text-[var(--color-text-muted)]">{t("Limits and rules")}</summary>
        <Zeile label={t("Voltage drop")}>
          <Feld label={t("Largest voltage drop in percent (DIN 18015-1: 3 %)")} value={page.hinweisWerte?.spannungsfallProzent?.toString().replace(".", ",") ?? ""} placeholder={String(HINWEIS_STANDARD.spannungsfallProzent)} onCommit={(v) => setWerte({ spannungsfallProzent: num(v) || undefined })} className="w-12" />
          <span className="self-center">%</span>
        </Zeile>
        <Zeile label={t("Circuits per RCD")}>
          <Feld label={t("Circuits per RCD")} type="number" value={page.hinweisWerte?.lsJeFi?.toString() ?? ""} placeholder={String(HINWEIS_STANDARD.lsJeFi)} onCommit={(v) => setWerte({ lsJeFi: num(v) || undefined })} className="w-12" />
        </Zeile>
        <Zeile label={t("Laying method")}>
          <select
            className={`${sel} flex-1 min-w-0`}
            data-testid="verteiler-verlegeart"
            aria-label={t("Laying method")}
            title={t("Reference method of DIN VDE 0298-4 for the ampacity; a cable can have its own.")}
            value={w.verlegeart}
            onChange={(e) => setWerte({ verlegeart: e.target.value === HINWEIS_STANDARD.verlegeart ? undefined : (e.target.value as Verlegeart) })}
          >
            {VERLEGEARTEN.map((v) => <option key={v} value={v}>{t(VERLEGEART_LABELS[v])}</option>)}
          </select>
        </Zeile>
        <div className="flex flex-col mt-1">
          {HINWEIS_REGELN.map((r) => (
            <label key={r} className="flex items-center gap-1.5">
              <input type="checkbox" checked={!w.aus.includes(r)} onChange={(e) => regelAn(r, e.target.checked)} data-testid={`verteiler-regel-${r}`} />
              {t(HINWEIS_REGEL_LABELS[r])}
            </label>
          ))}
        </div>
      </details>
    </details>
  );
}

function SeitenForm({ page, onSelect }: { page: VerteilerPage; onSelect: (id: string | null) => void }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const festschreiben = useSchematicStore((s) => s.festschreibenVerteilerKennzeichen);
  const set = (patch: Parameters<typeof updatePage>[1]) => updatePage(page.id, patch);
  const ein = page.einspeisung;
  const setEin = (patch: Partial<VerteilerEinspeisung>) => set({ einspeisung: { ...ein, ...patch } });
  const befunde = useMemo(() => pruefen(page), [page]);
  const pages = useSchematicStore((s) => s.pages);
  const offen = useMemo(() => verknuepfungsBefunde(page, pages), [page, pages]);
  const summen = useMemo(() => phasenSummen(page), [page]);
  const kz = useMemo(() => kennzeichen(page), [page]);
  const info = useBlattInfo();
  const auto = (v: string | undefined) => (v ? `${v} (${t("automatic")})` : undefined);

  return (
    <div className="flex flex-col gap-1">
      <div className="font-semibold text-sm text-[var(--color-text-heading)]">{t("Supply")}</div>
      <Zeile label={t("Earthing system")}>
        <select className={sel} value={ein.netzform} onChange={(e) => setEin({ netzform: e.target.value as VerteilerEinspeisung["netzform"] })}>
          {(["TN-S", "TN-C-S", "TN-C", "TT"] as const).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select className={sel} value={ein.leiter} onChange={(e) => setEin({ leiter: e.target.value as VerteilerEinspeisung["leiter"] })} aria-label={t("Conductors")}>
          <option value="L1L2L3NPE">L1 L2 L3 N PE</option>
          <option value="L1L2L3PEN">L1 L2 L3 PEN</option>
          <option value="L1NPE">L1 N PE</option>
        </select>
      </Zeile>
      <Zeile label={t("Supply cable")}>
        <Feld label={t("Cable type")} value={ein.zuleitung?.typ ?? ""} placeholder="NYM-J" onCommit={(v) => setEin({ zuleitung: { ...ein.zuleitung, typ: v || undefined } })} className="w-16" />
        <Feld label={t("Cores")} type="number" value={ein.zuleitung?.adern?.toString() ?? ""} onCommit={(v) => setEin({ zuleitung: { ...ein.zuleitung, adern: num(v) } })} className="w-10" />
        <span className="self-center">×</span>
        <Feld label={t("Cross-section (mm²)")} value={ein.zuleitung?.querschnittMm2?.toString().replace(".", ",") ?? ""} onCommit={(v) => setEin({ zuleitung: { ...ein.zuleitung, querschnittMm2: num(v) } })} className="w-12" />
      </Zeile>
      <Zeile label={t("Upstream fuse")}>
        <Feld label={t("Upstream fuse")} value={ein.vorsicherung ?? ""} placeholder="3×35 A gL in HV" onCommit={(v) => setEin({ vorsicherung: v || undefined })} className="flex-1" />
      </Zeile>

      <div className="font-semibold text-sm text-[var(--color-text-heading)] mt-3">{t("Title block")}</div>
      <Zeile label={t("Title")}><Feld label={t("Title")} value={page.titel} onCommit={(v) => set({ titel: v })} className="flex-1" /></Zeile>
      <Zeile label={t("Drawing no.")}><Feld label={t("Drawing no.")} value={page.zeichnungsnummer ?? ""} onCommit={(v) => set({ zeichnungsnummer: v || undefined })} className="flex-1" /></Zeile>
      <Zeile label={t("Drawn by")}><Feld label={t("Drawn by")} value={page.erstelltVon ?? ""} placeholder={auto(info.erstelltVon)} onCommit={(v) => set({ erstelltVon: v || undefined })} className="flex-1" /></Zeile>
      <Zeile label={t("Approved by")}><Feld label={t("Approved by")} value={page.genehmigtVon ?? ""} placeholder={auto(info.genehmigtVon)} onCommit={(v) => set({ genehmigtVon: v || undefined })} className="flex-1" /></Zeile>
      <Zeile label={t("Last change")}><Feld label={t("Last change")} value={page.letzteAenderung ?? ""} placeholder={t("day of export")} onCommit={(v) => set({ letzteAenderung: v || undefined })} className="flex-1" /></Zeile>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-[var(--color-text-muted)] mt-0.5" data-testid="schriftfeld-auto">
        <dt>{t("Company")}</dt><dd className="truncate" title={info.firma}>{info.firma?.split("\n")[0] || "–"}</dd>
        <dt>{t("Project")}</dt><dd className="truncate">{info.projekt || "–"}</dd>
        <dt>{t("Address")}</dt><dd className="truncate">{info.adresse?.split("\n")[0] || "–"}</dd>
      </dl>
      <p className="text-[10px] text-[var(--color-text-muted)]">
        {t("Filled in by itself: company and logo from the company profile, project from Odoo or the project title block, drawn by from who is signed in. A value typed here wins.")}
      </p>
      <Revisionen page={page} kuerzel={kuerzel(page.erstelltVon || info.erstelltVon)} />

      <KnxLinien page={page} />

      <div className="font-semibold text-sm text-[var(--color-text-heading)] mt-3">{t("Load per phase")}</div>
      <div className="flex gap-3">
        {(["L1", "L2", "L3"] as const).map((p) => <span key={p}>{p}: {summen[p]} A</span>)}
      </div>

      <div className="font-semibold text-sm text-[var(--color-text-heading)] mt-3">{t("Kennzeichen")}</div>
      <p className="text-[var(--color-text-muted)]">
        {t("Kennzeichen count in panel order. Once the panel is labelled, write them in so a new circuit renumbers nothing.")}
      </p>
      <button
        type="button"
        className="self-start px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500"
        disabled={page.elemente.every((e) => e.kennzeichen)}
        onClick={() => festschreiben(page.id)}
      >
        {t("Write in Kennzeichen")}
      </button>

      <AufbauForm page={page} />

      <div className="font-semibold text-sm text-[var(--color-text-heading)] mt-3">{t("Checks")}</div>
      {befunde.length === 0 ? (
        <p className="text-emerald-700">{t("Nothing found.")}</p>
      ) : (
        <ul className="list-disc pl-4 text-red-700">
          {befunde.map((b, i) => <li key={i}>{b.elementId ? `${kz.get(b.elementId) ?? ""}: ` : ""}{b.text}</li>)}
        </ul>
      )}
      {offen.length > 0 && (
        <ul className="list-disc pl-4 text-amber-700" data-testid="verknuepfung-befunde" title={t("Other cables of this board have symbols on a floor plan; these have none.")}>
          {offen.map((b, i) => <li key={i}>{b.elementId ? `${kz.get(b.elementId) ?? ""}: ` : ""}{b.text}</li>)}
        </ul>
      )}
      <Hinweise page={page} onSelect={onSelect} />
    </div>
  );
}

/** A device moved by hand in the Aufbauplan: where, and back to automatic. */
function HandPlatz({ page, e }: { page: VerteilerPage; e: VerteilerElement }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const p = page.aufbau?.platz[e.id];
  if (!p || !page.aufbau) return null;
  const a = page.aufbau;
  const kz = kennzeichen(page);
  return (
    <Zeile label={t("Place")}>
      <span className="self-center" data-testid="hand-platz">
        {t("Rail {n} by hand", { n: p.reihe + 1 })}
        {p.vor ? ` · ${t("before {kz}", { kz: kz.get(p.vor) ?? p.vor })}` : ""}
      </span>
      <button
        type="button"
        className="px-1.5 rounded border border-[var(--color-border)] hover:border-amber-500"
        aria-label={t("Back to the automatic place")}
        title={t("Back to the automatic place")}
        onClick={() => {
          const { [e.id]: _, ...platz } = a.platz;
          updatePage(page.id, { aufbau: { ...a, platz } });
        }}
      >
        {t("automatic")}
      </button>
    </Zeile>
  );
}

/** The terminals of one cable: the rule's proposal, or chosen by hand from the library. */
function KlemmenWahl({ a, vorlagen, klemmen, onChange }: {
  a: VerteilerAbgang;
  vorlagen: DeviceTemplate[];
  klemmen: KlemmenErgebnis;
  onChange: (wahl: string[] | undefined) => void;
}) {
  const t = useT();
  const auswahl = useMemo(
    () =>
      vorlagen
        .filter((v) => v.id && (v.klemme?.art === "klemme" || v.klemme?.art === "einspeisung"))
        .sort((x, y) => (x.modelNumber ?? x.label).localeCompare(y.modelNumber ?? y.label, "de", { numeric: true })),
    [vorlagen],
  );
  const plaetze = klemmen.leisten.flatMap((l) => l.plaetze).filter((p) => p.belegung.some((b) => b.abgangId === a.id));
  const befunde = klemmen.befunde.filter((b) => b.abgangId === a.id);
  const wahl = a.klemmenWahl;
  const name = (id: string) => auswahl.find((v) => v.id === id)?.modelNumber ?? id;
  return (
    <div className="mt-0.5" data-testid="klemmen-wahl">
      <Zeile label={t("Terminal blocks")}>
        {!wahl ? (
          <>
            <span className="self-center flex-1 text-[var(--color-text-muted)]">
              {plaetze.length ? plaetze.map((p) => p.typ).join(" + ") : "–"}
            </span>
            <button
              type="button"
              className="px-1.5 rounded border border-[var(--color-border)] hover:border-amber-500"
              disabled={!auswahl.length}
              aria-label={t("by hand")}
              onClick={() => {
                const ids = plaetze.map((p) => p.vorlageId).filter((id): id is string => !!id);
                onChange(ids.length ? ids : [auswahl[0].id!]);
              }}
            >
              {t("by hand")}
            </button>
          </>
        ) : (
          <span className="flex flex-col gap-0.5 flex-1 min-w-0">
            {wahl.map((id, j) => (
              <span key={j} className="flex gap-1">
                <select
                  className={`${sel} flex-1 min-w-0`}
                  value={id}
                  aria-label={t("Terminal block {n}", { n: j + 1 })}
                  onChange={(ev) => onChange(wahl.map((x, k) => (k === j ? ev.target.value : x)))}
                >
                  {!auswahl.some((v) => v.id === id) && <option value={id}>{name(id)} (?)</option>}
                  {auswahl.map((v) => <option key={v.id} value={v.id}>{v.modelNumber ?? v.label}</option>)}
                </select>
                <button type="button" className="px-1 text-red-700" aria-label={t("Remove terminal block {n}", { n: j + 1 })} onClick={() => onChange(wahl.length > 1 ? wahl.filter((_, k) => k !== j) : undefined)}>×</button>
              </span>
            ))}
            <span className="flex gap-1">
              <button type="button" className="px-1.5 rounded border border-[var(--color-border)]" aria-label={t("+ Terminal block")} onClick={() => onChange([...wahl, wahl[wahl.length - 1]])}>{t("+ Terminal block")}</button>
              <button type="button" className="px-1.5 rounded border border-[var(--color-border)]" aria-label={t("Rule")} onClick={() => onChange(undefined)}>{t("Rule")}</button>
            </span>
          </span>
        )}
      </Zeile>
      {befunde.length > 0 && <ul className="pl-24 text-red-700">{befunde.map((b, k) => <li key={k}>{b.text}</li>)}</ul>}
    </div>
  );
}

/** The width on the rail in TE: set here, else the template's, else the TE table. 0 = not on the rail. */
function BreiteTe({ e, apply }: { e: VerteilerElement; apply: (patch: Partial<Omit<VerteilerElement, "id" | "parentId">>) => void }) {
  const t = useT();
  const vorlage = useVorlagen();
  const auto = (e.templateId ? vorlage(e.templateId)?.verteiler?.teBreite : undefined) ?? teAusTabelle(e);
  return (
    <Zeile label={t("Width")}>
      <Feld
        label={t("Width on the rail (TE)")}
        type="number"
        value={e.teBreite?.toString() ?? ""}
        placeholder={auto !== undefined ? `${auto} (${t("automatic")})` : t("unknown")}
        onCommit={(v) => {
          const n = num(v);
          apply({ teBreite: n === undefined || !Number.isFinite(n) ? undefined : Math.min(48, Math.max(0, n)) });
        }}
        className="w-20"
      />
      <span className="self-center">TE</span>
      {e.teBreite === 0 && <span className="self-center text-[var(--color-text-muted)]">{t("not on the rail")}</span>}
    </Zeile>
  );
}

/** Enclosure and rails for the Aufbauplan (Task 69): rails with their kind and length, the
 *  reserve, and per rail what is taken and free. */
function AufbauForm({ page }: { page: VerteilerPage }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const vorlagen = useAlleVorlagen();
  const ergebnis = useMemo(() => aufbauBerechnen(page, vorlagen), [page, vorlagen]);
  const a = page.aufbau;
  const set = (aufbau: VerteilerAufbau) => updatePage(page.id, { aufbau });
  const zahl = (v: string, min: number, max: number) => {
    const n = num(v);
    return n === undefined || !Number.isFinite(n) ? undefined : Math.min(max, Math.max(min, Math.round(n)));
  };
  const mm = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");

  return (
    <div className="flex flex-col gap-1" data-testid="verteiler-aufbau">
      <div className="font-semibold text-sm text-[var(--color-text-heading)] mt-3">{t("Enclosure and rails")}</div>
      {!a ? (
        <>
          <p className="text-[var(--color-text-muted)]">{t("Not set up yet: the Aufbauplan proposes 3 device rails and 1 terminal rail of 12 TE.")}</p>
          <button
            type="button"
            className="self-start px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500"
            onClick={() => set(structuredClone(STANDARD_AUFBAU))}
          >
            {t("Set up enclosure")}
          </button>
        </>
      ) : (
        <>
          <Zeile label={t("Enclosure")}>
            <Feld label={t("Enclosure")} value={a.gehaeuse ?? ""} placeholder="Hager Volta VA48N" onCommit={(v) => set({ ...a, gehaeuse: v.trim() || undefined })} className="flex-1" />
          </Zeile>
          <Zeile label={t("Reserve")}>
            <Feld label={t("Reserve (%)")} type="number" value={String(a.reserveProzent)} onCommit={(v) => set({ ...a, reserveProzent: zahl(v, 0, 100) ?? a.reserveProzent })} className="w-14" />
            <span className="self-center">%</span>
          </Zeile>
          <ol className="flex flex-col gap-1 mt-1">
            {a.reihen.map((r, i) => {
              const e = ergebnis.reihen[i];
              return (
                <li key={i} className="flex flex-col" data-testid={`aufbau-reihe-${i + 1}`}>
                  <span className="flex items-center gap-1">
                    <span className="w-4 text-right text-[var(--color-text-muted)]">{i + 1}</span>
                    <select
                      className={sel}
                      value={r.art}
                      aria-label={t("Rail {n} holds", { n: i + 1 })}
                      onChange={(ev) => set({ ...a, reihen: a.reihen.map((x, j) => (j === i ? { ...x, art: ev.target.value as typeof r.art } : x)) })}
                    >
                      <option value="geraete">{t("Devices")}</option>
                      <option value="klemmen">{t("Terminals")}</option>
                    </select>
                    <Feld
                      label={t("Rail {n} length (TE)", { n: i + 1 })}
                      type="number"
                      value={String(r.teLaenge)}
                      onCommit={(v) => set({ ...a, reihen: a.reihen.map((x, j) => (j === i ? { ...x, teLaenge: zahl(v, 1, 96) ?? x.teLaenge } : x)) })}
                      className="w-12"
                    />
                    <span>TE</span>
                    <Feld
                      label={t("Rail {n} name", { n: i + 1 })}
                      value={r.name ?? ""}
                      onCommit={(v) => set({ ...a, reihen: a.reihen.map((x, j) => (j === i ? { ...x, name: v.trim() || undefined } : x)) })}
                      className="flex-1 w-0"
                    />
                    <button type="button" className="px-1 text-[var(--color-text-muted)] hover:text-red-600" aria-label={t("Remove rail {n}", { n: i + 1 })} onClick={() => set(reiheEntfernen(a, i))}>
                      ×
                    </button>
                  </span>
                  {e && (
                    <span className={`pl-5 ${e.freiMm < 0 ? "text-red-700" : "text-[var(--color-text-muted)]"}`}>
                      {r.art === "geraete"
                        ? t("{belegt} of {te} TE taken, {frei} TE ({mm} mm) free", { belegt: mm(e.belegtMm / TE_MM), te: e.te, frei: mm(e.freiMm / TE_MM), mm: mm(e.freiMm) })
                        : t("{belegt} of {laenge} mm taken, {frei} mm free", { belegt: mm(e.belegtMm), laenge: mm(e.laengeMm), frei: mm(e.freiMm) })}
                      {e.unbekannt > 0 && ` · ${t("{n} without width", { n: e.unbekannt })}`}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            className="self-start px-2 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500"
            onClick={() => set({ ...a, reihen: [...a.reihen, { teLaenge: a.reihen.at(-1)?.teLaenge ?? 12, art: "geraete" }] })}
          >
            {t("+ Rail")}
          </button>
        </>
      )}
      {a && ergebnis.befunde.length > 0 && (
        <ul className="list-disc pl-4 text-red-700 mt-1" data-testid="aufbau-befunde">
          {ergebnis.befunde.map((b, i) => <li key={i}>{b.text}</li>)}
        </ul>
      )}
    </div>
  );
}

/** KNX lines with their system devices (power supply, IP router, line coupler). Actuators
 *  are elements in the tree, behind the circuit breaker that feeds them. */
function KnxLinien({ page }: { page: VerteilerPage }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const linien = page.knxLinien;
  const set = (next: VerteilerPage["knxLinien"]) => updatePage(page.id, { knxLinien: next });
  const id = (prefix: string) => nextId(page, prefix);
  type Geraet = VerteilerPage["knxLinien"][number]["geraete"][number];
  const setGeraet = (li: number, gi: number, patch: Partial<Geraet>) =>
    set(linien.map((l, i) => (i === li ? { ...l, geraete: l.geraete.map((g, j) => (j === gi ? { ...g, ...patch } : g)) } : l)));
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 font-semibold text-sm text-[var(--color-text-heading)]">
        {t("KNX lines")}
        <button
          type="button"
          className="ml-auto px-1.5 rounded border border-[var(--color-border)] text-xs font-normal"
          onClick={() => {
            const lid = id("knx");
            set([...linien, { id: lid, adresse: `1.${linien.length + 1}`, geraete: [
              { id: `${lid}-g-1`, art: "netzteil" },
              { id: `${lid}-g-2`, art: "ip-router" },
            ] }]);
          }}
        >
          {t("+ KNX line")}
        </button>
      </div>
      {linien.map((l, li) => (
        <div key={l.id} className="mt-1 p-1.5 rounded bg-[var(--color-bg)] border border-[var(--color-border)]">
          <Zeile label={t("Line")}>
            <Feld label={t("Line")} value={l.adresse} onCommit={(v) => set(linien.map((x, i) => (i === li ? { ...x, adresse: v } : x)))} className="w-16" />
            <button type="button" className="ml-auto text-red-700 px-1" aria-label={t("Remove KNX line")} onClick={() => set(linien.filter((_, i) => i !== li))}>×</button>
          </Zeile>
          {l.geraete.map((g, gi) => (
            <div key={g.id} className="flex gap-1 py-0.5">
              <select className={sel} value={g.art} onChange={(e) => setGeraet(li, gi, { art: e.target.value as Geraet["art"] })} aria-label={t("Device")}>
                <option value="netzteil">{t("Power supply")}</option>
                <option value="ip-router">{t("IP router")}</option>
                <option value="linienkoppler">{t("Line coupler")}</option>
                <option value="sonstiges">{t("Other")}</option>
              </select>
              <Feld label={t("Kennzeichen")} value={g.kennzeichen ?? ""} placeholder="-T1" onCommit={(v) => setGeraet(li, gi, { kennzeichen: v || undefined })} className="w-12" />
              <Feld label={t("Physical address")} value={g.pa ?? ""} placeholder="1.1.0" onCommit={(v) => setGeraet(li, gi, { pa: v || undefined })} className="w-14" />
              <button type="button" className="text-red-700 px-1" aria-label={t("Remove device")} onClick={() => set(linien.map((x, i) => (i === li ? { ...x, geraete: x.geraete.filter((_, j) => j !== gi) } : x)))}>×</button>
            </div>
          ))}
          <button
            type="button"
            className="mt-0.5 px-1.5 rounded border border-[var(--color-border)]"
            onClick={() => set(linien.map((x, i) => (i === li ? { ...x, geraete: [...x.geraete, { id: id(`${l.id}-g`), art: "sonstiges" as const }] } : x)))}
          >
            {t("+ Device")}
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * A DIN-rail device from the library — KNX actuator, power supply, Shelly — drawn with its
 * real terminals once its template carries a terminal layout (Geräte-Editor → Verteiler).
 * Choosing one takes over its channels; cables already entered stay with the channel of the
 * same name.
 */
function GeraetAusBibliothek({ e, apply }: { e: VerteilerElement; apply: (patch: Partial<Omit<VerteilerElement, "id" | "parentId">>) => void }) {
  const t = useT();
  const custom = useSchematicStore((s) => s.customTemplates);
  const addToast = useSchematicStore((s) => s.addToast);
  const vorlage = useVorlagen();
  const stand = useBibliothekStand();
  const [suche, setSuche] = useState("");
  const kandidaten = useMemo(() => {
    const all = [...getKnownLibraryTemplates(), ...custom].filter((x) => x.id && x.verteiler);
    const q = suche.trim().toLowerCase();
    return all
      .filter((x) => !q || `${x.manufacturer ?? ""} ${x.modelNumber ?? ""} ${x.label}`.toLowerCase().includes(q))
      .slice(0, 50);
    // `stand` counts up when the central library has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom, suche, stand]);
  const gewaehlt = e.templateId ? vorlage(e.templateId) : undefined;

  const waehle = (id: string) => {
    if (!id) {
      apply({ templateId: undefined });
      return;
    }
    const tpl = vorlage(id);
    const spec = tpl?.verteiler;
    const patch: Partial<VerteilerElement> = { templateId: id, hersteller: tpl?.manufacturer, artikel: tpl?.modelNumber, teBreite: spec?.teBreite };
    if (e.art === "aktor" && spec?.kanaele?.length) {
      const { kanaele, uebrig } = kanaeleUebernehmen(e.kanaele ?? [], spec.kanaele.map((k) => k.nr));
      patch.kanaele = kanaele;
      if (uebrig.length) {
        patch.abgaenge = [...e.abgaenge, ...uebrig];
        addToast(t("{n} cables of channels the device does not have are now the element's own cables.", { n: uebrig.length }), "info");
      }
    }
    apply(patch);
  };

  return (
    <div className="mt-2 p-1.5 rounded border border-[var(--color-border)]">
      <div className="font-semibold text-[var(--color-text-heading)]">{t("Device from the library")}</div>
      {gewaehlt ? (
        <div className="flex items-start gap-2 mt-1">
          {gewaehlt.imageUrl && <img src={gewaehlt.imageUrl} alt="" className="w-16 h-16 object-contain bg-white rounded border border-[var(--color-border)]" />}
          <div className="flex-1 min-w-0">
            <div className="truncate">{[gewaehlt.manufacturer, gewaehlt.modelNumber].filter(Boolean).join(" ") || gewaehlt.label}</div>
            <div className="text-[var(--color-text-muted)]">
              {gewaehlt.verteiler ? t("{n} TE, {k} terminals", { n: gewaehlt.verteiler.teBreite, k: gewaehlt.verteiler.klemmen.length }) : t("no terminal layout in this template")}
            </div>
            <button type="button" className="underline text-[var(--color-text-muted)]" onClick={() => waehle("")}>{t("Draw as a symbol again")}</button>
          </div>
        </div>
      ) : (
        <>
          <input
            className="w-full mt-1 border border-[var(--color-border)] rounded px-1.5 py-0.5 bg-[var(--color-bg)]"
            placeholder={t("Search maker, model …")}
            value={suche}
            onChange={(ev) => setSuche(ev.target.value)}
            aria-label={t("Search device templates")}
          />
          {kandidaten.length === 0 ? (
            <p className="mt-1 text-[var(--color-text-muted)]">
              {t("No template with a terminal layout yet. Add one in the device editor under “Distribution board”, from the manufacturer's CAD file.")}
            </p>
          ) : (
            <ul className="mt-1 max-h-40 overflow-y-auto">
              {kandidaten.map((x) => (
                <li key={x.id}>
                  <button type="button" className="w-full text-left px-1 py-0.5 hover:bg-[var(--color-surface-hover)] truncate" onClick={() => waehle(x.id!)}>
                    {[x.manufacturer, x.modelNumber].filter(Boolean).join(" ") || x.label}
                    <span className="text-[var(--color-text-muted)]"> · {x.verteiler!.teBreite} TE</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Hand changes to the picture of one element: space before it, a new sheet before it,
 *  its label moved (SPEC-verteilerplan.md, „Hand-Änderungen“). */
function Darstellung({ page, e }: { page: VerteilerPage; e: VerteilerElement }) {
  const t = useT();
  const spalte = aufSchiene(page, e);
  const setLayout = useSchematicStore((s) => s.setVerteilerLayout);
  const abstand = page.layout.abstandVorMm?.[e.id] ?? 0;
  const umbruch = page.layout.umbruchVor?.includes(e.id) ?? false;
  const versatz = page.layout.textVersatzMm?.[e.id];
  const setAbstand = (mmWert: number) => {
    const next = { ...(page.layout.abstandVorMm ?? {}) };
    if (mmWert > 0) next[e.id] = mmWert;
    else delete next[e.id];
    setLayout(page.id, { abstandVorMm: next });
  };
  return (
    <div className="mt-3 pt-2 border-t border-[var(--color-border)]">
      <div className="font-semibold text-[var(--color-text-heading)]">{t("In the plan")}</div>
      {spalte && (
        <>
          <Zeile label={t("Space before")}>
            <Feld label={t("Space before (mm)")} type="number" value={abstand ? String(abstand) : ""} placeholder="0" onCommit={(v) => setAbstand(Math.max(0, Math.min(200, Number(v.replace(",", ".")) || 0)))} className="w-16" />
            <span className="self-center">mm</span>
          </Zeile>
          <label className="flex items-center gap-2 py-0.5">
            <input
              type="checkbox"
              checked={umbruch}
              onChange={(ev) => {
                const cur = page.layout.umbruchVor ?? [];
                setLayout(page.id, { umbruchVor: ev.target.checked ? [...cur, e.id] : cur.filter((x) => x !== e.id) });
              }}
            />
            {t("New sheet before this element")}
          </label>
        </>
      )}
      {versatz && (
        <button
          type="button"
          className="underline text-[var(--color-text-muted)]"
          onClick={() => {
            const next = { ...(page.layout.textVersatzMm ?? {}) };
            delete next[e.id];
            setLayout(page.id, { textVersatzMm: next });
          }}
        >
          {t("Put the label back")}
        </button>
      )}
      <p className="text-[var(--color-text-muted)] mt-1">{t("Drag a symbol in the plan to move the circuit, drag its text to move the label.")}</p>
    </div>
  );
}

/** "Jean-Luc Dremovic" → "JLD": the initials a revision row carries. */
function kuerzel(name: string | undefined): string {
  return (name ?? "").split(/[\s-]+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).join("");
}

/** The issues of the plan (Index, Datum, Änderung, Name, Geprüft): on the cover sheet, the
 *  newest index and date in every title block. */
function Revisionen({ page, kuerzel: wer }: { page: VerteilerPage; kuerzel: string }) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const revs = page.revisionen ?? [];
  const set = (revisionen: NonNullable<VerteilerPage["revisionen"]>) => updatePage(page.id, { revisionen: revisionen.length ? revisionen : undefined });
  const patch = (i: number, p: Partial<(typeof revs)[number]>) => set(revs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="mt-2" data-testid="verteiler-revisionen">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-[var(--color-text-heading)]">{t("Revisions")}</span>
        <button
          type="button"
          className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-amber-500"
          onClick={() => set([...revs, { index: nextRevisionIndex(revs), date: new Date().toISOString().slice(0, 10), description: "", author: wer, checkedBy: "" }])}
        >
          {t("+ Revision")}
        </button>
      </div>
      {revs.map((r, i) => (
        <div key={i} className="flex gap-1 items-center mt-0.5">
          <Feld label={t("Index")} value={r.index} onCommit={(v) => patch(i, { index: v.trim() })} className="w-8" />
          <Feld label={t("Date")} value={r.date} onCommit={(v) => patch(i, { date: v.trim() })} className="w-[74px]" />
          <Feld label={t("Change")} value={r.description} placeholder={t("Change")} onCommit={(v) => patch(i, { description: v })} className="flex-1" />
          <Feld label={t("Drawn by")} value={r.author ?? ""} placeholder={t("By")} onCommit={(v) => patch(i, { author: v.trim() })} className="w-9" />
          <Feld label={t("Checked by")} value={r.checkedBy ?? ""} placeholder={t("Chk")} onCommit={(v) => patch(i, { checkedBy: v.trim() })} className="w-9" />
          <button type="button" className="px-0.5 text-[var(--color-text-muted)] hover:text-red-600" aria-label={t("Remove revision")} onClick={() => set(revs.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      {revs.length > 0 && (
        <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5">{t("The cover sheet lists the newest {n}; the title block shows the newest index.", { n: REVISIONEN_DECKBLATT })}</p>
      )}
    </div>
  );
}

/** A free note on a sheet. */
function NotizForm({ page, id, onClose }: { page: VerteilerPage; id: string; onClose?: () => void }) {
  const t = useT();
  const update = useSchematicStore((s) => s.updateVerteilerNotiz);
  const remove = useSchematicStore((s) => s.removeVerteilerNotiz);
  const n = page.notizen.find((x) => x.id === id);
  const [text, setText] = useState(n?.text ?? "");
  useEffect(() => setText(n?.text ?? ""), [n?.text]);
  if (!n) return null;
  return (
    <div className="flex flex-col gap-1">
      <div className="font-semibold text-sm text-[var(--color-text-heading)]">{t("Note on sheet {n}", { n: n.blatt + (page.deckblatt ? 1 : 0) })}</div>
      <textarea
        className="border border-[var(--color-border)] rounded p-1.5 bg-[var(--color-bg)] text-[var(--color-text)] min-h-[80px]"
        value={text}
        onChange={(ev) => setText(ev.target.value)}
        onBlur={() => text !== n.text && update(page.id, id, { text })}
        onKeyDown={(ev) => ev.stopPropagation()}
        aria-label={t("Note text")}
      />
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!n.rahmen} onChange={(ev) => update(page.id, id, { rahmen: ev.target.checked })} />
        {t("Framed")}
      </label>
      <p className="text-[var(--color-text-muted)]">{t("Drag the note in the plan to move it.")}</p>
      <button
        type="button"
        className="self-start mt-1 px-2 py-0.5 rounded border border-[var(--color-border)] text-red-700"
        onClick={() => {
          remove(page.id, id);
          onClose?.();
        }}
      >
        {t("Remove note")}
      </button>
    </div>
  );
}
