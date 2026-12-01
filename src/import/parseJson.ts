import type { AuxRow, DeviceTemplate, FloorplanSymbolShape, PlanSymbolView, Port, PortCapabilities, PortNetworkConfig, SlotDefinition } from "../types";
import { FLOORPLAN_SYMBOL_SHAPES } from "../types";
import { DEVICE_TYPE_TO_CATEGORY } from "../deviceTypeCategories";
import { validateTemplate } from "./validate";
import { sanitizeSlotId } from "../slotDefinitions";
import { sanitizeSpeakerAcoustics } from "../speakerAcousticsData";
import { klemmeProblem, verteilerProblem } from "../mcp/templateValidation";
import { generatePortId, generateTemplateId, type ParseResult, type ParsedTemplate } from "./types";

/** Parse a JSON string into one or more device templates.
 * Accepts either a single object or an array. Unknown fields are stripped. */
const PLAN_SHAPES = new Set<string>(FLOORPLAN_SYMBOL_SHAPES);
/** A CAD top view as a template file carries it: sizes and flat polylines of finite numbers. */
function planView(v: unknown): PlanSymbolView | undefined {
  if (!v || typeof v !== "object") return undefined;
  const { w, h, linien } = v as { w?: unknown; h?: unknown; linien?: unknown };
  if (typeof w !== "number" || typeof h !== "number" || !(w > 0) || !(h > 0) || !Array.isArray(linien)) return undefined;
  const ok = linien.every((l) => Array.isArray(l) && l.length % 2 === 0 && l.every((n) => typeof n === "number" && Number.isFinite(n)));
  return ok ? { w, h, linien: linien as number[][] } : undefined;
}

function isPlanSymbol(v: unknown): v is { shape: FloorplanSymbolShape; color?: unknown; glyph?: unknown; imageSrc?: unknown; outlineColor?: unknown; outlineWidthMm?: unknown; trueSize?: unknown; footprint?: unknown; view?: unknown } {
  return !!v && typeof v === "object" && PLAN_SHAPES.has(String((v as { shape?: unknown }).shape));
}

export function parseJsonImport(raw: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return {
      templates: [],
      fatalErrors: [`Not valid JSON: ${(e as Error).message}`],
    };
  }

  const items: unknown[] = Array.isArray(json) ? json : [json];
  const templates: ParsedTemplate[] = [];
  const fatalErrors: string[] = [];

  items.forEach((item, idx) => {
    if (!item || typeof item !== "object") {
      fatalErrors.push(`Item ${idx}: not an object`);
      return;
    }
    const normalized = normalizeTemplate(item as Record<string, unknown>);
    const validation = validateTemplate(normalized);
    // The DIN-rail terminal layout (Verteilerplan) comes along when it would draw.
    const verteiler = (item as Record<string, unknown>).verteiler;
    if (verteiler !== undefined) {
      const problem = verteilerProblem(verteiler);
      if (problem) {
        validation.errors.push(`verteiler: ${problem}`);
        validation.ok = false;
      } else normalized.verteiler = structuredClone(verteiler) as DeviceTemplate["verteiler"];
    }
    // So does a terminal block's width and levels (Aufbauplan), when it would count and place.
    const klemme = (item as Record<string, unknown>).klemme;
    if (klemme !== undefined) {
      const problem = klemmeProblem(klemme);
      if (problem) {
        validation.errors.push(`klemme: ${problem}`);
        validation.ok = false;
      } else normalized.klemme = structuredClone(klemme) as DeviceTemplate["klemme"];
    }
    templates.push({
      template: normalized as DeviceTemplate,
      validation,
      source: items.length > 1 ? `entry ${idx + 1}` : undefined,
    });
  });

  return { templates, fatalErrors };
}

