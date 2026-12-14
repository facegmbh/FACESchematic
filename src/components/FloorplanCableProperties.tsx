import { Klappdreieck } from "./KategorieKopf";
import { useMemo, useState } from "react";
import { useSchematicStore } from "../store";
import { useT } from "../i18n";
import { downloadBlob, safeFilePart } from "../exportFile";
import { useKabelKontext } from "../floorplanCableContext";
import {
  bezugKey, bezugVorschlaege, endeText, kabelInTrasse, kabelLaenge, kabelZeilen, kabelZeilenCsv, laengenJeBezug, meterText, symbolHoeheM,
  trasseHoeheM, trasseLaengeM, KANAL_HOEHE_M, VERLEGUNG_LABELS,
  type KabelKontext,
} from "../floorplanCables";
import { stromkreisName, stromkreiseVon } from "../verteiler/verbraucher";
import {
  DEFAULT_KABEL_EINSTELLUNGEN, KABEL_VERLEGUNGEN,
  type FloorplanCable, type FloorplanPage, type FloorplanSymbol, type FloorplanTrasse, type KabelBezug, type KabelEnde, type KabelVerlegung, type VerteilerPage,
} from "../types";
import { TRASSE_LABELS } from "./FloorplanCableLayer";

const FIELD = "flex-1 min-w-0 border border-[var(--color-border)] rounded px-1 py-0.5 bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400";
const LABEL = "shrink-0 w-[5.25rem] leading-tight";
const ROW = "flex items-center gap-2 text-[var(--color-text-muted)]";

const zahl = (m: number) => String(m).replace(".", ",");

/** A number typed with comma or point, written when the field is left; empty clears it. */
function Zahl({ value, onCommit, placeholder, testid, title, min = 0 }: {
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  placeholder?: string;
  testid?: string;
  title?: string;
  min?: number;
}) {
  return (
    <input
      key={value ?? "leer"}
      className={`${FIELD} text-right tabular-nums`}
      defaultValue={value === undefined ? "" : zahl(value)}
      placeholder={placeholder}
      inputMode="decimal"
      title={title}
      data-testid={testid}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      onBlur={(e) => {
        const raw = e.target.value.trim().replace(",", ".");
        if (raw === "") { if (value !== undefined) onCommit(undefined); return; }
        const v = Number(raw);
        if (!Number.isFinite(v) || v < min) { e.target.value = value === undefined ? "" : zahl(value); return; }
        if (v !== value) onCommit(v);
      }}
    />
  );
}

/** Room height of the plan and the project's extras — what every length is worked out with. */
export function KabelEinstellungenFelder({ page }: { page: FloorplanPage }) {
  const t = useT();
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const einst = useSchematicStore((s) => s.kabelEinstellungen) ?? DEFAULT_KABEL_EINSTELLUNGEN;
  const setEinst = useSchematicStore((s) => s.setKabelEinstellungen);
  return (
    <div className="flex flex-col gap-1" data-testid="floorplan-kabel-einstellungen">
      <label className={ROW} title={t("Clear room height of this plan. The share of a cable that runs up or down is measured from it.")}>
        <span className={LABEL}>{t("Room height")}</span>
        <Zahl value={page.deckenhoeheM} onCommit={(v) => updateFloorplanPage(page.id, { deckenhoeheM: v })} placeholder="m" testid="floorplan-deckenhoehe" />
        <span className="shrink-0">m</span>
      </label>
      <label className={ROW} title={t("Added to every cable of the project, in percent of its length.")}>
        <span className={LABEL}>{t("Extra")}</span>
        <Zahl value={einst.zuschlagProzent} onCommit={(v) => setEinst({ zuschlagProzent: v ?? DEFAULT_KABEL_EINSTELLUNGEN.zuschlagProzent })} testid="floorplan-zuschlag-prozent" />
        <span className="shrink-0">%</span>
      </label>
      <label className={ROW} title={t("Added per end at a distribution board, rack or patch panel, and at an end that points out of the plan.")}>
        <span className={LABEL}>{t("Per cabinet end")}</span>
        <Zahl value={einst.zuschlagEndeM} onCommit={(v) => setEinst({ zuschlagEndeM: v ?? DEFAULT_KABEL_EINSTELLUNGEN.zuschlagEndeM })} testid="floorplan-zuschlag-ende" />
        <span className="shrink-0">m</span>
      </label>
      <label className={ROW} title={t("A cable in the wall runs in the upper installation zone, this far below the ceiling (DIN 18015-3: 0.15 to 0.45 m).")}>
        <span className={LABEL}>{t("Zone below ceiling")}</span>
        <Zahl value={einst.zoneAbstandM} onCommit={(v) => setEinst({ zoneAbstandM: v ?? DEFAULT_KABEL_EINSTELLUNGEN.zoneAbstandM })} testid="floorplan-zone" />
        <span className="shrink-0">m</span>
      </label>
    </div>
  );
}

