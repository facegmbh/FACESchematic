/**
 * Checks for device templates on their way into the central library in Odoo
 * (SPEC-odoo-device-library.md). Pure and free of app imports: it runs in the editor and,
 * copied by mcp-server/scripts/sync-protocol.mjs, in the backend.
 *
 * `checkStoredTemplate` is the loose check every stored template passes — anything the
 * device editor can make, slots and passthrough ports included. It guards the shape the app
 * relies on, the size, the value lists, and links: a template is now shared with every
 * colleague, so a `javascript:` link would run in their browser.
 */
import {
  SIGNAL_TYPES_WIRE,
  CONNECTOR_TYPES_WIRE,
  PORT_DIRECTIONS_WIRE,
  MAX_TEMPLATE_BYTES,
  MAX_TEMPLATE_PORTS,
  DEVICE_TYPES_WIRE,
  SPEAKER_PROFILES_WIRE,
} from "./protocol";

const SIGNALS: ReadonlySet<string> = new Set(SIGNAL_TYPES_WIRE);
const CONNECTORS: ReadonlySet<string> = new Set(CONNECTOR_TYPES_WIRE);
const DIRECTIONS: ReadonlySet<string> = new Set(PORT_DIRECTIONS_WIRE);

/** Per text field — generous, installation notes run long; the template size caps the rest. */
const MAX_TEXT = 10_000;
const TEXT_FIELDS = ["shortName", "manufacturer", "modelNumber", "category", "hostname", "voltage", "installCable", "installNotes", "color", "headerColor", "slotFamily"] as const;
const LINK_FIELDS = ["imageUrl", "referenceUrl"] as const;
const PORT_CONNECTOR_FIELDS = ["connectorType", "frontConnectorType", "rearConnectorType"] as const;

type Rec = Record<string, unknown>;

const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const filled = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isLink = (v: string) => /^https?:\/\//i.test(v.trim());

function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function checkPort(port: unknown, n: number, seen: Set<string>): string | null {
  if (!isRecord(port)) return `Port ${n} ist kein Objekt.`;
  if (!filled(port.id)) return `Port ${n} hat keine id.`;
  if (typeof port.label !== "string") return `Port ${n} hat kein label.`;
  if (seen.has(port.id)) return `Die Port-id „${port.id}“ kommt doppelt vor.`;
  seen.add(port.id);
  if (typeof port.signalType !== "string" || !SIGNALS.has(port.signalType)) {
    return `Port ${n} („${port.label}“): signalType „${String(port.signalType)}“ ist unbekannt.`;
  }
  if (typeof port.direction !== "string" || !DIRECTIONS.has(port.direction)) {
    return `Port ${n} („${port.label}“): direction „${String(port.direction)}“ ist unbekannt (${PORT_DIRECTIONS_WIRE.join(", ")}).`;
  }
  for (const field of PORT_CONNECTOR_FIELDS) {
    const value = port[field];
    if (value === undefined) continue;
    if (typeof value !== "string" || !CONNECTORS.has(value)) {
      return `Port ${n} („${port.label}“): ${field} „${String(value)}“ ist unbekannt.`;
    }
  }
  return null;
}

function problemOf(t: unknown): string | null {
  if (!isRecord(t)) return "Die Vorlage ist kein Objekt.";
  if (!filled(t.id)) return "Die Vorlage hat keine id.";
  if (!filled(t.label)) return "Die Vorlage hat kein label.";
  if (typeof t.deviceType !== "string") return "deviceType muss Text sein.";
  if (t.version !== undefined && !(Number.isInteger(t.version) && (t.version as number) >= 0)) {
    return "version muss eine ganze Zahl ab 0 sein.";
  }
  for (const field of TEXT_FIELDS) {
    const value = t[field];
    if (value !== undefined && (typeof value !== "string" || value.length > MAX_TEXT)) {
      return `${field} muss Text mit höchstens ${MAX_TEXT} Zeichen sein.`;
    }
  }
  for (const field of LINK_FIELDS) {
    const value = t[field];
    if (value === undefined || value === "") continue;
    if (typeof value !== "string" || !isLink(value)) return `${field} muss mit http:// oder https:// beginnen.`;
  }
  if (t.searchTerms !== undefined && !(Array.isArray(t.searchTerms) && t.searchTerms.every((s) => typeof s === "string"))) {
    return "searchTerms muss eine Liste aus Text sein.";
  }
  if (t.slots !== undefined && !Array.isArray(t.slots)) return "slots muss eine Liste sein.";
  if (!Array.isArray(t.ports)) return "ports muss eine Liste sein.";
  if (t.ports.length > MAX_TEMPLATE_PORTS) return `Mehr als ${MAX_TEMPLATE_PORTS} Ports.`;
  const seen = new Set<string>();
  for (let i = 0; i < t.ports.length; i++) {
    const problem = checkPort(t.ports[i], i + 1, seen);
    if (problem) return problem;
  }
  const bytes = byteLength(t);
  if (bytes > MAX_TEMPLATE_BYTES) {
    return `Die Vorlage ist zu groß (${Math.ceil(bytes / 1024)} KB, höchstens ${MAX_TEMPLATE_BYTES / 1024} KB).`;
  }
  return null;
}

