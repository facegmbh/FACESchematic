import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { acousticsFromGllTables } from "../gllViewerImport";
import faceLibrary from "../devices/face-library.json";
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
    expect(acousticsBrandOf("Bose Professional")).toBe("bose");
    expect(acousticsBrandOf("Bose")).toBe("bose");
    expect(acousticsBrandOf("Voice-Acoustic")).toBe("voice-acoustic");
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
    // The fixture is the hand export of 01.12., the data file the batch export of the same
    // GLL. Two runs of the viewer agree to a tenth of a dB, not to the digit.
    const close = (x: number[], y: number[]) => x.every((v, i) => Math.abs(v - y[i]) <= 0.11);
    expect(close(imported.sensitivityDb, filed.sensitivityDb)).toBe(true);
    expect(close(imported.maxSplDb!, filed.maxSplDb!)).toBe(true);
    for (let b = 0; b < 9; b++) {
      expect(close(imported.polarH[b], filed.polarH[b]), `H band ${b}`).toBe(true);
      expect(close(imported.polarV[b], filed.polarV[b]), `V band ${b}`).toBe(true);
    }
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

describe("the Bose and Voice-Acoustic data files", () => {
  const library = (faceLibrary as unknown as { manufacturer?: string; modelNumber?: string; deviceType?: string }[]);
  const modelsOf = (maker: string) => library.filter((t) => t.manufacturer === maker).map((t) => t.modelNumber ?? "");

  it("carry measured data under the library's own model names", async () => {
    await loadSpeakerAcoustics(["bose", "voice-acoustic"]);
    const dm3c = libraryAcousticsFor("Bose Professional", "DesignMax DM3C")!;
    expect(dm3c.source).toBe("gll");
    expect(dm3c.origin?.file).toBe("DM3C.gll");
    expect(dm3c.polarH).toHaveLength(9);
    const cxn = libraryAcousticsFor("Voice-Acoustic", "CXN-16")!;
    expect(cxn.sensitivityDb[4]).toBeGreaterThan(95);
    // Every cut is 0 dB on the axis, whatever the viewer scaled it to.
    for (const spec of [dm3c, cxn]) for (const cut of [...spec.polarH, ...spec.polarV]) expect(cut[0]).toBe(0);
  });

  it("name only models the library has, each a loudspeaker", async () => {
    await loadSpeakerAcoustics(["bose", "voice-acoustic"]);
    const { modelsWithLibraryAcoustics, acousticsModelKey } = await import("../speakerAcousticsData");
    for (const [brand, maker] of [["bose", "Bose Professional"], ["voice-acoustic", "Voice-Acoustic"]] as const) {
      const known = new Set(modelsOf(maker).map((m) => acousticsModelKey(m)));
      expect(modelsWithLibraryAcoustics(brand).filter((m) => !known.has(m)), maker).toEqual([]);
      expect(modelsWithLibraryAcoustics(brand).length, maker).toBeGreaterThan(5);
    }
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