/** Mounting height of the selected symbols — the vertical share of a cable ending there. */
export function MontagehoeheField({ page, symbols }: { page: FloorplanPage; symbols: FloorplanSymbol[] }) {
  const t = useT();
  const updateFloorplanSymbols = useSchematicStore((s) => s.updateFloorplanSymbols);
  if (symbols.length === 0) return null;
  // A loudspeaker carries its height with the acoustics; it is set there.
  if (symbols.some((s) => s.speaker?.mountHeightM !== undefined)) return null;
  const werte = new Set(symbols.map((s) => s.montagehoeheM));
  return (
    <label className={ROW} title={t("Height above the floor. A cable ending here runs this far up or down to where it is laid.")}>
      <span className={LABEL}>{t("Mounting height")}</span>
      <Zahl
        value={werte.size === 1 ? symbols[0].montagehoeheM : undefined}
        placeholder={werte.size > 1 ? t("— mixed —") : "m"}
        onCommit={(v) => updateFloorplanSymbols(page.id, symbols.map((s) => s.id), { montagehoeheM: v })}
        testid="floorplan-montagehoehe"
      />
      <span className="shrink-0">m</span>
    </label>
  );
}

interface BezugOption { key: string; bezug: KabelBezug; text: string }

function useBezugOptionen(ctx: KabelKontext): { verteiler: { label: string; optionen: BezugOption[] }[]; schema: BezugOption[] } {
  return useMemo(() => {
    const verteiler = ctx.pages
      .filter((p): p is VerteilerPage => p.type === "verteiler")
      .map((v) => ({
        label: v.label,
        optionen: stromkreiseVon(v).map((k) => {
          const bezug: KabelBezug = { art: "abgang", ...k.ref };
          return { key: bezugKey(bezug), bezug, text: stromkreisName(k) };
        }),
      }))
      .filter((v) => v.optionen.length > 0);
    const schema = [...(ctx.verbindungen ?? [])].map(([edgeId, v]) => {
      const bezug: KabelBezug = { art: "verbindung", edgeId };
      return { key: bezugKey(bezug), bezug, text: `${v.nummer} · ${v.von} → ${v.nach}` };
    });
    return { verteiler, schema };
  }, [ctx]);
}

function EndeFeld({ label, ende, page, onChange, testid }: { label: string; ende: KabelEnde | undefined; page: FloorplanPage; onChange: (e: KabelEnde | undefined) => void; testid: string }) {
  const t = useT();
  if (ende?.art === "symbol") {
    const s = page.symbols.find((x) => x.id === ende.symbolId);
    const h = s ? symbolHoeheM(s) : undefined;
    return (
      <div className={ROW}>
        <span className={LABEL}>{label}</span>
        <span className="flex-1 min-w-0 truncate text-[var(--color-text)]" data-testid={testid}>{endeText(ende, page) || "?"}</span>
        <span className={`shrink-0 tabular-nums ${h === undefined ? "text-amber-600" : ""}`} title={h === undefined ? t("No mounting height on this symbol — select it and set one, or this end counts 0 m") : t("Mounting height")}>
          {h === undefined ? "⚠" : `${zahl(h)} m`}
        </span>
      </div>
    );
  }
  if (ende?.art === "steigepunkt") {
    return (
      <div className={ROW} title={t("This end sits on a riser point: the cable goes on from there on another storey.")}>
        <span className={LABEL}>{label}</span>
        <span className="flex-1 min-w-0 truncate text-[var(--color-text)]" data-testid={testid}>⇅ {endeText(ende, page) || "?"}</span>
      </div>
    );
  }
  return (
    <div className={ROW} title={t("Where this end goes when it leaves the plan (\"UV1\", \"→ OG\"), and how many metres the cable still runs there.")}>
      <span className={LABEL}>{label}</span>
      <input
        key={ende?.text ?? ""}
        className={FIELD}
        defaultValue={ende?.text ?? ""}
        placeholder={t("open end")}
        data-testid={testid}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        onBlur={(e) => {
          const text = e.target.value.trim();
          if (text === (ende?.text ?? "")) return;
          onChange(text ? { art: "verweis", text, hoeheM: ende?.hoeheM } : undefined);
        }}
      />
      {ende && (
        <span className="w-12 flex shrink-0">
          <Zahl value={ende.hoeheM} placeholder="m" onCommit={(v) => onChange({ ...ende, hoeheM: v })} title={t("Metres from here on (riser, way to the board)")} testid={`${testid}-hoehe`} />
        </span>
      )}
    </div>
  );
}