/**
 * Why `template` may not go into the central library, as a German sentence naming the
 * template and the field — or null when it may. Loose on purpose: anything the device
 * editor makes passes (free deviceType, slots, passthrough, load and coverage data).
 */
export function checkStoredTemplate(template: unknown): string | null {
  const problem = problemOf(template);
  if (!problem) return null;
  const label = isRecord(template) && filled(template.label) ? template.label.trim() : null;
  return label ? `Vorlage „${label}“: ${problem}` : problem;
}

// =============================================================================================
// What Claude may send (SPEC-device-template.md) — strict: every field is checked against its
// limits, unknown ones are refused rather than dropped, and blocks with consequences elsewhere
// (slots, Wi-Fi, plan symbol, passthrough ports) can only come from a base template.
// =============================================================================================

const DEVICE_TYPES: ReadonlySet<string> = new Set(DEVICE_TYPES_WIRE);
const INPUT_DIRECTIONS = ["input", "output", "bidirectional"] as const;
const MAX_INPUT_PORTS = 256;

/** Fields that belong to the command, not the template. */
const CONTROL_KEYS = {
  create: new Set(["baseTemplateId", "productId", "allowDuplicate"]),
  update: new Set(["templateId", "baseVersion", "productId"]),
};
const SHORT_TEXT = ["manufacturer", "modelNumber", "shortName"] as const;
const LONG_TEXT = ["voltage", "installCable", "installNotes"] as const;
const NUMBERS = ["powerDrawW", "poeBudgetW", "poeDrawW", "unitCost", "heightMm", "widthMm", "depthMm", "weightKg"] as const;
const LINKS = ["referenceUrl", "imageUrl"] as const;
const BLOCKS = ["speakerLoad", "ampLoad", "detection", "cameraLens", "micCoverage", "verteiler", "klemme"] as const;
const FROM_BASE_ONLY = new Set(["slots", "wifi", "planSymbol", "speakerAcoustics", "auxiliaryData", "slotFamily", "category", "color", "headerColor", "id", "version"]);
const PORT_FIELDS = new Set(["id", "label", "signalType", "direction", "connectorType", "section", "multiConnect", "poeDrawW", "notes"]);

class InputError extends Error {}

const fail = (message: string): never => {
  throw new InputError(message);
};

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string") fail(`${field} muss Text sein.`);
  const v = (value as string).trim();
  if (v.length > max) fail(`${field} darf höchstens ${max} Zeichen haben.`);
  return v;
}

function num(value: unknown, field: string, min: number, max: number, integer = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    fail(`${field} muss ${integer ? "eine ganze Zahl" : "eine Zahl"} von ${min} bis ${max} sein.`);
  }
  return value as number;
}

function bool(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") fail(`${field} muss true oder false sein.`);
  return value as boolean;
}

/** An object with only the named keys, each checked by its function. */
function block(value: unknown, field: string, checks: Record<string, (v: unknown, f: string) => unknown>): Rec {
  if (!isRecord(value)) fail(`${field} muss ein Objekt sein.`);
  const out: Rec = {};
  for (const [key, v] of Object.entries(value as Rec)) {
    const check = checks[key];
    if (!check) fail(`${field}: Unbekanntes Feld „${key}“ (erlaubt: ${Object.keys(checks).join(", ")}).`);
    if (v !== undefined) out[key] = check(v, `${field}.${key}`);
  }
  return out;
}

