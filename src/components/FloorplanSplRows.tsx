import { useMemo, useState } from "react";
import { drawingAreaMm } from "../floorplan";
import { getLocale, useT } from "../i18n";
import { defaultListeningArea, listeningAreaStats } from "../listeningAreas";
import { useSchematicStore } from "../store";
import {
  collectSpeakers,
  effectiveSpeakerMount,
  sharedMount,
  speakerMountWith,
  SPEAKER_MOUNT_LIMITS,
} from "../speakerPlacement";
import { simulationPagesOf, symbolHomePageId } from "../simulationPlan";
import { ceilingLayout, LAYOUT_DENSITIES, type LayoutDensity } from "../speakerLayout";
import { defaultSectionLine } from "../splSection";
import { A_WEIGHTING_DB, C_WEIGHTING_DB, criticalDistanceM, roomModesInfo, speedOfSoundMs, splColor, splSpectrumDb, splUnit } from "../speakerSpl";
import { axialModesHz } from "../roomModes";
import { listeningAreaSti, stiAt } from "../speechIntelligibility";
import { useSplKey } from "../useSplKey";
import { raumFuerBeschallung, raumTitel } from "../raeume";
import { DEFAULT_SPL_MAP, SPEAKER_BANDS_HZ, type FloorplanPage, type FloorplanSpeakerMount, type FloorplanSplMap, type FloorplanSymbol } from "../types";
import HelpTip from "./HelpTip";
import { FIELD, NumberField, ROW } from "./ProjectionViewingRows";

interface Props {
  page: FloorplanPage;
  /** The symbols selected on the plan; the mounting fields apply to the loudspeakers among
   *  them, or to every loudspeaker of the plan when none is selected. */
  selectedSymbols: readonly FloorplanSymbol[];
}

const QUANTITIES: FloorplanSplMap["quantity"][] = ["A", "C", ...SPEAKER_BANDS_HZ];
const LABEL = "shrink-0 w-[5.25rem] leading-tight";

/**
 * The level map's section of the Planning tab (SPEC-lautsprecher-pegel.md): the switch,
 * what the map shows, the listening height — and how the loudspeakers hang, because a
 * level map is only as true as the mounting heights behind it.
 */