/** Properties of the selected cable: what it is, how it is laid, where it ends, how long. */
export function CableProperties({ page, cable }: { page: FloorplanPage; cable: FloorplanCable }) {
  const t = useT();
  const ctx = useKabelKontext();
  const update = useSchematicStore((s) => s.updateFloorplanCable);
  const remove = useSchematicStore((s) => s.removeFloorplanCable);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const selectEdges = useSchematicStore((s) => s.selectEdges);
  const optionen = useBezugOptionen(ctx);
  const [filter, setFilter] = useState("");
  const [mehr, setMehr] = useState(false);
  const patch = (p: Partial<FloorplanCable>) => update(page.id, cable.id, p);

  const zeile = kabelZeilen(page, ctx).find((z) => z.id === cable.id);
  const l = kabelLaenge(cable, page, ctx);
  const alle = new Map([...optionen.verteiler.flatMap((v) => v.optionen), ...optionen.schema].map((o) => [o.key, o]));
  const vorschlag = bezugVorschlaege(cable, page, ctx).map((b) => alle.get(bezugKey(b))).filter((o): o is BezugOption => Boolean(o));
  const key = cable.bezug ? bezugKey(cable.bezug) : "";
  const tot = Boolean(cable.bezug) && !alle.has(key);
  const f = filter.trim().toLowerCase();
  const passt = (o: BezugOption) => !f || o.key === key || o.text.toLowerCase().includes(f);
  const gesamt = cable.bezug ? laengenJeBezug(ctx).get(key) : undefined;
  const viele = alle.size > 12;

  return (
    <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-emerald-400/60 bg-emerald-500/5" data-testid="cable-properties">
      <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t("Cable")}</div>
      <div className="text-[var(--color-text)] font-semibold truncate" data-testid="cable-title">
        {tot ? t("— no longer there —") : [zeile?.nummer, zeile?.typ].filter(Boolean).join(" · ") || t("Cable without reference")}
      </div>

      <div className="flex flex-col gap-1">
        <label className={ROW} title={t("What this cable is in the project: an outgoing cable of a distribution board, or a connection of the schematic. Number, type and colour come from there, and the length goes back there.")}>
          <span className={LABEL}>{t("Reference")}</span>
          <select
            className={FIELD}
            value={tot ? "dead" : key}
            data-testid="cable-bezug"
            onChange={(e) => {
              const o = alle.get(e.target.value);
              if (o) patch({ bezug: o.bezug });
              else if (e.target.value === "") patch({ bezug: undefined });
            }}
          >
            <option value="">{t("— none —")}</option>
            {tot && <option value="dead">{t("— no longer there —")}</option>}
            {vorschlag.length > 0 && (
              <optgroup label={t("Suggested")}>
                {vorschlag.map((o) => <option key={`v${o.key}`} value={o.key}>{o.text}</option>)}
              </optgroup>
            )}
            {optionen.verteiler.map((v) => (
              <optgroup key={v.label} label={v.label}>
                {v.optionen.filter(passt).map((o) => <option key={o.key} value={o.key}>{o.text}</option>)}
              </optgroup>
            ))}
            {optionen.schema.length > 0 && (
              <optgroup label={t("Schematic")}>
                {optionen.schema.filter(passt).map((o) => <option key={o.key} value={o.key}>{o.text}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        {viele && (
          <label className={ROW}>
            <span className={LABEL} />
            <input className={FIELD} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Search…")} data-testid="cable-bezug-suche" />
          </label>
        )}
        {!cable.bezug && vorschlag.length > 0 && (
          <div className="flex flex-wrap gap-1 pl-[5.75rem]">
            {vorschlag.map((o) => (
              <button key={o.key} className="px-1.5 py-0.5 rounded border border-emerald-400 text-emerald-700 hover:bg-emerald-50 truncate max-w-full" onClick={() => patch({ bezug: o.bezug })} data-testid="cable-vorschlag" title={t("Suggested from the ends of the cable")}>
                {o.text}
              </button>
            ))}
          </div>
        )}
        {cable.bezug && !tot && (
          <button
            className="self-start ml-[5.75rem] text-emerald-700 hover:underline"
            data-testid="cable-zeigen"
            onClick={() => {
              const b = cable.bezug!;
              if (b.art === "abgang") setActivePage(b.pageId);
              else { setActivePage("schematic"); selectEdges([b.edgeId]); }
            }}
          >
            {cable.bezug.art === "abgang" ? t("Show in the circuit diagram") : t("Show in the schematic")} →
          </button>
        )}
      </div>

      {!cable.bezug && (
        <>
          <label className={ROW}>
            <span className={LABEL}>{t("No.")}</span>
            <input key={`n${cable.nummer ?? ""}`} className={FIELD} defaultValue={cable.nummer ?? ""} data-testid="cable-nummer" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (cable.nummer ?? "")) patch({ nummer: v || undefined }); }} />
          </label>
          <label className={ROW}>
            <span className={LABEL}>{t("Type")}</span>
            <input key={`t${cable.typ ?? ""}`} className={FIELD} defaultValue={cable.typ ?? ""} placeholder="NYM-J 3×1,5" data-testid="cable-typ" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (cable.typ ?? "")) patch({ typ: v || undefined }); }} />
          </label>
        </>
      )}

      <label className={ROW}>
        <span className={LABEL}>{t("Laying")}</span>
        <select className={FIELD} value={cable.verlegung} data-testid="cable-verlegung" onChange={(e) => patch({ verlegung: e.target.value as KabelVerlegung, hoeheM: undefined })}>
          {KABEL_VERLEGUNGEN.map((v) => <option key={v} value={v}>{t(VERLEGUNG_LABELS[v])}</option>)}
        </select>
      </label>
      {(cable.verlegung === "kanal" || cable.verlegung === "buehne") && (
        <label className={ROW} title={t("Height above the floor the cable runs at. Empty takes the duct or tray it lies in, else the standard: duct 1.10 m, tray 0.30 m below the ceiling.")}>
          <span className={LABEL}>{t("Height")}</span>
          <Zahl value={cable.hoeheM} placeholder={t("standard")} onCommit={(v) => patch({ hoeheM: v })} testid="cable-hoehe" />
          <span className="shrink-0">m</span>
        </label>
      )}

      <EndeFeld label={t("From")} ende={cable.von} page={page} onChange={(e) => patch({ von: e })} testid="cable-von" />
      <EndeFeld label={t("To")} ende={cable.nach} page={page} onChange={(e) => patch({ nach: e })} testid="cable-nach" />

      <label className={ROW} title={t("Extra metres for this cable alone: a loop, spare in the cabinet.")}>
        <span className={LABEL}>{t("Extra by hand")}</span>
        <Zahl value={cable.zuschlagM} placeholder="0" onCommit={(v) => patch({ zuschlagM: v })} testid="cable-zuschlag" />
        <span className="shrink-0">m</span>
      </label>

      <div className="rounded border border-[var(--color-border)] px-1.5 py-1 flex flex-col gap-0.5" data-testid="cable-laenge">
        <div className="flex items-baseline gap-2">
          <span className="text-[var(--color-text-muted)]">{t("Length")}</span>
          <span className="flex-1 text-right font-semibold text-[var(--color-text)] tabular-nums" data-testid="cable-laenge-gesamt">{meterText(l.gesamtM)}</span>
        </div>
        <div className="text-[var(--color-text-muted)] tabular-nums" title={t("Course on the plan at its scale + height at both ends + extras")}>
          {zahl(l.streckeM)} + {zahl(l.hoeheM)} + {zahl(l.zuschlagM)} m
        </div>
        {l.ohneHoehe && (
          <div className="text-amber-700" data-testid="cable-ohne-hoehe">⚠ {page.deckenhoeheM === undefined && cable.verlegung !== "boden" && cable.verlegung !== "kanal" ? t("Room height missing") : t("Mounting height missing")}</div>
        )}
        {gesamt && gesamt.kabel > 1 && (
          <div className="text-[var(--color-text-muted)] tabular-nums" title={t("Every cable on this reference: the sum is what is ordered, the longest way is what the voltage drop is worked out on")}>
            {t("{n} cables: {summe}, longest way {weg}", { n: gesamt.kabel, summe: meterText(gesamt.summeM), weg: meterText(gesamt.laengsterWegM) })}
          </div>
        )}
      </div>

      <button className="self-start text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => setMehr(!mehr)} data-testid="cable-einstellungen-toggle">
        <Klappdreieck offen={mehr} className="mr-1" />{t("Room height and extras")}
      </button>
      {mehr && <KabelEinstellungenFelder page={page} />}

      <button className="self-start text-red-700 hover:underline" onClick={() => remove(page.id, cable.id)}>{t("Remove")}</button>
    </div>
  );
}