const size = (v: unknown, f: string) => block(v, f, { w: (x, g) => num(x, g, 0.5, 30), d: (x, g) => num(x, g, 0.5, 30) });

function speakerLoad(value: unknown): Rec {
  return block(value, "speakerLoad", {
    impedanceOhm: (v, f) => num(v, f, 2, 64),
    rmsPowerW: (v, f) => num(v, f, 0, 5000),
    tapsW: (v, f) => {
      if (!Array.isArray(v) || v.length > 12) fail(`${f} muss eine Liste mit höchstens 12 Werten sein.`);
      const taps = (v as unknown[]).map((x, i) => num(x, `${f}[${i}]`, 0.1, 5000));
      for (let i = 1; i < taps.length; i++) if (taps[i] >= taps[i - 1]) fail(`${f} muss absteigend sein, z. B. [30, 15, 7.5].`);
      return taps;
    },
    profile: (v, f) => {
      if (!(SPEAKER_PROFILES_WIRE as readonly unknown[]).includes(v)) fail(`${f} muss einer von ${SPEAKER_PROFILES_WIRE.join(", ")} sein.`);
      return v;
    },
  });
}

function ampLoad(value: unknown): Rec {
  const watts = (v: unknown, f: string) => num(v, f, 0, 100_000);
  return block(value, "ampLoad", {
    channels: (v, f) => num(v, f, 1, 64, true),
    ratedW: (v, f) =>
      block(v, f, { ohm2: watts, ohm4: watts, ohm8: watts, v70: watts, v100: watts }),
    totalRatedW: watts,
    maxBurstPerChannelW: watts,
    maxBurstTotalW: watts,
    maxAvgTotalW: watts,
    peakVoltageV: (v, f) => num(v, f, 0, 1000),
    peakCurrentA: (v, f) => num(v, f, 0, 200),
    minImpedanceOhm: (v, f) => num(v, f, 1, 64),
    hiZBridgesPairs: bool,
  });
}

function detection(value: unknown): Rec {
  const d = block(value, "detection", {
    shape: (v, f) => {
      if (v !== "sector" && v !== "circle" && v !== "rect") fail(`${f} muss sector, circle oder rect sein.`);
      return v;
    },
    rangeM: (v, f) => num(v, f, 0.5, 200),
    apertureDeg: (v, f) => num(v, f, 1, 360),
    widthM: (v, f) => num(v, f, 0.1, 100),
  });
  if (d.shape === undefined || d.rangeM === undefined) fail("detection braucht shape und rangeM.");
  if (d.shape === "sector" && d.apertureDeg === undefined) fail("detection mit shape sector braucht apertureDeg (Öffnungswinkel in Grad).");
  if (d.shape === "rect" && d.widthM === undefined) fail("detection mit shape rect braucht widthM (Breite des Korridors in Metern).");
  return d;
}

function cameraLens(value: unknown): Rec {
  const l = block(value, "cameraLens", {
    hfovDeg: (v, f) => num(v, f, 1, 360),
    megapixels: (v, f) => num(v, f, 0.1, 200),
    aspectRatio: (v, f) => num(v, f, 0.2, 5),
  });
  if (l.hfovDeg === undefined || l.megapixels === undefined) fail("cameraLens braucht hfovDeg (horizontaler Bildwinkel in Grad) und megapixels.");
  return l;
}

function micCoverage(value: unknown): Rec {
  const m = block(value, "micCoverage", {
    areaM: size,
    minSideM: (v, f) => num(v, f, 0.5, 30),
    fixed: bool,
    maxAreas: (v, f) => num(v, f, 1, 16, true),
    dedicatedAreaM: size,
    maxTalkerDistanceM: (v, f) => num(v, f, 0.5, 30),
    maxMountHeightM: (v, f) => num(v, f, 1, 30),
  });
  if (m.areaM === undefined) fail("micCoverage braucht areaM ({ w, d } in Metern).");
  return m;
}

