/**
 * Where a loudspeaker's acoustic data comes from (SPEC-lautsprecher-pegel.md).
 *
 * Three places, in this order:
 *   1. the device's own data — rare, an override for this one loudspeaker;
 *   2. the template's — imported in the device dialog, or entered off the datasheet;
 *   3. the maker's data file — src/devices/acoustics/<maker>.json, generated from the
 *      manufacturer's GLL files by tools/gll-export.
 *
 * The data files are not part of the start-up bundle: a loudspeaker's pattern is some
 * 1300 numbers, and a maker's whole range is of no interest until a plan shows a level
 * map. `loadSpeakerAcoustics` fetches a maker's file on demand; lookups are synchronous
 * and simply find nothing until then.
 *
 * The data is deliberately not copied onto the device the way the load data is. Twenty
 * ceiling speakers would carry twenty copies of the same pattern in the project file.
 */

import { SPEAKER_BANDS_HZ, type SpeakerAcousticSpec, type SpeakerBalloon } from "./types";

/** Makers with a data file, built by tools/gll-export from their GLL files. */
export type AcousticsBrand = "audac" | "bose" | "voice-acoustic";
export const ACOUSTICS_BRANDS: AcousticsBrand[] = ["audac", "bose", "voice-acoustic"];

const LOADERS: Record<AcousticsBrand, () => Promise<{ default: unknown }>> = {
  audac: () => import("./devices/acoustics/audac.json"),
  bose: () => import("./devices/acoustics/bose.json"),
  "voice-acoustic": () => import("./devices/acoustics/voice-acoustic.json"),
};

/** How a maker is written on a device (compared without case, blanks and dashes) → its
 *  data file. */
const BRAND_NAMES: Record<string, AcousticsBrand> = {
  audac: "audac",
  bose: "bose",
  boseprofessional: "bose",
  voiceacoustic: "voice-acoustic",
};

const POLAR_ROWS = 72;

/** Model names as they are compared: "VIRO 5", "viro-5" and "VIRO5" are one model. */
export function acousticsModelKey(name: string | undefined): string {
  return (name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** The data file a maker's loudspeakers are in, if we keep one. */
export function acousticsBrandOf(manufacturer: string | undefined): AcousticsBrand | undefined {
  return BRAND_NAMES[acousticsModelKey(manufacturer)];
}

/**
 * Acoustic data as it comes out of JSON — a data file, a template from Odoo, an imported
 * library — checked and repaired into what the computation expects. JSON has no NaN, so a
 * band the data does not carry arrives as null and is put back here.
 *
 * Undefined for anything a level could not be computed from: better no map for a
 * loudspeaker than a map from half a pattern.
 */
export function sanitizeSpeakerAcoustics(raw: unknown): SpeakerAcousticSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const bands = SPEAKER_BANDS_HZ.length;
  if (o.source !== "gll" && o.source !== "datasheet") return undefined;

  const levels = (v: unknown): number[] | undefined => {
    if (!Array.isArray(v) || v.length !== bands) return undefined;
    if (!v.every((x) => x === null || typeof x === "number")) return undefined;
    return v.map((x) => (typeof x === "number" && Number.isFinite(x) ? x : Number.NaN));
  };
  const cuts = (v: unknown): number[][] | undefined => {
    if (!Array.isArray(v) || v.length !== bands) return undefined;
    const ok = v.every(
      (cut) => Array.isArray(cut) && cut.length === POLAR_ROWS && cut.every((x) => typeof x === "number" && Number.isFinite(x)),
    );
    return ok ? (v as number[][]) : undefined;
  };

  const sensitivityDb = levels(o.sensitivityDb);
  const polarH = cuts(o.polarH);
  const polarV = cuts(o.polarV);
  if (!sensitivityDb || !polarH || !polarV) return undefined;

  const spec: SpeakerAcousticSpec = { sensitivityDb, polarH, polarV, source: o.source };
  const balloon = balloonOf(o.balloon, bands);
  if (balloon) spec.balloon = balloon;
  const maxSplDb = levels(o.maxSplDb);
  if (maxSplDb) spec.maxSplDb = maxSplDb;
  if (o.mountAim === "down" || o.mountAim === "horizontal") spec.mountAim = o.mountAim;
  if (o.origin && typeof o.origin === "object") {
    const g = o.origin as Record<string, unknown>;
    const text = (k: string) => (typeof g[k] === "string" ? (g[k] as string) : undefined);
    spec.origin = { file: text("file"), viewer: text("viewer"), date: text("date"), note: text("note") };
    if (text("variant")) spec.origin.variant = text("variant");
  }
  return spec;
}

/** A balloon as JSON carries it, or undefined when its grid does not add up — the cuts
 *  then stand in for it. */
function balloonOf(raw: unknown, bands: number): SpeakerBalloon | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const b = raw as Record<string, unknown>;
  const t = b.thetaStepDeg;
  const p = b.phiStepDeg;
  if (typeof t !== "number" || typeof p !== "number" || !(t > 0) || !(p > 0)) return undefined;
  const rows = 180 / t + 1;
  const cols = 360 / p;
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 2 || cols < 2) return undefined;
  if (!Array.isArray(b.db) || b.db.length !== bands) return undefined;
  const ok = b.db.every(
    (grid) => Array.isArray(grid) && grid.length === rows * cols && grid.every((x) => typeof x === "number" && Number.isFinite(x)),
  );
  return ok ? { thetaStepDeg: t, phiStepDeg: p, db: b.db as number[][] } : undefined;
}

