import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { elmtToSchaltzeichen } from "../../tools/qetElement.mjs";
import {
  anschluesse,
  hatSchaltzeichen,
  schaltzeichen,
  SCHALTZEICHEN_ROLLEN,
  schaltzeichenSvg,
  type Schaltzeichen,
} from "../verteiler/schaltzeichen";
import { SCHALTZEICHEN, SCHALTZEICHEN_COMMIT } from "../verteiler/schaltzeichen.generated";

const ROOT = join(__dirname, "../..");

/** The roles of SPEC-stromlaufplan-symbole.md and whether each has a single-line form. */
const ROLLEN: Record<string, boolean> = {
  "ls-1p": true, "ls-1pn": true, "ls-2p": true, "ls-3p": true, "ls-3pn": true, "sls-3p": true,
  "fi-2p": true, "fi-4p": true, "fils-1pn": true, "hs-3p": true, "hs-4p": true,
  "sich-1p": true, "sich-3p": true, "sich-3pn": true, "spd-1pn": true, "spd-3pn": true, zaehler: true, "zaehler-3pn": true,
  "schuetz-1p": true, "schuetz-2p": true, "schuetz-2pp": true, "schuetz-3p": true, "schuetz-4p": true, "schuetz-spule": false,
  stromstoss: false, "kontakt-no": false, "kontakt-relais": false, "kontakt-nc": false, "kontakt-wechsler": false, zeitschalter: false,
  netzteil: false, "schalter-hand-1p": true, "schalter-hand-2p": true, "schalter-hand-2pp": true, "einspeisung-pfeil": true, erde: true,
};

/** Roles whose terminals are one in and one out per pole, with the poles in drawing order. */
const POLE: Record<string, string[]> = {
  "ls-1p": ["L1"], "ls-1pn": ["L1", "N"], "ls-2p": ["L1", "L2"], "ls-3p": ["L1", "L2", "L3"],
  "ls-3pn": ["L1", "L2", "L3", "N"], "sls-3p": ["L1", "L2", "L3"], "fi-2p": ["L1", "N"],
  "fi-4p": ["L1", "L2", "L3", "N"], "fils-1pn": ["L1", "N"], "hs-3p": ["L1", "L2", "L3"],
  "hs-4p": ["L1", "L2", "L3", "N"], "sich-1p": ["L1"], "sich-3p": ["L1", "L2", "L3"],
  "sich-3pn": ["L1", "L2", "L3", "N"], zaehler: ["L1", "N"], "zaehler-3pn": ["L1", "L2", "L3", "N"], "schuetz-1p": ["L1"],
  "schuetz-2p": ["L1", "N"], "schuetz-2pp": ["L1", "L2"], "schuetz-3p": ["L1", "L2", "L3"], "schuetz-4p": ["L1", "L2", "L3", "N"],
  "kontakt-no": ["L"], "kontakt-relais": ["L"], "kontakt-nc": ["L"], zeitschalter: ["L"], "schalter-hand-1p": ["L1"],
  "schalter-hand-2p": ["L1", "N"], "schalter-hand-2pp": ["L1", "L2"],
};

const all = Object.entries(SCHALTZEICHEN) as [string, Schaltzeichen][];

describe("the role table", () => {
  it("has every role of the spec, single-line where the spec asks for it, and nothing else", () => {
    expect([...SCHALTZEICHEN_ROLLEN].sort()).toEqual(Object.keys(ROLLEN).sort());
    for (const [rolle, einpolig] of Object.entries(ROLLEN)) {
      expect(hatSchaltzeichen(rolle, "allpolig"), rolle).toBe(true);
      expect(hatSchaltzeichen(rolle, "einpolig"), rolle).toBe(einpolig);
    }
  });

  it("throws for a role that does not exist — a programming error", () => {
    expect(() => schaltzeichen("ls-9p", "allpolig")).toThrow(/ls-9p/);
    expect(() => schaltzeichen("schuetz-spule", "einpolig")).toThrow();
  });
});