const KLEMMEN_FUNKTIONEN = ["L", "N", "PE", "kanal-ein", "kanal-aus", "bus+", "bus-", "eingang", "sonstiges"] as const;
const KANAL_ARTEN = ["schliesser", "wechsler", "dimmer", "jalousie", "eingang"] as const;

const ANSICHT_MAX_ZAHLEN = 200_000;

/** Polylines of a front view: lists of finite coordinates in pairs, bounded in total. */
function linien(value: unknown, field: string, minPunkte: number, budget: { n: number }): number[][] {
  if (!Array.isArray(value) || value.length > 10_000) fail(`${field} muss eine Liste mit höchstens 10000 Linien sein.`);
  return (value as unknown[]).map((l, i) => {
    const g = `${field}[${i}]`;
    if (!Array.isArray(l) || l.length % 2 !== 0 || l.length < minPunkte * 2) fail(`${g} muss eine Liste aus mindestens ${minPunkte} x/y-Paaren sein.`);
    budget.n += (l as unknown[]).length;
    if (budget.n > ANSICHT_MAX_ZAHLEN) fail(`${field}: die Ansicht hat mehr als ${ANSICHT_MAX_ZAHLEN} Zahlen.`);
    for (const v of l as unknown[]) if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 2000) fail(`${g} enthält eine ungültige Koordinate.`);
    return l as number[];
  });
}

/** A device's front view (verteiler/dxfAnsicht.ts): only numbers and short texts. */
function ansicht(value: unknown, field: string): Rec {
  const budget = { n: 0 };
  const a = block(value, field, {
    w: (x, f) => num(x, f, 1, 1000),
    h: (x, f) => num(x, f, 1, 1000),
    linien: (x, f) => linien(x, f, 2, budget),
    flaechen: (x, f) => linien(x, f, 3, budget),
    texte: (x, f) => {
      if (!Array.isArray(x) || x.length > 1000) fail(`${f} muss eine Liste mit höchstens 1000 Texten sein.`);
      return (x as unknown[]).map((t, i) =>
        block(t, `${f}[${i}]`, {
          x: (y, g) => num(y, g, -2000, 2000),
          y: (y, g) => num(y, g, -2000, 2000),
          s: (y, g) => num(y, g, 0.1, 50),
          t: (y, g) => text(y, g, 120),
          a: (y, g) => {
            if (y !== "start" && y !== "middle" && y !== "end") fail(`${g} muss start, middle oder end sein.`);
            return y;
          },
          r: (y, g) => num(y, g, -360, 360),
          klemme: (y, g) => bool(y, g),
        }),
      );
    },
  });
  if (a.w === undefined || a.h === undefined || a.linien === undefined || a.flaechen === undefined || a.texte === undefined) {
    fail(`${field} braucht w, h, linien, flaechen und texte.`);
  }
  return a;
}

/** A DIN-rail device for the Verteilerplan (SPEC-verteilerplan.md, „REG-Geräte“): TE width,
 *  terminals with side, place and function, channels. Every channel terminal must name a
 *  channel that exists, and no two terminals share a name or a place. */
