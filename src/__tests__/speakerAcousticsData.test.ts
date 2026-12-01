import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { acousticsFromGllTables } from "../gllViewerImport";
import {
  acousticsBrandOf,
  libraryAcousticsFor,
  loadSpeakerAcoustics,
  sanitizeSpeakerAcoustics,
  speakerAcousticsFor,
} from "../speakerAcousticsData";
import { datasheetAcoustics } from "../speakerSpl";
import { templates as audacTemplates } from "../devices/audac-speakers";

describe("acousticsBrandOf", () => {
  it("knows the makers we keep data files for, however they are written", () => {
    expect(acousticsBrandOf("Audac")).toBe("audac");
    expect(acousticsBrandOf("AUDAC ")).toBe("audac");
    expect(acousticsBrandOf("Shure")).toBeUndefined();
    expect(acousticsBrandOf(undefined)).toBeUndefined();
  });
});

describe("sanitizeSpeakerAcoustics", () => {
  const good = datasheetAcoustics({ sensitivityDb: 90, coverageDeg: 90 });

  it("accepts well-formed data and gives null bands back as NaN", () => {
    const raw = JSON.parse(JSON.stringify({ ...good, sensitivityDb: [null, ...good.sensitivityDb.slice(1)] }));
    const spec = sanitizeSpeakerAcoustics(raw)!;
    expect(spec.sensitivityDb[0]).toBeNaN();
    expect(spec.sensitivityDb[4]).toBe(90);
    expect(spec.polarH).toHaveLength(9);
    expect(spec.source).toBe("datasheet");
  });

  it("refuses anything a level could not be computed from", () => {
    expect(sanitizeSpeakerAcoustics(undefined)).toBeUndefined();
    expect(sanitizeSpeakerAcoustics({})).toBeUndefined();
    expect(sanitizeSpeakerAcoustics({ ...good, polarH: good.polarH.slice(1) })).toBeUndefined();
    expect(sanitizeSpeakerAcoustics({ ...good, polarV: good.polarV.map((c) => c.slice(1)) })).toBeUndefined();
    expect(sanitizeSpeakerAcoustics({ ...good, sensitivityDb: ["90"] })).toBeUndefined();
    expect(sanitizeSpeakerAcoustics({ ...good, source: "guess" })).toBeUndefined();
  });

  it("drops a maximum SPL that is not a full set of bands", () => {
    expect(sanitizeSpeakerAcoustics({ ...good, maxSplDb: [100] })!.maxSplDb).toBeUndefined();
  });
});

describe("the maker data files", () => {
  it("are not there until they are loaded", () => {
    expect(libraryAcousticsFor("Audac", "VIRO5")).toBeUndefined();
  });

  it("carry the VIRO5 as the GLL Viewer exported it", async () => {
    await loadSpeakerAcoustics(["audac"]);
    const spec = libraryAcousticsFor("Audac", "VIRO5")!;
    expect(spec.source).toBe("gll");
    expect(spec.sensitivityDb[4]).toBe(86.2);
    expect(spec.polarH[4][16]).toBe(-6);
    expect(spec.origin?.file).toBe("VIRO5-V10.gll");
    // Written loosely, found all the same.
    expect(libraryAcousticsFor("audac", "viro 5")).toBe(spec);
    expect(libraryAcousticsFor("Audac", "NOPE")).toBeUndefined();
  });

  it("hold the same figures the device dialog's import gives for the same tables", async () => {
    await loadSpeakerAcoustics(["audac"]);
    const dir = fileURLToPath(new URL("./fixtures/gll-viewer/viro5/", import.meta.url));
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".txt") && n !== "sens_third.txt")
      .map((name) => ({ name, text: readFileSync(dir + name, "utf8") }));
    const imported = acousticsFromGllTables(files, { model: "VIRO5" }).acoustics!;
    const filed = libraryAcousticsFor("Audac", "VIRO5")!;
    expect(imported.sensitivityDb).toEqual(filed.sensitivityDb);
    expect(imported.polarH).toEqual(filed.polarH);
    expect(imported.polarV).toEqual(filed.polarV);
    expect(imported.maxSplDb).toEqual(filed.maxSplDb);
  });

  it("only name models the Audac library has", async () => {
    await loadSpeakerAcoustics(["audac"]);
    const { modelsWithLibraryAcoustics } = await import("../speakerAcousticsData");
    const known = new Set(
      audacTemplates.map((t) => (t.modelNumber ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")),
    );
    const orphans = modelsWithLibraryAcoustics("audac").filter((m) => !known.has(m));
    expect(orphans).toEqual([]);
  });
});

describe("speakerAcousticsFor", () => {
  const own = datasheetAcoustics({ sensitivityDb: 88, coverageDeg: 120 });
  const fromTemplate = datasheetAcoustics({ sensitivityDb: 91, coverageDeg: 100 });

  it("prefers the device's own data, then the template's, then the maker's file", async () => {
    await loadSpeakerAcoustics(["audac"]);
    const tpl = { manufacturer: "Audac", modelNumber: "VIRO5", speakerAcoustics: fromTemplate };
    expect(speakerAcousticsFor({ speakerAcoustics: own }, tpl)).toBe(own);
    expect(speakerAcousticsFor({}, tpl)).toBe(fromTemplate);
    expect(speakerAcousticsFor({}, { manufacturer: "Audac", modelNumber: "VIRO5" })!.source).toBe("gll");
  });

  it("finds the maker's data by the device's own maker and model when there is no template", async () => {
    await loadSpeakerAcoustics(["audac"]);
    expect(speakerAcousticsFor({ manufacturer: "Audac", modelNumber: "VIRO5" }, undefined)!.source).toBe("gll");
    expect(speakerAcousticsFor({ manufacturer: "Acme", modelNumber: "X" }, undefined)).toBeUndefined();
  });
});
