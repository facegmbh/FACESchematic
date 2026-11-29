/**
 * The BHE symbol library: lookup, search and the device-type assignment.
 *
 * Every test drives a stub catalogue rather than the generated one — the artwork is member
 * material and is not in the repository, so the installed catalogue is empty on CI and the
 * rules would otherwise be untested. The stub keeps the CD's real shape: BHE chapter
 * numbers and the German names the files carry.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";
import {
  defaultSymbolLibraryIdFor,
  findSymbolLibraryEntry,
  searchSymbolLibrary,
  symbolLibraryInstalled,
  symbolLibraryName,
  symbolLibraryOf,
  symbolLibraryUrl,
  type SymbolLibraryCategory,
} from "../symbolLibrary";

const CATALOG: SymbolLibraryCategory[] = [
  {
    id: "9-1-kameras", no: "9.1", label: "Kameras", section: "Video-Überwachungstechnik",
    symbols: [
      { id: "9-1-kameras/boxkamera", name: "Boxkamera" },
      { id: "9-1-kameras/bullet-kamera", name: "Bullet-Kamera" },
      { id: "9-1-kameras/fix-dome", name: "Fix-Dome" },
      { id: "9-1-kameras/schwenk-neige-kamera", name: "Schwenk-Neige Kamera" },
      { id: "9-1-kameras/speed-dome", name: "Speed-Dome" },
      { id: "9-1-kameras/thermal-kamera", name: "Thermal-Kamera" },
    ],
  },
  {
    id: "1-einbruchmeldetechnik", no: "1", label: "Einbruchmeldetechnik", section: "Einbruchmeldetechnik",
    symbols: [
      // Alphabetical, as the CD is — the traps below depend on it.
      { id: "1-einbruchmeldetechnik/glasbruchmelder-aktiv", name: "Glasbruchmelder aktiv" },
      { id: "1-einbruchmeldetechnik/glasbruchmelder-passiv", name: "Glasbruchmelder passiv" },
      { id: "1-einbruchmeldetechnik/infrarot-bewegungsmelder", name: "Infrarot Bewegungsmelder" },
      { id: "1-einbruchmeldetechnik/magnetkontakt", name: "Magnetkontakt" },
      { id: "1-einbruchmeldetechnik/mikrowellen-bewegungsmelder", name: "Mikrowellen Bewegungsmelder" },
      { id: "1-einbruchmeldetechnik/ueberfallmelder", name: "Ueberfallmelder" },
    ],
  },
  {
    id: "4-signalgeber", no: "4", label: "Signalgeber", section: "Signalgeber",
    symbols: [
      { id: "4-signalgeber/klingel", name: "Klingel" },
      { id: "4-signalgeber/signalgeber-akustisch", name: "Signalgeber akustisch" },
      { id: "4-signalgeber/signalgeber-optisch", name: "Signalgeber optisch" },
      { id: "4-signalgeber/sirene", name: "Sirene" },
    ],
  },
  {
    id: "5-brandmeldetechnik", no: "5", label: "Brandmeldetechnik", section: "Brandmeldetechnik",
    symbols: [
      { id: "5-brandmeldetechnik/ansaugrauchmelder", name: "Ansaugrauchmelder" },
      { id: "5-brandmeldetechnik/rauchmelder-optisch", name: "Rauchmelder, optisch" },
    ],
  },
  {
    id: "7-zentralen-busmodule-kuerzel", no: "7", label: "Zentralen, Busmodule, Kürzel", section: "Zentralen, Busmodule, Kürzel",
    symbols: [
      { id: "7-zentralen-busmodule-kuerzel/brandmelderzentrale", name: "Brandmelderzentrale" },
      { id: "7-zentralen-busmodule-kuerzel/einbruchmelderzentrale", name: "Einbruchmelderzentrale" },
    ],
  },
];

describe("looking a symbol up", () => {
  it("finds it with its category, and serves it from the build", () => {
    const hit = findSymbolLibraryEntry("9-1-kameras/fix-dome", CATALOG);
    expect(hit?.name).toBe("Fix-Dome");
    expect(hit?.category.no).toBe("9.1");
    expect(symbolLibraryUrl("9-1-kameras/fix-dome")).toBe("/symbols/bhe/9-1-kameras/fix-dome.svg");
  });

  it("still names a symbol this build does not have", () => {
    // A plan drawn where the library is installed, opened where it is not.
    expect(symbolLibraryName("9-1-kameras/fix-dome", [])).toBe("Fix dome");
    expect(symbolLibraryName(undefined, CATALOG)).toBe("");
    expect(symbolLibraryInstalled([])).toBe(false);
    expect(symbolLibraryInstalled(CATALOG)).toBe(true);
  });
});

describe("searching", () => {
  it("puts the name that starts with the query first", () => {
    const hits = searchSymbolLibrary("dome", CATALOG);
    expect(hits[0].name).toBe("Fix-Dome"); // "Speed-Dome" only contains it
    expect(hits.map((h) => h.name)).toContain("Speed-Dome");
  });

  it("finds by chapter as well, so 'Signalgeber' offers what is in it", () => {
    expect(searchSymbolLibrary("signalgeber", CATALOG).map((h) => h.name).sort())
      .toEqual(["Klingel", "Signalgeber akustisch", "Signalgeber optisch", "Sirene"]);
  });

  it("answers nothing to an empty query rather than the whole CD", () => {
    expect(searchSymbolLibrary("   ", CATALOG)).toEqual([]);
    expect(searchSymbolLibrary("xyzzy", CATALOG)).toEqual([]);
  });
});

describe("assigning a symbol to a device type", () => {
  const idFor = (type: string) => defaultSymbolLibraryIdFor(type, CATALOG);

  it("gives each camera the one it is", () => {
    expect(idFor("ptz-camera")).toBe("9-1-kameras/speed-dome");
    expect(idFor("thermal-camera")).toBe("9-1-kameras/thermal-kamera");
    expect(idFor("dome-camera")).toBe("9-1-kameras/fix-dome");
    expect(idFor("bullet-camera")).toBe("9-1-kameras/bullet-kamera");
    // Nothing more specific said: the fixed dome is the camera on most plans.
    expect(idFor("ip-camera")).toBe("9-1-kameras/fix-dome");
  });

  it("covers the intrusion side", () => {
    expect(idFor("motion-detector")).toBe("1-einbruchmeldetechnik/infrarot-bewegungsmelder");
    expect(idFor("door-contact")).toBe("1-einbruchmeldetechnik/magnetkontakt");
    expect(idFor("panic-button")).toBe("1-einbruchmeldetechnik/ueberfallmelder");
    expect(idFor("siren")).toBe("4-signalgeber/sirene");
    expect(idFor("strobe")).toBe("4-signalgeber/signalgeber-optisch");
  });

  it("takes the narrower name, not the first one that happens to match", () => {
    // Four assignments went wrong exactly this way against the real CD: "Rauchmelder"
    // also occurs inside "Ansaugrauchmelder", "zentrale" inside "Brandmelderzentrale",
    // and the chapter is stored alphabetically, so the wrong one came first.
    expect(idFor("smoke-detector")).toBe("5-brandmeldetechnik/rauchmelder-optisch");
    expect(idFor("aspirating-detector")).toBe("5-brandmeldetechnik/ansaugrauchmelder");
    expect(idFor("alarm-panel")).toBe("7-zentralen-busmodule-kuerzel/einbruchmelderzentrale");
    expect(idFor("fire-panel")).toBe("7-zentralen-busmodule-kuerzel/brandmelderzentrale");
    expect(idFor("glass-break")).toBe("1-einbruchmeldetechnik/glasbruchmelder-passiv");
  });

  it("says nothing where the CD has nothing, instead of guessing", () => {
    // Chapter 10 is not in this stub, so a card reader finds no symbol and the device
    // keeps the shape it always had.
    expect(idFor("card-reader")).toBeUndefined();
    expect(idFor("network-switch")).toBeUndefined();
    // Abbreviations hide inside ordinary words: "aspirating" carries a pir and
    // "patch-panel" an atc, and unanchored both used to pull a symbol.
    expect(idFor("patch-panel")).toBeUndefined();
    expect(idFor("pir-detector")).toBe("1-einbruchmeldetechnik/infrarot-bewegungsmelder");
    expect(idFor("")).toBeUndefined();
    expect(defaultSymbolLibraryIdFor("ip-camera", [])).toBeUndefined();
  });
});

/** A fetch stub that answers per catalogue URL, in order. */
function catalogFetch(answers: Record<string, (() => Response)[]>) {
  const calls: Record<string, number> = {};
  return vi.fn(async (url: string) => {
    const key = Object.keys(answers).find((k) => url.startsWith(k));
    if (!key) throw new Error(`unexpected fetch ${url}`);
    const i = calls[key] ?? 0;
    calls[key] = i + 1;
    const list = answers[key];
    return list[Math.min(i, list.length - 1)]();
  });
}