function verteiler(value: unknown): Rec {
  const v = block(value, "verteiler", {
    teBreite: (x, f) => num(x, f, 0.5, 48),
    klemmen: (x, f) => {
      if (!Array.isArray(x) || x.length === 0 || x.length > 96) fail(`${f} muss eine Liste mit 1 bis 96 Klemmen sein.`);
      return (x as unknown[]).map((k, i) =>
        block(k, `${f}[${i}]`, {
          name: (y, g) => {
            const t = text(y, g, 12);
            if (!t) fail(`${g} darf nicht leer sein.`);
            return t;
          },
          seite: (y, g) => {
            if (y !== "oben" && y !== "unten") fail(`${g} muss oben oder unten sein.`);
            return y;
          },
          pos: (y, g) => num(y, g, 1, 96, true),
          funktion: (y, g) => {
            if (!(KLEMMEN_FUNKTIONEN as readonly unknown[]).includes(y)) fail(`${g} muss einer von ${KLEMMEN_FUNKTIONEN.join(", ")} sein.`);
            return y;
          },
          kanal: (y, g) => text(y, g, 8),
          x: (y, g) => num(y, g, 0, 1000),
        }),
      );
    },
    ansicht: (x, f) => ansicht(x, f),
    kanaele: (x, f) => {
      if (!Array.isArray(x) || x.length > 64) fail(`${f} muss eine Liste mit höchstens 64 Kanälen sein.`);
      return (x as unknown[]).map((k, i) =>
        block(k, `${f}[${i}]`, {
          nr: (y, g) => text(y, g, 8),
          art: (y, g) => {
            if (!(KANAL_ARTEN as readonly unknown[]).includes(y)) fail(`${g} muss einer von ${KANAL_ARTEN.join(", ")} sein.`);
            return y;
          },
        }),
      );
    },
  });
  if (v.teBreite === undefined || v.klemmen === undefined) fail("verteiler braucht teBreite und klemmen.");
  const klemmen = v.klemmen as Rec[];
  const kanaele = new Set(((v.kanaele as Rec[] | undefined) ?? []).map((k) => k.nr));
  const names = new Set<string>();
  const places = new Set<string>();
  for (const k of klemmen) {
    if (k.name === undefined || k.seite === undefined || k.pos === undefined || k.funktion === undefined) {
      fail("Jede Klemme braucht name, seite, pos und funktion.");
    }
    if (names.has(k.name as string)) fail(`Klemme „${k.name}“ ist doppelt.`);
    names.add(k.name as string);
    const place = `${k.seite}:${k.pos}`;
    if (places.has(place)) fail(`Auf ${k.seite} Platz ${k.pos} sitzen zwei Klemmen.`);
    places.add(place);
    const kanalKlemme = k.funktion === "kanal-ein" || k.funktion === "kanal-aus";
    if (kanalKlemme && !k.kanal) fail(`Klemme „${k.name}“ ist ${k.funktion} und braucht kanal.`);
    if (k.kanal && !kanaele.has(k.kanal)) fail(`Klemme „${k.name}“ nennt Kanal „${k.kanal}“, den es unter kanaele nicht gibt.`);
  }
  return v;
}

/** Why a terminal layout would not draw, as a German sentence — or null. For imports, which
 *  keep a layout only when Claude could have stored it too. */
export function verteilerProblem(value: unknown): string | null {
  try {
    verteiler(value);
    return null;
  } catch (e) {
    if (e instanceof InputError) return e.message;
    throw e;
  }
}

// Kept equal to REIHENKLEMMEN_ARTEN and KLEMMEN_ETAGEN in src/types.ts (this file takes no app imports).
const REIHENKLEMMEN_ARTEN = ["klemme", "einspeisung", "abschlussplatte", "halteplatte", "endwinkel", "querbruecke", "sammelschiene", "markierer"] as const;
const KLEMMEN_ETAGEN = ["L", "N", "NT", "PE"] as const;
const AUF_SCHIENE = new Set(["klemme", "einspeisung", "abschlussplatte", "halteplatte", "endwinkel"]);

/** A terminal block or accessory for the Aufbauplan (SPEC-verteiler-aufbau.md). A part on the
 *  rail without a width must say why under klaerung: widths come off datasheets, never guessed. */