const loaded = new Map<AcousticsBrand, Map<string, SpeakerAcousticSpec>>();
const loading = new Map<AcousticsBrand, Promise<void>>();

/** Fetch the data files of these makers. Safe to call again; each file is read once. */
export async function loadSpeakerAcoustics(brands: Iterable<AcousticsBrand>): Promise<void> {
  const pending: Promise<void>[] = [];
  for (const brand of new Set(brands)) {
    if (loaded.has(brand)) continue;
    let job = loading.get(brand);
    if (!job) {
      job = LOADERS[brand]().then((file) => {
        const models = new Map<string, SpeakerAcousticSpec>();
        const raw = (file.default as { models?: Record<string, unknown> }).models ?? {};
        for (const [model, data] of Object.entries(raw)) {
          const spec = sanitizeSpeakerAcoustics(data);
          if (spec) models.set(acousticsModelKey(model), spec);
        }
        loaded.set(brand, models);
      });
      loading.set(brand, job);
    }
    pending.push(job);
  }
  await Promise.all(pending);
}

/** Has this maker's file been read? A plan asks before deciding whether it has to wait. */
export function speakerAcousticsLoaded(brand: AcousticsBrand): boolean {
  return loaded.has(brand);
}

/** A model's data out of its maker's file. Undefined while the file is not loaded. */
export function libraryAcousticsFor(
  manufacturer: string | undefined,
  model: string | undefined,
): SpeakerAcousticSpec | undefined {
  const brand = acousticsBrandOf(manufacturer);
  if (!brand || !model) return undefined;
  return loaded.get(brand)?.get(acousticsModelKey(model));
}

/** The models a loaded data file names, as compare keys — for checking a file against the library. */
export function modelsWithLibraryAcoustics(brand: AcousticsBrand): string[] {
  return [...(loaded.get(brand)?.keys() ?? [])];
}

interface AcousticsCarrier {
  speakerAcoustics?: SpeakerAcousticSpec;
  manufacturer?: string;
  modelNumber?: string;
}

/**
 * The acoustic data of a device: its own, else its template's, else the maker's file —
 * found by the template's maker and model, or by the device's own where the drawing came
 * from somewhere the template does not exist.
 */
export function speakerAcousticsFor(
  device: AcousticsCarrier | undefined,
  template: AcousticsCarrier | undefined,
): SpeakerAcousticSpec | undefined {
  return (
    device?.speakerAcoustics ??
    template?.speakerAcoustics ??
    libraryAcousticsFor(template?.manufacturer, template?.modelNumber) ??
    libraryAcousticsFor(device?.manufacturer, device?.modelNumber)
  );
}