/** Properties of a duct or tray. */
export function TrasseProperties({ page, trasse }: { page: FloorplanPage; trasse: FloorplanTrasse }) {
  const t = useT();
  const update = useSchematicStore((s) => s.updateFloorplanTrasse);
  const remove = useSchematicStore((s) => s.removeFloorplanTrasse);
  const patch = (p: Partial<FloorplanTrasse>) => update(page.id, trasse.id, p);
  const standard = trasseHoeheM({ art: trasse.art }, page);
  const n = kabelInTrasse(trasse, page).length;
  return (
    <div className="px-2 py-2 flex flex-col gap-1.5 border-b-2 border-slate-400/60 bg-slate-500/5" data-testid="trasse-properties">
      <div className="font-semibold text-[var(--color-text-muted)] uppercase tracking-wider" style={{ fontSize: 9 }}>{t(TRASSE_LABELS[trasse.art])}</div>
      <label className={ROW}>
        <span className={LABEL}>{t("Kind")}</span>
        <select className={FIELD} value={trasse.art} data-testid="trasse-art" onChange={(e) => patch({ art: e.target.value as FloorplanTrasse["art"] })}>
          <option value="kanal">{t(TRASSE_LABELS.kanal)}</option>
          <option value="buehne">{t(TRASSE_LABELS.buehne)}</option>
        </select>
      </label>
      <label className={ROW}>
        <span className={LABEL}>{t("Name")}</span>
        <input key={trasse.label ?? ""} className={FIELD} defaultValue={trasse.label ?? ""} data-testid="trasse-label" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (trasse.label ?? "")) patch({ label: v || undefined }); }} />
      </label>
      <label className={ROW} title={t("Height above the floor. Cables that run along take it. A duct in the floor is 0.")}>
        <span className={LABEL}>{t("Height")}</span>
        <Zahl value={trasse.hoeheM} placeholder={standard !== undefined ? zahl(Math.round(standard * 100) / 100) : trasse.art === "kanal" ? zahl(KANAL_HOEHE_M) : "m"} onCommit={(v) => patch({ hoeheM: v })} testid="trasse-hoehe" />
        <span className="shrink-0">m</span>
      </label>
      <label className={ROW}>
        <span className={LABEL}>{t("Width")}</span>
        <Zahl value={trasse.breiteMm} placeholder="mm" onCommit={(v) => patch({ breiteMm: v })} testid="trasse-breite" />
        <span className="shrink-0">mm</span>
      </label>
      <div className="flex items-baseline gap-2 text-[var(--color-text-muted)]">
        <span className={LABEL}>{t("Length")}</span>
        <span className="flex-1 text-right text-[var(--color-text)] font-semibold tabular-nums" data-testid="trasse-laenge">{meterText(trasseLaengeM(trasse, page))}</span>
      </div>
      <div className="flex items-baseline gap-2 text-[var(--color-text-muted)]">
        <span className={LABEL}>{t("Cables in it")}</span>
        <span className="flex-1 text-right text-[var(--color-text)] tabular-nums" data-testid="trasse-kabel">{n}</span>
      </div>
      <button className="self-start text-red-700 hover:underline" onClick={() => remove(page.id, trasse.id)}>{t("Remove")}</button>
    </div>
  );
}