function klemme(value: unknown): Rec {
  const k = block(value, "klemme", {
    art: (x, f) => {
      if (!(REIHENKLEMMEN_ARTEN as readonly unknown[]).includes(x)) fail(`${f} muss einer von ${REIHENKLEMMEN_ARTEN.join(", ")} sein.`);
      return x;
    },
    serien: (x, f) => {
      if (!Array.isArray(x) || x.length === 0 || x.length > 8) fail(`${f} muss eine Liste mit 1 bis 8 Serien sein.`);
      return (x as unknown[]).map((s, i) => {
        const t = text(s, `${f}[${i}]`, 40);
        if (!t) fail(`${f}[${i}] darf nicht leer sein.`);
        return t;
      });
    },
    breiteMm: (x, f) => num(x, f, 0.5, 100),
    etagen: (x, f) => {
      if (!Array.isArray(x) || x.length === 0 || x.length > 5) fail(`${f} muss eine Liste mit 1 bis 5 Etagen sein.`);
      return (x as unknown[]).map((e, i) => {
        if (!(KLEMMEN_ETAGEN as readonly unknown[]).includes(e)) fail(`${f}[${i}] muss einer von ${KLEMMEN_ETAGEN.join(", ")} sein.`);
        return e;
      });
    },
    querschnittMm2: (x, f) => num(x, f, 0.14, 300),
    sammelschiene: bool,
    pole: (x, f) => num(x, f, 2, 50, true),
    rasterMm: (x, f) => num(x, f, 1, 50),
    laengeMm: (x, f) => num(x, f, 10, 5000),
    bestellNr: (x, f) => {
      const t = text(x, f, 40);
      if (!/^[A-Za-z0-9][A-Za-z0-9 ./-]*$/.test(t)) fail(`${f} darf nur Buchstaben, Ziffern, Leerzeichen und . / - enthalten.`);
      return t;
    },
    vpe: (x, f) => num(x, f, 1, 10_000, true),
    klaerung: (x, f) => text(x, f, 500),
    ansicht: (x, f) => ansicht(x, f),
    schieneMm: (x, f) => num(x, f, 0, 1000),
  });
  if (k.art === undefined || k.serien === undefined) fail("klemme braucht art und serien.");
  if (k.schieneMm !== undefined && (!k.ansicht || (k.schieneMm as number) > (k.ansicht as { h: number }).h)) {
    fail("klemme: schieneMm braucht eine ansicht und liegt innerhalb ihrer Höhe.");
  }
  const art = k.art as string;
  if (AUF_SCHIENE.has(art) && k.breiteMm === undefined && !k.klaerung) {
    fail(`klemme (${art}) braucht breiteMm aus dem Datenblatt, oder unter klaerung, warum sie fehlt.`);
  }
  const a = k.ansicht as { w: number } | undefined;
  if (a && typeof k.breiteMm === "number" && Math.abs(a.w - k.breiteMm) > 0.05 + 1e-9) {
    fail(`klemme: die Ansicht ist ${a.w} mm breit, breiteMm sagt ${k.breiteMm} mm.`);
  }
  if ((art === "klemme" || art === "einspeisung") && k.etagen === undefined) fail(`klemme (${art}) braucht etagen.`);
  if (art === "querbruecke" && (k.pole === undefined || k.rasterMm === undefined)) fail("klemme (querbruecke) braucht pole und rasterMm.");
  if (art === "sammelschiene" && k.laengeMm === undefined) fail("klemme (sammelschiene) braucht laengeMm.");
  return k;
}

/** Why a terminal block entry would not count or place, as a German sentence — or null. */
export function klemmeProblem(value: unknown): string | null {
  try {
    klemme(value);
    return null;
  } catch (e) {
    if (e instanceof InputError) return e.message;
    throw e;
  }
}

const BLOCK_CHECKS: Record<(typeof BLOCKS)[number], (v: unknown) => Rec> = { speakerLoad, ampLoad, detection, cameraLens, micCoverage, verteiler, klemme };

/** Port fields as given; `full` demands label, signalType and direction (a new port). */
function portFields(port: Rec, n: number, full: boolean): Rec {
  const where = `Port ${n}${typeof port.label === "string" ? ` („${port.label}“)` : ""}`;
  for (const key of Object.keys(port)) {
    if (!PORT_FIELDS.has(key)) fail(`${where}: Unbekanntes Feld „${key}“ (erlaubt: ${[...PORT_FIELDS].join(", ")}).`);
  }
  if (full) for (const key of ["label", "signalType", "direction"]) if (port[key] === undefined) fail(`${where}: ${key} fehlt.`);
  const out: Rec = {};
  if (port.label !== undefined) {
    out.label = text(port.label, `${where}: label`, 120);
    if (!out.label) fail(`${where}: label ist leer.`);
  }
  if (port.signalType !== undefined) {
    if (typeof port.signalType !== "string" || !SIGNALS.has(port.signalType)) fail(`${where}: signalType „${String(port.signalType)}“ ist unbekannt.`);
    out.signalType = port.signalType;
  }
  if (port.direction !== undefined) {
    if (port.direction === "passthrough") fail(`${where}: passthrough-Ports lassen sich nur über baseTemplateId übernehmen.`);
    if (!(INPUT_DIRECTIONS as readonly unknown[]).includes(port.direction)) fail(`${where}: direction muss input, output oder bidirectional sein.`);
    out.direction = port.direction;
  }
  if (port.connectorType !== undefined) {
    if (typeof port.connectorType !== "string" || !CONNECTORS.has(port.connectorType)) fail(`${where}: connectorType „${String(port.connectorType)}“ ist unbekannt.`);
    out.connectorType = port.connectorType;
  }
  if (port.section !== undefined) out.section = text(port.section, `${where}: section`, 60);
  if (port.notes !== undefined) out.notes = text(port.notes, `${where}: notes`, 500);
  if (port.multiConnect !== undefined) out.multiConnect = bool(port.multiConnect, `${where}: multiConnect`);
  if (port.poeDrawW !== undefined) out.poeDrawW = num(port.poeDrawW, `${where}: poeDrawW`, 0, 100);
  return out;
}

