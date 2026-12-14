/** Symbol favourites per user: this browser's copy under the user's id, the server's where there is one. */
import { beforeEach, describe, expect, it, vi } from "vitest";

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
(globalThis as { localStorage?: unknown }).localStorage = new MemStorage();

const { inReihenfolge, ladeSymbolFavoriten, toggleSymbolFavorit, useSymbolFavoriten, verschiebeKategorie } = await import("../symbolFavoriten");

/** A stand-in for /face/api/prefs: one user's settings, and what was written to them. */
function server(prefs: Record<string, unknown>) {
  const puts: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === "PUT") {
      const value = (JSON.parse(init.body ?? "{}") as { value: unknown }).value;
      prefs[url.split("/").pop()!] = value;
      puts.push(value);
    }
    return { ok: true, status: 200, json: async () => ({ prefs }) };
  }));
  return puts;
}

beforeEach(() => {
  (localStorage as unknown as MemStorage).clear();
  useSymbolFavoriten.setState({ ids: [], reihenfolge: [], uid: undefined });
  vi.unstubAllGlobals();
});

describe("symbol favourites", () => {
  it("are kept per user in this browser", async () => {
    await ladeSymbolFavoriten(7, false);
    toggleSymbolFavorit("qet:a/steckdose", false);
    toggleSymbolFavorit("qet:a/schalter", false);
    toggleSymbolFavorit("qet:a/steckdose", false);
    expect(useSymbolFavoriten.getState().ids).toEqual(["qet:a/schalter"]);
    await ladeSymbolFavoriten(8, false);
    expect(useSymbolFavoriten.getState().ids).toEqual([]);
    await ladeSymbolFavoriten(7, false);
    expect(useSymbolFavoriten.getState().ids).toEqual(["qet:a/schalter"]);
  });

  it("come from the server on another browser, and every change goes there", async () => {
    const puts = server({ symbolFavoriten: ["qet:a/leuchte"] });
    await ladeSymbolFavoriten(7, true);
    expect(useSymbolFavoriten.getState().ids).toEqual(["qet:a/leuchte"]);
    toggleSymbolFavorit("qet:a/dose", true);
    await Promise.resolve();
    expect(puts).toEqual([["qet:a/leuchte", "qet:a/dose"]]);
  });

  it("hands over what was marked before the server kept them, and ignores rubbish from it", async () => {
    await ladeSymbolFavoriten(7, false);
    toggleSymbolFavorit("qet:a/dose", false);
    const puts = server({ symbolFavoriten: "kaputt" });
    await ladeSymbolFavoriten(7, true);
    expect(useSymbolFavoriten.getState().ids).toEqual(["qet:a/dose"]);
    expect(puts).toEqual([["qet:a/dose"]]);
  });

  it("stands on the browser's copy when the server cannot be reached", async () => {
    await ladeSymbolFavoriten(7, false);
    toggleSymbolFavorit("qet:a/dose", false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await ladeSymbolFavoriten(7, true);
    expect(useSymbolFavoriten.getState().ids).toEqual(["qet:a/dose"]);
  });

  it("keeps the order categories were dragged into, per list, and per user", async () => {
    await ladeSymbolFavoriten(7, false);
    const kapitel = ["architektur", "zaehler", "steckdosen", "schalter"];
    const zeige = () => inReihenfolge(kapitel, useSymbolFavoriten.getState().reihenfolge, (x) => x);
    expect(zeige()).toEqual(kapitel);
    verschiebeKategorie("steckdosen", "architektur", zeige(), false);
    expect(zeige()).toEqual(["steckdosen", "architektur", "zaehler", "schalter"]);
    verschiebeKategorie("steckdosen", undefined, zeige(), false);
    expect(zeige()).toEqual(["architektur", "zaehler", "schalter", "steckdosen"]);
    // Another list keeps its own order next to it; a chapter that is new stands at the end.
    verschiebeKategorie("lib:bhe", "lib:qet", ["lib:qet", "lib:bhe"], false);
    expect(inReihenfolge(["lib:qet", "lib:bhe"], useSymbolFavoriten.getState().reihenfolge, (x) => x)).toEqual(["lib:bhe", "lib:qet"]);
    expect(zeige()).toEqual(["architektur", "zaehler", "schalter", "steckdosen"]);
    expect(inReihenfolge([...kapitel, "neu"], useSymbolFavoriten.getState().reihenfolge, (x) => x).at(-1)).toBe("neu");
    await ladeSymbolFavoriten(8, false);
    expect(zeige()).toEqual(kapitel);
  });
});