export default function FloorplanSplRows({ page, selectedSymbols }: Props) {
  const t = useT();
  const updateFloorplanSplMap = useSchematicStore((s) => s.updateFloorplanSplMap);
  const updateFloorplanSymbol = useSchematicStore((s) => s.updateFloorplanSymbol);
  const addFloorplanSymbol = useSchematicStore((s) => s.addFloorplanSymbol);
  const [density, setDensity] = useState<LayoutDensity>("overlap");
  const addFloorplanListeningArea = useSchematicStore((s) => s.addFloorplanListeningArea);
  const updateFloorplanListeningArea = useSchematicStore((s) => s.updateFloorplanListeningArea);
  const removeFloorplanListeningArea = useSchematicStore((s) => s.removeFloorplanListeningArea);
  const addFloorplanSplProbe = useSchematicStore((s) => s.addFloorplanSplProbe);
  const updateFloorplanSplProbe = useSchematicStore((s) => s.updateFloorplanSplProbe);
  const removeFloorplanSplProbe = useSchematicStore((s) => s.removeFloorplanSplProbe);
  const pages = useSchematicStore((s) => s.pages);
  const updateFloorplanSimulation = useSchematicStore((s) => s.updateFloorplanSimulation);
  const addSimulationPage = useSchematicStore((s) => s.addSimulationPage);
  const setActivePage = useSchematicStore((s) => s.setActivePage);
  const runAsSingleUndoStep = useSchematicStore((s) => s.runAsSingleUndoStep);

  const decimalMark = getLocale() === "de" ? "," : ".";
  const cfg = { ...DEFAULT_SPL_MAP, ...(page.splMap ?? {}) };
  const patchMap = (p: Partial<FloorplanSplMap>) => updateFloorplanSplMap(page.id, p);

  const { key: planKey, lookup } = useSplKey(page);
  const collected = useMemo(() => collectSpeakers(page, lookup), [page, lookup]);

  // Every loudspeaker symbol of the plan, with or without acoustic data: the mounting is
  // worth setting before the data is there.
  const speakerSymbols = useMemo(
    () => page.symbols.filter((s) => lookup(s.deviceNodeId ?? "", s)?.isSpeaker),
    [page.symbols, lookup],
  );
  // The loudspeakers by their layer, to hide a whole one at once.
  const speakerGroups = useMemo(
    () =>
      page.groups
        .map((group) => {
          const symbols = speakerSymbols.filter((s) => s.groupId === group.id);
          return { group, symbols, hidden: symbols.filter((s) => s.speaker?.muted).length };
        })
        .filter((g) => g.symbols.length > 0),
    [page.groups, speakerSymbols],
  );
  const selectedSpeakers = speakerSymbols.filter((s) => selectedSymbols.some((sel) => sel.id === s.id));
  const targets = selectedSpeakers.length > 0 ? selectedSpeakers : speakerSymbols;
  const shared = sharedMount(
    targets.map((s) => effectiveSpeakerMount(s.speaker, lookup(s.deviceNodeId ?? "", s)?.planSymbol, lookup(s.deviceNodeId ?? "", s)?.acoustics?.mountAim)),
  );
  const patchMount = (p: Partial<FloorplanSpeakerMount>) => {
    runAsSingleUndoStep(() => {
      for (const s of targets) updateFloorplanSymbol(page.id, s.id, { speaker: speakerMountWith(s.speaker, p) });
    });
  };

  // The same scale the sheet and the legend show.
  const key = planKey;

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
            ...key!.model,
          }),
        ]),
      ),
    [key, areas, page.scaleDenominator, page.walls],
  );
  // One selected ceiling loudspeaker is the pattern a listening area is filled with.
  const pattern = selectedSpeakers.length === 1 ? selectedSpeakers[0] : undefined;
  const patternInfo = pattern ? lookup(pattern.deviceNodeId ?? "", pattern) : undefined;
  const patternMount = pattern ? effectiveSpeakerMount(pattern.speaker, patternInfo?.planSymbol, patternInfo?.acoustics?.mountAim) : undefined;
  const layoutFor = (pointsMm: readonly { x: number; y: number }[]) =>
    pattern && patternMount?.aim === "down"
      ? ceilingLayout({ polygonMm: pointsMm, scaleDenominator: page.scaleDenominator, mountHeightM: patternMount.mountHeightM, earHeightM: cfg.earHeightM, acoustics: patternInfo?.acoustics, density })
      : null;
  const distribute = (pointsMm: readonly { x: number; y: number }[]) => {
    const layout = layoutFor(pointsMm);
    if (!pattern || !layout || layout.pointsMm.length === 0) return;
    // The copies are the pattern again — layer, line, mounting — numbered onward. They go
    // onto the floorplan: a Simulationsplan has no symbols of its own.
    const { id: _id, label: _label, seq: _seq, positionMm: _at, ...rest } = pattern;
    const home = symbolHomePageId(page.id, pages);
    runAsSingleUndoStep(() => {
      updateFloorplanSymbol(page.id, pattern.id, { positionMm: layout.pointsMm[0] });
      for (const positionMm of layout.pointsMm.slice(1)) addFloorplanSymbol(home, { ...rest, positionMm });
    });
  };
  const addArea = () => {
    const pointsMm = defaultListeningArea(speakerSymbols.map((s) => s.positionMm), drawingAreaMm(page), page.scaleDenominator);
    addFloorplanListeningArea(page.id, { pointsMm });
  };
  // Measuring points: every band at the seat, from the same loudspeakers and the same model.
  const probes = page.splProbes ?? [];
  const probeSpectra = useMemo(
    () =>
      new Map(
        (key ? probes : []).map((probe) => [
          probe.id,
          splSpectrumDb(key!.speakers, probe.positionMm, {
            scaleDenominator: page.scaleDenominator,
            earHeightM: key!.cfg.earHeightM,
            walls: page.walls ?? [],
            ...key!.model,
          }),
        ]),
      ),
    [key, probes, page.scaleDenominator, page.walls],
  );
  // Speech intelligibility only says something once the room or its noise is in the model.
  const showSti = Boolean(key && (key.model.reverb || cfg.noiseDbA !== undefined));
  const stiOpts = useMemo(
    () => (key && showSti ? { scaleDenominator: page.scaleDenominator, earHeightM: key.cfg.earHeightM, walls: page.walls ?? [], ...key.model, noiseDbA: key.cfg.noiseDbA } : null),
    [key, showSti, page.scaleDenominator, page.walls],
  );
  const areaSti = useMemo(
    () => new Map((stiOpts ? areas : []).map((area) => [area.id, listeningAreaSti(key!.speakers, area.pointsMm, stiOpts!)])),
    [key, areas, stiOpts],
  );
  const probeSti = useMemo(
    () => new Map((stiOpts ? probes : []).map((probe) => [probe.id, stiAt(key!.speakers, probe.positionMm, stiOpts!)])),
    [key, probes, stiOpts],
  );
  const sti = (v: number) => v.toFixed(2).replace(".", decimalMark);
  const stiTone = (v: number) => (v >= 0.6 ? "text-emerald-600" : v >= 0.45 ? "" : "text-amber-600");
  const addProbe = () => {
    // In the middle of the first listening area, or of the loudspeakers, or of the sheet —
    // a little beside the last one, so two new points do not lie on top of each other.
    const sheet = drawingAreaMm(page);
    const around = areas[0]?.pointsMm ?? speakerSymbols.map((s) => s.positionMm);
    const centre = around.length
      ? { x: around.reduce((sum, p) => sum + p.x, 0) / around.length, y: around.reduce((sum, p) => sum + p.y, 0) / around.length }
      : { x: sheet.x + sheet.w / 2, y: sheet.y + sheet.h / 2 };
    addFloorplanSplProbe(page.id, { positionMm: { x: centre.x + probes.length * 8, y: centre.y + probes.length * 8 } });
  };
  const air = cfg.air ?? { celsius: 20, humidityPercent: 60 };
  // The rooms the modes are summed in — shown, because they are found, not drawn.
  const modeRooms = useMemo(
    () =>
      key?.model.modes
        ? roomModesInfo(key.speakers, { scaleDenominator: page.scaleDenominator, earHeightM: key.cfg.earHeightM, walls: page.walls ?? [], ...key.model })
        : [],
    [key, page.scaleDenominator, page.walls],
  );
  const db = (v: number) => v.toFixed(1).replace(".", decimalMark);
  // The figures typed for the room are kept while the switch is off.
  const room = cfg.room ?? { enabled: false, rt60S: 1.2, volumeM3: 500 };
  const criticalM = room.enabled && collected.speakers.length > 0
    ? criticalDistanceM(collected.speakers[0].acoustics, SPEAKER_BANDS_HZ.indexOf(1000), room)
    : null;
  const unit = splUnit(cfg.quantity);
  // The room the loudspeakers stand in, drawn or detected on the floorplan: its area and
  // height are the volume, without typing.
  const planRaum = useMemo(() => {
    const quelle = pages.find((p) => p.id === page.simulationOf);
    if (!quelle || quelle.type !== "floorplan") return undefined;
    const r = raumFuerBeschallung(quelle, speakerSymbols.map((s) => s.positionMm));
    return r?.volumenM3 !== undefined ? r : undefined;
  }, [pages, page.simulationOf, speakerSymbols]);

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
            title={speakerSymbols.length === 0
              ? t("Place a loudspeaker on this floorplan first.")
              : t("The level map is drawn on a plan of its own, the Simulationsplan. It takes this floorplan's building and loudspeakers and follows every change made here.")}
            onClick={() => addSimulationPage(page.id)}>
            {sims.length === 0 ? t("Create Simulationsplan") : t("Create another Simulationsplan")}
          </button>
        </div>
      </details>
    );
  }

  const quantityLabel = (q: FloorplanSplMap["quantity"]) =>
    q === "A" ? t("Broadband, A-weighted") : q === "C" ? t("Broadband, C-weighted") : q >= 1000 ? `${q / 1000} kHz` : `${q} Hz`;

  return (
    <details className="border-t border-[var(--color-border)]" open data-testid="spl-section">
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
            {collected.muted.length > 0 && (
              <> · <span data-testid="spl-muted">{t("{n} hidden", { n: collected.muted.length })}</span></>
            )}
            {collected.assumedPower.length > 0 && (
              <> · <span className="text-amber-600">{t("{n} at an assumed 1 W", { n: collected.assumedPower.length })}</span></>
            )}
          </p>
        )}

        <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={t("Where each loudspeaker is 6 dB below its axis at 2 kHz, from its own data.")}>
          <input type="checkbox" data-testid="spl-coverage" checked={cfg.coverage !== false} onChange={(e) => patchMap({ coverage: e.target.checked ? undefined : false })} />
          <span>{t("Coverage cones")}</span>
        </label>

        <label className={ROW}>
          <span className={LABEL}>{t("Shows")}</span>
          <select
            data-testid="spl-quantity"
            className={`flex-1 min-w-0 ${FIELD}`}
            value={String(cfg.quantity)}
            onChange={(e) => patchMap({ quantity: e.target.value === "A" || e.target.value === "C" ? e.target.value : (Number(e.target.value) as FloorplanSplMap["quantity"]) })}
          >
            {QUANTITIES.map((q) => <option key={q} value={String(q)}>{quantityLabel(q)}</option>)}
          </select>
        </label>

        <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
          <input type="checkbox" data-testid="spl-coherent" checked={Boolean(cfg.coherent)} onChange={(e) => patchMap({ coherent: e.target.checked })} />
          <span>{t("Show cancellations")}</span>
          <HelpTip>{t("Adds the loudspeakers with the phase of their path lengths instead of as energy. Where two loudspeakers on the same signal are equally far away they reinforce each other; beside that they cancel. Clear at low frequencies, washed out at high ones. It assumes the same signal on all loudspeakers; delay and polarity are set per loudspeaker under Mounting. EASE Focus draws the energy sum, which is this switch turned off.")}</HelpTip>
        </label>

        {cfg.coherent && (
          <>
            <label className="flex items-center gap-1.5 pl-4 text-[var(--color-text-muted)]">
              <input type="checkbox" data-testid="spl-narrow" checked={Boolean(cfg.narrow)} onChange={(e) => patchMap({ narrow: e.target.checked })} />
              <span>{t("Third-octave instead of octave")}</span>
              <HelpTip>{t("Averages the phase over a third-octave around the band's centre instead of the whole octave. Notches stay deep further from the loudspeakers — the sharper picture a subwoofer set-up is judged by.")}</HelpTip>
            </label>
            <label className="flex items-center gap-1.5 pl-4 text-[var(--color-text-muted)]">
              <input type="checkbox" data-testid="spl-reflect" checked={Boolean(cfg.reflectWalls)} onChange={(e) => patchMap({ reflectWalls: e.target.checked })} />
              <span>{t("Walls reflect (up to 250 Hz)")}</span>
              <HelpTip>{t("The plan's walls act as mirrors in the bands up to 250 Hz: a wall right behind a subwoofer makes it louder, a wall a quarter wavelength behind it digs a hole in front of it, and a right-angled corner adds the bounce off both walls. Each loudspeaker is mirrored in its six nearest walls.")}</HelpTip>
            </label>
            <label className="flex items-center gap-1.5 pl-4 text-[var(--color-text-muted)]">
              <input type="checkbox" data-testid="spl-reflect-floor" checked={Boolean(cfg.reflectFloor)} onChange={(e) => patchMap({ reflectFloor: e.target.checked })} />
              <span>{t("Floor reflects (up to 250 Hz)")}</span>
              <HelpTip>{t("The floor acts as a mirror for every loudspeaker in the bands up to 250 Hz: a flown one gets a second arrival off the floor, and a notch where that is half a wavelength late. A loudspeaker up to 0.5 m above the floor is always mirrored in it, also without phase — that is the almost 6 dB a subwoofer gains on the floor.")}</HelpTip>
            </label>
            <label className="flex items-center gap-1.5 pl-4 text-[var(--color-text-muted)]">
              <input type="checkbox" data-testid="spl-reflect-ceiling" checked={Boolean(cfg.reflectCeiling)} onChange={(e) => patchMap({ reflectCeiling: e.target.checked })} />
              <span>{t("Ceiling reflects (up to 250 Hz)")}</span>
            </label>
            <label className="flex items-center gap-1.5 pl-4 text-[var(--color-text-muted)]">
              <input type="checkbox" data-testid="spl-modes" checked={Boolean(cfg.modes)} onChange={(e) => patchMap({ modes: e.target.checked })} />
              <span>{t("Room modes")}</span>
              <HelpTip>{t("Rectangular rooms only: the walls left, right, above and below a loudspeaker on the sheet are taken as its room. In the low bands the room's resonances replace the mirrors and the reverberation; they ring down with the reverb time typed below.")}</HelpTip>
            </label>
            {(cfg.reflectCeiling || cfg.modes) && (
              <label className={`${ROW} pl-4`}>
                <span className={LABEL}>{t("Room height")}</span>
                <NumberField className={`w-14 ${FIELD}`} digits={2} min={0.5} value={page.simulation?.roomHeightM} testId="spl-ceiling-height"
                  onCommit={(v) => { if (v === undefined || v <= 30) updateFloorplanSimulation(page.id, { roomHeightM: v }); }} />
                <span style={{ fontSize: 10 }}>m</span>
              </label>
            )}
            {cfg.modes && key && (modeRooms.length === 0 ? (
              <p className="pl-4 text-amber-600 leading-snug" style={{ fontSize: 10 }} data-testid="spl-modes-none">
                {t("No closed rectangular room around a loudspeaker.")}
              </p>
            ) : modeRooms.map((info, i) => (
              <p key={i} className="pl-4 text-[var(--color-text-muted)] leading-snug tabular-nums" style={{ fontSize: 10 }} data-testid={`spl-modes-room-${i}`}>
                {db(info.room.lxM)} × {db(info.room.lyM)} × {db(info.room.lzM)} m
                {info.bandsHz.length > 0
                  ? <> · {t("modes up to {hz} Hz", { hz: info.bandsHz[info.bandsHz.length - 1] })}</>
                  : <> · <span className="text-amber-600">{t("too large for modes")}</span></>}
                <br />
                {axialModesHz(info.room, speedOfSoundMs(air.celsius), 250).slice(0, 6).map((m) => Math.round(m.hz)).join(" · ")} Hz
              </p>
            )))}
          </>
        )}

        <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
          <input type="checkbox" data-testid="spl-room" checked={Boolean(room.enabled)} onChange={(e) => patchMap({ room: { ...room, enabled: e.target.checked } })} />
          <span>{t("Room reverberation")}</span>
          <HelpTip>{t("Adds the room's reverberant level to the direct sound: the same everywhere, from the loudspeakers' sound power, the room's volume and its reverberation time (Sabine). It shows how far the direct sound stays above the room — not echoes, not the room's modes.")}</HelpTip>
        </label>
        {room.enabled && (
          <>
            <label className={`${ROW} pl-4`}>
              <span className={LABEL}>{t("Reverb time")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={1} min={0.1} value={room.rt60S} testId="spl-room-rt60"
                onCommit={(v) => { if (v !== undefined && v <= 20) patchMap({ room: { ...room, rt60S: v } }); }} />
              <span style={{ fontSize: 10 }}>s</span>
            </label>
            <label className={`${ROW} pl-4`}>
              <span className={LABEL}>{t("Volume")}</span>
              <NumberField className={`w-16 ${FIELD}`} digits={0} min={1} value={room.volumeM3} testId="spl-room-volume"
                onCommit={(v) => { if (v !== undefined) patchMap({ room: { ...room, volumeM3: v } }); }} />
              <span style={{ fontSize: 10 }}>m³</span>
              {planRaum && planRaum.volumenM3 !== room.volumeM3 && (
                <button type="button" className="ml-1 px-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] truncate" style={{ fontSize: 10, maxWidth: 90 }}
                  data-testid="spl-room-from-plan"
                  title={t("Take the volume from the room {name}: {area} m² × {height} m = {volume} m³", { name: raumTitel(planRaum.room), area: db(planRaum.flaecheM2), height: db(planRaum.hoeheM!), volume: planRaum.volumenM3! })}
                  onClick={(e) => {
                    e.preventDefault();
                    patchMap({ room: { ...room, volumeM3: planRaum.volumenM3! } });
                    if (page.simulation?.roomHeightM === undefined) updateFloorplanSimulation(page.id, { roomHeightM: planRaum.hoeheM });
                  }}>
                  {raumTitel(planRaum.room)}
                </button>
              )}
            </label>
            {criticalM !== null && (
              <p className="pl-4 text-[var(--color-text-muted)] leading-snug" style={{ fontSize: 10 }} data-testid="spl-room-critical"
                title={t("Direct sound and room are equal {m} m in front of a loudspeaker (critical distance at 1 kHz).", { m: db(criticalM) })}>
                {t("Critical distance {m} m (1 kHz)", { m: db(criticalM) })}
              </p>
            )}
          </>
        )}

        <label className={ROW} title={t("Background noise in the room, A-weighted. With it or with the room's reverberation, listening areas and measuring points show the speech transmission index (STI) — an estimate.")}>
          <span className={LABEL}>{t("Noise")}</span>
          <NumberField className={`w-14 ${FIELD}`} digits={0} min={0} value={cfg.noiseDbA} testId="spl-noise"
            onCommit={(v) => { if (v === undefined || v <= 120) patchMap({ noiseDbA: v }); }} />
          <span style={{ fontSize: 10 }}>dB(A)</span>
        </label>

        <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
          <input type="checkbox" data-testid="spl-at-max" checked={Boolean(cfg.atMax)} onChange={(e) => patchMap({ atMax: e.target.checked })} />
          <span>{t("At maximum level")}</span>
          <HelpTip>{t("Draws every loudspeaker at the highest level its data allows instead of at its tap — what the system can deliver at most. Loudspeakers whose data states no maximum stay at their tap.")}</HelpTip>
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

        <div className={ROW} title={t("Temperature and relative humidity of the air. Cold or dry air takes more of the highs over a distance; the temperature also sets the speed of sound. 20 °C and 60 % is what EASE Focus assumes.")}>
          <span className={LABEL}>{t("Air")}</span>
          <NumberField className={`w-11 ${FIELD}`} digits={0} min={-30} value={air.celsius} testId="spl-air-temp"
            onCommit={(v) => { if (v !== undefined && v <= 50) patchMap({ air: { ...air, celsius: v } }); }} />
          <span style={{ fontSize: 10 }}>°C</span>
          <NumberField className={`w-11 ${FIELD}`} digits={0} min={5} value={air.humidityPercent} testId="spl-air-humidity"
            onCommit={(v) => { if (v !== undefined && v <= 100) patchMap({ air: { ...air, humidityPercent: v } }); }} />
          <span style={{ fontSize: 10 }}>% {t("r.h.")}</span>
        </div>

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
                  <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                    <input type="checkbox" data-testid={`spl-area-slope-${area.id}`} checked={Boolean(area.slope)}
                      onChange={(e) => updateFloorplanListeningArea(page.id, area.id, { slope: e.target.checked ? { fromM: 0, toM: 2, directionDeg: 0 } : undefined })} />
                    <span>{t("Rising floor (grandstand)")}</span>
                    <HelpTip>{t("The floor of this area rises evenly in one direction, like a grandstand or a raked auditorium. Give the height of the floor at the front and at the back; the listeners' ears are the listening height above it. The map and the figures inside the area follow the slope.")}</HelpTip>
                  </label>
                  {area.slope && (
                    <div className="flex flex-wrap items-center gap-1 pl-4 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                      <span>{t("at the front")}</span>
                      <NumberField className={`w-11 ${FIELD}`} digits={2} min={0} value={area.slope.fromM} testId={`spl-area-slope-from-${area.id}`}
                        onCommit={(v) => { if (v !== undefined && v <= 50) updateFloorplanListeningArea(page.id, area.id, { slope: { ...area.slope!, fromM: v } }); }} />
                      <span>m · {t("at the back")}</span>
                      <NumberField className={`w-11 ${FIELD}`} digits={2} min={0} value={area.slope.toM} testId={`spl-area-slope-to-${area.id}`}
                        onCommit={(v) => { if (v !== undefined && v <= 50) updateFloorplanListeningArea(page.id, area.id, { slope: { ...area.slope!, toM: v } }); }} />
                      <span>m · {t("rises towards")}</span>
                      {([[0, "→"], [90, "↓"], [180, "←"], [270, "↑"]] as const).map(([deg, arrow]) => (
                        <button key={deg} type="button" data-testid={`spl-area-slope-dir-${area.id}-${deg}`}
                          className={`px-1 rounded border cursor-pointer ${area.slope!.directionDeg === deg ? "border-emerald-500 text-emerald-600 font-semibold" : "border-[var(--color-border)]"}`}
                          onClick={() => updateFloorplanListeningArea(page.id, area.id, { slope: { ...area.slope!, directionDeg: deg } })}>
                          {arrow}
                        </button>
                      ))}
                      <NumberField className={`w-11 ${FIELD}`} digits={0} min={0} value={area.slope.directionDeg} testId={`spl-area-slope-angle-${area.id}`}
                        title={t("Direction on the sheet in degrees, clockwise, 0 = to the right.")}
                        onCommit={(v) => { if (v !== undefined && v < 360) updateFloorplanListeningArea(page.id, area.id, { slope: { ...area.slope!, directionDeg: v } }); }} />
                      <span>°</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                    <span>{t("Target")}</span>
                    <NumberField className={`w-11 ${FIELD}`} digits={0} min={0} value={area.targetDb} testId={`spl-area-target-${area.id}`}
                      onCommit={(v) => { if (v === undefined || v <= 140) updateFloorplanListeningArea(page.id, area.id, { targetDb: v }); }} />
                    <span>{unit}</span>
                    {f && f.silentFraction < 1 && area.targetDb !== undefined && (
                      <strong className={f.meanDb >= area.targetDb - 0.05 ? "text-emerald-600" : "text-amber-600"} data-testid={`spl-area-target-gap-${area.id}`}>
                        {f.meanDb >= area.targetDb ? "+" : "−"}{db(Math.abs(f.meanDb - area.targetDb))} dB
                      </strong>
                    )}
                  </div>
                  {(() => {
                    const layout = layoutFor(area.pointsMm);
                    return (
                      <div className="flex flex-wrap items-center gap-1 text-[var(--color-text-muted)]" style={{ fontSize: 10 }}>
                        <button type="button" data-testid={`spl-area-distribute-${area.id}`}
                          className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:border-emerald-400 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                          disabled={!layout || layout.pointsMm.length === 0}
                          title={layout ? undefined : t("Select one ceiling loudspeaker as the pattern first.")}
                          onClick={() => distribute(area.pointsMm)}>
                          {t("Distribute loudspeakers")}
                        </button>
                        <select data-testid={`spl-area-density-${area.id}`} className={FIELD} value={density} onChange={(e) => setDensity(e.target.value as LayoutDensity)}>
                          {LAYOUT_DENSITIES.map((d) => (
                            <option key={d} value={d}>{d === "edge" ? t("wide") : d === "overlap" ? t("medium") : t("dense")}</option>
                          ))}
                        </select>
                        {layout && layout.pointsMm.length > 0 && (
                          <span className="tabular-nums" data-testid={`spl-area-layout-${area.id}`}>{layout.pointsMm.length} × · {db(layout.spacingM)} m</span>
                        )}
                      </div>
                    );
                  })()}
                  {f && f.silentFraction < 1 ? (
                    <>
                    <p className="text-[var(--color-text-muted)] leading-snug tabular-nums" style={{ fontSize: 10 }} data-testid={`spl-area-figures-${area.id}`}>
                      {t("mean")} <strong>{db(f.meanDb)}</strong> {unit} · {db(f.minDb)} … {db(f.maxDb)} · {t("spread")} {db(f.spreadDb)} dB
                      <br />
                      <strong className={f.within3DbFraction >= 0.9 ? "text-emerald-600" : f.within3DbFraction >= 0.7 ? "" : "text-amber-600"}>
                        {Math.round(f.within3DbFraction * 100)}%
                      </strong>{" "}
                      {t("within ±3 dB")}
                      {f.silentFraction > 0 && <> · <span className="text-amber-600">{Math.round(f.silentFraction * 100)}% {t("not reached")}</span></>}
                      {areaSti.get(area.id) && (
                        <span data-testid={`spl-area-sti-${area.id}`}>
                          <br />
                          STI <strong className={stiTone(areaSti.get(area.id)!.mean)}>{sti(areaSti.get(area.id)!.mean)}</strong> · {sti(areaSti.get(area.id)!.min)} … {sti(areaSti.get(area.id)!.max)}
                        </span>
                      )}
                    </p>
                    {/* How the area is spread over the levels, loudest on top like the colour key. */}
                    <div className="flex flex-col gap-px pt-0.5" data-testid={`spl-area-distribution-${area.id}`} title={t("Share of the area at each level")}>
                      {[...f.distribution].reverse().map((step) => (
                        <div key={step.fromDb} className="flex items-center gap-1 text-[var(--color-text-muted)] tabular-nums" style={{ fontSize: 9 }}>
                          <span className="shrink-0 w-12 text-right">{step.fromDb} … {step.fromDb + 3}</span>
                          <span className="flex-1 min-w-0 h-2 rounded-sm bg-[var(--color-border)] overflow-hidden">
                            <span className="block h-full" style={{ width: `${Math.round(step.fraction * 100)}%`, background: (key && splColor(step.fromDb + 1.5, key.topDb)) || "#94a3b8" }} />
                          </span>
                          <span className="shrink-0 w-7 text-right">{Math.round(step.fraction * 100)}%</span>
                        </div>
                      ))}
                    </div>
                    </>
                  ) : (
                    <p className="text-amber-600 leading-snug" style={{ fontSize: 10 }}>{t("No loudspeaker reaches this area.")}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {cfg.visible && (
          <div className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-[var(--color-border)]" data-testid="spl-probes">
            <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
              <strong>{t("Measuring points")}</strong>
              <HelpTip>{t("A seat whose level is reported in every octave band — the frequency response of the whole system there, with everything switched on above (cancellations, walls, room, air). Drag the point on the sheet to another seat. The bars are unweighted band levels; the figure beside the name is the A-weighted sum.")}</HelpTip>
              <button type="button" data-testid="spl-probe-add" className="ml-auto text-emerald-600 font-semibold cursor-pointer" style={{ fontSize: 10 }} onClick={addProbe}>
                + {t("Add")}
              </button>
            </p>
            {probes.map((probe, i) => {
              const spectrum = probeSpectra.get(probe.id);
              const heard = spectrum ? spectrum.bandsDb.filter((v) => Number.isFinite(v)) : [];
              const top = heard.length ? Math.ceil(Math.max(...heard) / 6) * 6 : 0;
              const RANGE = 36;
              return (
                <div key={probe.id} className="flex flex-col gap-0.5" data-testid={`spl-probe-row-${probe.id}`}>
                  <div className="flex items-center gap-1">
                    <input
                      className={`flex-1 min-w-0 ${FIELD}`}
                      defaultValue={probe.name ?? ""}
                      key={`${probe.id}:${probe.name ?? ""}`}
                      placeholder={`M${i + 1}`}
                      aria-label={t("Name of the measuring point")}
                      onBlur={(e) => { if (e.target.value !== (probe.name ?? "")) updateFloorplanSplProbe(page.id, probe.id, { name: e.target.value }); }}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    />
                    {spectrum && Number.isFinite(spectrum.aDb) && (
                      <strong className="shrink-0 tabular-nums text-[var(--color-text-muted)]" style={{ fontSize: 10 }} data-testid={`spl-probe-a-${probe.id}`}>
                        {db(spectrum.aDb)} dB(A)
                      </strong>
                    )}
                    {typeof probeSti.get(probe.id) === "number" && (
                      <span className={`shrink-0 tabular-nums ${stiTone(probeSti.get(probe.id)!) || "text-[var(--color-text-muted)]"}`} style={{ fontSize: 10 }} data-testid={`spl-probe-sti-${probe.id}`}>
                        STI {sti(probeSti.get(probe.id)!)}
                      </span>
                    )}
                    <button type="button" className="shrink-0 px-1 text-[var(--color-text-muted)] hover:text-red-600 cursor-pointer" title={t("Remove this measuring point")}
                      data-testid={`spl-probe-remove-${probe.id}`} onClick={() => removeFloorplanSplProbe(page.id, probe.id)}>×</button>
                  </div>
                  {heard.length > 0 ? (
                    <div className="flex items-end gap-px" style={{ height: 62 }} data-testid={`spl-probe-spectrum-${probe.id}`}>
                      {spectrum!.bandsDb.map((level, b) => {
                        const hz = SPEAKER_BANDS_HZ[b];
                        const share = Number.isFinite(level) ? Math.max(0.03, Math.min(1, 1 - (top - level) / RANGE)) : 0;
                        return (
                          <div key={hz} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full text-[var(--color-text-muted)] tabular-nums" style={{ fontSize: 8 }}
                            title={Number.isFinite(level) ? `${hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`}: ${db(level)} dB · ${db(level + A_WEIGHTING_DB[hz])} dB(A) · ${db(level + C_WEIGHTING_DB[hz])} dB(C)` : undefined}>
                            <span>{Number.isFinite(level) ? Math.round(level) : "–"}</span>
                            <span className="w-full rounded-t-sm" style={{ height: `${share * 38}px`, background: cfg.quantity === hz ? "#059669" : "#64748b" }} />
                            <span>{hz >= 1000 ? `${hz / 1000}k` : hz}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-amber-600 leading-snug" style={{ fontSize: 10 }}>{t("No loudspeaker reaches this point.")}</p>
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

        {speakerGroups.length > 0 && (
          <div className="flex flex-col gap-1 pt-1.5 mt-0.5 border-t border-[var(--color-border)]" data-testid="spl-speaker-groups">
            <p className="text-[var(--color-text-muted)] leading-snug flex items-center gap-1">
              <strong>{t("Loudspeakers")}</strong>
              <HelpTip>{t("Hide a group to see what the others do alone — the subwoofers without the tops, one zone without the next. Hidden loudspeakers are left out of the level map and drawn pale; single loudspeakers are hidden under Mounting.")}</HelpTip>
            </p>
            {speakerGroups.map(({ group, symbols, hidden }) => (
              <button key={group.id} type="button" data-testid={`spl-group-toggle-${group.id}`} aria-pressed={hidden === symbols.length}
                className="flex items-center gap-1.5 text-left cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                title={hidden === symbols.length ? t("Show these loudspeakers") : t("Hide these loudspeakers")}
                onClick={() => {
                  const mute = hidden < symbols.length;
                  runAsSingleUndoStep(() => {
                    for (const s of symbols) updateFloorplanSymbol(page.id, s.id, { speaker: speakerMountWith(s.speaker, { muted: mute }) });
                  });
                }}>
                <span className="shrink-0 w-4 text-center" style={{ opacity: hidden === symbols.length ? 0.35 : 1 }}>{hidden === symbols.length ? "◌" : "👁"}</span>
                <span className="shrink-0 rounded-full" style={{ width: 8, height: 8, background: group.color ?? "#64748b" }} />
                <span className={`flex-1 min-w-0 truncate ${hidden === symbols.length ? "line-through opacity-60" : ""}`}>{group.label}</span>
                <span className="shrink-0 tabular-nums" style={{ fontSize: 10 }}>{hidden > 0 && hidden < symbols.length ? `${symbols.length - hidden}/${symbols.length}` : symbols.length}</span>
              </button>
            ))}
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
            <label className={ROW} title={t("Level trim on the loudspeaker, in dB.")}>
              <span className={LABEL}>{t("Gain")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={1} min={SPEAKER_MOUNT_LIMITS.gainDb.min} value={shared.gainDb} testId="spl-mount-gain"
                onCommit={(v) => patchMount({ gainDb: v })} />
              <span style={{ fontSize: 10 }}>dB</span>
            </label>
            <label className={ROW} title={t("Delay on the loudspeaker's signal. It shows with “Show cancellations”: 1 ms is 34 cm of path.")}>
              <span className={LABEL}>{t("Delay")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={2} min={SPEAKER_MOUNT_LIMITS.delayMs.min} value={shared.delayMs} testId="spl-mount-delay"
                onCommit={(v) => patchMount({ delayMs: v })} />
              <span style={{ fontSize: 10 }}>ms</span>
            </label>
            <label className={ROW} title={t("Crossover on the loudspeaker, 24 dB per octave: a low-pass for a subwoofer (80 to 120 Hz), a high-pass for the tops above it. Empty: full range, as the manufacturer's data describes the cabinet.")}>
              <span className={LABEL}>{t("Low-pass")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={0} min={SPEAKER_MOUNT_LIMITS.crossoverHz.min} value={shared.lowPassHz} testId="spl-mount-lowpass"
                onCommit={(v) => patchMount({ lowPassHz: v })} />
              <span style={{ fontSize: 10 }}>Hz</span>
            </label>
            <label className={ROW} title={t("Crossover on the loudspeaker, 24 dB per octave: a low-pass for a subwoofer (80 to 120 Hz), a high-pass for the tops above it. Empty: full range, as the manufacturer's data describes the cabinet.")}>
              <span className={LABEL}>{t("High-pass")}</span>
              <NumberField className={`w-14 ${FIELD}`} digits={0} min={SPEAKER_MOUNT_LIMITS.crossoverHz.min} value={shared.highPassHz} testId="spl-mount-highpass"
                onCommit={(v) => patchMount({ highPassHz: v })} />
              <span style={{ fontSize: 10 }}>Hz</span>
            </label>
            <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={t("Reverses the loudspeaker's polarity — one half of a cardioid subwoofer set-up. It shows with “Show cancellations”.")}>
              <input type="checkbox" data-testid="spl-mount-invert" checked={shared.invert === true}
                ref={(el) => { if (el) el.indeterminate = shared.invert === undefined; }}
                onChange={(e) => patchMount({ invert: e.target.checked })} />
              <span>{t("Polarity reversed")}</span>
            </label>
            <label className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={t("Switches the loudspeaker off in the simulation: it is left out of the level map and drawn pale. On the floorplan nothing changes.")}>
              <input type="checkbox" data-testid="spl-mount-muted" checked={shared.muted === true}
                ref={(el) => { if (el) el.indeterminate = shared.muted === undefined; }}
                onChange={(e) => patchMount({ muted: e.target.checked })} />
              <span>{t("Hidden — not in the map")}</span>
            </label>
          </div>
        )}
      </div>
    </details>
  );
}