// Optional port fields carried beyond id/label/signalType/direction, grouped by how they are
// coerced. `templatePortId` and `activeConfig` are deliberately absent: they are instance-side
// state (template-sync link, live operating config), not something a template author sets.
const PORT_STRING_FIELDS = ["section", "notes", "linkSpeed", "exclusiveGroup"] as const;
// Kept as written when they are strings, so the validator can report an unknown value.
const PORT_ENUM_FIELDS = ["connectorType", "gender", "rearConnectorType", "frontConnectorType", "rearGender", "frontGender"] as const;
const PORT_NUMBER_FIELDS = ["channelCount", "poeDrawW", "usbcPowerSourceW", "usbcPowerDrawW"] as const;
const PORT_BOOLEAN_FIELDS = ["inheritsSignal", "addressable", "isMulticable", "multiConnect", "directAttach", "flipped"] as const;

function normalizeTemplate(raw: Record<string, unknown>): Partial<DeviceTemplate> {
  const ports = Array.isArray(raw.ports)
    ? raw.ports
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p, i) => normalizePort(p, i))
    : [];

  // Derive category from deviceType if not provided (or if user gave a freeform value)
  const deviceType = typeof raw.deviceType === "string" ? raw.deviceType : "";
  const derivedCategory = DEVICE_TYPE_TO_CATEGORY[deviceType];
  const category = typeof raw.category === "string" && raw.category.trim()
    ? raw.category
    : derivedCategory ?? "Uncategorized";

  return {
    id: typeof raw.id === "string" ? raw.id : generateTemplateId(),
    label: str(raw.label),
    shortName: str(raw.shortName),
    hostname: str(raw.hostname),
    deviceType,
    category,
    manufacturer: str(raw.manufacturer),
    modelNumber: str(raw.modelNumber),
    referenceUrl: str(raw.referenceUrl),
    installCable: str(raw.installCable),
    installNotes: str(raw.installNotes),
    planSymbol: isPlanSymbol(raw.planSymbol) ? { shape: raw.planSymbol.shape, color: str(raw.planSymbol.color), glyph: str(raw.planSymbol.glyph), imageSrc: str(raw.planSymbol.imageSrc), outlineColor: str(raw.planSymbol.outlineColor), outlineWidthMm: typeof raw.planSymbol.outlineWidthMm === "number" ? raw.planSymbol.outlineWidthMm : undefined, trueSize: raw.planSymbol.trueSize === true || undefined, footprint: raw.planSymbol.footprint === "height" ? "height" : undefined, view: planView(raw.planSymbol.view) } : undefined,
    speakerLoad: speakerLoad(raw.speakerLoad),
    speakerAcoustics: sanitizeSpeakerAcoustics(raw.speakerAcoustics),
    ampLoad: ampLoad(raw.ampLoad),
    color: str(raw.color),
    // Passed through as written so the validator can report a bad hex the way it does for
    // `color`; placement normalizes whatever survives (#354).
    headerColor: str(raw.headerColor),
    imageUrl: str(raw.imageUrl),
    searchTerms: Array.isArray(raw.searchTerms)
      ? raw.searchTerms.filter((s): s is string => typeof s === "string")
      : undefined,
    powerDrawW: num(raw.powerDrawW),
    powerCapacityW: num(raw.powerCapacityW),
    voltage: str(raw.voltage),
    thermalBtuh: num(raw.thermalBtuh),
    poeBudgetW: num(raw.poeBudgetW),
    poeDrawW: num(raw.poeDrawW),
    unitCost: num(raw.unitCost),
    heightMm: num(raw.heightMm),
    widthMm: num(raw.widthMm),
    depthMm: num(raw.depthMm),
    weightKg: num(raw.weightKg),
    isVenueProvided: typeof raw.isVenueProvided === "boolean" ? raw.isVenueProvided : undefined,
    rackForm: raw.rackForm === "full" || raw.rackForm === "half" || raw.rackForm === "shelf-only"
      ? raw.rackForm
      : undefined,
    auxiliaryData: normalizeAuxData(raw.auxiliaryData),
    // Modular chassis (slots) and expansion card (slotFamily). A non-string slotFamily is passed
    // through as written so the validator can report it rather than the importer dropping it.
    slotFamily: raw.slotFamily != null ? (raw.slotFamily as string) : undefined,
    slots: normalizeSlots(raw.slots),
    ports: ports as Port[],
  };
}