/** The layer row "Cables" with the plan's cable list behind it: eye, dangling references,
 *  metres, CSV. Drawn once the plan has a cable, a duct or a tray. */
export function KabelEbene({ page, selectedId, onSelect }: { page: FloorplanPage; selectedId: string | null; onSelect: (cableId: string) => void }) {
  const t = useT();
  const ctx = useKabelKontext();
  const updateFloorplanPage = useSchematicStore((s) => s.updateFloorplanPage);
  const [offen, setOffen] = useState(false);
  const zeilen = useMemo(() => kabelZeilen(page, ctx), [page, ctx]);
  const trassen = page.trassen?.length ?? 0;
  if (zeilen.length === 0 && trassen === 0) return null;
  const tote = zeilen.filter((z) => z.tot).length;
  const meter = zeilen.reduce((s, z) => s + z.laenge.gesamtM, 0);
  const csv = () => downloadBlob(new Blob([`﻿${kabelZeilenCsv(zeilen, t)}`], { type: "text/csv;charset=utf-8" }), `${safeFilePart(`${page.label} - ${t("Cable list")}`)}.csv`);
  return (
    <div className="mb-0.5 rounded border border-transparent hover:border-[var(--color-border)]" data-testid="floorplan-layer-kabel">
      <div className="flex items-center gap-1.5 px-1.5 py-0.5">
        <button className="shrink-0 text-[var(--color-text-muted)]" onClick={() => setOffen(!offen)} data-testid="floorplan-kabel-liste-toggle" title={t("Cable list of this plan")}><Klappdreieck offen={offen} /></button>
        <span className={`flex-1 min-w-0 truncate py-0.5 ${page.hideCables ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text)]"}`}>{t("Cables")}</span>
        {tote > 0 && <span className="shrink-0 text-red-700" title={t("{n} cables point at something that is no longer there — drawn red with a ? on the plan", { n: tote })}>⚠ {tote}</span>}
        <span className="text-[var(--color-text-muted)] shrink-0 tabular-nums" title={t("Cables on this plan and their metres with extras")} data-testid="floorplan-kabel-summe">
          {zeilen.length} · {meterText(meter)}
        </span>
        <button
          className={`px-1 shrink-0 ${page.hideCables ? "text-[var(--color-text-muted)]" : "text-emerald-600 hover:text-emerald-700"}`}
          aria-pressed={!page.hideCables}
          data-testid="floorplan-kabel-auge"
          onClick={() => updateFloorplanPage(page.id, { hideCables: page.hideCables ? undefined : true })}
          title={page.hideCables ? t("Cables, ducts and trays are off — not on the sheet, not in the PDF; click to draw them again") : t("Cables, ducts and trays are on the sheet and in the PDF — click to switch them off")}
        >
          {page.hideCables ? "🚫" : "👁"}
        </button>
      </div>
      {offen && (
        <div className="px-1.5 pb-1.5 flex flex-col gap-1">
          <table className="w-full text-left" data-testid="floorplan-kabel-liste">
            <tbody>
              {zeilen.map((z) => (
                <tr
                  key={z.id}
                  className={`cursor-pointer ${selectedId === z.id ? "bg-emerald-500/15" : "hover:bg-[var(--color-border)]/40"}`}
                  onClick={() => onSelect(z.id)}
                  title={[z.von && z.nach ? `${z.von} → ${z.nach}` : z.von || z.nach, t(VERLEGUNG_LABELS[z.verlegung]), z.bezug].filter(Boolean).join("\n")}
                >
                  <td className="pr-1 whitespace-nowrap" style={{ color: z.tot ? "#dc2626" : z.farbe }}>{z.tot ? "?" : z.nummer || "—"}</td>
                  <td className="pr-1 truncate max-w-[7rem] text-[var(--color-text-muted)]">{z.typ}</td>
                  <td className="text-right tabular-nums whitespace-nowrap">{z.laenge.ohneHoehe ? "⚠ " : ""}{meterText(z.laenge.gesamtM)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="self-start text-emerald-700 hover:underline" onClick={csv} data-testid="floorplan-kabel-csv">CSV</button>
          <KabelEinstellungenFelder page={page} />
        </div>
      )}
    </div>
  );
}
