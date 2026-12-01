import { useEffect, useMemo, useState } from "react";
import { drawingAreaMm } from "../floorplan";
import { getLocale, useT } from "../i18n";
import { defaultListeningArea, listeningAreaStats } from "../listeningAreas";
import { useSchematicStore, speakerDeviceLookup } from "../store";
import {
  collectSpeakers,
  effectiveSpeakerMount,
  planSplKey,
  sharedMount,
  speakerMountWith,
  SPEAKER_MOUNT_LIMITS,
} from "../speakerPlacement";
import { acousticsBrandOf, loadSpeakerAcoustics, speakerAcousticsLoaded, type AcousticsBrand } from "../speakerAcousticsData";
import { simulationPagesOf } from "../simulationPlan";
import { defaultSectionLine } from "../splSection";
import { getTemplateById } from "../templateApi";
import { DEFAULT_SPL_MAP, SPEAKER_BANDS_HZ, type DeviceData, type FloorplanPage, type FloorplanSpeakerMount, type FloorplanSplMap, type FloorplanSymbol } from "../types";
import HelpTip from "./HelpTip";
import { FIELD, NumberField, ROW } from "./ProjectionViewingRows";

interface Props {
  page: FloorplanPage;
  /** The symbols selected on the plan; the mounting fields apply to the loudspeakers among
   *  them, or to every loudspeaker of the plan when none is selected. */
  selectedSymbols: readonly FloorplanSymbol[];
}

const QUANTITIES: FloorplanSplMap["quantity"][] = ["A", ...SPEAKER_BANDS_HZ];
const LABEL = "shrink-0 w-[5.25rem] leading-tight";

/**
 * The level map's section of the Planning tab (SPEC-lautsprecher-pegel.md): the switch,
 * what the map shows, the listening height — and how the loudspeakers hang, because a
 * level map is only as true as the mounting heights behind it.
 */