/**
 * The port list after this input. Creating: every entry is a full new port. Changing: an entry
 * with the id of an existing port changes only what it names, one without an id is new, and
 * existing ports that are not listed are removed.
 */
function buildPorts(input: unknown, existing: Rec[] | null): { ports: Rec[]; added: string[]; removed: string[] } {
  if (!Array.isArray(input) || input.length === 0) fail("ports muss eine Liste mit mindestens einem Port sein.");
  const list = input as unknown[];
  if (list.length > MAX_INPUT_PORTS) fail(`Höchstens ${MAX_INPUT_PORTS} Ports.`);
  const byId = new Map((existing ?? []).map((p) => [String(p.id), p]));
  const used = new Set<string>();
  const drafts: { id?: string; port: Rec; isNew: boolean }[] = [];
  list.forEach((raw, i) => {
    if (!isRecord(raw)) fail(`Port ${i + 1} ist kein Objekt.`);
    const entry = raw as Rec;
    const id = entry.id === undefined ? undefined : text(entry.id, `Port ${i + 1}: id`, 60);
    if (id !== undefined) {
      if (!id) fail(`Port ${i + 1}: id ist leer.`);
      if (used.has(id)) fail(`Die Port-id „${id}“ kommt doppelt vor.`);
      used.add(id);
    }
    const old = id !== undefined && existing ? byId.get(id) : undefined;
    if (existing && id !== undefined && !old) {
      fail(`Port-id „${id}“ gibt es in dieser Vorlage nicht. Neue Ports ohne id angeben.`);
    }
    const fields = portFields(entry, i + 1, !old);
    drafts.push({ id, port: old ? { ...old, ...fields } : fields, isNew: !old });
  });
  let next = 1;
  const freshId = () => {
    while (used.has(`p${next}`) || byId.has(`p${next}`)) next++;
    used.add(`p${next}`);
    return `p${next}`;
  };
  const ports = drafts.map((d) => ({ id: d.id ?? freshId(), ...d.port }));
  const added = drafts.map((d, i) => (d.isNew ? String(ports[i].id) : null)).filter((x): x is string => x !== null);
  const kept = new Set(ports.map((p) => String(p.id)));
  const removed = existing ? existing.map((p) => String(p.id)).filter((id) => !kept.has(id)) : [];
  return { ports, added: existing ? added : [], removed };
}

/** Device types close to what was typed, for the error sentence. */
function closeDeviceTypes(typed: string): string[] {
  const t = typed.toLowerCase();
  const distance = (a: string, b: string) => {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cur = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
      }
    }
    return row[b.length];
  };
  return [...DEVICE_TYPES]
    .map((d) => ({ d, score: d.includes(t) || t.includes(d) ? 0 : distance(t, d) }))
    .filter((x) => x.score <= 3)
    .sort((a, b) => a.score - b.score || a.d.localeCompare(b.d))
    .slice(0, 5)
    .map((x) => x.d);
}

export type TemplateInputResult =
  | { template: Rec; addedPorts: string[]; removedPorts: string[] }
  | { error: string };

/**
 * A template from what Claude sent: a new one (`create`, optionally derived from `base`) or the
 * changed `base` (`update`). The result always passes `checkStoredTemplate` once it has an id.
 * Errors are German sentences naming the field, meant to be passed on as they are.
 */
