import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { acousticsFromGllTables, type GllImportProblem, type GllImportResult } from "../gllViewerImport";
import { acousticsBrandOf, libraryAcousticsFor, loadSpeakerAcoustics } from "../speakerAcousticsData";
import { datasheetAcoustics } from "../speakerSpl";
import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec } from "../types";

interface Props {
  deviceType: string;
  manufacturer: string;
  modelNumber: string;
  /** The data the form holds: the device's own or its template's. */
  value: SpeakerAcousticSpec | undefined;
  onChange: (next: SpeakerAcousticSpec | undefined) => void;
}

const INPUT = "w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-blue-500";
const BUTTON = "px-2 py-1 text-xs rounded border border-[var(--color-border)] hover:border-blue-500 cursor-pointer";
const FIELD_LABEL = "block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5";

/**
 * A loudspeaker's acoustic data in the device editor (SPEC-lautsprecher-pegel.md): where
 * it comes from, importing the tables the EASE GLL Viewer exports, or building it from
 * the two figures a datasheet states.
 *
 * Shown for loudspeakers, and for anything that already carries such data so it can be
 * seen and removed.
 */
export default function DeviceAcousticsFields({ deviceType, manufacturer, modelNumber, value, onChange }: Props) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [result, setResult] = useState<GllImportResult | null>(null);
  const [sensitivity, setSensitivity] = useState("");
  const [coverage, setCoverage] = useState("");

  // What the maker's data file has for this model — fetched to say so here; the plan
  // fetches it for itself when it draws.
  const brand = acousticsBrandOf(manufacturer);
  const [, setLibraryTick] = useState(0);
  useEffect(() => {
    if (!brand) return;
    let live = true;
    void loadSpeakerAcoustics([brand]).then(() => { if (live) setLibraryTick((n) => n + 1); }, () => undefined);
    return () => { live = false; };
  }, [brand]);
  const fromLibrary = libraryAcousticsFor(manufacturer, modelNumber);

  const dt = deviceType.toLowerCase();
  const isSpeaker = dt === "speaker" || dt === "subwoofer";
  if (!isSpeaker && !value) return null;

  const problemText = (p: GllImportProblem): string => {
    switch (p.code) {
      case "unreadable": return t("{file}: not a table of the EASE GLL Viewer.", { file: p.file });
      case "wrong-model": return t("{file}: belongs to {found}, not to {expected}.", { file: p.file, found: p.found ?? "?", expected: p.expected ?? "?" });
      case "wrong-bandwidth": return t("{file}: exported at {found} — it has to be {expected}.", { file: p.file, found: p.found ?? "?", expected: p.expected ?? "?" });
      case "wrong-frequency": return t("{file}: {found} is not an octave band.", { file: p.file, found: p.found ?? "?" });
      case "wrong-steps": return t("{file}: {found} rows — the balloon has to be calculated at 5°, which gives {expected}.", { file: p.file, found: p.found ?? "?", expected: p.expected ?? "?" });
      case "duplicate": return t("{file}: a second table for {found} — left out.", { file: p.file, found: p.found ?? "?" });
    }
  };

  const importFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = await Promise.all(Array.from(list).map(async (f) => ({ name: f.name, text: await f.text() })));
    const today = new Date().toISOString().slice(0, 10);
    const imported = acousticsFromGllTables(files, {
      model: modelNumber.trim() || undefined,
      origin: { viewer: "EASE GLL Viewer", date: today },
    });
    setResult(imported);
    if (imported.acoustics) onChange(imported.acoustics);
    if (fileRef.current) fileRef.current.value = "";
  };

  const sens = Number(sensitivity.replace(",", "."));
  const cov = Number(coverage.replace(",", "."));
  const datasheetOk = sensitivity.trim() !== "" && coverage.trim() !== "" && sens >= 50 && sens <= 130 && cov >= 10 && cov <= 360;

  const shown = value ?? fromLibrary;
  const bands = shown ? SPEAKER_BANDS_HZ.filter((_, i) => Number.isFinite(shown.sensitivityDb[i])) : [];
  const at1k = shown?.sensitivityDb[SPEAKER_BANDS_HZ.indexOf(1000)];
  const hz = (f: number) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`);

  return (
    <details className="text-xs" open={Boolean(value)} data-testid="device-acoustics">
      <summary
        className="cursor-pointer text-[var(--color-text-secondary)] hover:text-[var(--color-text)] select-none py-1"
        title={t("Sensitivity and directivity of the loudspeaker. Feeds the level map on loudspeaker plans.")}
      >
        {value ? t("Acoustic data") : t("Acoustic data (level map on loudspeaker plans)")}
      </summary>
      <div className="flex flex-col gap-2 pt-1 pl-2">
        {shown ? (
          <p className="text-[var(--color-text-muted)] leading-snug" data-testid="device-acoustics-summary">
            {value
              ? shown.source === "gll" ? t("Measured directivity from the manufacturer's GLL file.") : t("Built from datasheet figures — the same pattern in every band.")
              : t("From the manufacturer's data file kept with the app (GLL). Nothing needs to be imported for this model.")}{" "}
            {Number.isFinite(at1k) && <>{t("Sensitivity at 1 kHz:")} <strong>{(at1k as number).toFixed(1)} dB</strong>. </>}
            {bands.length > 0 && <>{t("Bands:")} {hz(bands[0])} – {hz(bands[bands.length - 1])}. </>}
            {shown.origin?.file && <>{shown.origin.file}{shown.origin.variant ? ` (${shown.origin.variant})` : ""}. </>}
            {shown.origin?.date && <>{shown.origin.date}.</>}
          </p>
        ) : (
          <p className="text-[var(--color-text-muted)] leading-snug">
            {t("No acoustic data yet — this loudspeaker is left out of the level map.")}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,text/plain"
            multiple
            className="hidden"
            data-testid="device-acoustics-files"
            onChange={(e) => void importFiles(e.target.files)}
          />
          <button type="button" className={BUTTON} onClick={() => fileRef.current?.click()}
            title={t("Pick all tables of this loudspeaker at once: the nine polar tables (1/1 octave, balloon at 5°), sensitivity and maximum SPL, as the EASE GLL Viewer writes them with File → Send Table To → File.")}>
            {t("Import GLL Viewer tables…")}
          </button>
          {value && (
            <button type="button" className={BUTTON} data-testid="device-acoustics-remove" onClick={() => { onChange(undefined); setResult(null); }}>
              {t("Remove")}
            </button>
          )}
        </div>

        {result && (
          <div className="leading-snug" data-testid="device-acoustics-result">
            {result.acoustics ? (
              <p className="text-emerald-600">
                {t("Imported: {model}, {n} of 9 bands.", { model: result.model ?? "?", n: 9 - result.missing.polarBandsHz.length })}
              </p>
            ) : (
              <p className="text-red-600">{t("Nothing imported — a sensitivity table and at least one polar table are needed.")}</p>
            )}
            {result.missing.polarBandsHz.length > 0 && result.acoustics && (
              <p className="text-amber-600">{t("No polar table for: {bands}. These bands stay silent.", { bands: result.missing.polarBandsHz.map(hz).join(", ") })}</p>
            )}
            {result.missing.sensitivity && <p className="text-amber-600">{t("The sensitivity table is missing.")}</p>}
            {result.missing.maxSpl && result.acoustics && <p className="text-[var(--color-text-muted)]">{t("No maximum SPL table — the map works without it.")}</p>}
            {result.problems.map((p, i) => <p key={i} className="text-amber-600">{problemText(p)}</p>)}
          </div>
        )}

        <div>
          <div className="text-[10px] text-[var(--color-text-muted)] mb-1">{t("Or from the datasheet, when there is no GLL")}</div>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
            <div title={t("Sound pressure level at 1 W / 1 m (2.83 V), as the datasheet states it.")}>
              <label className={FIELD_LABEL}>{t("Sensitivity (dB)")}</label>
              <input className={INPUT} inputMode="decimal" value={sensitivity} placeholder="90" data-testid="device-acoustics-sensitivity"
                onChange={(e) => setSensitivity(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            </div>
            <div title={t("Nominal coverage angle: the full cone, -6 dB at its edge. For a ceiling speaker typically 90° to 180°.")}>
              <label className={FIELD_LABEL}>{t("Coverage (°)")}</label>
              <input className={INPUT} inputMode="decimal" value={coverage} placeholder="120" data-testid="device-acoustics-coverage"
                onChange={(e) => setCoverage(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            </div>
            <button type="button" className={`${BUTTON} disabled:opacity-40 disabled:cursor-default`} disabled={!datasheetOk} data-testid="device-acoustics-datasheet"
              onClick={() => {
                onChange(datasheetAcoustics({ sensitivityDb: sens, coverageDeg: cov, note: t("Datasheet: {s} dB, {c}°", { s: sens, c: cov }) }));
                setResult(null);
              }}>
              {t("Use")}
            </button>
          </div>
        </div>
      </div>
    </details>
  );
}
