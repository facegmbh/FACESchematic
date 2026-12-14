/**
 * What a user set up in the plan's left panel: the symbols marked as favourites and the
 * order the categories were dragged into. Per user: kept in this browser under the user's id
 * and, where FACE's backend is there, with the sign-in on the server (/face/api/prefs), so
 * they follow the user to every device.
 */
import { create } from "zustand";
import { FACE_BACKEND, faceApi } from "./faceBackend";

/** Field of the state → name of the setting on the server. */
const PREFS = { ids: "symbolFavoriten", reihenfolge: "paletteReihenfolge" } as const;
type Feld = keyof typeof PREFS;
const FELDER = Object.keys(PREFS) as Feld[];
const lokalKey = (feld: Feld, uid: number | undefined) => `faceschematic.${PREFS[feld]}.${uid ?? "lokal"}`;

interface State {
  /** Favourite symbols, in the order they were marked. */
  ids: string[];
  /** Category ids in the order the user dragged them into; what is not named keeps its place after them. */
  reihenfolge: string[];
  uid: number | undefined;
}
export const useSymbolFavoriten = create<State>(() => ({ ids: [], reihenfolge: [], uid: undefined }));

const sauber = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200))].slice(0, 500) : undefined;

function lokalLesen(feld: Feld, uid: number | undefined): string[] {
  try { return sauber(JSON.parse(localStorage.getItem(lokalKey(feld, uid)) ?? "[]")) ?? []; } catch { return []; }
}
function lokalSchreiben(feld: Feld, uid: number | undefined, wert: string[]): void {
  try { localStorage.setItem(lokalKey(feld, uid), JSON.stringify(wert)); } catch { /* private mode */ }
}

/** Load the settings of whoever is signed in (undefined = nobody, this browser only). */
export async function ladeSymbolFavoriten(uid: number | undefined, backend = FACE_BACKEND): Promise<void> {
  const lokal = Object.fromEntries(FELDER.map((f) => [f, lokalLesen(f, uid)])) as Record<Feld, string[]>;
  useSymbolFavoriten.setState({ ...lokal, uid });
  if (!backend || uid === undefined) return;
  try {
    const { prefs } = await faceApi<{ prefs: Record<string, unknown> }>("/face/api/prefs");
    if (useSymbolFavoriten.getState().uid !== uid) return; // signed out meanwhile
    for (const feld of FELDER) {
      const server = sauber(prefs?.[PREFS[feld]]);
      if (server) {
        useSymbolFavoriten.setState({ [feld]: server } as Partial<State>);
        lokalSchreiben(feld, uid, server);
      } else if (lokal[feld].length > 0) {
        // Set before the server kept them: hand them over once.
        await faceApi(`/face/api/prefs/${PREFS[feld]}`, { method: "PUT", body: { value: lokal[feld] } });
      }
    }
  } catch {
    /* offline: the browser's copy stands */
  }
}

function setze(feld: Feld, wert: string[], backend: boolean): void {
  const { uid } = useSymbolFavoriten.getState();
  useSymbolFavoriten.setState({ [feld]: wert } as Partial<State>);
  lokalSchreiben(feld, uid, wert);
  if (backend && uid !== undefined) void faceApi(`/face/api/prefs/${PREFS[feld]}`, { method: "PUT", body: { value: wert } }).catch(() => { /* kept locally */ });
}

export function toggleSymbolFavorit(id: string, backend = FACE_BACKEND): void {
  const { ids } = useSymbolFavoriten.getState();
  setze("ids", ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id], backend);
}

/** Items in the user's order: those named in it first, the rest as they come. */
export function inReihenfolge<T>(items: readonly T[], reihenfolge: readonly string[], idOf: (item: T) => string): T[] {
  const platz = new Map(reihenfolge.map((id, i) => [id, i]));
  return items
    .map((item, i) => ({ item, i, p: platz.get(idOf(item)) }))
    .sort((a, b) => (a.p ?? Infinity) - (b.p ?? Infinity) || a.i - b.i)
    .map((x) => x.item);
}

/**
 * Move one category in front of another (or to the end, without `vorId`). `geschwister` are
 * the ids of the list it was dragged in, as shown; the order of every other list is kept.
 */
export function verschiebeKategorie(id: string, vorId: string | undefined, geschwister: readonly string[], backend = FACE_BACKEND): void {
  if (id === vorId || !geschwister.includes(id)) return;
  const ohne = geschwister.filter((x) => x !== id);
  const an = vorId !== undefined && ohne.includes(vorId) ? ohne.indexOf(vorId) : ohne.length;
  const neu = [...ohne.slice(0, an), id, ...ohne.slice(an)];
  const andere = useSymbolFavoriten.getState().reihenfolge.filter((x) => !geschwister.includes(x));
  setze("reihenfolge", [...andere, ...neu], backend);
}
