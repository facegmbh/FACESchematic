/**
 * The symbols a user marked as favourites in the plan's palette. Per user: kept in this
 * browser under the user's id and, where FACE's backend is there, with the sign-in on the
 * server (/face/api/prefs), so they follow the user to every device.
 */
import { create } from "zustand";
import { FACE_BACKEND, faceApi } from "./faceBackend";

const PREF = "symbolFavoriten";
const lokalKey = (uid: number | undefined) => `faceschematic.symbolFavoriten.${uid ?? "lokal"}`;

interface State { ids: string[]; uid: number | undefined }
export const useSymbolFavoriten = create<State>(() => ({ ids: [], uid: undefined }));

const sauber = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200))].slice(0, 300) : undefined;

function lokalLesen(uid: number | undefined): string[] {
  try { return sauber(JSON.parse(localStorage.getItem(lokalKey(uid)) ?? "[]")) ?? []; } catch { return []; }
}
function lokalSchreiben(uid: number | undefined, ids: string[]): void {
  try { localStorage.setItem(lokalKey(uid), JSON.stringify(ids)); } catch { /* private mode */ }
}

/** Load the favourites of whoever is signed in (undefined = nobody, this browser only). */
export async function ladeSymbolFavoriten(uid: number | undefined, backend = FACE_BACKEND): Promise<void> {
  const lokal = lokalLesen(uid);
  useSymbolFavoriten.setState({ ids: lokal, uid });
  if (!backend || uid === undefined) return;
  try {
    const { prefs } = await faceApi<{ prefs: Record<string, unknown> }>("/face/api/prefs");
    if (useSymbolFavoriten.getState().uid !== uid) return; // signed out meanwhile
    const server = sauber(prefs?.[PREF]);
    if (server) {
      useSymbolFavoriten.setState({ ids: server });
      lokalSchreiben(uid, server);
    } else if (lokal.length > 0) {
      // Marked before the server kept them: hand them over once.
      await faceApi(`/face/api/prefs/${PREF}`, { method: "PUT", body: { value: lokal } });
    }
  } catch {
    /* offline: the browser's copy stands */
  }
}

export function toggleSymbolFavorit(id: string, backend = FACE_BACKEND): void {
  const { ids, uid } = useSymbolFavoriten.getState();
  const neu = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  useSymbolFavoriten.setState({ ids: neu });
  lokalSchreiben(uid, neu);
  if (backend && uid !== undefined) void faceApi(`/face/api/prefs/${PREF}`, { method: "PUT", body: { value: neu } }).catch(() => { /* kept locally */ });
}