describe("terminals", () => {
  it("lie on the 10-unit grid and inside the symbol", () => {
    for (const [key, z] of all) {
      expect(z.width % 10, key).toBe(0);
      expect(z.height % 10, key).toBe(0);
      for (const t of z.terminals) {
        expect([t.x % 10, t.y % 10], `${key} ${t.name}`).toEqual([0, 0]);
        expect(t.x >= 0 && t.x <= z.width && t.y >= 0 && t.y <= z.height, `${key} ${t.name}`).toBe(true);
      }
    }
  });

  it("carry the role's poles left to right, the same on the feeding and the outgoing side", () => {
    for (const [rolle, pole] of Object.entries(POLE)) {
      const z = schaltzeichen(rolle, "allpolig");
      expect(anschluesse(z, "n").map((t) => t.pole), rolle).toEqual(pole);
      expect(anschluesse(z, "s").map((t) => t.pole), rolle).toEqual(pole);
      expect(z.terminals.length, rolle).toBe(2 * pole.length);
    }
  });

  it("feed from above: every input is above every output", () => {
    for (const rolle of Object.keys(POLE)) {
      const z = schaltzeichen(rolle, "allpolig");
      const top = Math.max(...anschluesse(z, "n").map((t) => t.y));
      const bottom = Math.min(...anschluesse(z, "s").map((t) => t.y));
      expect(top, rolle).toBeLessThan(bottom);
    }
  });

  it("are one in and one out on the conductor L in every single-line symbol with a through path", () => {
    for (const [key, z] of all) {
      if (!key.endsWith("/einpolig") || /^(spd|erde|einspeisung)/.test(key)) continue;
      expect(anschluesse(z, "n").map((t) => t.pole), key).toEqual(["L"]);
      expect(anschluesse(z, "s").map((t) => t.pole), key).toEqual(["L"]);
    }
  });

  it("give coils A1/A2, the changeover contact 11/12/14 and the surge arrester its PE", () => {
    expect(schaltzeichen("schuetz-spule", "allpolig").terminals.map((t) => t.pole).sort()).toEqual(["A1", "A2"]);
    expect(schaltzeichen("kontakt-wechsler", "allpolig").terminals.map((t) => t.pole).sort()).toEqual(["11", "12", "14"]);
    const spd = schaltzeichen("spd-3pn", "allpolig");
    expect(anschluesse(spd, "n").map((t) => t.pole)).toEqual(["L1", "L2", "L3", "N"]);
    expect(anschluesse(spd, "s").map((t) => t.pole)).toEqual(["PE"]);
  });
});

describe("the generated module", () => {
  it("is pinned to the same commit as the plan symbols", () => {
    const qetSymbols = readFileSync(join(ROOT, "tools/qetSymbols.mjs"), "utf8");
    const generator = readFileSync(join(ROOT, "tools/schaltzeichen.mjs"), "utf8");
    expect(qetSymbols).toContain(`"${SCHALTZEICHEN_COMMIT}"`);
    expect(generator).toContain(`"${SCHALTZEICHEN_COMMIT}"`);
  });

  it("holds FACE's own drawings exactly as the converter makes them from tools/schaltzeichen-eigen", () => {
    const own = all.filter(([, z]) => z.source.startsWith("eigen:"));
    expect(own.length).toBeGreaterThan(5);
    for (const [key, z] of own) {
      const file = join(ROOT, "tools/schaltzeichen-eigen", `${z.source.slice("eigen:".length)}.elmt`);
      const fresh = elmtToSchaltzeichen(readFileSync(file, "utf8"));
      expect(fresh.shapes, key).toEqual(z.shapes);
      expect([fresh.width, fresh.height], key).toEqual([z.width, z.height]);
      expect(fresh.terminals.map((t) => `${t.name}@${t.x},${t.y}`).sort(), key).toEqual(z.terminals.map((t) => `${t.name}@${t.x},${t.y}`).sort());
    }
  });

  it("names its source for every symbol, in the collection or among FACE's own", () => {
    for (const [key, z] of all) expect(z.source, key).toMatch(/^(qet:10_electric\/|eigen:)/);
  });
});

describe("schaltzeichenSvg", () => {
  it("draws every shape and recolours only black", () => {
    const svg = schaltzeichenSvg(schaltzeichen("fi-4p", "allpolig"));
    expect(svg).toMatch(/^<(line|path|polyline|polygon|ellipse|text)/);
    expect(svg).not.toContain("undefined");
    const blue = schaltzeichenSvg(schaltzeichen("fi-4p", "allpolig"), { color: "#2563eb" });
    expect(blue).not.toContain('stroke="#000000"');
    expect(blue).toContain('stroke="#2563eb"');
  });

  it("escapes text and keeps rotation", () => {
    const z: Schaltzeichen = {
      name: "t", source: "eigen:t", sourceName: "t", width: 10, height: 10, terminals: [],
      shapes: [{ k: "text", x: 1, y: 2, size: 5, lines: ["A<B"], rot: 90, color: "#000000" }],
    };
    expect(schaltzeichenSvg(z)).toBe(
      '<text x="1" y="2" font-family="Liberation Sans, Arial, Helvetica, sans-serif" font-size="5" fill="#000000" transform="rotate(90 1 2)">A&lt;B</text>',
    );
  });
});