const json = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 });
const status = (code: number) => () => new Response("", { status: code });

describe("loading from a server that wants a sign-in first", () => {
  it("asks again after a refusal, and keeps the answer once it has one", async () => {
    vi.resetModules();
    const lib = await import("../symbolLibrary");
    const catalog = { categories: [{ id: "c", no: "9.1", label: "Kameras", section: "Video", symbols: [{ id: "c/dome", name: "Fix-Dome" }] }] };
    const fetchMock = catalogFetch({
      "/symbols/bhe/": [status(401), json(catalog)],
      "/symbols/qet/": [status(404)],
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await lib.loadSymbolLibrary()).toEqual([]);
    expect(await lib.loadSymbolLibrary()).toHaveLength(1);
    expect(await lib.loadSymbolLibrary()).toHaveLength(1);
    // BHE twice (refused, then answered), EN 60617-11 once (404 is an answer).
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });

  it("a build without the libraries (404) is asked only once each", async () => {
    vi.resetModules();
    const lib = await import("../symbolLibrary");
    const fetchMock = catalogFetch({ "/symbols/bhe/": [status(404)], "/symbols/qet/": [status(404)] });
    vi.stubGlobal("fetch", fetchMock);
    await lib.loadSymbolLibrary();
    await lib.loadSymbolLibrary();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("loads EN 60617-11 even while BHE is refused, and tags every category", async () => {
    vi.resetModules();
    const lib = await import("../symbolLibrary");
    const qet = { categories: [{ id: "qet:11-13-steckdosen", no: "11-13", label: "Steckdosen", section: "EN 60617-11", symbols: [{ id: "qet:11-13-steckdosen/en-60617-11-13-04", name: "Schutzkontaktsteckdose" }] }] };
    vi.stubGlobal("fetch", catalogFetch({ "/symbols/bhe/": [status(401)], "/symbols/qet/": [json(qet)] }));
    const all = await lib.loadSymbolLibrary();
    expect(all.map((c) => [c.id, c.library])).toEqual([["qet:11-13-steckdosen", "qet"]]);
    expect(lib.symbolLibraryInstalled(all, "qet")).toBe(true);
    expect(lib.symbolLibraryInstalled(all, "bhe")).toBe(false);
    expect(lib.symbolLibraryName("qet:11-13-steckdosen/en-60617-11-13-04")).toBe("Schutzkontaktsteckdose");
    vi.unstubAllGlobals();
  });
});

describe("EN 60617-11 next to BHE", () => {
  // The real generated catalogue: it is committed, unlike the BHE drawings.
  const qetCatalog = JSON.parse(
    readFileSync(join(__dirname, "../../public/symbols/qet/catalog.json"), "utf8"),
  ) as { categories: SymbolLibraryCategory[] };
  const QET: SymbolLibraryCategory[] = qetCatalog.categories.map((c) => ({ ...c, library: "qet" as const }));
  const BOTH = [...CATALOG, ...QET];

  it("serves each id from its own directory, old BHE ids unchanged", () => {
    expect(symbolLibraryUrl("qet:11-13-steckdosen/en-60617-11-13-04")).toBe("/symbols/qet/11-13-steckdosen/en-60617-11-13-04.svg");
    expect(symbolLibraryUrl("9-1-kameras/fix-dome")).toBe("/symbols/bhe/9-1-kameras/fix-dome.svg");
    expect(symbolLibraryOf("qet:x/y").key).toBe("qet");
    expect(symbolLibraryOf("9-1-kameras/fix-dome").key).toBe("bhe");
  });

  it("finds and searches across both", () => {
    expect(findSymbolLibraryEntry("qet:11-14-schalter/en-60617-11-14-01", BOTH)?.category.no).toBe("11-14");
    expect(searchSymbolLibrary("schutzkontakt", BOTH)[0].name).toBe("Schutzkontaktsteckdose");
    const kamera = searchSymbolLibrary("kamera", BOTH).map((h) => h.category.library ?? "bhe");
    expect(kamera).toContain("bhe");
    expect(kamera).toContain("qet");
    expect(symbolLibraryInstalled(BOTH, "qet")).toBe(true);
    expect(symbolLibraryInstalled(CATALOG, "qet")).toBe(false);
  });

  it("gives installation devices their EN 60617-11 symbol", () => {
    const idFor = (type: string) => defaultSymbolLibraryIdFor(type, BOTH);
    expect(idFor("socket")).toBe("qet:11-13-steckdosen/en-60617-11-13-04");
    expect(idFor("schuko-outlet")).toBe("qet:11-13-steckdosen/en-60617-11-13-04");
    expect(idFor("data-socket")).toBe("qet:11-13-steckdosen/en-60617-11-13-09");
    expect(idFor("light-switch")).toBe("qet:11-14-schalter/en-60617-11-14-01");
    expect(idFor("push-button")).toBe("qet:11-14-schalter/en-60617-11-14-10");
    expect(idFor("ceiling-light")).toBe("qet:11-15-auslaesse-und-installationen-fuer-leuchten/en-60617-11-15-03");
    expect(idFor("downlight")).toBe("qet:11-15-auslaesse-und-installationen-fuer-leuchten/en-60617-11-15-08");
    expect(idFor("emergency-light")).toBe("qet:11-15-auslaesse-und-installationen-fuer-leuchten/en-60617-11-15-11");
    expect(idFor("energy-meter")).toBe("qet:zaehler/wattheuremetre-08-04-03-en60617");
    expect(idFor("door-opener")).toBe("qet:11-16-verschiedene-geraete/en-60617-11-16-04");
  });

  it("keeps BHE first for security devices, even where EN 60617-11 has a drawing", () => {
    expect(defaultSymbolLibraryIdFor("motion-detector", BOTH)).toBe("1-einbruchmeldetechnik/infrarot-bewegungsmelder");
    expect(defaultSymbolLibraryIdFor("ip-camera", BOTH)).toBe("9-1-kameras/fix-dome");
  });

  it("gives no device type the library knows today an EN 60617-11 symbol", () => {
    // Every type in the bundled library and the built-in devices: none is an installation
    // device, so none may change. This is the trap the anchoring is for — network-switch,
    // company-switch, moving-light, led-fixture, knx-dimmer, wall-plate, speaker.
    const fallback = JSON.parse(readFileSync(join(__dirname, "../deviceLibrary.fallback.json"), "utf8")) as unknown;
    const list: { deviceType?: string }[] = Array.isArray(fallback) ? fallback : Object.values(fallback as object).flat();
    const builtIn = readdirSync(join(__dirname, "../devices"))
      .filter((f) => f.endsWith(".ts"))
      .flatMap((f) => [...readFileSync(join(__dirname, "../devices", f), "utf8").matchAll(/deviceType: "([^"]+)"/g)].map((m) => m[1]));
    const types = new Set([...list.map((t) => t.deviceType ?? ""), ...builtIn].filter(Boolean));
    expect(types.size).toBeGreaterThan(50);
    for (const type of types) {
      const id = defaultSymbolLibraryIdFor(type, QET);
      expect(id, type).toBeUndefined();
    }
  });
});