export default function FloorplanSplRows({ page, selectedSymbols }: Props) {
  const t = useT();
  const nodes = useSchematicStore((s) => s.nodes);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const updateFloorplanSplMap = useSchematicStore((s) => s.updateFloorplanSplMap);
  const updateFloorplanSymbol = useSchematicStore((s) => s.updateFloorplanSymbol);
  const addFloorplanListeningArea = useSchematicStore((s) => s.addFloorplanListeningArea);
  const updateFloorplanListeningArea = useSchematicStore((s) => s.updateFloorplanListeningArea);
  const removeFloorplanListeningArea = useSchematicStore((s) => s.removeFloorplanListeningArea);
  const pages = useSchematicStore((s) => s.pages);
  const updateFloorplanSimulation = useSchematicStore((s) => s.updateFloorplanSimulation);
  const addSimulationPage = useSchematicStore((s) => s.addSimulationPage);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const runAsSingleUndoStep = useSchematicStore((s) => s.runAsSingleUndoStep);

  const decimalMark = getLocale() === "de" ? "," : ".";
  const cfg = { ...DEFAULT_SPL_MAP, ...(page.splMap ?? {}) };
  const patchMap = (p: Partial<FloorplanSplMap>) => updateFloorplanSplMap(page.id, p);

  // The makers' data files arrive on demand; until then their loudspeakers count as
  // "without data", and the counter brings the section up to date when they are in.
  const [loadedTick, setLoadedTick] = useState(0);
  useEffect(() => {
    if (!cfg.visible) return;
    const wanted = new Set<AcousticsBrand>();
    for (const symbol of page.symbols) {
      const data = nodes.find((n) => n.id === symbol.deviceNodeId)?.data as DeviceData | undefined;
      if (!data) continue;
      const template = data.templateId ? getTemplateById(data.templateId, customTemplates) : undefined;
      const brand = acousticsBrandOf(template?.manufacturer ?? data.manufacturer);
      if (brand && !speakerAcousticsLoaded(brand)) wanted.add(brand);
    }
    if (wanted.size === 0) return;
    let live = true;
    void loadSpeakerAcoustics(wanted).then(() => { if (live) setLoadedTick((n) => n + 1); }, () => undefined);
    return () => { live = false; };
  }, [cfg.visible, page.symbols, nodes, customTemplates]);

  const lookup = useMemo(() => {
    void loadedTick;
    return speakerDeviceLookup({ customTemplates, nodes });
  }, [customTemplates, nodes, loadedTick]);
  const collected = useMemo(() => collectSpeakers(page, lookup), [page, lookup]);

  // Every loudspeaker symbol of the plan, with or without acoustic data: the mounting is
  // worth setting before the data is there.
  const speakerSymbols = useMemo(
    () => page.symbols.filter((s) => s.deviceNodeId && lookup(s.deviceNodeId)?.isSpeaker),
    [page.symbols, lookup],
  );
  const selectedSpeakers = speakerSymbols.filter((s) => selectedSymbols.some((sel) => sel.id === s.id));
  const targets = selectedSpeakers.length > 0 ? selectedSpeakers : speakerSymbols;
  const shared = sharedMount(
    targets.map((s) => effectiveSpeakerMount(s.speaker, s.deviceNodeId ? lookup(s.deviceNodeId)?.planSymbol : undefined, s.deviceNodeId ? lookup(s.deviceNodeId)?.acoustics?.mountAim : undefined)),
  );
  const patchMount = (p: Partial<FloorplanSpeakerMount>) => {
    runAsSingleUndoStep(() => {
      for (const s of targets) updateFloorplanSymbol(page.id, s.id, { speaker: speakerMountWith(s.speaker, p) });
    });
  };

  // The same scale the sheet and the legend show.
  const key = useMemo(() => planSplKey(page, lookup), [page, lookup]);

  // The figures of each listening area, from the same loudspeakers the map is drawn from.
  const areas = page.listeningAreas ?? [];
  const areaFigures = useMemo(
    () =>
      new Map(
        (key ? areas : []).map((area) => [
          area.id,
          listeningAreaStats(key!.speakers, area.pointsMm, key!.cfg.quantity, {
            scaleDenominator: page.scaleDenominator,
            earHeightM: key!.cfg.earHeightM,
            walls: page.walls ?? [],
          }),
        ]),
      ),
    [key, areas, page.scaleDenominator, page.walls],
  );
  const addArea = () => {
    const pointsMm = defaultListeningArea(speakerSymbols.map((s) => s.positionMm), drawingAreaMm(page), page.scaleDenominator);
    addFloorplanListeningArea(page.id, { pointsMm });
  };
  const db = (v: number) => v.toFixed(1).replace(".", decimalMark);
  const unit = cfg.quantity === "A" ? "dB(A)" : "dB";

  // On a floorplan this section is only the way to its Simulationsplan: map, listening
  // areas and colour key live there, and the floorplan stays free of them.
  if (!page.simulationOf) {
    const sims = simulationPagesOf(page.id, pages);
    return (
      <details className="border-t border-[var(--color-border)]" open data-testid="spl-section">
        <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
          {t("Loudspeaker simulation")}
        </summary>
        <div className="px-2 pb-3 flex flex-col gap-1.5">
          <p className="text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
            {t("The level map is drawn on a plan of its own, the Simulationsplan. It takes this floorplan's building and loudspeakers and follows every change made here.")}
          </p>
          {sims.map((sim) => (
            <button key={sim.id} type="button" data-testid={`simulation-open-${sim.id}`}
              className="text-left px-2 py-1 rounded border border-[var(--color-border)] hover:border-emerald-500 cursor-pointer"
              onClick={() => setActivePage(sim.id)}>
              🔊 {sim.label}
            </button>
          ))}
          <button type="button" data-testid="simulation-add"
            className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-40 disabled:cursor-default"
            disabled={speakerSymbols.length === 0}
            title={speakerSymbols.length === 0 ? t("Place a loudspeaker on this floorplan first.") : undefined}
            onClick={() => addSimulationPage(page.id)}>
            {sims.length === 0 ? t("Create Simulationsplan") : t("Create another Simulationsplan")}
          </button>
        </div>
      </details>
    );
  }

  const quantityLabel = (q: FloorplanSplMap["quantity"]) =>
    q === "A" ? t("Broadband, A-weighted") : q >= 1000 ? `${q / 1000} kHz` : `${q} Hz`;

  return (
    <details className="border-t border-[var(--color-border)]" open={cfg.visible} data-testid="spl-section">
      <summary className="px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider cursor-pointer select-none" style={{ fontSize: 9 }}>
        {t("Loudspeaker level map")}
      </summary>
      <div className="px-2 pb-3 flex flex-col gap-1.5">
        <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
          <input type="checkbox" data-testid="spl-visible" checked={cfg.visible} onChange={(e) => patchMap({ visible: e.target.checked })} />
          <span>{t("Show the level map")}</span>
          <HelpTip>{t("Direct sound on the listening plane, from each loudspeaker's sensitivity, directivity, tap and mounting height. No room in it: no reflections, no reverberation — in a real room it is louder and more even away from the loudspeakers than this shows.")}</HelpTip>
        </label>

        {speakerSymbols.length === 0 ? (
          <p className="text-[var(--color-text-muted)] leading-snug">{t("No loudspeakers on this plan yet.")}</p>
        ) : (
          <p className="text-[var(--color-text-muted)] leading-snug" data-testid="spl-status">
            {t("{n} of {total} loudspeaker(s) in the map", { n: collected.speakers.length, total: speakerSymbols.length })}
            {collected.withoutData.length > 0 && (
              <> · <span className="text-amber-600" data-testid="spl-without-data">{t("{n} without acoustic data", { n: collected.withoutData.length })}</span></>
            )}
            {collected.assumedPower.length > 0 && (
              <> · <span className="text-amber-600">{t("{n} at an assumed 1 W", { n: collected.assumedPower.length })}</span></>
            )}
          </p>
        )}

        <label className={ROW}>
          <span className={LABEL}>{t("Shows")}</span>
          <select
            data-testid="spl-quantity"
            className={`flex-1 min-w-0 ${FIELD}`}
            value={String(cfg.quantity)}
            onChange={(e) => patchMap({ quantity: e.target.value === "A" ? "A" : (Number(e.target.value) as FloorplanSplMap["quantity"]) })}
          >
            {QUANTITIES.map((q) => <option key={q} value={String(q)}>{quantityLabel(q)}</option>)}
          </select>
        </label>

        {/* Wraps: the two shortcuts do not fit beside the field in a narrow panel. */}
        <label className={`${ROW} flex-wrap`} title={t("Height of the listeners' ears above the floor: 1.2 m seated, 1.7 m standing.")}>
          <span className={LABEL}>{t("Listening height")}</span>
          <NumberField className={`w-14 ${FIELD}`} digits={2} min={0} value={cfg.earHeightM} testId="spl-ear-height"
            onCommit={(v) => { if (v !== undefined && v <= 10) patchMap({ earHeightM: v }); }} />
          <span style={{ fontSize: 10 }}>m</span>
          <button type="button" className="underline cursor-pointer" style={{ fontSize: 10 }} onClick={() => patchMap({ earHeightM: 1.2 })}>{t("seated")}</button>
          <button type="button" className="underline cursor-pointer" style={{ fontSize: 10 }} onClick={() => patchMap({ earHeightM: 1.7 })}>{t("standing")}</button>
        </label>

        <label className={ROW}>
          <span className={LABEL}>{t("Opacity")}</span>
          <input type="range" min={0.15} max={0.9} step={0.05} value={cfg.opacity}
            onChange={(e) => patchMap({ opacity: Number(e.target.value) })} className="flex-1 min-w-0" />
          <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{Math.round(cfg.opacity * 100)}%</span>
        </label>

        <label className={ROW} title={t("Sample spacing on paper. Finer is smoother and slower.")}>
          <span className={LABEL}>{t("Detail")}</span>
          <input type="range" min={1} max={8} step={0.5} value={cfg.gridMm}
            onChange={(e) => patchMap({ gridMm: Number(e.target.value) })} className="flex-1 min-w-0" />
          <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{cfg.gridMm} mm</span>
        </label>

        {key && (
          <div className="flex flex-col gap-0.5 pt-0.5" data-testid="spl-scale">
            {key.steps.map((row) => (
              <div key={row.label} className="flex items-center gap-1.5 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                <span className="shrink-0 rounded-sm" style={{ width: 14, height: 10, background: row.color }} />
                <span>{row.label}</span>
              </div>
            ))}
          </div>
        )}

        {(collected.overRated.length > 0 || collected.fromDatasheet.length > 0) && (
          <p className="text-amber-600 leading-snug" style={{ fontSize: 10 }} data-testid="spl-hints">
            {collected.overRated.length > 0 && <>{t("{n} loudspeaker(s) driven above their rating — the map shows a level they cannot hold.", { n: collected.overRated.length })} </>}
            {collected.fromDatasheet.length > 0 && <>{t("{n} loudspeaker(s) on datasheet figures instead of measured directivity.", { n: collected.fromDatasheet.length })}</>}
          </p>
        )}

        {cfg.visible && (
          <div className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-[var(--color-border)]" data-testid="spl-areas">
            <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
              <strong>{t("Listening areas")}</strong>
              <HelpTip>{t("Where people sit or stand. Each area reports the quietest and loudest spot, the mean, and how much of it lies within ±3 dB of the mean. On the sheet: drag the outline to move it, a corner to reshape it; double-click the outline for a new corner, a corner to remove it.")}</HelpTip>
              <button type="button" data-testid="spl-area-add" className="ml-auto text-emerald-600 font-semibold cursor-pointer" style={{ fontSize: 10 }} onClick={addArea}>
                + {t("Add")}
              </button>
            </p>
            {areas.length === 0 && (
              <p className="text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }}>
                {t("No listening area yet — the map is drawn, but there are no figures.")}
              </p>
            )}
            {areas.map((area, i) => {
              const f = areaFigures.get(area.id);
              return (
                <div key={area.id} className="flex flex-col gap-0.5" data-testid={`spl-area-${area.id}`}>
                  <div className="flex items-center gap-1">
                    <input
                      className={`flex-1 min-w-0 ${FIELD}`}
                      defaultValue={area.name ?? ""}
                      key={`${area.id}:${area.name ?? ""}`}
                      placeholder={t("Area {n}", { n: i + 1 })}
                      aria-label={t("Name of the listening area")}
                      onBlur={(e) => { if (e.target.value !== (area.name ?? "")) updateFloorplanListeningArea(page.id, area.id, { name: e.target.value }); }}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    />
                    <button type="button" className="shrink-0 px-1 text-[var(--color-text-muted)] hover:text-red-600 cursor-pointer" title={t("Remove this listening area")}
                      data-testid={`spl-area-remove-${area.id}`} onClick={() => removeFloorplanListeningArea(page.id, area.id)}>×</button>
                  </div>
                  {f && f.silentFraction < 1 ? (
                    <p className="text-[var(--color-text-muted)] leading-snug tabular-nums" style={{ fontSize: 10 }} data-testid={`spl-area-figures-${area.id}`}>
                      {t("mean")} <strong>{db(f.meanDb)}</strong> {unit} · {db(f.minDb)} … {db(f.maxDb)} · {t("spread")} {db(f.spreadDb)} dB
                      <br />
                      <strong className={f.within3DbFraction >= 0.9 ? "text-emerald-600" : f.within3DbFraction >= 0.7 ? "" : "text-amber-600"}>
                        {Math.round(f.within3DbFraction * 100)}%
                      </strong>{" "}
                      {t("within ±3 dB")}
                      {f.silentFraction > 0 && <> · <span className="text-amber-600">{Math.round(f.silentFraction * 100)}% {t("not reached")}</span></>}
                    </p>
                  ) : (
                    <p className="text-amber-600 leading-snug" style={{ fontSize: 10 }}>{t("No loudspeaker reaches this area.")}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {key && (
          <div className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-[var(--color-border)]" data-testid="spl-section-settings">
            <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
              <strong>{t("Side section")}</strong>
              <HelpTip>{t("The side section is cut along the line A–B on the top view. Drag its ends there, or cut through a loudspeaker along the way it points. Switch between top view and side section in the bar above the plan.")}</HelpTip>
            </p>
            <label className={ROW} title={t("Floor to ceiling. Empty: half a metre above the highest loudspeaker, at least 3 m.")}>
              <span className={LABEL}>{t("Room height")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={2} min={0.5} value={page.simulation?.roomHeightM} testId="spl-room-height"
                onCommit={(v) => { if (v === undefined || v <= 30) updateFloorplanSimulation(page.id, { roomHeightM: v }); }} />
              <span style={{ fontSize: 10 }}>m</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" data-testid="spl-section-through" className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                disabled={selectedSpeakers.length !== 1}
                title={selectedSpeakers.length === 1 ? undefined : t("Select one loudspeaker on the top view first.")}
                onClick={() => {
                  const through = key.speakers.find((sp) => sp.id === selectedSpeakers[0]?.id);
                  if (through) updateFloorplanSimulation(page.id, { sectionLineMm: defaultSectionLine(key.speakers, drawingAreaMm(page), page.scaleDenominator, through) });
                }}>
                {t("Cut through the selected loudspeaker")}
              </button>
              {page.simulation?.sectionLineMm && (
                <button type="button" data-testid="spl-section-reset" className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 cursor-pointer"
                  onClick={() => updateFloorplanSimulation(page.id, { sectionLineMm: undefined })}>
                  {t("Reset the section line")}
                </button>
              )}
            </div>
          </div>
        )}

        {speakerSymbols.length > 0 && (
          <div className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-[var(--color-border)]" data-testid="spl-mounting">
            <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
              <strong>{t("Mounting")}</strong>
              <span>
                {selectedSpeakers.length > 0
                  ? t("— {n} selected loudspeaker(s)", { n: selectedSpeakers.length })
                  : t("— all {n} loudspeaker(s) of the plan", { n: speakerSymbols.length })}
              </span>
              <HelpTip>{t("Select loudspeakers on the plan to set them alone; with none selected the fields set every loudspeaker of the plan. An empty field goes back to the model's default. Where the selected loudspeakers differ, the field is empty.")}</HelpTip>
            </p>
            <label className={ROW} title={t("Height of the loudspeaker above the floor.")}>
              <span className={LABEL}>{t("Mounted")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={2} min={SPEAKER_MOUNT_LIMITS.heightM.min} value={shared.mountHeightM} testId="spl-mount-height"
                onCommit={(v) => patchMount({ mountHeightM: v })} />
              <span style={{ fontSize: 10 }}>m</span>
            </label>
            <label className={ROW} title={t("A box: how far it is tilted down from the horizontal. A ceiling speaker: how far it is tilted off straight down, towards where its symbol points.")}>
              <span className={LABEL}>{t("Tilt")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={0} min={SPEAKER_MOUNT_LIMITS.tiltDeg.min} value={shared.tiltDeg} testId="spl-mount-tilt"
                onCommit={(v) => patchMount({ tiltDeg: v })} />
              <span style={{ fontSize: 10 }}>°</span>
            </label>
            <label className={ROW}>
              <span className={LABEL}>{t("Radiates")}</span>
              <select
                data-testid="spl-mount-aim"
                className={`flex-1 min-w-0 ${FIELD}`}
                value={shared.aim ?? ""}
                onChange={(e) => patchMount({ aim: e.target.value === "" ? undefined : (e.target.value as "down" | "horizontal") })}
              >
                {shared.aim === undefined && <option value="">—</option>}
                <option value="down">{t("down, at the floor")}</option>
                <option value="horizontal">{t("along the symbol's direction")}</option>
              </select>
            </label>
          </div>
        )}
      </div>
    </details>
  );
}
