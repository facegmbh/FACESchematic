/**
 * Which versions of a drawing stay (SPEC-zeichnung-versionen.md, „Ausdünnen“).
 *
 * - from the last 24 hours: every one;
 * - from 24 hours to 30 days back: the newest of each calendar day;
 * - older: the newest of each calendar week (ISO, Monday to Sunday);
 * - always: every named version and the newest version of all.
 *
 * Days and weeks are counted in German local time, so a point saved at 00:30 belongs to
 * the day it was saved on, not to the previous UTC day.
 */

export const KEEP_ALL_MS = 24 * 3600 * 1000;
export const KEEP_DAILY_MS = 30 * 24 * 3600 * 1000;
export const KEEP_TIME_ZONE = "Europe/Berlin";

export interface KeepCandidate {
  id: number;
  /** When the version was made, in ms since the epoch. */
  createdAt: number;
  named: boolean;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** The calendar date of `ms` in `timeZone`, as [year, month 1–12, day]. */
function localDate(ms: number, timeZone: string): [number, number, number] {
  let f = dateFormats.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateFormats.set(timeZone, f);
  }
  const parts = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return [Number(parts.year), Number(parts.month), Number(parts.day)];
}

export function dayKey(ms: number, timeZone = KEEP_TIME_ZONE): string {
  const [y, m, d] = localDate(ms, timeZone);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** ISO week of the local date, e.g. "2026-W49". */
export function weekKey(ms: number, timeZone = KEEP_TIME_ZONE): string {
  const [y, m, d] = localDate(ms, timeZone);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay() || 7; // Monday 1 … Sunday 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // the Thursday decides the year
  const year = date.getUTCFullYear();
  const week = Math.ceil(((date.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** The ids of the versions to keep; every other one may be deleted. */
export function versionsToKeep(versions: readonly KeepCandidate[], now: number, timeZone = KEEP_TIME_ZONE): Set<number> {
  const keep = new Set<number>();
  if (versions.length === 0) return keep;
  const newestFirst = [...versions].sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  keep.add(newestFirst[0].id);
  const seen = new Set<string>();
  for (const v of newestFirst) {
    if (v.named) keep.add(v.id);
    const age = now - v.createdAt;
    if (age < KEEP_ALL_MS) {
      keep.add(v.id);
      continue;
    }
    const bucket = age < KEEP_DAILY_MS ? `d:${dayKey(v.createdAt, timeZone)}` : `w:${weekKey(v.createdAt, timeZone)}`;
    if (!seen.has(bucket)) {
      seen.add(bucket);
      keep.add(v.id);
    }
  }
  return keep;
}