export function parseTemplateInput(params: unknown, opts: { mode: "create" | "update"; base?: Rec }): TemplateInputResult {
  try {
    if (!isRecord(params)) fail("Die Angaben müssen ein Objekt sein.");
    const input = params as Rec;
    const { mode, base } = opts;
    if (mode === "update" && !base) fail("Zum Ändern fehlt die bestehende Vorlage.");
    const control = CONTROL_KEYS[mode];
    const allowed = new Set<string>(["label", "deviceType", "ports", "searchTerms", ...SHORT_TEXT, ...LONG_TEXT, ...NUMBERS, ...LINKS, ...BLOCKS]);
    for (const key of Object.keys(input)) {
      if (control.has(key) || allowed.has(key)) continue;
      if (FROM_BASE_ONLY.has(key)) fail(`„${key}“ lässt sich nicht angeben – nur über baseTemplateId von einer bestehenden Vorlage übernehmen.`);
      fail(`Unbekanntes Feld „${key}“.`);
    }

    const template: Rec = base ? structuredClone(base) : {};
    if (mode === "create") {
      delete template.id;
      delete template.version;
    }
    const set = (key: string, value: unknown) => {
      if (value === undefined) delete template[key];
      else template[key] = value;
    };

    if (input.label !== undefined || mode === "create") {
      if (input.label === undefined) fail("label fehlt – der Name der neuen Vorlage.");
      const label = text(input.label, "label", 120);
      if (!label) fail("label ist leer.");
      template.label = label;
    }

    if (input.deviceType !== undefined) {
      const type = text(input.deviceType, "deviceType", 60);
      if (!DEVICE_TYPES.has(type)) {
        const close = closeDeviceTypes(type);
        fail(`deviceType „${type}“ ist unbekannt.${close.length ? ` Gemeint vielleicht: ${close.join(", ")}?` : ""}`);
      }
      template.deviceType = type;
    } else if (template.deviceType === undefined) {
      fail("deviceType fehlt.");
    }

    for (const key of SHORT_TEXT) if (input[key] !== undefined) set(key, input[key] === null ? undefined : text(input[key], key, 120) || undefined);
    for (const key of LONG_TEXT) if (input[key] !== undefined) set(key, input[key] === null ? undefined : text(input[key], key, 2000) || undefined);
    for (const key of NUMBERS) if (input[key] !== undefined) set(key, input[key] === null ? undefined : num(input[key], key, 0, 1_000_000));
    for (const key of LINKS) {
      if (input[key] === undefined) continue;
      const v = input[key] === null ? "" : text(input[key], key, 2000);
      if (v && !/^https:\/\//i.test(v)) fail(`${key} muss mit https:// beginnen.`);
      set(key, v || undefined);
    }
    if (input.searchTerms !== undefined) {
      if (input.searchTerms === null) set("searchTerms", undefined);
      else {
        if (!Array.isArray(input.searchTerms) || input.searchTerms.length > 20) fail("searchTerms muss eine Liste mit höchstens 20 Begriffen sein.");
        set("searchTerms", (input.searchTerms as unknown[]).map((v, i) => text(v, `searchTerms[${i}]`, 60)).filter(Boolean));
      }
    }
    for (const key of BLOCKS) {
      if (input[key] === undefined) continue;
      set(key, input[key] === null ? undefined : BLOCK_CHECKS[key](input[key]));
    }

    let addedPorts: string[] = [];
    let removedPorts: string[] = [];
    // A terminal block or accessory (klemme) is an article, not a device: it may have no ports.
    const klemmenTeil = template.klemme !== undefined;
    if (klemmenTeil && Array.isArray(input.ports) && input.ports.length === 0) {
      removedPorts = (Array.isArray(template.ports) ? (template.ports as Rec[]) : []).map((p) => String(p.id));
      template.ports = [];
    } else if (input.ports !== undefined) {
      const existing = mode === "update" && Array.isArray(template.ports) ? (template.ports as Rec[]) : null;
      const built = buildPorts(input.ports, existing);
      template.ports = built.ports;
      addedPorts = built.added;
      removedPorts = built.removed;
    } else if (!Array.isArray(template.ports)) {
      if (klemmenTeil) template.ports = [];
      else fail("ports fehlt – die Anschlüsse der Vorlage.");
    }

    const problem = checkStoredTemplate({ ...template, id: template.id ?? "custom-check" });
    if (problem) fail(problem);
    return { template, addedPorts, removedPorts };
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    throw err;
  }
}