/** Slot definitions for a modular chassis. `id` and `label` are backfilled (a hand-written file
 *  shouldn't have to invent them); everything else is kept as written, and a malformed entry is
 *  passed through rather than dropped, so the validator reports it instead of a slot silently
 *  going missing. */
function normalizeSlots(raw: unknown): SlotDefinition[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw)) return raw as SlotDefinition[];
  if (raw.length === 0) return undefined;
  return raw.map((s: unknown, i): SlotDefinition => {
    const o = obj(s);
    if (!o) return s as SlotDefinition;
    // A "/" in a slot id means a card's sub-slot path ("parent/child"). Only a user template
    // saved by the app writes those, marked `nestedOverride`; in any other slot it is swapped
    // for "-" so a hand-written id can't be mistaken for one and disappear on placement (#422).
    const nested = o.nestedOverride === true;
    const id = str(o.id);
    return {
      id: id ? (nested ? id : sanitizeSlotId(id)) : `slot-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
      label: str(o.label) ?? `Slot ${i + 1}`,
      slotFamily: (o.slotFamily ?? "") as string,
      ...(o.defaultCardId != null ? { defaultCardId: o.defaultCardId as string } : {}),
      ...(typeof o.hideWhenEmpty === "boolean" ? { hideWhenEmpty: o.hideWhenEmpty } : {}),
      ...(nested ? { nestedOverride: true } : {}),
    };
  });
}

/** Aux rows: keeps rows that have a string `text` (blank is allowed — it renders as a
 *  separator) and a header/footer position when one is given. */
function normalizeAuxData(raw: unknown): AuxRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows: AuxRow[] = [];
  for (const r of raw) {
    const o = obj(r);
    if (!o || typeof o.text !== "string") continue;
    rows.push({
      text: o.text,
      ...(o.position === "header" || o.position === "footer" ? { position: o.position } : {}),
    });
  }
  return rows.length ? rows : undefined;
}

function normalizePort(raw: Record<string, unknown>, index: number): Partial<Port> {
  const direction = typeof raw.direction === "string" ? raw.direction : "input";
  const port: Record<string, unknown> = {
    id: typeof raw.id === "string" ? raw.id : generatePortId(index),
    label: str(raw.label) ?? "",
    signalType: typeof raw.signalType === "string" ? raw.signalType : "",
    direction,
  };

  for (const f of PORT_STRING_FIELDS) {
    const v = str(raw[f]);
    if (v !== undefined) port[f] = f === "exclusiveGroup" ? v.trim() : v;
  }
  for (const f of PORT_ENUM_FIELDS) {
    if (typeof raw[f] === "string") port[f] = raw[f];
  }
  for (const f of PORT_NUMBER_FIELDS) {
    const v = num(raw[f]);
    if (v !== undefined) port[f] = v;
  }
  for (const f of PORT_BOOLEAN_FIELDS) {
    if (typeof raw[f] === "boolean") port[f] = raw[f];
  }

  const networkConfig = normalizeNetworkConfig(raw.networkConfig);
  if (networkConfig) port.networkConfig = networkConfig;
  const capabilities = normalizeCapabilities(raw.capabilities);
  if (capabilities) port.capabilities = capabilities;

  // A passthrough port carries whatever is connected to it: the app stores that as
  // signalType "custom" + inheritsSignal. A file that names no signal type for one means
  // exactly that, so write the same shape. An explicit signal type is left as written.
  if (direction === "passthrough" && str(raw.signalType) === undefined) {
    port.signalType = "custom";
    port.inheritsSignal = true;
  }

  return port as Partial<Port>;
}

// Nested objects are rebuilt leaf by leaf rather than copied, so a wrongly typed leaf can't
// reach code that reads these as fully typed (e.g. networkConfig.ip.trim()).
function normalizeNetworkConfig(raw: unknown): PortNetworkConfig | undefined {
  const o = obj(raw);
  if (!o) return undefined;
  const out: PortNetworkConfig = {};
  const ip = str(o.ip);
  if (ip !== undefined) out.ip = ip;
  const subnetMask = str(o.subnetMask);
  if (subnetMask !== undefined) out.subnetMask = subnetMask;
  const gateway = str(o.gateway);
  if (gateway !== undefined) out.gateway = gateway;
  const vlan = num(o.vlan);
  if (vlan !== undefined) out.vlan = vlan;
  if (typeof o.dhcp === "boolean") out.dhcp = o.dhcp;
  return Object.keys(out).length ? out : undefined;
}

function normalizeCapabilities(raw: unknown): PortCapabilities | undefined {
  const o = obj(raw);
  if (!o) return undefined;
  const out: PortCapabilities = {};
  const maxResolution = str(o.maxResolution);
  if (maxResolution !== undefined) out.maxResolution = maxResolution;
  const maxFrameRate = num(o.maxFrameRate);
  if (maxFrameRate !== undefined) out.maxFrameRate = maxFrameRate;
  const maxBitDepth = num(o.maxBitDepth);
  if (maxBitDepth !== undefined) out.maxBitDepth = maxBitDepth;
  if (Array.isArray(o.colorSpaces)) {
    const colorSpaces = o.colorSpaces.filter((c): c is string => typeof c === "string");
    if (colorSpaces.length) out.colorSpaces = colorSpaces;
  }
  return Object.keys(out).length ? out : undefined;
}

const LOAD_PROFILES = new Set(["FR", "LF", "MF", "HF", "SW"]);

/** Loudspeaker load data; only well-formed numbers survive. */
function speakerLoad(v: unknown): DeviceTemplate["speakerLoad"] {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const taps = Array.isArray(o.tapsW) ? o.tapsW.filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0) : undefined;
  const out = {
    impedanceOhm: num(o.impedanceOhm),
    rmsPowerW: num(o.rmsPowerW),
    tapsW: taps && taps.length ? taps : undefined,
    profile: typeof o.profile === "string" && LOAD_PROFILES.has(o.profile) ? (o.profile as NonNullable<DeviceTemplate["speakerLoad"]>["profile"]) : undefined,
  };
  return Object.values(out).some((x) => x !== undefined) ? out : undefined;
}

/** Amplifier output capability. */
function ampLoad(v: unknown): DeviceTemplate["ampLoad"] {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const r = o.ratedW && typeof o.ratedW === "object" ? (o.ratedW as Record<string, unknown>) : {};
  const ratedW = { ohm2: num(r.ohm2), ohm4: num(r.ohm4), ohm8: num(r.ohm8), v70: num(r.v70), v100: num(r.v100) };
  const out = {
    channels: num(o.channels),
    ratedW: Object.values(ratedW).some((x) => x !== undefined) ? ratedW : undefined,
    totalRatedW: num(o.totalRatedW),
    maxBurstPerChannelW: num(o.maxBurstPerChannelW),
    maxBurstTotalW: num(o.maxBurstTotalW),
    maxAvgTotalW: num(o.maxAvgTotalW),
    peakVoltageV: num(o.peakVoltageV),
    peakCurrentA: num(o.peakCurrentA),
    minImpedanceOhm: num(o.minImpedanceOhm),
  };
  return Object.values(out).some((x) => x !== undefined) ? out : undefined;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (isFinite(n)) return n;
  }
  return undefined;
}

function obj(v: unknown): Record<string, unknown> | undefined {
  return v != null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}
